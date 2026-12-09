// G-I2: the whole island as ONE far mesh (terrain, Monolith, forests, islets), built once from island.json and shown behind every island scene.
// Geometry is in island coordinates (docs/world/ISLAND.md: m, Y up, +X east, +Z south, sea y = 0); a scene moves the mesh by minus its zone centre.
// The part of the island that the current scene builds for real is cut out in the shader with one box (setHide), so the mesh is never rebuilt.
import * as THREE from 'three';
import { ramp } from '../render/toon.js';
import { vnoise, smoothstep, lerp, rng } from './noise.js';
import { inPolygon, islandModel } from './island.js';

export const ISLAND_FOG = { near: 250, far: 1400 };   // the G-I2 debug view's fog; the game's air haze is C.light (A1)
const CELL = 20, MARGIN = 40, TREE_SPACING = 15, PAD = 25, HIDE_MARGIN = 10, HIDE_UP = 25;
// A1: sand and grass are the zone ground's own colours (islandMain.js zoneGround, grass with its average dirt), so the seam at the cut shows no colour jump;
// the rest moved with them: forest a darker grass, limestone golden-cream, the Monolith a little warmer granite, trees the near trees' greens
const COL = { sand: '#d9c79b', grass: '#829a5f', forest: '#6a8a4c', rock: '#dccfb0', rockShade: '#a6a08e', granite: '#bba596', graniteShade: '#908077', graniteTop: '#d0c4b8', tree: '#3f7a45', tree2: '#4f8a48', islet: '#dccfb0' };
const C3 = Object.fromEntries(Object.entries(COL).map(([k, v]) => [k, new THREE.Color(v)]));

// distance from p to a polyline, and how far along it (0..1) the nearest point is
function polyDist([x, z], pts) {
  let best = Infinity, along = 0, run = 0; const lens = [];
  for (let i = 1; i < pts.length; i++) lens.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = lens.reduce((a, b) => a + b, 0);
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)) : 0, d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; along = (run + t * lens[i - 1]) / total; }
    run += lens[i - 1];
  }
  return { d: best, t: along };
}
// signed distance to the coast: + inside the island, - out at sea
const coastDist = (p, outline) => polyDist(p, [...outline, outline[0]]).d * (inPolygon(p, outline) ? 1 : -1);
const rectDist = ([x, z], r) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3]));

// ground height of the island (no Monolith, no trees): coast up to the plateau, noise, ridges, the north cliff band, flattened to each land zone's groundY
export function islandHeight(D, x, z) {
  const plateau = D.landforms.find(f => f.kind === 'plateau') || { coastY: 0, centerY: 30, noise: 4 };
  const d = coastDist([x, z], D.outline);
  if (d < 0) return Math.max(-8, d * 0.6);
  let h = lerp(plateau.coastY + 0.6, plateau.centerY, smoothstep(0, 140, d)) + (vnoise(x / 60, z / 60) - 0.5) * 2 * plateau.noise * smoothstep(0, 40, d);
  for (const f of D.landforms) {
    if (f.kind === 'ridge') { const q = polyDist([x, z], f.points); h += lerp(f.height[0], f.height[1], q.t) * (1 - smoothstep(f.width * 0.15, f.width / 2, q.d)); }
    if (f.kind === 'cliffband' && polyDist([x, z], f.points).d < 30) h = Math.max(h, f.height * smoothstep(0, 6, d));
  }
  for (const zn of D.zones) {
    if (zn.id === 'summit' || (zn.water && zn.groundY <= 0)) continue;
    const r = [zn.center[0] - zn.size[0] / 2, zn.center[1] - zn.size[1] / 2, zn.center[0] + zn.size[0] / 2, zn.center[1] + zn.size[1] / 2];
    h = lerp(h, zn.groundY, 1 - smoothstep(0, PAD, rectDist([x, z], r)));
  }
  return h;
}

