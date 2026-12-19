// G-I4: the trees of the Blender island (trees.bin: kind, yaw, scale, position · kits.bin: the Kenney Nature Kit models, CC0, with a far shape each).
// Far: every tree that is not a bush, as its few-triangle shape, merged into the backdrop (one draw call for all of them; cut by the zone's tree box).
// Near: the trees within a zone's rectangle + up to 30 m, as the real model, one InstancedMesh per kind (one draw call each), at most BUDGET triangles:
// the box shrinks until they fit. Trees keep clear of the trails (5.5 m) and the climbing spots (3.5 m), as G6 did. They cast no shadow themselves:
// one merged proxy of their far shapes does (invisible in the colour pass), so the shadow pass costs a few thousand triangles, not the forest again.
import * as THREE from 'three';
import { ramp } from '../render/toon.js';
import { readKits, readTrees } from './island.js';
import { PART, walkGround } from './islandBackdrop.js';
import { C } from '../config.js';
import D from '../data/island.json' with { type: 'json' };   // (with: node scripts import this file too)
// V2: the trees' look (clumped broadleaf crowns, bushes, the pines and palms recoloured) is its own small chunk, fetched at the start: the start bundle does not carry it (world/treeKit.js)
const KIT = await import('./treeKit.js');

export const TREES = { budget: 30000, margin: 30, trail: 5.5, spot: 3.5, zone: { woods: 16500, crags: 26500, camp: 24000 } };   // V2: camp 30000 -> 24000 (the broadleaf trees are a third bigger in triangles, and Home sees Camp's ring)   // P2: woods 18500 -> 16500 (the woods' busiest spots were over 120k tris)
export const SHADOW_LAYER = 1;   // P2: the shadow proxy is only on this layer: the sun's shadow camera sees it, the game camera does not (it was a draw call of nothing)
export function loadTrees(kitsBuf, treesBuf) { const T = { kits: KIT.restyle(readKits(kitsBuf)), trees: readTrees(treesBuf) }; settleTrees(T, walkGround(D, C.world.seaLevel).ground); return T; }
// O1: every tree stands on the ground the game draws (islandBackdrop walkGround), drawn at sea level like the backdrop (nearTrees' group is lowered by it): its foot
// (the model's lowest point, a ring of the trunk's radius round the axis) goes 3 cm under the ground where it stands highest. t.y0: Blender's height, for the record.
export const kitBase = kit => { let m = 1e9; const p = kit.near.pos; for (let i = 1; i < p.length; i += 3) m = Math.min(m, p[i]); return m; };
export const treeFoot = (T, t) => { const kit = T.kits[t.k], r = Math.max(0.2, kit.trunk * t.sh); return { y: t.y + kitBase(kit) * t.sv, ring: [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]] }; };
export function settleTrees(T, ground, sea = C.world.seaLevel) {
  for (const t of T.trees) { const f = treeFoot(T, t); let hi = -1e9; for (const [a, b] of f.ring) hi = Math.max(hi, f.y + sea - ground(t.x + a, t.z + b)); t.y0 = t.y; t.y -= hi + 0.03; }
}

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

