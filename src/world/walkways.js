// O4 (owner 2026-12-11 item 2: one open world, every zone walked to from every zone, no invisible wall, no gate that warps you).
// What the island's own ground leaves cut off, or only joined by slopes no one walks up, gets a walkway here (scripts/o4Checks.mjs finds those):
// - the Azure ledge is a flat strip at the sea's edge under the east cliff (40-47 m), with 15-17 m of water between it and the south-east beach: a boardwalk on posts
//   comes down the beach's steep end and crosses that water to the ledge;
// - the trails up to Canopy Crags and to the Monolith foot climb terrace steps of 1.3-2.0 (53-63 deg): along each trail a wooden ramp rises wherever the ground is steeper
//   than its ramp limit.
// A walkway's deck is the lowest line along it that is never under the ground (nor under its floor: the boardwalk's over the sea) and never climbs faster than its limit; it is
// worked out from the ground when the game starts, and drawn and walked only where it lifts off the ground (the steps, the water).
// walkTop(x, z) is the deck's top there (else -Infinity); islandMain's ground() takes the higher of it and the island, so the hero's height, the walk rule and the
// path-finding checks all stand on the deck. The walk height reaches EDGE m past the walkable core (hw): the walk rule's slope sample (0.8 m) then sees the drop at the core's
// edge, so you walk the whole core and no further. The planks are drawn to hw + 0.5, the rails on posts at hw + 0.45: the hero's body (0.35) stops short of them.
// Drawn as one mesh per walkway (planks, posts, rails), shown only within SHOW m of its raised runs.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { part, propMat } from './campProps.js';
import { C } from '../config.js';

const SEA = C.world.seaLevel, SHOW = 80, DS = 0.5, EDGE = 0.8, PLANK = 0.5, RAIL = 0.45;
export const RAMP = 0.5;   // the steepest the boardwalk climbs (rise per metre, 26.6 deg); the trails' ramps climb up to `ramp` (0.65: a stair's pitch, 33 deg)
// trail: a link trail of island.json (its points); pts: a centre line (x, z); floor: the lowest the deck goes, over the sea level; hw: half the walkable core's width
export const WALKWAYS = [
  { id: 'coast-azure', pts: [[152, 152.5], [165, 151.5], [200, 148.5], [238, 141]], floor: 1.8, hw: 1.7 },   // O6: 1.8 m over the sea: a kayak passes under it (world/paddle.js)
  { id: 'woods-crags', trail: 'woods-crags', ramp: 0.65, hw: 1.7 },
  { id: 'woods-wallbase', trail: 'woods-wallbase', ramp: 0.8, hw: 1.7 },   // 0.8 (38.7 deg): at 0.65 the ramp would back down from the trail's 0.98 pitch over the approach camp
];
const WOOD = ['#a07a55', '#8f6b4a', '#b08660'], DARK = '#6b4f3a';

