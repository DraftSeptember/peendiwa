// G-I4: the built things of the Blender island (props.bin): tents, campfire, gazebo, pier, cabin, gear hut, boats, crag decks and ropes, portaledges, and the
// Kenney moss boulders (CC0). Each has a footprint (centre, radius) and a base. Far: all of them in the backdrop, cut by the zone's ground box at their foot.
// Near: the ones whose foot is in a zone's box (rectangle + 10 m), merged into one mesh (one draw call, shadows on), with colliders for the solid ones.
import * as THREE from 'three';
import { ramp, clothPatch } from '../render/toon.js';
import { readProps } from './island.js';
import { PART, walkGround } from './islandBackdrop.js';
import { C } from '../config.js';
import D from '../data/island.json' with { type: 'json' };   // (with: node scripts import this file too)

// O1: every built thing stands on the ground the game draws. Blender's objects are often many things in one (a Det_ object is a dozen pads, holds and chalk marks),
// so each is split into its items (connected pieces, and pieces whose boxes touch), and each item is settled on the walk height (islandBackdrop walkGround: the same
// as what is drawn, inside the zones and between them):
//   - its contacts (its base) are the vertices within 0.05 m of its lowest point; it is moved up or down as one piece so the contact that stands highest over the ground is 3 cm
//     into it (a wide base: by the lowest ground under it, sunk a little). Nothing of the base floats, and the base is never deeper than needed.
//   - on very uneven ground (the contacts' gaps differ by more than 0.8 m: a deck across a terrace edge) it stays where it is and the contacts that float are
//     lowered to the ground (its posts reach down).
//   - an item that is not on the ground (a hold, chalk or a route mark on a rock or wall: small and over 0.15 m up, or anything over 0.6 m up) moves with the item
//     it is on, if that one moved; else it stays.
//   - the moss boulders (rocks: the climbing on them is built from these, boulderRocks.js) only move as a whole, down when their foot floats.
//   - FLOAT_OK: on the water or hanging (the pier and its posts, the boats, the portaledges, the ropes): as Blender has them.
// SEA: the zone's props are drawn at sea level like the backdrop's (zoneProps), except the moss boulders, whose climbing is at their own height.
export const FLOAT_OK = /^(Pier|Canoe|Rowboat|FishingBoat|Portaledge|Rope)/;
const ROCK = /^MossBoulder/, SEA = C.world.seaLevel, SINK = 0.03, FOOT = 0.05;
export const propOff = p => (ROCK.test(p.name) ? 0 : SEA);
// the items of a triangle soup: [{ ts: [triangle index], b: [x0, y0, z0, x1, y1, z1] }]
export function splitItems(pos) {
  const n = pos.length / 9, par = Int32Array.from({ length: n }, (_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, key = new Map();
  for (let t = 0; t < n; t++) for (let v = 0; v < 9; v += 3) { const o = t * 9 + v, k = Math.round(pos[o] * 200) + ',' + Math.round(pos[o + 1] * 200) + ',' + Math.round(pos[o + 2] * 200); if (key.has(k)) par[f(t)] = f(key.get(k)); else key.set(k, t); }
  const comp = new Map(); for (let t = 0; t < n; t++) { const r = f(t); if (!comp.has(r)) comp.set(r, []); comp.get(r).push(t); }
  const L = [...comp.values()].map(ts => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const t of ts) for (let v = 0; v < 9; v += 3) for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], pos[t * 9 + v + a]); b[a + 3] = Math.max(b[a + 3], pos[t * 9 + v + a]); } return { ts, b }; });
  const touch = (A, B, m = 0.15) => A[0] - m < B[3] && B[0] - m < A[3] && A[1] - m < B[4] && B[1] - m < A[4] && A[2] - m < B[5] && B[2] - m < A[5];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (touch(L[i].b, L[j].b)) {
    const A = L[i].b, B = L[j].b; L[i] = { ts: L[i].ts.concat(L[j].ts), b: [Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.min(A[2], B[2]), Math.max(A[3], B[3]), Math.max(A[4], B[4]), Math.max(A[5], B[5])] }; L.splice(j, 1); j = i;
  }
  return L;
}
// the gaps of an item's contacts over the ground (m, + = above): [{ o: vertex offset, g }]
export function contacts(pos, it, off, ground, band = FOOT) {
  const out = []; for (const t of it.ts) for (let v = 0; v < 9; v += 3) { const o = t * 9 + v; if (pos[o + 1] > it.b[1] + band) continue; out.push({ o, g: pos[o + 1] + off - ground(pos[o], pos[o + 2]) }); }
  return out;
}
export function settleProps(P, ground) {
  const all = [];
  for (const p of P) {
    if (FLOAT_OK.test(p.name)) { p.settle = { kind: 'as-is' }; continue; }
    const pos = p.block.pos, off = propOff(p), rock = ROCK.test(p.name);
    for (const it of splitItems(pos)) {
      const cs = contacts(pos, it, off, ground), lo = Math.min(...cs.map(c => c.g)), hi = Math.max(...cs.map(c => c.g)), w = Math.max(it.b[3] - it.b[0], it.b[5] - it.b[2]);
      const I = { p, it, cs, lo, hi, shift: 0, kind: 'ground' }; all.push(I);
      if (rock) { I.kind = 'rock'; if (hi > -SINK) I.shift = -SINK - hi; }
      else if ((w < 1.2 && lo > 0.15) || lo > 0.6) I.kind = 'on';
      else if (hi - lo > 0.8) I.kind = 'feet';
      else I.shift = -SINK - hi;
    }
  }
  const moved = all.filter(I => I.kind !== 'on' && I.shift);
  for (const I of all) {
    const pos = I.p.block.pos;
    if (I.kind === 'on') {   // it moves with what it stands on: the item whose box (0.5 m round) holds its middle
      const b = I.it.b, cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, cy = b[1];
      const host = moved.find(H => H !== I && cx > H.it.b[0] - 0.5 && cx < H.it.b[3] + 0.5 && cz > H.it.b[2] - 0.5 && cz < H.it.b[5] + 0.5 && cy > H.it.b[1] - 0.5 && cy < H.it.b[4] + 0.5);
      if (host) { I.shift = host.shift; I.host = host.p.name; }
    }
    if (I.shift) for (const t of I.it.ts) for (let v = 1; v < 9; v += 3) pos[t * 9 + v] += I.shift;
    if (I.kind === 'feet') for (const c of I.cs) if (c.g > -SINK) pos[c.o + 1] -= c.g + SINK;
    if (I.shift || I.kind === 'feet') { const b = I.it.b; b[1] = 1e9; b[4] = -1e9; for (const t of I.it.ts) for (let v = 1; v < 9; v += 3) { b[1] = Math.min(b[1], pos[t * 9 + v]); b[4] = Math.max(b[4], pos[t * 9 + v]); } }
  }
  for (const p of P) { let y0 = 1e9, y1 = -1e9; const a = p.block.pos; for (let i = 1; i < a.length; i += 3) { y0 = Math.min(y0, a[i]); y1 = Math.max(y1, a[i]); } p.y0 = y0; p.y1 = y1; }
  return all;
}
// B3: Blender's crag decks (the cliff camp's plank floors and their handrails) read from the settled triangles: every connected piece's top rectangle.
// -> { slabs: [{ c: [x, z], u: [ux, uz], hu, hv, top }] (both sides over 1.5 m: a floor, walked on: world/walkways.js), rails: [{ x, z, r, h }] (thin ones: a handrail, solid) }
export function deckSlabs(P) {
  const slabs = [], rails = [];
  for (const p of P) {
    if (p.name !== 'CragDecks') continue;
    const pos = p.block.pos, off = propOff(p), n = pos.length / 9, par = Int32Array.from({ length: n }, (_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, key = new Map(), comp = new Map();
    for (let t = 0; t < n; t++) for (let v = 0; v < 9; v += 3) { const o = t * 9 + v, k = Math.round(pos[o] * 200) + ',' + Math.round(pos[o + 1] * 200) + ',' + Math.round(pos[o + 2] * 200); if (key.has(k)) par[f(t)] = f(key.get(k)); else key.set(k, t); }
    for (let t = 0; t < n; t++) { const r = f(t); if (!comp.has(r)) comp.set(r, []); comp.get(r).push(t); }
    for (const ts of comp.values()) {
      let top = -1e9; for (const t of ts) for (let v = 1; v < 9; v += 3) top = Math.max(top, pos[t * 9 + v]);
      const V = new Map(); for (const t of ts) for (let v = 0; v < 9; v += 3) { const o = t * 9 + v; if (pos[o + 1] > top - 0.05) V.set(Math.round(pos[o] * 100) + ',' + Math.round(pos[o + 2] * 100), [pos[o], pos[o + 2]]); }
      if (V.size !== 4) continue;
      const [a, ...rest] = [...V.values()]; rest.sort((q, w) => Math.hypot(q[0] - a[0], q[1] - a[1]) - Math.hypot(w[0] - a[0], w[1] - a[1]));
      const e1 = [rest[0][0] - a[0], rest[0][1] - a[1]], e2 = [rest[1][0] - a[0], rest[1][1] - a[1]], l1 = Math.hypot(...e1), l2 = Math.hypot(...e2), c = [a[0] + (e1[0] + e2[0]) / 2, a[1] + (e1[1] + e2[1]) / 2];
      if (Math.min(l1, l2) > 1.5) slabs.push({ c, u: [e1[0] / l1, e1[1] / l1], hu: l1 / 2, hv: l2 / 2, top: top + off });
      else if (l2 > 1.5) for (let s = -l2 / 2; s <= l2 / 2 + 1e-6; s += l2 / Math.ceil(l2 / 0.3)) rails.push({ x: c[0] + e2[0] / l2 * s, z: c[1] + e2[1] / l2 * s, r: 0.12, h: 2 });
    }
  }
  return { slabs, rails };
}
export const onSlab = (s, x, z) => { const dx = x - s.c[0], dz = z - s.c[1]; return Math.abs(dx * s.u[0] + dz * s.u[1]) <= s.hu && Math.abs(dz * s.u[0] - dx * s.u[1]) <= s.hv; };
// B3: the cliff camp's tents and crates stand on their decks. O1's settling put each on the island's ground under the deck (up to 1.3 m below the planks, or 0.5 m over
// them): every boxy piece over a deck is set down on its top. (The ropes are two-triangle strips and stay.)
function seatOnDecks(P, { slabs }) {
  for (const p of P) {
    if (p.name !== 'Det_Crags_Camp') continue;
    const pos = p.block.pos, off = propOff(p);
    for (const it of splitItems(pos)) {
      if (it.ts.length < 6) continue;
      const b = it.b, d = slabs.find(s => onSlab(s, (b[0] + b[3]) / 2, (b[2] + b[5]) / 2)); if (!d) continue;
      const dy = d.top - 0.01 - (b[1] + off); for (const t of it.ts) for (let v = 1; v < 9; v += 3) pos[t * 9 + v] += dy;
    }
    let y0 = 1e9, y1 = -1e9; for (let i = 1; i < pos.length; i += 3) { y0 = Math.min(y0, pos[i]); y1 = Math.max(y1, pos[i]); } p.y0 = y0; p.y1 = y1;
  }
}
export let settled = null;   // the last settle (o1Checks reads it)
// O1b (O2's report): Blender's chalk squares on the face of coast-b1 (Det_Coast_Chalk, 4 cm off the rock) read as flat white squares over the problem, whose chalk the
// climbing draws itself (climb/wall.js): the items of that prop within r m of the problem's foot are left out
const DROP = [{ name: 'Det_Coast_Chalk', at: [-140.1, 183.67], r: 3 }];
export function dropItems(P, list = DROP) {
  let n = 0;
  for (const d of list) for (const p of P) {
    if (p.name !== d.name) continue;
    const pos = p.block.pos, col = p.block.col, keep = new Uint8Array(pos.length / 9).fill(1);
    for (const it of splitItems(pos)) { const b = it.b; if (Math.hypot((b[0] + b[3]) / 2 - d.at[0], (b[2] + b[5]) / 2 - d.at[1]) < d.r) { for (const t of it.ts) keep[t] = 0; n++; } }
    if (keep.every(Boolean)) continue;
    const ts = [...keep.keys()].filter(t => keep[t]), np = new Float32Array(ts.length * 9), nc = new Float32Array(ts.length * 9);
    ts.forEach((t, k) => { np.set(pos.subarray(t * 9, t * 9 + 9), k * 9); nc.set(col.subarray(t * 9, t * 9 + 9), k * 9); });
    p.block.pos = np; p.block.col = nc; if (p.block.tris !== undefined) p.block.tris = ts.length;
  }
  return n;
}
// VG2: the camp tents' cloth in the goal picture's colours: props.bin has them pink (#f19398 light side, #b07a4c and #e27f84 the shaded cloth); even numbers go brick orange, odd ones mustard.
// The colours are matched in the block (no new draw call, the tents stay in the props mesh); the groundsheet and the cream stripe keep theirs.
const lin = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const TENT_OLD = ['#f19398', '#b07a4c', '#e27f84'].map(lin), TENT_NEW = [['#b4552a', '#9a4521', '#86391b'], ['#dba92f', '#c49028', '#a67a22']].map(l => l.map(lin));
export function tentColours(P) {
  for (const p of P) {
    const m = /^Camp_Tent_(\d+)/.exec(p.name); if (!m) continue;
    const to = TENT_NEW[m[1] % 2], c = p.block.col;
    for (let i = 0; i < c.length; i += 3) for (let k = 0; k < 3; k++) if (Math.abs(c[i] - TENT_OLD[k][0]) + Math.abs(c[i + 1] - TENT_OLD[k][1]) + Math.abs(c[i + 2] - TENT_OLD[k][2]) < 0.01) { c[i] = to[k][0]; c[i + 1] = to[k][1]; c[i + 2] = to[k][2]; break; }
  }
}
export const loadProps = buf => { const P = readProps(buf); dropItems(P); tentColours(P); settled = settleProps(P, walkGround(D, SEA).ground); seatOnDecks(P, deckSlabs(P)); return P; };
// walk-through or out of reach: no collider (decks and ropes hang over the terraces, the pier and boats stand in the water, the portaledges hang on the Monolith)
const OPEN = /^(Pier|CragDecks|Rope|Canoe|Portaledge|FishingBoat|Rowboat|Camp_FireLogs|Det_)/;   // Det_*: small details (pads, lights, chalk, holds): walk through them
export const PROP_MARGIN = 10;

// small things (logs, fire, canoes, ropes, the moss boulders) are not drawn from afar: the far mesh costs its triangles in every scene
const FAR_SKIP = /^(MossBoulder|Camp_(LogSeat|Fire|Firewood|NoticeBoard)|Canoe|Rope|Det_)/;   // Det_*: detail props, drawn only in their own zone (export_island.py DET_MAX)
export function farPieces(all) {
  const P = all.filter(p => !FAR_SKIP.test(p.name)), n = P.reduce((a, p) => a + p.block.pos.length, 0), pos = new Float32Array(n), col = new Float32Array(n), cut = new Float32Array(n); let o = 0;
  for (const p of P) {
    pos.set(p.block.pos, o); col.set(p.block.col, o);
    for (let i = 0; i < p.block.pos.length; i += 3) { cut[o + i] = p.cx; cut[o + i + 1] = p.y0; cut[o + i + 2] = p.cz; }
    o += p.block.pos.length;
  }
  return { pos, col, cut, part: PART.prop };
}
export const inZoneBox = (p, rect, m = PROP_MARGIN) => p.cx > rect[0] - m && p.cx < rect[2] + m && p.cz > rect[1] - m && p.cz < rect[3] + m;

let mat = null;
// A4: what a near prop is made of, for the free wood and cloth detail (render/toon.js clothPatch): 1 wood, 2 cloth, 0 as it was (stone, chalk, ropes, lights)
const ROCKY = /^Det_Coast_RockLumps/, WOOD = /^(Cabin|Camp_(FireLogs|Firewood|LogSeat|NoticeBoard)|Canoe|CragDecks|Det_(Coast_Shack|Crags_Camp|Woods_Cabin)|FishingBoat|Gazebo|GearHut|Pier|Rowboat)/, CLOTHS = /^(Camp_Tent|Portaledges)/;
export const propKind = name => (ROCKY.test(name) ? 3 : CLOTHS.test(name) ? 2 : WOOD.test(name) ? 1 : 0);   // 3: rock (the rock texture's three toon levels), 2: cloth, 1: wood
// the props of a zone. skip(p) = true leaves one out (a moss boulder where a climbing boulder stands). -> { mesh | null, colliders, names }
export function zoneProps(P, rect, skip = () => false) {
  const use = P.filter(p => inZoneBox(p, rect) && !skip(p)), colliders = [];
  for (const p of use) colliders.push(...propColliders(p));
  // the props the zone does not draw itself (skipped ones) are still drawn by the backdrop unless the box cuts them: a skipped prop sits inside the box, so it is gone
  if (!use.length) return { mesh: null, colliders, names: [] };
  const n = use.reduce((a, p) => a + p.block.pos.length, 0), pos = new Float32Array(n), col = new Float32Array(n); let o = 0;
  for (const p of use) { pos.set(p.block.pos, o); col.set(p.block.col, o); const off = propOff(p); if (off) for (let i = o + 1; i < o + p.block.pos.length; i += 3) pos[i] += off; o += p.block.pos.length; }   // O1: at sea level, as the backdrop draws them
  const kind = new Float32Array(n / 3); o = 0; for (const p of use) { kind.fill(propKind(p.name), o / 3, (o + p.block.pos.length) / 3); o += p.block.pos.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1)); g.computeVertexNormals();
  if (!mat) { mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp() }); mat.onBeforeCompile = sh => clothPatch(sh, 'attr'); mat.customProgramCacheKey = () => 'a4-props'; }
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'props'; mesh.castShadow = true; mesh.receiveShadow = true;
  return { mesh, colliders, names: use.map(p => p.name), tris: n / 9 };
}