// F2: a far tree is a 5-triangle crown that starts above the ground (no trunk), yet its trunk is solid (islandMain.js trunkOf): where you can walk up to one
// (the far trees close to a zone, outside every zone's near box: the gap between the woods and Basecamp) it stood as an invisible wall under a floating crown.
// Those get a trunk: a square post of the collider's radius from the ground up into the crown, in the colour of the near model's foot (8 triangles each, in the backdrop's one call).
const kitFoot = new Map();
function footOf(kit) {
  let f = kitFoot.get(kit); if (f) return f;
  const n = kit.near, p = n.pos; let lo = 0; for (let i = 4; i < p.length; i += 3) if (p[i] < p[lo * 3 + 1]) lo = (i - 1) / 3;
  let top = 1e9; for (let i = 1; i < kit.far.pos.length; i += 3) top = Math.min(top, kit.far.pos[i]);
  f = { col: [n.col[lo * 3], n.col[lo * 3 + 1], n.col[lo * 3 + 2]], top }; kitFoot.set(kit, f); return f;
}
export function farTrunks(T, list) {
  const use = list.filter(t => !T.kits[t.k].bush), pos = new Float32Array(use.length * 72), col = new Float32Array(use.length * 72), cut = new Float32Array(use.length * 72), q = new Float32Array(72); let o = 0;
  for (const t of use) {
    const kit = T.kits[t.k], f = footOf(kit), r = Math.max(0.3, kit.trunk * t.sh) / t.sh, y0 = -0.4 / t.sv, y1 = f.top + 0.25 / t.sv, c = [[-r, -r], [r, -r], [r, r], [-r, r]];
    let k = 0; for (let i = 0; i < 4; i++) { const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4]; for (const [x, y, z] of [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y0, az], [bx, y1, bz], [ax, y1, az]]) { q[k++] = x; q[k++] = y; q[k++] = z; } }
    transformInto(q, t, pos, o);
    for (let i = 0; i < 72; i += 3) { col[o + i] = f.col[0]; col[o + i + 1] = f.col[1]; col[o + i + 2] = f.col[2]; cut[o + i] = t.x; cut[o + i + 1] = t.y; cut[o + i + 2] = t.z; }
    o += 72;
  }
  return { pos, col, cut, part: PART.tree };
}

// P2: what a near tree casts into the sun's shadow map, in kit coords (a triangle list, outward faces: the shadow pass draws the back faces).
// The crown is the model's points further than 1.8 trunk radii from the axis. A palm: a star of flat blades, one per 30 degrees that has fronds (the gaps are what
// a palm's shade looks like), about 50 triangles instead of its 200-300. Any other tree: a six-sided double cone fitted to the crown, 12 triangles.
// Both stand on a three-sided trunk spike. No crown found: the far shape as before.
const shadowCache = new Map();
function shadowShape(kit) {
  let s = shadowCache.get(kit); if (s) return s;
  s = (kit.name.includes('palm') ? palmShape(kit) : crownShape(kit)) || kit.far.pos;
  shadowCache.set(kit, s); return s;
}
const triOut = out => (a, b, c, cx, cy, cz) => {   // push a, b, c wound so the normal points away from (cx, cy, cz)
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const d = (uy * vz - uz * vy) * (a[0] + b[0] + c[0] - 3 * cx) + (uz * vx - ux * vz) * (a[1] + b[1] + c[1] - 3 * cy) + (ux * vy - uy * vx) * (a[2] + b[2] + c[2] - 3 * cz);
  out.push(...a, ...(d >= 0 ? b : c), ...(d >= 0 ? c : b));
};
const trunkSpike = (tri, rt, h) => { const tk = [0, 1, 2].map(k => [Math.cos(k * 2.094) * rt, 0, Math.sin(k * 2.094) * rt]); for (let k = 0; k < 3; k++) tri([0, h, 0], tk[k], tk[(k + 1) % 3], 0, h / 2, 0); };
function palmShape(kit) {
  const p = kit.near.pos, rt = Math.max(0.08, kit.trunk), N = 12, tips = Array.from({ length: N }, () => null);
  let yMax = 0, hx = 0, hy = 0, hz = 0, hn = 0, rMax = 0;
  for (let i = 1; i < p.length; i += 3) yMax = Math.max(yMax, p[i]);
  for (let i = 0; i < p.length; i += 3) if (p[i + 1] > yMax * 0.9) { hx += p[i]; hy += p[i + 1]; hz += p[i + 2]; hn++; }   // the hub (where the fronds start): the middle of the top points; a bent palm's is off the axis
  if (!hn || !yMax) return null; hx /= hn; hy /= hn; hz /= hn;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] - hx, y = p[i + 1], z = p[i + 2] - hz, r = Math.hypot(x, z); if (y < yMax * 0.5) continue;   // the fronds, not the trunk
    rMax = Math.max(rMax, r); const k = Math.floor((Math.atan2(z, x) + Math.PI) / (2 * Math.PI / N)) % N;
    if (!tips[k] || r > tips[k].r) tips[k] = { r, x, y, z };
  }
  if (!rMax) return null;
  const out = [], tri = triOut(out), C = [hx, hy, hz];
  for (const t of tips) {
    if (!t || t.r < rMax * 0.5) continue;
    const ux = t.x / t.r, uz = t.z / t.r, w = 0.2 * t.r, m = [hx + t.x * 0.45, hy + (t.y - hy) * 0.45, hz + t.z * 0.45], T = [hx + t.x, t.y, hz + t.z];
    const L = [m[0] - uz * w, m[1], m[2] + ux * w], Rr = [m[0] + uz * w, m[1], m[2] - ux * w];
    for (const s of [1, -1]) { tri(C, L, T, hx, hy + s, hz); tri(C, T, Rr, hx, hy + s, hz); }   // both faces: a blade is flat, the shadow pass needs a back face from any side
  }
  const tk = [0, 1, 2].map(k => [Math.cos(k * 2.094) * rt, 0, Math.sin(k * 2.094) * rt]);   // the trunk: base on the axis, straight up to the hub
  for (let k = 0; k < 3; k++) tri(C, tk[k], tk[(k + 1) % 3], hx / 2, hy / 2, hz / 2);
  return new Float32Array(out);
}
function crownShape(kit) {
  const p = kit.near.pos, rt = Math.max(0.08, kit.trunk), R0 = rt * 1.8, sec = new Float32Array(6);
  let lo = Infinity, hi = -Infinity, rMax = 0;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2], r = Math.hypot(x, z); if (r < R0) continue;
    lo = Math.min(lo, y); hi = Math.max(hi, y); rMax = Math.max(rMax, r);
    const k = Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 3)) % 6; sec[k] = Math.max(sec[k], r);
  }
  if (!(hi > lo) || rMax === 0) return null;
  let ys = 0, yn = 0;   // the ring sits where the crown is widest (mean height of its outer points)
  for (let i = 0; i < p.length; i += 3) if (Math.hypot(p[i], p[i + 2]) > rMax * 0.75) { ys += p[i + 1]; yn++; }
  const ringY = yn ? ys / yn : (lo + hi) / 2;
  const top = Math.max(hi, ringY + 0.1), bot = Math.min(Math.max(lo, 0.2), ringY - 0.1);
  const ring = [...sec].map((r, k) => { const a = -Math.PI + (k + 0.5) * Math.PI / 3, rr = 0.9 * (r || rMax); return [Math.cos(a) * rr, ringY, Math.sin(a) * rr]; });
  const out = [], tri = triOut(out);
  for (let k = 0; k < 6; k++) { const a = ring[k], b = ring[(k + 1) % 6]; tri([0, top, 0], a, b, 0, ringY, 0); tri([0, bot, 0], a, b, 0, ringY, 0); }
  trunkSpike(tri, rt, bot);
  return new Float32Array(out);
}

