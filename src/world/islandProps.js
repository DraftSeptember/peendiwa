// G-I4: the built things of the Blender island (props.bin): tents, campfire, gazebo, pier, cabin, gear hut, boats, crag decks and ropes, portaledges, and the
// Kenney moss boulders (CC0). Each has a footprint (centre, radius) and a base. Far: all of them in the backdrop, cut by the zone's ground box at their foot.
// Near: the ones whose foot is in a zone's box (rectangle + 10 m), merged into one mesh (one draw call, shadows on), with colliders for the solid ones.
import * as THREE from 'three';
import { ramp } from '../render/toon.js';
import { readProps } from './island.js';
import { PART } from './islandBackdrop.js';

export const loadProps = buf => readProps(buf);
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
  for (const p of use) { pos.set(p.block.pos, o); col.set(p.block.col, o); o += p.block.pos.length; }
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