// O6 (lead's decision 5): the beach pier's deck and its T end (Blender's Pier_Deck, Pier_T: their boxes in public/island/markers.json, top = max y + the sea's
// offset, as the props are drawn) are walked on: flat, to their edges (past them the drop to the sea is the rail, as on the boardwalk). o4Checks compares them with
// markers.json. The kayak's pier berth is at the T's end (world/paddle.js DOCKS).
export const DECKS = [
  { id: 'Pier_Deck', box: [49.9, 186, 54.1, 238], top: 1.77 },
  { id: 'Pier_T', box: [50, 232.9, 64, 237.1], top: 1.77 },
];
let ways = [], bedFn = () => -Infinity;
const posts = [];   // O6: every post drawn { x, z, r } (the kayak steers between those that stand in the water)   // { w, segs: [{a, dx, dz, L, s0}], L, n, p (deck top every DS m), up (drawn and walked there), land, at(s), box }
const GX = -340, GC = 2, GN = 340, near = new Uint8Array(GN * GN);   // the island in 2 m cells: 1 where a walkway may be (walkTop's quick no)
// B3: the cliff camp's plank decks (islandProps deckSlabs, turned rectangles) are floors too: you walk on their tops; from lower than STEP under a top they are solid.
let slabs = [];
export const STEP = 0.6;
const inSlab = (s, x, z) => { const dx = x - s.c[0], dz = z - s.c[1]; return Math.abs(dx * s.u[0] + dz * s.u[1]) <= s.hu && Math.abs(dz * s.u[0] - dx * s.u[1]) <= s.hv; };
export function setSlabs(list) {   // after initWalkways
  slabs = list;
  for (const s of slabs) { const r = Math.hypot(s.hu, s.hv) + GC; for (let x = s.c[0] - r; x <= s.c[0] + r + GC; x += 1) for (let z = s.c[1] - r; z <= s.c[1] + r + GC; z += 1) { const i = Math.floor((x - GX) / GC), j = Math.floor((z - GX) / GC); if (i >= 0 && j >= 0 && i < GN && j < GN) near[j * GN + i] = 1; } }
}
export const deckSlabList = () => slabs;
// B3: does a step to (x, z) from ground at height gy go up the side of a plank floor?
export function walkBlocked(x, z, gy) {
  const ci = Math.floor((x - GX) / GC), cj = Math.floor((z - GX) / GC); if (ci < 0 || cj < 0 || ci >= GN || cj >= GN || !near[cj * GN + ci]) return false;
  for (const s of slabs) if (s.top - gy > STEP && inSlab(s, x, z)) return true;
  return false;
}
// bed(x, z): the island's ground without the walkways; D: island.json
export function initWalkways(bed, D) {
  bedFn = bed;
  for (const d of DECKS) { const [x0, z0, x1, z1] = d.box; for (let x = x0 - GC; x <= x1 + GC; x += 1) for (let z = z0 - GC; z <= z1 + GC; z += 1) { const i = Math.floor((x - GX) / GC), j = Math.floor((z - GX) / GC); if (i >= 0 && j >= 0 && i < GN && j < GN) near[j * GN + i] = 1; } }
  ways = WALKWAYS.map(w => {
    const pts = w.trail ? D.trails.find(t => t.id === w.trail).points : w.pts, segs = []; let L = 0;
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push({ a, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l, L: l, s0: L }); L += l; }
    const n = Math.floor(L / DS) + 1, land = new Float32Array(n), p = new Float32Array(n), up = new Uint8Array(n), floor = w.floor === undefined ? -1e9 : SEA + w.floor;
    const at = s => { const g = segs.find(q => s <= q.s0 + q.L + 1e-6) ?? segs.at(-1), t = s - g.s0; return [g.a[0] + g.dx * t, g.a[1] + g.dz * t]; };
    for (let i = 0; i < n; i++) land[i] = bed(...at(i * DS));
    const m = (w.ramp ?? RAMP) * DS;
    for (let i = 0; i < n; i++) p[i] = Math.max(land[i], floor, i ? p[i - 1] - m : -1e9);   // the upper envelope, slope ramp: two passes
    for (let i = n - 2; i >= 0; i--) p[i] = Math.max(p[i], p[i + 1] - m);
    for (let i = 0; i < n; i++) up[i] = p[i] > land[i] + 0.05 ? 1 : 0;
    for (let i = 0; i < n; i++) if (!up[i] && ((i && up[i - 1] === 1) || up[i + 1] === 1)) up[i] = 2;   // one step past each end, lying on the ground: the deck lands there
    const xs = pts.map(q => q[0]), zs = pts.map(q => q[1]), r = w.hw + EDGE;
    for (let q = 0; q <= L; q += 1) { const [x, z] = at(q), R = Math.ceil((r + GC) / GC); const ci = Math.floor((x - GX) / GC), cj = Math.floor((z - GX) / GC); for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) { const i = ci + di, j = cj + dj; if (i >= 0 && j >= 0 && i < GN && j < GN) near[j * GN + i] = 1; } }
    return { w, segs, L, n, p, up, land, at, box: [Math.min(...xs) - r, Math.min(...zs) - r, Math.max(...xs) + r, Math.max(...zs) + r] };
  });
}
// the deck's top at (x, z), or -Infinity off every walkway
export function walkTop(x, z) {
  const ci = Math.floor((x - GX) / GC), cj = Math.floor((z - GX) / GC); if (ci < 0 || cj < 0 || ci >= GN || cj >= GN || !near[cj * GN + ci]) return -Infinity;
  let y = -Infinity;
  for (const d of DECKS) if (x >= d.box[0] && x <= d.box[2] && z >= d.box[1] && z <= d.box[3]) y = Math.max(y, d.top + SEA);
  for (const s of slabs) if (s.top > y && inSlab(s, x, z)) y = s.top;
  for (const W of ways) {
    const b = W.box; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
    let bd = W.w.hw + EDGE, bs = -1;   // the nearest point of the centre line (a capsule round each segment: no gap on the outer side of a bend, no step at it)
    for (const s of W.segs) { const t = Math.max(0, Math.min(s.L, (x - s.a[0]) * s.dx + (z - s.a[1]) * s.dz)), d = Math.hypot(x - s.a[0] - s.dx * t, z - s.a[1] - s.dz * t); if (d <= bd) { bd = d; bs = s.s0 + t; } }
    if (bs < 0) continue;
    const u = Math.max(0, Math.min(W.n - 1, bs / DS)), i = Math.min(W.n - 2, Math.floor(u)), f = u - i;
    if (!W.up[i] || !W.up[i + 1]) continue;
    y = Math.max(y, W.p[i] + (W.p[i + 1] - W.p[i]) * f);
  }
  return y;
}
// is (x, z) on a raised walkway or within r m of one (the far trees keep off them: islandMain)
export const nearWalkway = (x, z, r = 1) => { if (walkTop(x, z) > -Infinity) return true; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (walkTop(x + Math.cos(a) * r, z + Math.sin(a) * r) > -Infinity) return true; } return false; };
// each walkway's raised runs (metres along it, where it starts, the most it stands over the ground, how long it climbs): for the checks and the hand-over
export function walkRuns() {
  return ways.map(W => {
    const runs = []; let a = -1, lift = 0;
    for (let i = 0; i <= W.n; i++) {
      const on = i < W.n && W.up[i];
      if (on) { if (a < 0) { a = i; lift = 0; } lift = Math.max(lift, W.p[i] - W.land[i]); }
      else if (a >= 0) { runs.push({ from: +(a * DS).toFixed(1), to: +((i - 1) * DS).toFixed(1), at: W.at(a * DS).map(v => +v.toFixed(1)), end: W.at((i - 1) * DS).map(v => +v.toFixed(1)), lift: +lift.toFixed(2), rise: +(W.p[i - 1] - W.p[a]).toFixed(1) }); a = -1; }
    }
    return { id: W.w.id, len: Math.round(W.L), runs };
  });
}

