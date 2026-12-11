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
// Drawn as one mesh (planks, stringers, posts, rails), shown only within SHOW m of a walkway.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { part, propMat } from './campProps.js';
import { C } from '../config.js';

const SEA = C.world.seaLevel, SHOW = 130, DS = 0.5, EDGE = 0.8, PLANK = 0.5, RAIL = 0.45;
export const RAMP = 0.5;   // the steepest the boardwalk climbs (rise per metre, 26.6 deg); the trails' ramps climb up to `ramp` (0.65: a stair's pitch, 33 deg)
// trail: a link trail of island.json (its points); pts: a centre line (x, z); floor: the lowest the deck goes, over the sea level; hw: half the walkable core's width
export const WALKWAYS = [
  { id: 'coast-azure', pts: [[152, 152.5], [165, 151.5], [200, 148.5], [238, 141]], floor: 0.75, hw: 1.7 },
  { id: 'woods-crags', trail: 'woods-crags', ramp: 0.65, hw: 1.7 },
  { id: 'woods-wallbase', trail: 'woods-wallbase', ramp: 0.65, hw: 1.7 },
];
const WOOD = ['#a07a55', '#8f6b4a', '#b08660'], DARK = '#6b4f3a';

let ways = [];   // { w, segs: [{a, dx, dz, L, s0}], L, n, p (deck top every DS m), up (drawn and walked there), land, at(s), box }
// bed(x, z): the island's ground without the walkways; D: island.json
export function initWalkways(bed, D) {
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
    return { w, segs, L, n, p, up, land, at, box: [Math.min(...xs) - r, Math.min(...zs) - r, Math.max(...xs) + r, Math.max(...zs) + r] };
  });
}
// the deck's top at (x, z), or -Infinity off every walkway
export function walkTop(x, z) {
  let y = -Infinity;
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

// the walkways' mesh (after initWalkways)
export function buildWalkways() {
  const parts = [], runsOf = walkRuns();
  for (const W of ways) {
    const { w } = W, vw = w.hw + PLANK, ro = w.hw + RAIL, top = i => W.p[Math.max(0, Math.min(W.n - 1, i))], land = i => W.land[Math.max(0, Math.min(W.n - 1, i))];
    const frame = s => { const g = W.segs.find(q => s <= q.s0 + q.L + 1e-6) ?? W.segs.at(-1), t = s - g.s0; return { x: g.a[0] + g.dx * t, z: g.a[1] + g.dz * t, dx: g.dx, dz: g.dz }; };
    const side = (f, o) => [f.x + f.dz * o, f.z - f.dx * o];   // o metres to one side of the centre line
    // planks across the deck, 0.42 m deep with a 0.08 m gap, tilted with the deck; a hair of colour from plank to plank
    const pAt = s => { const u = Math.max(0, Math.min(W.n - 1, s / DS)), i = Math.min(W.n - 2, Math.floor(u)); return W.p[i] + (W.p[i + 1] - W.p[i]) * (u - i); };
    for (let s = 0.25, k = 0; s < W.L; s += 0.5, k++) {
      const i = Math.floor(s / DS); if (!W.up[Math.min(W.n - 1, i)] || !W.up[Math.min(W.n - 1, i + 1)]) continue;   // walkTop's own rule: both ends of the step
      const f = frame(s), y = pAt(s), slope = (pAt(s + 0.21) - pAt(s - 0.21)) / 0.42;
      parts.push(part(new THREE.BoxGeometry(vw * 2, 0.1, 0.42), WOOD[k % 3], f.x, y - 0.05, f.z, Math.atan2(f.dx, f.dz), -Math.atan(slope)));
    }
    // along each raised run: posts every ~3 m on both sides down into the ground (or the sea bed), a stringer under each side, a rail where it stands over 0.4 m up
    for (const r of runsOf.find(q => q.id === w.id).runs) {
      const L = r.to - r.from; if (L < 1) continue;
      const nP = Math.max(1, Math.round(L / 3)), S = k => r.from + L * k / nP, I = k => Math.round(S(k) / DS), railed = k => top(I(k)) - land(I(k)) > 0.4;
      for (let k = 0; k <= nP; k++) {
        const i = I(k), f = frame(S(k)), y = top(i), lo = Math.min(land(i), y) - 0.4, hi = y + (railed(k) || railed(k - 1) && k > 0 || railed(k + 1) && k < nP ? 0.95 : -0.1);
        for (const o of [-1, 1]) { const [x, z] = side(f, o * ro); if (hi - lo > 0.3) parts.push(part(new THREE.CylinderGeometry(0.1, 0.13, hi - lo, 6, 1), DARK, x, (lo + hi) / 2, z)); }
      }
      for (let k = 0; k < nP; k++) {   // stringers and rails, post to post
        const f0 = frame(S(k)), f1 = frame(S(k + 1)), y0 = top(I(k)), y1 = top(I(k + 1));
        for (const o of [-1, 1]) {
          const [ax, az] = side(f0, o * (w.hw + 0.2)), [bx, bz] = side(f1, o * (w.hw + 0.2)), h = Math.hypot(bx - ax, bz - az), l = Math.hypot(h, y1 - y0), ry = Math.atan2(bx - ax, bz - az), rx = -Math.atan2(y1 - y0, h);
          parts.push(part(new THREE.BoxGeometry(0.16, 0.26, l), DARK, (ax + bx) / 2, (y0 + y1) / 2 - 0.23, (az + bz) / 2, ry, rx));
          if (!railed(k) && !railed(k + 1)) continue;
          const [cx, cz] = side(f0, o * ro), [ex, ez] = side(f1, o * ro);
          parts.push(part(new THREE.BoxGeometry(0.1, 0.1, Math.hypot(Math.hypot(ex - cx, ez - cz), y1 - y0)), WOOD[0], (cx + ex) / 2, (y0 + y1) / 2 + 0.9, (cz + ez) / 2, ry, rx));
        }
      }
    }
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), propMat()); parts.forEach(g => g.dispose());
  mesh.name = 'walkways'; mesh.castShadow = mesh.receiveShadow = true;
  const near = (hx, hz) => ways.some(W => W.segs.some(s => { const t = Math.max(0, Math.min(s.L, (hx - s.a[0]) * s.dx + (hz - s.a[1]) * s.dz)); return Math.hypot(hx - s.a[0] - s.dx * t, hz - s.a[1] - s.dz * t) < SHOW; }));
  return { mesh, update(hx, hz) { mesh.visible = near(hx, hz); } };
}