// what a scene builds for real and the backdrop leaves out, as boxes [min, max] of [x, y, z] in island coords:
//   ground: cuts the terrain, trees and islets (a full-height column, so tall ground at a zone's edge is never sliced into strips)
//   mono:   cuts only the Monolith (a land zone up to groundY + 25, so a zone at its foot builds the bottom of the wall; a pitch its band; the summit its top)
export function hideBoxFor(model, id) {
  const z = model.zone(id); if (!z) return null;
  if (z.pitch) {
    const pf = model.data.pitchFace, p = z.pitch;
    return { ground: null, mono: [[pf.center[0] - pf.width / 2 - 5, p.base - 5, pf.center[1] - 15], [pf.center[0] + pf.width / 2 + 5, p.base + p.length + 5, pf.center[1] + 10]] };
  }
  const [x0, z0, x1, z1] = z.rect, m = HIDE_MARGIN;
  if (id === 'summit') return { ground: null, mono: [[x0 - m, z.groundY - HIDE_UP, z0 - m], [x1 + m, 1e4, z1 + m]] };
  return { ground: [[x0 - m, -1e4, z0 - m], [x1 + m, 1e4, z1 + m]], mono: [[x0 - m, -1e4, z0 - m], [x1 + m, z.groundY + HIDE_UP, z1 + m]] };
}
// A3: the backdrop terrain's own height at a point (its 20 m grid, the same two triangles per cell as buildBackdropGeometry draws), or null where it has no cell (open sea).
// The zone ground tucks under it at the cut, so no sea or sky shows between the two. BACKDROP_COL: its colours, so the zone ground's edge fades into them.
export const BACKDROP_COL = COL;
const grids = new WeakMap();
export function backdropHeight(D, x, z) {
  let G = grids.get(D);
  if (!G) {
    const xs = D.outline.map(p => p[0]), zs = D.outline.map(p => p[1]), X0 = Math.min(...xs) - MARGIN, Z0 = Math.min(...zs) - MARGIN;
    G = { X0, Z0, NX: Math.ceil((Math.max(...xs) + MARGIN - X0) / CELL), NZ: Math.ceil((Math.max(...zs) + MARGIN - Z0) / CELL), cache: new Map() }; grids.set(D, G);
  }
  const fx = (x - G.X0) / CELL, fz = (z - G.Z0) / CELL, i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i >= G.NX || j >= G.NZ) return null;
  const hv = (a, b) => { const k = b * (G.NX + 1) + a; let h = G.cache.get(k); if (h === undefined) { h = islandHeight(D, G.X0 + a * CELL, G.Z0 + b * CELL); G.cache.set(k, h); } return h; };
  const ha = hv(i, j), hb = hv(i + 1, j), hc = hv(i + 1, j + 1), hd = hv(i, j + 1);
  if (Math.max(ha, hb, hc, hd) < -2.5) return null;
  const u = fx - i, w = fz - j;
  return u + w <= 1 ? ha + u * (hb - ha) + w * (hd - ha) : hc + (1 - u) * (hd - hc) + (1 - w) * (hb - hc);
}
export const inBox = (q, b) => !!b && q[0] > b[0][0] && q[0] < b[1][0] && q[1] > b[0][1] && q[1] < b[1][1] && q[2] > b[0][2] && q[2] < b[1][2];
// is an island point cut out of the backdrop for this scene (part: 'mono' for the Monolith, anything else for the rest)
export const hiddenAt = (h, q, part) => !!h && inBox(q, part === 'mono' ? h.mono : h.ground);

