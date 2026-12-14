// Three climbing boulders. Front face = +Z in local space; faceFront(b) gives world pos/normal.
// The front face carries limestone character: facet terraces, tufa ridges, pockets and a feature under every route hold (problems.js).
import * as THREE from 'three';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { vnoise, smoothstep, rng } from './noise.js';
import { PROBLEMS } from '../climb/problems.js';
import { reach, SINK } from './footing.js';

function profile(b, y) { // forward shear of the face at height y (m): slab leans back, overhangs lean out
  const a = Math.tan(b.angle * Math.PI / 180), k = b.kind;
  if (k === 'slab') return a * y;                                     // slab: top moves back
  if (k === 'overhang' || k === 'vertical' || k === 'tufaWall') return a * Math.max(0, y - 0.9) * 1.1;   // vertical, then up to 15 deg over
  const bulge = k === 'caveLip' ? 0.35 : k === 'prow' ? 0.15 : 0.25;
  return a * Math.max(0, y - 0.8) * 1.15 + bulge * Math.sin(Math.min(1, y / b.h) * Math.PI);   // roof bulge
}
const gauss = (dx, dy, sx, sy) => Math.exp(-(dx * dx) / (sx * sx) - (dy * dy) / (sy * sy));
// list of relief features in face coords (x from centre, y from base): {k:'bump'|'ridge', x, y, sx, sy, a}
export function faceFeatures(b, seed) {
  const F = [], holds = (b.holds || PROBLEMS[b.id].holds), R = rng(Math.floor(seed * 100) + 7);
  for (const h of holds) {
    if (h.type === 'jug') F.push({ x: h.u, y: h.y, sx: h.rest ? 0.34 : 0.22, sy: 0.2, a: 0.07 });
    else if (h.type === 'tufa') F.push({ x: h.u, y: h.y, sx: 0.1, sy: 0.55, a: 0.1, wob: 1 });
    else if (h.type === 'pocket') F.push({ x: h.u, y: h.y, sx: 0.15, sy: 0.12, a: -0.12 });
    else if (h.type === 'pinch') F.push({ x: h.u, y: h.y, sx: 0.07, sy: 0.22, a: 0.08 });
    else if (h.type === 'sloper') F.push({ x: h.u, y: h.y, sx: 0.24, sy: 0.2, a: 0.06 });
    else if (h.type === 'crimp') F.push({ x: h.u, y: h.y, sx: 0.3, sy: 0.05, a: 0.06 });
  }
  const far = (x, y, m) => holds.every(h => Math.hypot(h.u - x, (h.y - y) * 0.8) > m);
  const hw = b.w / 2 * 0.78, tall = b.tall ? b.h / 13 : 1, nR = b.lead ? Math.round(9 * tall) : b.kind === 'overhang' || b.kind === 'tufaWall' ? 5 : 3, nP = b.lead ? Math.round(18 * tall) : b.kind === 'roof' || b.kind === 'caveLip' ? 9 : 6;
  for (let t = 0, n = 0; n < nR && t < 60 * tall; t++) { const x = (R() * 2 - 1) * hw, y = 0.8 + R() * (b.h - 1.8); if (far(x, y, 0.45)) { F.push({ x, y, sx: 0.09 + R() * 0.06, sy: 0.35 + R() * 0.35, a: 0.07 + R() * 0.05, wob: 1 }); n++; } }
  for (let t = 0, n = 0; n < nP && t < 80 * tall; t++) { const x = (R() * 2 - 1) * hw, y = 0.6 + R() * (b.h - 1.2); if (far(x, y, 0.5)) { F.push({ x, y, sx: 0.09 + R() * 0.06, sy: 0.07 + R() * 0.05, a: -(0.05 + R() * 0.05) }); n++; } }
  return F;
}
export function field(b, F, seed, x, y) { // outward relief (m) at face coords
  let f = 0; const t = vnoise(x * 0.6 + seed, y * 0.55 + seed * 0.3) * 3.0, fl = Math.floor(t);
  f += (fl + smoothstep(0.62, 1.0, t - fl)) * (b.kind === 'slab' ? 0.04 : 0.012);   // facet terraces
  for (const q of F) {
    let dx = x - q.x; if (q.wob) dx -= 0.07 * Math.sin((y - q.y) * 2.6 + q.x * 7);
    const dy = y - q.y; let g = gauss(dx, dy, q.sx, q.sy);
    if (q.wob) g *= 1 - 0.25 * (vnoise(y * 3 + q.x * 5, 3) - 0.5);          // knobbly tufa
    f += q.a * g;
  }
  return f;
}
// G8: everything except the climbing face (|x| <= 0.84 half width, front half of the depth) is weathered after the old shaping:
// bulge/lean/taper, undercut + skirt, uneven top, vertical runnels, tufa ribs. W = 1 - M, with M = 1 inside the hold area, so holds do not move.
const IN3 = (a, b, x) => smoothstep(a, b, x);
function weather(b, seed, hx, hz, p, Wt, q, QZ, RB) {
  const R = rng(Math.floor(seed * 100) + 31), H = b.h, ribKind = b.kind === 'overhang' || b.kind === 'roof' || b.kind === 'caveLip';
  const lean = [(R() - 0.5) * 0.7, (R() - 0.5) * 0.7], ribs = [], notch = [[H * (0.3 + R() * 0.4), 0.3 + R() * 0.25], [H * (0.3 + R() * 0.4), 0.3 + R() * 0.25]], bulgeF = [R() * 6, R() * 6];   // per side lean (m at the top), tufa ribs {side, z0, y0, y1}
  if (ribKind) { ribs.push({ side: R() < 0.5 ? -1 : 1, z0: (0.25 + R() * 0.3) * hz, y0: H * (0.38 + R() * 0.14), y1: H * 0.9 }); ribs.push({ side: -ribs[0].side, z0: (0.1 + R() * 0.4) * hz, y0: H * (0.45 + R() * 0.15), y1: H * 0.86 }); }
  for (let i = 0; i < p.count; i++) {
    const W = Wt[i]; if (W < 0.001) continue;
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const hf = Math.min(1, y / H), rx = x / hx, rz = z / hz, rl = Math.hypot(rx, rz) || 1, fr = IN3(0.3, 0.7, QZ[i]);
    const nx = rx / rl * (1 - fr) + Math.sign(x) * fr, nz = rz / rl * (1 - fr), sd = x > 0 ? 1 : 0;   // on the front face only the outline moves sideways: nothing grows towards the climber
    const s = Math.atan2(rz, rx) * (hx + hz) / 2;                        // arc coordinate (m) round the plan
    let o = 0.16 * Math.sin(Math.PI * hf) - 0.22 * IN3(0.78, 1, hf);     // bulge in the middle, shoulders pulled in
    o += (vnoise(s * 0.7 + seed * 2, y * 0.55 + seed) - 0.5) * 0.85 + (vnoise(s * 1.6 + seed, y * 1.3) - 0.5) * 0.3;   // big lumps
    o += lean[x > 0 ? 1 : 0] * (hf - 0.5) * (x > 0 ? 1 : -1);            // one side leans out, the other in
    o -= 0.14 * Math.exp(-(((y - 0.5) / 0.28) ** 2)) - 0.12 * IN3(0.32, 0.05, y);   // undercut above a flared skirt
    o += 0.28 * Math.sin(y * 1.5 + bulgeF[sd]) - notch[sd][1] * Math.exp(-(((y - notch[sd][0]) / 0.4) ** 2)) - 0.45 * IN3(0.9, 0.0, y) * fr;   // irregular outline: bulges, one notch, bottom corner rounded into the skirt
    const gr = IN3(0.6, 0.82, vnoise(s * 2.3 + seed * 3.1, y * 0.1 + 7)) * IN3(0.35, 0.9, y) * (1 - IN3(H - 0.35, H - 0.05, y));
    o -= 0.07 * gr;                                                      // vertical water runnels
    let rib = 0, rbA = 0;
    for (const r of ribs) { const gz = Math.exp(-(((z - r.z0) / 0.3) ** 2)), side = Math.sign(x) === r.side ? IN3(0.7, 0.95, Math.abs(rx)) : 0;
      const rr = side * (0.3 * gz * IN3(r.y0 - 0.15, r.y0 + 0.3, y) * IN3(r.y1, r.y1 - 0.35, y) + 0.2 * gz * Math.exp(-(((y - r.y0) / 0.28) ** 2))); rib += rr; rbA = Math.max(rbA, rr / 0.3); }
    x += nx * o * W; z += nz * o * W; x += Math.sign(x) * rib * W;
    // uneven top: the lid falls away behind the lip, with a few knobs
    const drop = IN3(0.62, 1, hf) * W * (0.05 + 0.8 * vnoise(x * 0.45 + seed * 1.3, z * 0.5) + 0.35 * (0.5 - 0.5 * Math.max(-1, Math.min(1, rz))) + 0.5 * IN3(0.84, 1.05, Math.abs(rx)) * (0.4 + vnoise(seed + (x > 0 ? 5 : 0), 2)) + (0.35 + 0.35 * vnoise(seed * 3 + sd * 7, 1)) * IN3(0.0, 1, fr) * 1.4 + (sd ? 0.3 : 0) * IN3(1.4, 2.2, Math.abs(x)) - 0.1);
    y = Math.max(0.05, y - drop);
    p.setXYZ(i, x, y, z); q[i] = gr; RB[i] = Math.min(1, rbA);
  }
}
export function boulderGeo(b, seed) {
  const lite = !!b.sector; // generated boulders: fewer segments (sector triangle budget); hub mesh unchanged
  const g = b.seg ? new THREE.BoxGeometry(b.w, b.h, b.d, ...b.seg) : lite ? new THREE.BoxGeometry(b.w, b.h, b.d, 21, 25, 5) : new THREE.BoxGeometry(b.w, b.h, b.d, 26, 30, 8);
  if (lite || b.lead) { const bot = g.groups[3], ix = Array.from(g.index.array); ix.splice(bot.start, bot.count); g.setIndex(ix); g.clearGroups(); } // the bottom is buried
  const p = g.attributes.position, hx = b.w / 2, hy = b.h / 2, hz = b.d / 2, F = faceFeatures(b, seed);
  const col = new Float32Array(p.count * 3), tmp = new THREE.Color(), fld = new Float32Array(p.count), Wt = new Float32Array(p.count), QZ = new Float32Array(p.count), RB = new Float32Array(p.count), Mf = new Float32Array(p.count), Mn = new Float32Array(p.count), gro = new Float32Array(p.count);
  const cl = new THREE.Color(C.pal.lime), cs = new THREE.Color(C.pal.limeShade), cst = new THREE.Color(C.pal.stain), cg = new THREE.Color(C.pal.leafDark);
  const hs = b.holds || PROBLEMS[b.id].holds, MG = 0.35, ub = [Math.min(...hs.map(h => h.u)) - MG, Math.max(...hs.map(h => h.u)) + MG], yb = [Math.min(...hs.map(h => h.y)) - MG, Math.max(...hs.map(h => h.y)) + MG];   // hold area + 0.35 m stays as it was
  for (let i = 0; i < p.count; i++) {
    let qx = p.getX(i) / hx, qy = p.getY(i) / hy, qz = p.getZ(i) / hz;
    const inf = Math.max(Math.abs(qx), Math.abs(qy), Math.abs(qz)), l2 = Math.hypot(qx, qy, qz) || 1;
    let k = 1 + (inf / l2 - 1) * 0.5;                 // round the box towards an ellipsoid
    // generated problems finish within 0.2-0.45 m of the top: keep the face standing up to there instead of curling away under the top hold
    if (lite || b.lead) k += (1 - k) * 0.85 * smoothstep(0, 0.7, qz) * smoothstep(0, 0.6, qy) * (1 - smoothstep(0.75, 1, Math.abs(qx)));
    // M = 1 on the climbing face (front 90% of the depth, inside 0.84 of the half width): that part is shaped exactly as before
    const bx = qx * k * hx, by = qy * k * hy + hy, dd = Math.hypot(Math.max(0, ub[0] - bx, bx - ub[1]), Math.max(0, yb[0] - by, by - yb[1]));
    const Mz = smoothstep(-0.85, -0.55, qz), M = (1 - (1 - Mz) * (1 - smoothstep(yb[1] - 1.0, yb[1] - 0.4, by))) * (1 - smoothstep(0.02, 0.7, dd)), W = 1 - M;   // on roofs the top of the back sits in front of the top holds: keep it QZ[i] = qz;   // lid: only its front part is kept
    Wt[i] = W; Mf[i] = M; Mn[i] = Math.max(M, Mz * (1 - smoothstep(0.25, 1.3, dd)));   // Mn: wider mask for the calm normals only (G10: the old narrow ramp left a crease line where it ended)
    k += (1 + (inf / l2 - 1) * 0.12 - k) * W;         // everywhere else rounder: no straight box edges
    qx *= k; qy *= k; qz *= k;
    let x = qx * hx, y = (qy * hy) + hy, z = qz * hz;  // y from 0
    const side = qz > 0.5 ? 0.18 : 1;                 // keep the climbing face calm, carved by the field instead
    const n = (vnoise(x * 0.9 + seed, y * 0.9 + z) - 0.5) * 0.28 * side;
    x += n * 0.6 + (vnoise(y * 1.7 + seed, z) - 0.5) * 0.1 * side; z += n; y = Math.max(0, y + n * 0.3);
    const fw = smoothstep(0.55, 0.85, qz) * (1 - smoothstep(0.8, 0.97, Math.abs(qx))) * smoothstep(0.1, 0.5, y) * (1 - smoothstep(b.h - 0.5, b.h - 0.1, y));
    if (fw > 0) { const f = field(b, F, seed, x, y) * fw; z += f; fld[i] = f; }
    z += profile(b, y);
    p.setXYZ(i, x, y, z);
  }
  weather(b, seed, hx, hz, p, Wt, gro, QZ, RB);
  g.computeVertexNormals();
  const nrm = g.attributes.normal, nv = new THREE.Vector3(), np = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {   // climbing face: calm the normals towards the plain profile surface (no noisy toon bands); relief stays in the geometry
    const M = Mn[i]; nv.set(nrm.getX(i), nrm.getY(i), nrm.getZ(i)); const fc = M * smoothstep(0.35, 0.6, nv.z); if (fc <= 0) continue;
    const y = p.getY(i), e = 0.05, dz = (profile(b, y + e) - profile(b, Math.max(0, y - e))) / (y - e < 0 ? e : 2 * e);
    const bx = (vnoise(p.getX(i) * 0.5 + seed, y * 0.45) - 0.5) * 0.5, by = (vnoise(p.getX(i) * 0.45, y * 0.5 + seed + 4) - 0.5) * 0.5;   // broad lumps only: bands split into big calm patches
    np.set(bx, -dz + by, 1).normalize(); nv.lerp(np, 0.8 * fc).normalize(); nrm.setXYZ(i, nv.x, nv.y, nv.z);
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), ny = nrm.getY(i), W = Wt[i], s = Math.atan2(p.getZ(i) / hz, x / hx) * (hx + hz) / 2;
    const streak = vnoise(x * 1.6 + seed, p.getZ(i) * 0.3) * 0.8 + vnoise(x * 4 + seed, 1.7) * 0.3;
    tmp.copy(cl).lerp(cs, smoothstep(-0.35, -0.8, ny) * 0.5 * (0.25 + 0.75 * W));
    tmp.lerp(cst, smoothstep(0.6, 0.95, streak) * 0.4 * (0.5 + 0.5 * smoothstep(b.h, 0, y)) * W);
    // drip streaks from the top lip: grey halo, stain core, each its own length
    const sn = vnoise(s * 5 + seed * 1.9, y * 0.16 + 4.2), L = b.h * (0.35 + 0.55 * vnoise(s * 1.3 + seed, 9.1)), along = smoothstep(b.h - L - 0.35, b.h - L + 0.1, y) * W;
    const sideOnly = smoothstep(0.7, 0.4, ny); tmp.lerp(cs, smoothstep(0.55, 0.66, sn) * along * 0.9 * sideOnly).lerp(cst, smoothstep(0.68, 0.78, sn) * along * sideOnly * 0.4);   // G10: stain core only tints (a full-strength core snapped to a flat brown band)
    tmp.lerp(cst, smoothstep(0.7, 0, y) * 0.28);
    { const v = -ny + (vnoise(x * 0.38 + seed * 0.7, y * 0.33 + 2) - 0.5) * 0.8; tmp.lerp(cs, smoothstep(0.8, 0.88, v) * Mf[i]); }   // climbing face: a few big soft shade patches from the calm normal, no streaks
    tmp.lerp(cs, gro[i] * 0.6 * W); tmp.lerp(cs, smoothstep(0.1, 0.4, RB[i]) * 0.95).lerp(cst, smoothstep(0.6, 0.95, RB[i]) * 0.25);   // G10: ribs read as grey rock (the stain tint is too weak to snap to the brown palette entry)                                            // runnels read a touch greyer
    tmp.lerp(cst, smoothstep(-0.05, -0.1, fld[i]) * 0.85);                     // pocket interiors read dark
    if (ny > 0.7 && y > b.h * 0.55) tmp.lerp(cg, 0.7);   // moss/foliage cap on top
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
export function makeBoulders(groundHeight, defs = C.boulders, pal = 'rock') {
  const list = [];
  defs.forEach((b, i) => {
    const m = new THREE.Mesh(boulderGeo(b, b.geoSeed ?? i * 13.7), toon('vc', { pal }));
    const [x, z] = b.pos, out = b.foot ? b.d / 2 + 0.3 : 0;   // B3 `foot`: on a slope the base is the ground in front of the face (the back sits in the hill), not the ground at the centre
    m.position.set(x, groundHeight(x + Math.sin(b.yaw) * out, z + Math.cos(b.yaw) * out) - 0.15, z); m.rotation.y = b.yaw;
    m.updateMatrix(); reach(b.geo ?? m.geometry, m.matrix, groundHeight, b.geo ? SINK : 0.1);   // O1b: where it stands (0.15 under the ground at its centre), its foot reaches down where the ground falls away (was up to 0.8 m in the air); a board (b.geo, drawn in its place) too
    m.castShadow = true; m.receiveShadow = false; m.updateMatrixWorld();   // no receive: the shadow map made saw-tooth streaks on the faces
    const f = new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw)); // world front dir
    const marker = new THREE.Vector3(x + f.x * (b.d / 2 + 2.3), 0, z + f.z * (b.d / 2 + 2.3));
    marker.y = groundHeight(marker.x, marker.z);
    list.push({ ...b, mesh: m, front: f, marker });
  });
  return list;
}
// L1c: a boulder casts its shadow with a quarter of its triangles (every second row and column of the box), always, near or far. Call after its climbing wall is built:
// the coarse triangles go behind the full ones in the index; the draw range picks them for the shadow pass only (rays follow the draw range too).
export function coarseShadow(m) {
  const g = m.geometry, { widthSegments: w, heightSegments: h, depthSegments: d } = g.parameters, full = Array.from(g.index.array), low = [];
  const pick = n => { const k = Math.ceil(n / 2); return Array.from({ length: k + 1 }, (_, i) => (i * 2 <= k ? Math.round(i * n / k) : n - Math.round((k - i) * n / k))); };
  let at = 0;
  [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].forEach(([gx, gy], side) => {
    const xs = pick(gx), ys = pick(gy), v = (i, j) => at + ys[j] * (gx + 1) + xs[i];
    if (side !== 3) for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) low.push(v(i, j), v(i, j + 1), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j));   // side 3: the buried bottom
    at += (gx + 1) * (gy + 1);
  });
  g.setIndex(full.concat(low)); shadowRange(m, full.length, low.length);
}
// the first `full` entries of the geometry are drawn, the `low` ones after them cast the shadow (fixed per object)
export function shadowRange(m, full, low) {
  const g = m.geometry; g.setDrawRange(0, full);
  m.onBeforeShadow = () => g.setDrawRange(full, low); m.onAfterShadow = () => g.setDrawRange(0, full);
}
// collision circles covering the base footprint
export function boulderColliders(list) {
  const out = [];
  for (const b of list) {
    const right = new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw));
    const n = Math.ceil(b.w / 1.6);
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1) - 0.5) * (b.w - 1.6);
      const r = b.d / 2 + 0.2;
      out.push({ x: b.pos[0] + right.x * t, z: b.pos[1] + right.z * t, r, h: b.h });
    }
  }
  return out;
}