// P2: the shadow camera follows the hero and sees a box C.shadow.half metres each side: of a zone's trees (the zone + up to 30 m) only the ones whose bounding sphere
// touches that box go into the shadow pass. The array is refilled with them (one draw call still) when the shadow camera has moved 2 m; the margin covers that lag.
const sphereOf = (a, s, e) => {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = s; i < e; i += 3) { x0 = Math.min(x0, a[i]); x1 = Math.max(x1, a[i]); y0 = Math.min(y0, a[i + 1]); y1 = Math.max(y1, a[i + 1]); z0 = Math.min(z0, a[i + 2]); z1 = Math.max(z1, a[i + 2]); }
  return { s, e, c: new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 };
};
const sc = new THREE.Vector3(), lp = new THREE.Vector3(), SHADOW_LAG = 2;
function shadowCull(src, spans) {
  const last = new THREE.Vector3(1e9, 0, 0);
  return function (renderer, object, camera, cam, geometry) {
    sc.setFromMatrixPosition(cam.matrixWorld); if (sc.distanceToSquared(last) < SHADOW_LAG * SHADOW_LAG) return;
    last.copy(sc); const attr = geometry.attributes.position, dst = attr.array; let o = 0;
    for (const t of spans) {
      lp.copy(t.c).applyMatrix4(object.matrixWorld).applyMatrix4(cam.matrixWorldInverse); const m = t.r + SHADOW_LAG;
      if (lp.x < cam.left - m || lp.x > cam.right + m || lp.y < cam.bottom - m || lp.y > cam.top + m || -lp.z < cam.near - m || -lp.z > cam.far + m) continue;
      dst.set(src.subarray(t.s, t.e), o); o += t.e - t.s;
    }
    attr.clearUpdateRanges(); attr.addUpdateRange(0, o); attr.needsUpdate = true; geometry.setDrawRange(0, o / 3);
  };
}