export function buildBackdropGeometry(D) {
  const pos = [], col = [], mon = [], stats = { terrain: 0, monolith: 0, trees: 0, treeCount: 0, islets: 0 };
  const tri = (part, a, b, c, color) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { col.push(color.r, color.g, color.b); mon.push(part === 'monolith' ? 1 : 0); } stats[part]++; };
  const nY = (a, b, c) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; return n[1] / (Math.hypot(...n) || 1); };
  const forests = D.landforms.filter(f => f.kind === 'forest').map(f => f.polygon), mono = D.landforms.find(f => f.kind === 'monolith');

  // terrain: a grid over the outline's box, cells fully under the sea left out, one flat colour per triangle
  const xs = D.outline.map(p => p[0]), zs = D.outline.map(p => p[1]);
  const X0 = Math.min(...xs) - MARGIN, Z0 = Math.min(...zs) - MARGIN, NX = Math.ceil((Math.max(...xs) + MARGIN - X0) / CELL), NZ = Math.ceil((Math.max(...zs) + MARGIN - Z0) / CELL);
  const H = []; for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) H.push(islandHeight(D, X0 + i * CELL, Z0 + j * CELL));
  const v = (i, j) => [X0 + i * CELL, H[j * (NX + 1) + i], Z0 + j * CELL];
  const ground = (a, b, c) => {
    const ny = nY(a, c, b), mid = [(a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3], y = (a[1] + b[1] + c[1]) / 3;
    if (ny < 0.45) return C3.rockShade; if (ny < 0.72) return C3.rock;
    if (y < 2.4 && coastDist(mid, D.outline) < 30) return C3.sand;
    return forests.some(P => inPolygon(mid, P)) ? C3.forest : C3.grass;
  };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
    if (Math.max(a[1], b[1], c[1], d[1]) < -2.5) continue;
    tri('terrain', a, d, b, ground(a, b, d)); tri('terrain', b, d, c, ground(b, c, d));
  }

  // the Monolith: an elliptic column from below the ground to topY, a little narrower at the top, noisy radius, granite streaks, a low dome on top
  if (mono) {
    const N = 32, LV = 10, y0 = mono.baseY - 10, ring = [];
    for (let l = 0; l <= LV; l++) {
      const t = l / LV, y = lerp(y0, mono.topY, t), row = [];
      for (let k = 0; k < N; k++) {
        const a = k / N * Math.PI * 2, s = (1 - 0.1 * t) * (1 + (vnoise(Math.cos(a) * 2 + 3, t * 4) - 0.5) * 0.12);
        row.push([mono.center[0] + Math.cos(a) * mono.rx * s, y, mono.center[1] + Math.sin(a) * mono.rz * s]);
      }
      ring.push(row);
    }
    for (let l = 0; l < LV; l++) for (let k = 0; k < N; k++) {
      const a = ring[l][k], b = ring[l][(k + 1) % N], c = ring[l + 1][(k + 1) % N], d = ring[l + 1][k];
      const streak = vnoise(k * 0.9 + 1, l * 0.35), cc = streak > 0.62 ? C3.graniteShade : C3.granite;
      tri('monolith', a, c, b, cc); tri('monolith', a, d, c, cc);
    }
    const top = [mono.center[0], mono.topY + 4, mono.center[1]];
    for (let k = 0; k < N; k++) tri('monolith', ring[LV][k], top, ring[LV][(k + 1) % N], C3.graniteTop);
  }

  // forests: 5-sided cones on a jittered grid inside each forest polygon, on land, off the Monolith
  const r = rng(7331);
  for (const P of forests) {
    const px = P.map(p => p[0]), pz = P.map(p => p[1]);
    for (let x = Math.min(...px); x <= Math.max(...px); x += TREE_SPACING) for (let z = Math.min(...pz); z <= Math.max(...pz); z += TREE_SPACING) {
      const tx = x + (r() - 0.5) * TREE_SPACING * 0.8, tz = z + (r() - 0.5) * TREE_SPACING * 0.8, h0 = islandHeight(D, tx, tz);
      if (!inPolygon([tx, tz], P) || h0 < 2) continue;
      if (mono && ((tx - mono.center[0]) / (mono.rx + 6)) ** 2 + ((tz - mono.center[1]) / (mono.rz + 6)) ** 2 < 1) continue;
      const TH = 9 + r() * 7, R = 3 + r() * 2, apex = [tx, h0 + TH, tz], cc = r() < 0.5 ? C3.tree : C3.tree2, rot = r() * 6.283;
      for (let k = 0; k < 5; k++) {
        const a0 = rot + k / 5 * 6.283, a1 = rot + (k + 1) / 5 * 6.283;
        tri('trees', [tx + Math.cos(a0) * R, h0 - 0.5, tz + Math.sin(a0) * R], apex, [tx + Math.cos(a1) * R, h0 - 0.5, tz + Math.sin(a1) * R], cc);
      }
      stats.treeCount++;
    }
  }

  // islets: short 7-sided limestone stacks in the sea with a green top
  for (const f of D.landforms) if (f.kind === 'islets') for (const it of f.items) {
    const N = 7, rows = [[-6, 1], [it.h * 0.6, 0.85], [it.h, 0.5]].map(([y, s]) => Array.from({ length: N }, (_, k) => { const a = k / N * 6.283 + it.pos[0]; return [it.pos[0] + Math.cos(a) * it.r * s, y, it.pos[1] + Math.sin(a) * it.r * s]; }));
    for (let l = 0; l < 2; l++) for (let k = 0; k < N; k++) { const a = rows[l][k], b = rows[l][(k + 1) % N], c = rows[l + 1][(k + 1) % N], d = rows[l + 1][k]; tri('islets', a, c, b, C3.islet); tri('islets', a, d, c, C3.islet); }
    const top = [it.pos[0], it.h + 2, it.pos[1]]; for (let k = 0; k < N; k++) tri('islets', rows[2][k], top, rows[2][(k + 1) % N], C3.tree2);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('mono', new THREE.Float32BufferAttribute(mon, 1));
  g.computeVertexNormals(); g.computeBoundingSphere();   // not indexed: one normal per triangle = flat low-poly shading
  stats.tris = pos.length / 9;
  return { geometry: g, stats };
}

