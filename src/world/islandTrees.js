// G-I4: the trees of the Blender island (trees.bin: kind, yaw, scale, position · kits.bin: the Kenney Nature Kit models, CC0, with a far shape each).
// Far: every tree that is not a bush, as its few-triangle shape, merged into the backdrop (one draw call for all of them; cut by the zone's tree box).
// Near: the trees within a zone's rectangle + up to 30 m, as the real model, one InstancedMesh per kind (one draw call each), at most BUDGET triangles:
// the box shrinks until they fit. Trees keep clear of the trails (5.5 m) and the climbing spots (3.5 m), as G6 did. They cast no shadow themselves:
// one merged proxy of their far shapes does (invisible in the colour pass), so the shadow pass costs a few thousand triangles, not the forest again.
import * as THREE from 'three';
import { ramp } from '../render/toon.js';
import { readKits, readTrees } from './island.js';
import { PART } from './islandBackdrop.js';

export const TREES = { budget: 30000, margin: 30, trail: 5.5, spot: 3.5, zone: { woods: 18500, crags: 26500 } };
export function loadTrees(kitsBuf, treesBuf) { return { kits: readKits(kitsBuf), trees: readTrees(treesBuf) }; }

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
const place = t => m4.compose(v.set(t.x, t.y, t.z), q.setFromAxisAngle(Y, t.yaw), s.set(t.sh, t.sv, t.sh));
// a kit block moved to a tree: positions into out (Float32Array) at o
function transformInto(pos, t, out, o) {
  const c = Math.cos(t.yaw), sn = Math.sin(t.yaw);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i] * t.sh, y = pos[i + 1] * t.sv, z = pos[i + 2] * t.sh;
    out[o + i] = t.x + x * c + z * sn; out[o + i + 1] = t.y + y; out[o + i + 2] = t.z - x * sn + z * c;
  }
}
// the far shapes of trees (all but bushes), as one piece for the backdrop: { pos, col, cut (the tree's base), part }
export function farPieces(T, list = T.trees) {
  const use = list.filter(t => !T.kits[t.k].bush), n = use.reduce((a, t) => a + T.kits[t.k].far.pos.length, 0);
  const pos = new Float32Array(n), col = new Float32Array(n), cut = new Float32Array(n); let o = 0;
  for (const t of use) {
    const f = T.kits[t.k].far; transformInto(f.pos, t, pos, o); col.set(f.col, o);
    for (let i = 0; i < f.pos.length; i += 3) { cut[o + i] = t.x; cut[o + i + 1] = t.y; cut[o + i + 2] = t.z; }
    o += f.pos.length;
  }
  return { pos, col, cut, part: PART.tree };
}

const geoCache = new Map();
function kitGeo(kit) {
  let g = geoCache.get(kit); if (g) return g;
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(kit.near.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(kit.near.col, 3));
  g.computeVertexNormals(); geoCache.set(kit, g); return g;
}
let mat = null, proxyMat = null;
const hash = (x, z) => { const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return h - Math.floor(h); };

// the near trees of a zone. rect = [x0, z0, x1, z1]; keep(t) = false drops a tree (trail, climbing spot, rock, building).
// -> { group, colliders [{x, z, r, h}], box (the tree box for the backdrop cut), count, tris, margin }
export function nearTrees(T, rect, keep = () => true, opt = {}) {
  const { budget, margin: M } = { ...TREES, ...opt }, d = t => Math.max(rect[0] - t.x, t.x - rect[2], rect[1] - t.z, t.z - rect[3], 0);
  const cand = T.trees.map(t => [d(t), t]).filter(([e]) => e < M).sort((a, b) => a[0] - b[0] || a[1].x - b[1].x || a[1].z - b[1].z);
  let tris = 0, margin = M; const take = [];
  for (const [e, t] of cand) {
    if (!keep(t)) continue;
    const k = T.kits[t.k].near.tris; if (e > 0 && tris + k > budget) { margin = e; break; }   // the trees inside the rect always stay; the budget sizes the ring around it
    tris += k; take.push(t);
  }
  const near = take.filter(t => d(t) < margin);
  mat ||= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp() });
  const group = new THREE.Group(); group.name = 'nearTrees'; const byKind = new Map(), colliders = [], col = new THREE.Color();
  for (const t of near) { if (!byKind.has(t.k)) byKind.set(t.k, []); byKind.get(t.k).push(t); }
  for (const [k, list] of [...byKind].sort((a, b) => a[0] - b[0])) {
    const im = new THREE.InstancedMesh(kitGeo(T.kits[k]), mat, list.length); im.name = 'trees-' + T.kits[k].name;
    list.forEach((t, i) => { im.setMatrixAt(i, place(t)); const b = 0.9 + hash(t.x, t.z) * 0.2; im.setColorAt(i, col.setRGB(b, b, b)); });
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = true; group.add(im);
  }
  for (const t of near) { const kit = T.kits[t.k]; if (!kit.bush) colliders.push({ x: t.x, z: t.z, r: Math.max(0.3, kit.trunk * t.sh), h: 99 }); }
  // the shadow proxy: the far shapes of the near trees (bushes too small to matter), drawn only into the sun's shadow map
  const far = farPieces(T, near);
  if (far.pos.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(far.pos, 3));
    proxyMat ||= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const proxy = new THREE.Mesh(g, proxyMat); proxy.name = 'treeShadows'; proxy.castShadow = true; proxy.receiveShadow = false; group.add(proxy);
  }
  const box = [[rect[0] - margin, -1e4, rect[1] - margin], [rect[2] + margin, 1e4, rect[3] + margin]];
  // N1: every near tree has its trunk collider (the open island: the player can reach all of them); list = the trees drawn near, dropped = the ones `keep` removed
  return { group, colliders, box, count: near.length, tris, margin, kinds: byKind.size, list: near, dropped: cand.filter(([, t]) => !take.includes(t) && d(t) < margin).map(([, t]) => t) };
}

// N1: the trunk circle of one tree ({ x, z, r, h }), null for a bush
export const trunkOf = (T, t) => { const kit = T.kits[t.k]; return kit.bush ? null : { x: t.x, z: t.z, r: Math.max(0.3, kit.trunk * t.sh), h: 99 }; };
