// V2: green on the cliffs, as the goal picture: vines hanging 2-6 m from a cliff's top edge (and from the edges of its ledges), and small bushes on the ledges.
// A lazy chunk: world/nature.js loads it when the game is idle. One mesh per zone (one draw call, no shadow), made from the cliff's own triangles, never edited: the cliff
// (a mesh named cliffs-* in the zone's group) is read from the scene, so a sculpted cliff (R1) gets its vines without a change here.
//   rim     the vertices where a roof-facing triangle meets a wall: the cliff's top edge and the lips of its ledges, with the wall's outward direction there
//   vine    a thin ribbon from the rim down the wall (each point is found with a ray at the wall, 6 cm out of it) with small leaves along it; 2-6 m long, never below the ground
//   bush    on the ledge behind a rim point, the bush model of the scatter (treeKit.bushModel)
//   clear   nothing within 1.2 m of a route's holds and bolts (the strip of the face the route is on, from the foot to the top, 1.2 m wider than its holds each side), within 3 m of the zone's
//           start or a marker; the strands are 2 m apart at least, the bushes 3.5 m
// update() builds a few strands a frame, so no frame is long.
// VL1: the strands sway in the island's wind (world/wind.js, handed in as `wind` so this lazy chunk imports nothing from the start chunk): each vertex has aSw, 0 at the top edge (fixed to the rock) to 1 at the
// tip; the sway is the wind's own windOff, weighted by aSw squared, at most K.sway metres at the tip, never into the wall (the part of it along the wall's normal that points in is dropped).
import * as THREE from 'three';
import { ramp } from '../render/toon.js';
import { rng } from './noise.js';
import { bushModel } from './treeKit.js';

const K = { clear: 1.8, hang: [2, 6], gap: 3.6, bushGap: 3.5, perFrame: 3, maxVines: 15, maxBush: 16, minHigh: 3, sway: 0.1, swayAmp: 0.075 };
const srgb = h => new THREE.Color(h);
const STEM = srgb('#3f6a38'), LEAF = ['#5d9440', '#74a742', '#8fba49', '#a9c755'].map(srgb), UP = new THREE.Vector3(0, 1, 0);
let mat = null;

// rim points of a mesh: [{ p: Vector3, w: Vector3 (outward, horizontal, unit) }]
export function rimPoints(mesh) {
  const g = mesh.geometry, a = g.attributes.position, ix = g.index, n = ix ? ix.count : a.count, M = mesh.matrixWorld;
  const V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), N = new THREE.Vector3(), cell = new Map();
  for (let t = 0; t + 2 < n; t += 3) {
    for (let k = 0; k < 3; k++) V[k].fromBufferAttribute(a, ix ? ix.getX(t + k) : t + k).applyMatrix4(M);
    N.copy(e1.subVectors(V[1], V[0]).cross(e2.subVectors(V[2], V[0]))).normalize();
    const roof = N.y > 0.65, wall = Math.abs(N.y) < 0.4 && Math.hypot(N.x, N.z) > 0.9; if (!roof && !wall) continue;
    for (let k = 0; k < 3; k++) {
      const key = Math.round(V[k].x * 8) + ',' + Math.round(V[k].y * 8) + ',' + Math.round(V[k].z * 8); let c = cell.get(key); if (!c) cell.set(key, c = { p: V[k].clone(), roof: 0, wall: 0, wx: 0, wz: 0 });
      if (roof) c.roof++; else { c.wall++; c.wx += N.x; c.wz += N.z; }
    }
  }
  const out = []; for (const c of cell.values()) { if (!c.roof || !c.wall) continue; const l = Math.hypot(c.wx, c.wz); if (l < 0.3 * c.wall) continue; out.push({ p: c.p, w: new THREE.Vector3(c.wx / l, 0, c.wz / l) }); }
  return out;
}

