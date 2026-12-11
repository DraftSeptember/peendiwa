// G-I4: the built things of the Blender island (props.bin): tents, campfire, gazebo, pier, cabin, gear hut, boats, crag decks and ropes, portaledges, and the
// Kenney moss boulders (CC0). Each has a footprint (centre, radius) and a base. Far: all of them in the backdrop, cut by the zone's ground box at their foot.
// Near: the ones whose foot is in a zone's box (rectangle + 10 m), merged into one mesh (one draw call, shadows on), with colliders for the solid ones.
import * as THREE from 'three';
import { ramp } from '../render/toon.js';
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
export const loadProps = buf => { const P = readProps(buf); dropItems(P); settled = settleProps(P, walkGround(D, SEA).ground); return P; };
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
// the props of a zone. skip(p) = true leaves one out (a moss boulder where a climbing boulder stands). -> { mesh | null, colliders, names }
export function zoneProps(P, rect, skip = () => false) {
  const use = P.filter(p => inZoneBox(p, rect) && !skip(p)), colliders = [];
  for (const p of use) colliders.push(...propColliders(p));
  // the props the zone does not draw itself (skipped ones) are still drawn by the backdrop unless the box cuts them: a skipped prop sits inside the box, so it is gone
  if (!use.length) return { mesh: null, colliders, names: [] };
  const n = use.reduce((a, p) => a + p.block.pos.length, 0), pos = new Float32Array(n), col = new Float32Array(n); let o = 0;
  for (const p of use) { pos.set(p.block.pos, o); col.set(p.block.col, o); const off = propOff(p); if (off) for (let i = o + 1; i < o + p.block.pos.length; i += 3) pos[i] += off; o += p.block.pos.length; }   // O1: at sea level, as the backdrop draws them
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  mat ||= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp() });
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
export const propColliders = p => (SHELTER.test(p.name) ? lowCells(p) : [propCollider(p)].filter(Boolean));