const geoCache = new Map();
function kitGeo(kit) {
  let g = geoCache.get(kit); if (g) return g;
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(kit.near.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(kit.near.col, 3));
  if (kit.near.nor) g.setAttribute('normal', new THREE.BufferAttribute(kit.near.nor, 3)); else g.computeVertexNormals();   // V2: the clumps carry their own smooth normals
  geoCache.set(kit, g); return g;
}
let mat = null, proxyMat = null;
const tint = [0, 0, 0];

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
  const group = new THREE.Group(); group.name = 'nearTrees'; group.position.y = C.world.seaLevel; const byKind = new Map(), colliders = [], col = new THREE.Color();
  for (const t of near) { if (!byKind.has(t.k)) byKind.set(t.k, []); byKind.get(t.k).push(t); }
  for (const [k, list] of [...byKind].sort((a, b) => a[0] - b[0])) {
    const im = new THREE.InstancedMesh(kitGeo(T.kits[k]), mat, list.length); im.name = 'trees-' + T.kits[k].name;
    list.forEach((t, i) => { im.setMatrixAt(i, place(t)); KIT.tint(t.x, t.z, tint); im.setColorAt(i, col.setRGB(tint[0], tint[1], tint[2])); });   // V2: a yellower or bluer green, lighter or darker, by where it stands
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = false; im.receiveShadow = true; group.add(im);
  }
  for (const t of near) { const kit = T.kits[t.k]; if (!kit.bush) colliders.push({ x: t.x, z: t.z, r: Math.max(0.3, kit.trunk * t.sh), h: 99 }); }
  // the shadow proxy: the far shapes of the near trees (bushes too small to matter), drawn only into the sun's shadow map
  // P2: not the far shapes any more. A far shape is one solid piece from the foot to the top (a palm's: a flat disc of a crown), so its shadow was a big flat grey slab on the ground
  // (the coast spawn, the woods trail). Now a palm casts its real fronds and every other tree a small crown and a thin trunk (shadowShape).
  const use = near.filter(t => !T.kits[t.k].bush), sPos = new Float32Array(use.reduce((a, t) => a + shadowShape(T.kits[t.k]).length, 0)); let so = 0;
  const spans = [];   // P2: each tree's run of the array and its bounding sphere (for shadowCull)
  for (const t of use) { const sh = shadowShape(T.kits[t.k]); transformInto(sh, t, sPos, so); spans.push(sphereOf(sPos, so, so + sh.length)); so += sh.length; }
  if (sPos.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sPos.slice(), 3)); g.computeBoundingSphere();   // the sphere of all of it: drawn into the shadow map whenever any tree can be
    proxyMat ||= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const proxy = new THREE.Mesh(g, proxyMat); proxy.name = 'treeShadows'; proxy.castShadow = true; proxy.receiveShadow = false; group.add(proxy);
    proxy.onBeforeShadow = shadowCull(sPos, spans); proxy.layers.set(SHADOW_LAYER);
  }
  const box = [[rect[0] - margin, -1e4, rect[1] - margin], [rect[2] + margin, 1e4, rect[3] + margin]];
  // N1: every near tree has its trunk collider (the open island: the player can reach all of them); list = the trees drawn near, dropped = the ones `keep` removed
  return { group, colliders, box, count: near.length, tris, margin, kinds: byKind.size, list: near, dropped: cand.filter(([, t]) => !take.includes(t) && d(t) < margin).map(([, t]) => t) };
}

// N1: the trunk circle of one tree ({ x, z, r, h }), null for a bush
export const trunkOf = (T, t) => { const kit = T.kits[t.k]; return kit.bush ? null : { x: t.x, z: t.z, r: Math.max(0.3, kit.trunk * t.sh), h: 99 }; };