// the strip of a route's face, as a test: (x, z) is within the route's lines (its holds and bolts, plus K.clear each side)
function routeGuards(walls) {
  const out = [];
  for (const r of walls) {
    if (!r.front || !r.pos || !r.holds) continue;
    let u = 0.6; for (const h of r.holds) u = Math.max(u, Math.abs(h.u ?? 0)); for (const b of r.bolts || []) u = Math.max(u, Math.abs(b.u ?? b[0] ?? 0));
    out.push({ x: r.pos[0], z: r.pos[1], fx: r.front.x, fz: r.front.z, u: u + K.clear + 0.2, y0: (r.base ?? 0) - K.clear, y1: (r.base ?? 0) + (r.h ?? 30) + K.clear, base: r.base ?? 0, pts: [...r.holds.map(h => [h.u ?? 0, h.y ?? 0]), ...(r.bolts || []).map(b => [b.u ?? b[0] ?? 0, b.y ?? b[1] ?? 0])] });
  }
  return out;
}
// is the point (x, y, z) within d of a hold or a bolt of a route, measured as the face sees it (across, up)
const nearHold = (G, x, y, z, d) => G.some(g => { const dx = x - g.x, dz = z - g.z, along = dx * g.fx + dz * g.fz; if (along < -3 || along > 34) return false; const side = dx * g.fz - dz * g.fx; return g.pts.some(([u, yy]) => Math.hypot(side - u, y - (g.base + yy)) < d); });
const guarded = (G, x, z, yLo, yHi) => G.some(g => { const dx = x - g.x, dz = z - g.z, along = dx * g.fx + dz * g.fz, side = dx * g.fz - dz * g.fx; return along > -3 && along < 34 && Math.abs(side) < g.u && yLo <= g.y1 && yHi >= g.y0; });