// the mesh: flat soft-ramp toon shading, vertex colours, the scene fog, and the scene's hide boxes (setHide) cut out in the fragment shader
export function makeBackdrop(D) {
  const model = islandModel(D), { geometry, stats } = buildBackdropGeometry(D);
  const U = { gMin: { value: new THREE.Vector3() }, gMax: { value: new THREE.Vector3() }, mMin: { value: new THREE.Vector3() }, mMax: { value: new THREE.Vector3() } };
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp() });   // A1: the same soft ramp, lights and haze as the zone ground
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute float mono; varying vec3 vIsl; varying float vMono;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vIsl = transformed; vMono = mono;');
    sh.fragmentShader = 'uniform vec3 gMin, gMax, mMin, mMax; varying vec3 vIsl; varying float vMono;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
 bool mo = vMono > 0.5; vec3 lo = mo ? mMin : gMin, hi = mo ? mMax : gMax;
 if (all(greaterThan(vIsl, lo)) && all(lessThan(vIsl, hi))) discard;`);
  };
  mat.customProgramCacheKey = () => 'island-backdrop';
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = 'islandBackdrop'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false;
  mesh.userData.stats = stats;
  const put = (lo, hi, b) => { if (b) { lo.value.set(...b[0]); hi.value.set(...b[1]); } else { lo.value.set(0, 0, 0); hi.value.set(0, 0, 0); } };   // an empty box hides nothing
  mesh.setHide = h => { put(U.gMin, U.gMax, h?.ground); put(U.mMin, U.mMax, h?.mono); };
  // place the island for a scene: the zone centre goes to the scene origin, sea level to seaY, and that scene's own part is cut out
  mesh.showFor = (id, seaY = 0) => { const z = model.zone(id); mesh.position.set(-z.center[0], seaY, -z.center[1]); mesh.setHide(hideBoxFor(model, id)); };
  // the game (islandMain.js) keeps island coords in the scene: only sea level moves, and the scene's own part is cut out
  mesh.cutFor = (id, seaY = 0) => { mesh.position.set(0, seaY, 0); mesh.setHide(hideBoxFor(model, id)); };
  return mesh;
}