// the walkways' meshes (after initWalkways): one per walkway, drawn only within SHOW m of its raised runs. Lean: a plank is its top and two side skirts (dark: they read
// as the stringers under it), 6 triangles; a post 4 sides, a rail 3 (~4.5k triangles for all three walkways).
const quad = (a, b, c, d, out) => {   // two triangles a b c / a c d, turned so their normal faces `out`
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  return n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0 ? [...a, ...b, ...c, ...a, ...c, ...d] : [...a, ...c, ...b, ...a, ...d, ...c];
};
const geoOf = pos => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
export function buildWalkways() {
  posts.length = 0;
  const group = new THREE.Group(), runsOf = walkRuns(), mat = propMat(), items = [];
  group.name = 'walkways';
  for (const W of ways) {
    const { w } = W, parts = [], vw = w.hw + PLANK, ro = w.hw + RAIL, land = i => W.land[Math.max(0, Math.min(W.n - 1, i))];
    const pAt = s => { const u = Math.max(0, Math.min(W.n - 1, s / DS)), i = Math.min(W.n - 2, Math.floor(u)); return W.p[i] + (W.p[i + 1] - W.p[i]) * (u - i); };
    const frame = s => { const g = W.segs.find(q => s <= q.s0 + q.L + 1e-6) ?? W.segs.at(-1), t = s - g.s0; return { x: g.a[0] + g.dx * t, z: g.a[1] + g.dz * t, dx: g.dx, dz: g.dz }; };
    const side = (f, o) => [f.x + f.dz * o, f.z - f.dx * o];   // o metres to one side of the centre line
    // planks across the deck, 0.42 m deep with a 0.08 m gap: their top is the deck's (the walk height) at both edges
    for (let s = 0.25, k = 0; s < W.L; s += 0.5, k++) {
      const i = Math.floor(s / DS); if (!W.up[Math.min(W.n - 1, i)] || !W.up[Math.min(W.n - 1, i + 1)]) continue;   // walkTop's own rule: both ends of the step
      const f = frame(s), y0 = pAt(s - 0.21), y1 = pAt(s + 0.21), P = (along, o, y) => [f.x + f.dx * along + f.dz * o, y, f.z + f.dz * along - f.dx * o];
      const bl = P(-0.21, -vw, y0), br = P(-0.21, vw, y0), fl = P(0.21, -vw, y1), fr = P(0.21, vw, y1), dn = q => [q[0], q[1] - 0.28, q[2]];
      parts.push(part(geoOf(quad(bl, br, fr, fl, [0, 1, 0])), WOOD[k % 3]));
      parts.push(part(geoOf([...quad(bl, fl, dn(fl), dn(bl), [-f.dz, 0, f.dx]), ...quad(br, fr, dn(fr), dn(br), [f.dz, 0, -f.dx])]), DARK));
    }
    // along each raised run: posts every ~3 m on both sides down into the ground (or the sea bed); a rail where it stands over 0.4 m up
    for (const r of runsOf.find(q => q.id === w.id).runs) {
      const L = r.to - r.from; if (L < 1) continue;
      const nP = Math.max(1, Math.round(L / 3)), S = k => r.from + L * k / nP, railed = k => k >= 0 && k <= nP && pAt(S(k)) - land(Math.round(S(k) / DS)) > 0.4;
      for (let k = 0; k <= nP; k++) {
        const f = frame(S(k)), y = pAt(S(k)), lo = Math.min(land(Math.round(S(k) / DS)), y) - 0.4, hi = y + (railed(k) || railed(k - 1) || railed(k + 1) ? 0.95 : -0.1);
        if (hi - lo > 0.3) for (const o of [-1, 1]) { const [x, z] = side(f, o * ro); posts.push({ x, z, r: 0.13 }); parts.push(part(new THREE.CylinderGeometry(0.1, 0.13, hi - lo, 4, 1, true), DARK, x, (lo + hi) / 2, z, Math.PI / 4)); }
      }
      for (let k = 0; k < nP; k++) {
        if (!railed(k) && !railed(k + 1)) continue;
        const f0 = frame(S(k)), f1 = frame(S(k + 1)), y0 = pAt(S(k)), y1 = pAt(S(k + 1));
        for (const o of [-1, 1]) {
          const [ax, az] = side(f0, o * ro), [bx, bz] = side(f1, o * ro), h = Math.hypot(bx - ax, bz - az);
          parts.push(part(new THREE.CylinderGeometry(0.06, 0.06, Math.hypot(h, y1 - y0), 3, 1, true), WOOD[0], (ax + bx) / 2, (y0 + y1) / 2 + 0.9, (az + bz) / 2, Math.atan2(bx - ax, bz - az), Math.PI / 2 - Math.atan2(y1 - y0, h)));
        }
      }
    }
    if (!parts.length) continue;
    const mesh = new THREE.Mesh(mergeGeometries(parts), mat); parts.forEach(g => g.dispose());
    mesh.name = 'walkway-' + w.id; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    const pts = []; for (const r of runsOf.find(q => q.id === w.id).runs) for (let s = r.from; s <= r.to + 4; s += 4) pts.push(W.at(Math.min(r.to, s)));
    items.push({ mesh, pts });
  }
  return { mesh: group, update(hx, hz) { for (const it of items) it.mesh.visible = it.pts.some(([x, z]) => Math.abs(x - hx) < SHOW && Math.abs(z - hz) < SHOW && Math.hypot(x - hx, z - hz) < SHOW); } };
}
// O6: the island's own ground under the decks (the kayak floats on the sea over the bed, not over the boardwalk) and the posts (after buildWalkways)
export const bedAt = (x, z) => bedFn(x, z);
export const walkPosts = () => posts;
// O6: the raised runs as lines for the journal's map (ui/map.js): [{ id, pts: [[x, z], ...] }], a point every 2 m
export const walkMapLines = () => ways.flatMap(W => walkRuns().find(r => r.id === W.w.id).runs.map(r => { const pts = []; for (let q = r.from; q < r.to; q += 2) pts.push(W.at(q).map(v => +v.toFixed(1))); pts.push(W.at(r.to).map(v => +v.toFixed(1))); return { id: W.w.id, pts }; }));