export function createVines({ zones, groundHeight, hero, avoid = [], wind = null }) {
  if (!mat) {
    mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp(), side: THREE.DoubleSide });
    if (wind) {
      mat.onBeforeCompile = sh => {
        wind.windUniforms(sh);
        sh.vertexShader = 'attribute float aSw;\n' + wind.WIND_GLSL + '\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 { vec2 wp = (modelMatrix * vec4(transformed, 1.0)).xz; vec2 o = windOff(wp, aSw * aSw * ${K.swayAmp.toFixed(3)}); vec3 o3 = vec3(o.x, 0.0, o.y);
   float dn = dot(o3, objectNormal); if (dn < 0.0) o3 -= objectNormal * dn;
   transformed += o3 * min(1.0, ${K.sway.toFixed(3)} / max(length(o3), 1e-4)); }`);
      };
      mat.customProgramCacheKey = () => 'vl1-vine-wind';
    }
  }
  const jobs = [], done = new Set(), stats = { cliffs: 0, vines: 0, strands: 0, bushes: 0, tris: 0, rim: 0, skipped: 0, len: [] }, meshes = [], ray = new THREE.Raycaster(), bush = bushModel();
  const scan = () => {   // find cliffs not seen yet
    for (const Z of zones.values()) Z.group.traverse(o => {
      if (!o.isMesh || !/^cliffs-(?!.*far)/.test(o.name) || done.has(o)) return; done.add(o);
      o.updateWorldMatrix(true, false); const r = rng(97 + [...o.name].reduce((a, c) => a + c.charCodeAt(0), 0)), rim = rimPoints(o), G = routeGuards(Z.walls || []);
      stats.cliffs++; stats.rim += rim.length;
      // seeded shuffle, then keep the ones that are high enough, clear of the routes and the others
      for (let i = rim.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rim[i], rim[j]] = [rim[j], rim[i]]; }
      const out = new THREE.Mesh(new THREE.BufferGeometry(), mat); out.name = 'vines-' + Z.z.id; out.castShadow = false; out.receiveShadow = true; Z.group.add(out); meshes.push(out);   // the mesh is there from the start (empty until the strands are made), so the zone's mesh count does not change while they are
      jobs.push({ Z, mesh: o, out, rim, G, r, i: 0, vines: [], bushes: [], geo: { pos: [], col: [], nor: [], sw: [] }, built: false });
    });
  };
  const ok = (j, p, hang) => {
    const g = groundHeight(p.p.x, p.p.z); if (p.p.y - g < K.minHigh) return false;
    if (guarded(j.G, p.p.x, p.p.z, p.p.y - hang - 0.3, p.p.y + 0.3) || guarded(avoid, p.p.x, p.p.z, -1e9, 1e9)) return false;
    const sp = j.Z.z.spawn?.pos; if (sp && Math.hypot(p.p.x - sp[0], p.p.z - sp[1]) < 3) return false;
    for (const b of j.Z.walls || []) { const m = b.marker; if (m && Math.hypot(p.p.x - m.x, p.p.z - m.z) < 3) return false; }
    return true;
  };
  const add = (geo, P, N, c, sw = 0) => { geo.pos.push(P.x, P.y, P.z); geo.nor.push(N.x, N.y, N.z); geo.col.push(c.r, c.g, c.b); geo.sw.push(sw); };
  // a curtain: 3-6 strands side by side from one rim point, each a band 0.4-0.8 m wide at the top that thins to the tip, thick with leaves at the top, several greens
  function vine(j, p) {
    const { r } = j, g = groundHeight(p.p.x, p.p.z), room = p.p.y - g - 0.3, T = new THREE.Vector3().crossVectors(UP, p.w).normalize(), n = 3 + Math.floor(r() * 4), gap = 0.45 + r() * 0.35;
    const hang = K.hang[0] + r() * (K.hang[1] - K.hang[0]); if (Math.min(hang, room) < 1.6) return false;
    j.mesh.updateWorldMatrix(true, false); let made = 0; const geo = j.geo;
    for (let s = 0; s < n; s++) {
      const off = (s - (n - 1) / 2) * gap + (r() - 0.5) * 0.2, len = Math.min(hang * (0.55 + 0.45 * r()), room); if (len < 1.6) continue;
      const w0 = 0.4 + r() * 0.4, segs = Math.max(3, Math.ceil(len / 0.7)), pts = [], nors = [], tone = 0.85 + r() * 0.3;
      for (let q = 0; q <= segs; q++) {
        const y = p.p.y - 0.1 - len * q / segs, o = new THREE.Vector3(p.p.x + p.w.x * 1.4 + T.x * off, y, p.p.z + p.w.z * 1.4 + T.z * off);
        ray.set(o, new THREE.Vector3(-p.w.x, 0, -p.w.z)); ray.far = 4; const h = ray.intersectObject(j.mesh, false)[0];
        let c, nn; if (h && h.face) { nn = h.face.normal.clone().transformDirection(j.mesh.matrixWorld); c = h.point.clone().addScaledVector(nn, 0.07); } else if (pts.length) { c = pts[pts.length - 1].clone(); c.y = y; nn = nors[nors.length - 1]; } else { c = new THREE.Vector3(p.p.x + p.w.x * 0.1 + T.x * off, y, p.p.z + p.w.z * 0.1 + T.z * off); nn = p.w.clone(); }
        pts.push(c); nors.push(nn);
      }
      if (pts.some(c => nearHold(j.G, c.x, c.y, c.z, 2.0))) continue;
      while (pts.length > 2 && pts[pts.length - 1].y < groundHeight(pts[pts.length - 1].x, pts[pts.length - 1].z) + 0.3) { pts.pop(); nors.pop(); }   // a talus slope can bring the wall's face down to the ground earlier than the plan says
      const m = pts.length - 1, real = len * m / segs; if (real < 1.6 || m < 2) continue;
      stats.len.push(+real.toFixed(2)); made++;
      for (let q = 0; q < m; q++) {   // the band: wide at the top, a point at the tip; dark green at the top, lighter below
        const a = pts[q], b = pts[q + 1], t0 = q / m, t1 = (q + 1) / m, w0q = w0 * (1 - t0 * 0.85) * 0.5, w1q = w0 * (1 - t1 * 0.85) * 0.5;
        const c0 = STEM.clone().multiplyScalar(0.8 + 0.5 * t0), c1 = STEM.clone().multiplyScalar(0.8 + 0.5 * t1);
        const L0 = a.clone().addScaledVector(T, -w0q), R0 = a.clone().addScaledVector(T, w0q), L1 = b.clone().addScaledVector(T, -w1q), R1 = b.clone().addScaledVector(T, w1q);
        for (const [c, nn, cc, sw] of [[L0, nors[q], c0, t0], [R0, nors[q], c0, t0], [L1, nors[q + 1], c1, t1], [R0, nors[q], c0, t0], [R1, nors[q + 1], c1, t1], [L1, nors[q + 1], c1, t1]]) add(geo, c, nn, cc, sw);
      }
      for (let q = 0; q <= m; q++) for (let k = 0; k < 2; k++) {   // leaves: little diamonds along both edges, thick near the top, none near the very tip
        const t = q / m; if (t > 0.92 || r() > 0.95 - t * 0.55) continue;
        const side = k ? 1 : -1, sz = (0.2 + r() * 0.2) * (1 - t * 0.5), c = LEAF[Math.floor(r() * LEAF.length)].clone().multiplyScalar(tone), ang = (r() - 0.5) * 1.2, ca = Math.cos(ang), sa = Math.sin(ang), edge = w0 * (1 - t * 0.85) * 0.5;
        const mid = pts[q].clone().addScaledVector(T, side * (edge * 0.7 + sz * 0.3)).addScaledVector(nors[q], 0.03 + r() * 0.04);
        const au = new THREE.Vector3(0, ca, 0).addScaledVector(T, sa * side).multiplyScalar(sz * 1.15), av = T.clone().multiplyScalar(sz * 0.62 * side).addScaledVector(UP, -sa * sz * 0.3);
        const A = mid.clone().add(au), Bq = mid.clone().add(av), Cq = mid.clone().sub(au), Dq = mid.clone().sub(av), hi = c.clone().multiplyScalar(1.12), lo = c.clone().multiplyScalar(0.8);
        for (const [c2, cc] of [[A, hi], [Bq, c], [Cq, lo], [A, hi], [Cq, lo], [Dq, c]]) add(geo, c2, nors[q], cc, t);
      }
    }
    stats.strands += made; return made > 0;
  }
  function ledgeBush(j, p) {
    const { r } = j, s = 2.6 + r() * 2.4, yaw = r() * 6.2832, cs = Math.cos(yaw), sn = Math.sin(yaw), geo = j.geo, c = new THREE.Vector3(p.p.x - p.w.x * (0.5 + r() * 0.4), p.p.y - 0.12, p.p.z - p.w.z * (0.5 + r() * 0.4)), tint = 0.9 + r() * 0.25;
    if (nearHold(j.G, c.x, c.y, c.z, 1.3 + s * 1.4)) return false;
    for (let i = 0; i < bush.pos.length; i += 3) {
      const x = bush.pos[i] * s, y = bush.pos[i + 1] * s, z = bush.pos[i + 2] * s, nx = bush.nor[i], nz = bush.nor[i + 2];
      geo.pos.push(c.x + x * cs + z * sn, c.y + y, c.z - x * sn + z * cs); geo.nor.push(nx * cs + nz * sn, bush.nor[i + 1], -nx * sn + nz * cs); geo.col.push(bush.col[i] * tint, bush.col[i + 1], bush.col[i + 2] * (2 - tint)); geo.sw.push(0);
    }
    return true;
  }
  function finish(j) {
    j.built = true; if (!j.geo.pos.length) return;
    const g = j.out.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(j.geo.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(j.geo.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(j.geo.col, 3)); g.setAttribute('aSw', new THREE.Float32BufferAttribute(j.geo.sw, 1)); g.computeBoundingSphere();
    stats.tris += j.geo.pos.length / 9;
  }
  let tick = 0;
  function update() {
    if (!(tick++ % 30)) scan();
    for (const j of jobs) {
      if (j.built) continue;
      for (let n = 0; n < K.perFrame && j.i < j.rim.length; n++, j.i++) {
        const p = j.rim[j.i];
        if (j.vines.length < K.maxVines && !j.vines.some(q => Math.hypot(q.p.x - p.p.x, q.p.z - p.p.z, (q.p.y - p.p.y) * 0.5) < K.gap) && ok(j, p, K.hang[1]) && p.p.y - groundHeight(p.p.x, p.p.z) > K.minHigh + 2 && j.r() < 0.7 && vine(j, p)) { j.vines.push(p); stats.vines++; continue; }
        if (j.bushes.length < K.maxBush && !j.bushes.some(q => Math.hypot(q.p.x - p.p.x, q.p.z - p.p.z, q.p.y - p.p.y) < K.bushGap) && ok(j, p, 0.5) && j.r() < 0.5 && ledgeBush(j, p)) { j.bushes.push(p); stats.bushes++; continue; }
        stats.skipped++;
      }
      if (j.i >= j.rim.length) finish(j);
      return;   // one cliff a frame
    }
  }
  return { update, stats, meshes, jobs, rim: rimPoints, scan, get done() { return jobs.length > 0 && jobs.every(j => j.built); } };
}