// N1: the solid circle of one prop (null for the open ones: decks, ropes, the pier, boats, portaledges, the fire logs, and the big ones that are not a single block)
export const propCollider = p => OPEN.test(p.name) || p.r >= 9 ? null : { x: p.cx, z: p.cz, r: Math.max(0.4, p.r * 0.8), h: p.y1 - p.y0 + 1 };
// F2: an open shelter (the shop's gazebo at Basecamp: four posts, a counter, a roof) is not one solid disc: what stands below 1.6 m (the posts, the counter) is solid,
// in circles on a 0.6 m grid over its low triangles; under the roof you walk. The rest: propCollider.
const SHELTER = /^Gazebo/, LOW = 1.6, CELL = 0.6;
function lowCells(p) {
  const a = p.block.pos, cells = new Map(), h = p.y1 - p.y0 + 1, add = (x, z) => { const i = Math.round(x / CELL), j = Math.round(z / CELL), k = i + ',' + j; if (!cells.has(k)) cells.set(k, { x: i * CELL, z: j * CELL, r: CELL * 0.72, h }); };
  for (let t = 0; t < a.length; t += 9) {
    if (a[t + 1] > p.y0 + LOW || a[t + 4] > p.y0 + LOW || a[t + 7] > p.y0 + LOW) continue;
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(a[t + 3] - a[t], a[t + 5] - a[t + 2]), Math.hypot(a[t + 6] - a[t], a[t + 8] - a[t + 2])) / (CELL / 2)));
    for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) { const w = n - u - v; add((a[t] * w + a[t + 3] * u + a[t + 6] * v) / n, (a[t + 2] * w + a[t + 5] * u + a[t + 8] * v) / n); }
  }
  return [...cells.values()];
}
// B3: the camp clutter that is not one disc (the cliff camp's tents and crates, the ranger cabin's stacks and barrels, the rental hut's board rack and posts): solid where
// an upright face of a boxy piece stands over a step (0.6 m) and starts under 1.5 m above the floor (floor: the walk height, decks included), in cells of 0.4 m.
// Flat faces (a porch's planks, a lid), ropes (two-triangle strips) and what hangs higher: not.
const CLUTTER = /^(Det_(Crags_Camp|Woods_Cabin|Coast_Shack|Camp_Lights)|FishingBoat)/, CC = 0.4;   // the boat: only over the Azure ledge (over water the floor is the sea bed)
function clutterCells(p, floor) {
  const a = p.block.pos, off = propOff(p), cells = new Map(), F = new Map();
  const floorAt = (i, j, k) => { let y = F.get(k); if (y === undefined) F.set(k, y = floor(i * CC, j * CC)); return y; };
  for (const it of splitItems(a)) {
    if (it.ts.length < 6) continue;
    for (const t of it.ts) {
      const o = t * 9, ux = a[o + 3] - a[o], uy = a[o + 4] - a[o + 1], uz = a[o + 5] - a[o + 2], vx = a[o + 6] - a[o], vy = a[o + 7] - a[o + 1], vz = a[o + 8] - a[o + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (Math.abs(ny) > 0.85 * Math.hypot(nx, ny, nz)) continue;   // flat
      const cx = (a[o] + a[o + 3] + a[o + 6]) / 3, cz = (a[o + 2] + a[o + 5] + a[o + 8]) / 3, g = floor(cx, cz);
      if (Math.max(a[o + 1], a[o + 4], a[o + 7]) + off < g + 0.55 || Math.min(a[o + 1], a[o + 4], a[o + 7]) + off > g + 1.6) continue;   // under a step, or overhead
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / (CC / 2)));
      for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) {
        const w = n - u - v, x = (a[o] * w + a[o + 3] * u + a[o + 6] * v) / n, y = (a[o + 1] * w + a[o + 4] * u + a[o + 7] * v) / n + off, z = (a[o + 2] * w + a[o + 5] * u + a[o + 8] * v) / n;
        const i = Math.round(x / CC), j = Math.round(z / CC), k = i * 100000 + j; if (cells.has(k)) continue;
        const h = y - floorAt(i, j, k); if (h > 0.25 && h < 1.5) cells.set(k, { x: i * CC, z: j * CC, r: CC * 0.62, h: 2 });
      }
    }
  }
  return [...cells.values()];
}
export const propColliders = (p, floor) => (SHELTER.test(p.name) ? lowCells(p) : floor && CLUTTER.test(p.name) ? clutterCells(p, floor) : [propCollider(p)].filter(Boolean));
