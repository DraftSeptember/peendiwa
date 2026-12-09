// G-I4: the built things of the Blender island (props.bin): tents, campfire, gazebo, pier, cabin, gear hut, boats, crag decks and ropes, portaledges, and the
// Kenney moss boulders (CC0). Each has a footprint (centre, radius) and a base. Far: all of them in the backdrop, cut by the zone's ground box at their foot.
// Near: the ones whose foot is in a zone's box (rectangle + 10 m), merged into one mesh (one draw call, shadows on), with colliders for the solid ones.
import * as THREE from 'three';
import { ramp } from '../render/toon.js';
import { readProps } from './island.js';
import { PART } from './islandBackdrop.js';

export const loadProps = buf => readProps(buf);
// walk-through or out of reach: no collider (decks and ropes hang over the terraces, the pier and boats stand in the water, the portaledges hang on the Monolith)
const OPEN = /^(Pier|CragDecks|Rope|Canoe|Portaledge|FishingBoat|Camp_FireLogs)/;
export const PROP_MARGIN = 10;

// small things (logs, fire, canoes, ropes, the moss boulders) are not drawn from afar: the far mesh costs its triangles in every scene
const FAR_SKIP = /^(MossBoulder|Camp_(LogSeat|Fire|Firewood|NoticeBoard)|Canoe|Rope)/;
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
  for (const p of use) if (!OPEN.test(p.name) && p.r < 9) colliders.push({ x: p.cx, z: p.cz, r: Math.max(0.4, p.r * 0.8), h: p.y1 - p.y0 + 1 });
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
