import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { rng, smoothstep, vnoise } from './noise.js';
import { distToPolys } from './terrain.js';
import { hubGates, distSeg } from './gen/layout.js';
import { gateParts } from './gates.js';
import { shadowRange } from './boulders.js';

export function paint(g, hex) {
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
export const T = (g, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0, ry = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
export function blob(x, y, z, r, sy, hexA, hexB, seed, det = 1) {
  const g = new THREE.IcosahedronGeometry(r, det); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const p = g.attributes.position, c = new THREE.Color(), A = new THREE.Color(hexA), B = new THREE.Color(hexB), a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const f = 1 + (vnoise(p.getX(i) * 2 + seed, p.getZ(i) * 2 + p.getY(i)) - 0.5) * 0.3; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * sy, p.getZ(i) * f); c.copy(B).lerp(A, smoothstep(-r * 0.5, r * 0.8, p.getY(i))); a.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals(); return T(g, x, y, z);
}
export function mk(geos) { return mergeGeometries(geos.map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; })); }
export const cyl = (r0, r1, h, seg, hex) => paint(new THREE.CylinderGeometry(r0, r1, h, seg, 1), hex);

const treeParts = (r, det) => [cyl(0.12, 0.2, 2.6, 6, '#6b4f3a').translate(0, 1.3, 0), blob(0, 3.2, 0, r, 0.8, '#7db25a', '#3f7a45', 1, det), blob(0.8, 2.7, 0.4, 1.0, 0.8, '#6aa650', '#3f7a45', 2, 0)];
export const treeGeo = () => mk(treeParts(1.5, 1));
export function palmGeo() {
  const frond = a => { const g = new THREE.ConeGeometry(0.35, 2.4, 4); g.translate(0, 1.2, 0); paint(g, '#5f9b4c'); const c = g.attributes.color; for (let i = 0; i < c.count; i++) if (g.attributes.position.getY(i) > 1.5) c.setXYZ(i, 0.2, 0.5, 0.22); T(g, 0, 0, 0, 1, 1, 0.35); g.applyMatrix4(new THREE.Matrix4().makeRotationZ(-1.25)); g.applyMatrix4(new THREE.Matrix4().makeRotationY(a)); return g; };
  return mk([cyl(0.1, 0.18, 4.6, 5, '#8a6f55').translate(0, 2.3, 0), ...[0, 1, 2, 3, 4, 5, 6].map(i => frond(i * 0.9).translate(0, 4.5, 0))]);
}
export function makeProps(groundHeight, trails, boulders, addCollider, leads = [], cragTrails = []) {
  const R = rng(42), out = [], [CX, CZ] = C.world.center, camp = C.world.camp;
  const tree = treeGeo(), gates = hubGates(), paths = gates.map(g => g.path);
  const spots = [];
  for (let tries = 0; tries < 1200 && spots.length < 85; tries++) {
    const x = CX + (R() - 0.5) * 76, z = CZ - 40 + R() * 76;
    if (Math.hypot(x - CX, z - CZ) > 33 || z > 16) continue;
    if (Math.hypot(x - camp[0], z - camp[1]) < 10) continue;
    if (distToPolys(x, z, trails) < 5.5) continue;
    if (boulders.some(b => distSeg(x, z, camp[0], camp[1], b.marker.x, b.marker.z) < 5)) continue; // clear sightlines camp -> boulders
    if (boulders.some(b => Math.hypot(x - b.pos[0], z - b.pos[1]) < 6.5 || Math.hypot(x - b.marker.x, z - b.marker.z) < 3.5)) continue;
    if (spots.some(s => Math.hypot(s[0] - x, s[1] - z) < 2.6)) continue;
    spots.push([x, z, 0.8 + R() * 0.5]);
  }
  // trees standing on a gate path step aside to the nearest legal spot (the rest of the jungle stays as it was)
  const clearOfGates = (x, z) => distToPolys(x, z, paths) >= 4.2 && gates.every(g => Math.hypot(g.pos[0] - x, g.pos[1] - z) >= 6);
  const legal = (x, z, i) => clearOfGates(x, z) && Math.hypot(x - CX, z - CZ) <= 33 && z <= 16 && Math.hypot(x - camp[0], z - camp[1]) >= 10 && distToPolys(x, z, trails) >= 5.5
    && !boulders.some(b => distSeg(x, z, camp[0], camp[1], b.marker.x, b.marker.z) < 5 || Math.hypot(x - b.pos[0], z - b.pos[1]) < 6.5 || Math.hypot(x - b.marker.x, z - b.marker.z) < 3.5)
    && !spots.some((s, j) => j !== i && Math.hypot(s[0] - x, s[1] - z) < 2.6);
  let moved = 0;
  spots.forEach((s, i) => {
    if (clearOfGates(s[0], s[1])) return;
    for (let k = 1; k < 900; k++) { const a = k * 2.4, d = 0.6 * Math.sqrt(k) + 1, x = s[0] + Math.cos(a) * d, z = s[1] + Math.sin(a) * d; if (legal(x, z, i)) { s[0] = x; s[1] = z; moved++; return; } }
    s[2] = 0; // no room: not drawn
  });
  // L1: trees on a lead wall's site or between it and the camp are not planted (after the placing above, so the rest of the jungle stays as it was)
  const cleared = ([x, z]) => cragTrails.some(p => distSeg(x, z, p[0][0], p[0][1], p[2][0], p[2][1]) < 4.5) || leads.some(b => Math.hypot(x - b.pos[0], z - b.pos[1]) < 8.5 || distSeg(x, z, camp[0], camp[1], b.marker.x, b.marker.z) < 5);
  const planted = spots.filter(s => !cleared(s)).length;
  const low = mk(treeParts(1.6, 0)), im = new THREE.InstancedMesh(mergeGeometries([tree, low]), toon('vc'), planted), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  shadowRange(im, tree.attributes.position.count, low.attributes.position.count);   // L1c: a coarser crown casts the shadow
  let drawn = 0; spots.forEach(sp => {
    const [x, z, s] = sp; m4.compose(new THREE.Vector3(x, groundHeight(x, z) - 0.1, z), q.setFromEuler(new THREE.Euler(0, R() * 6.28, 0)), new THREE.Vector3(s, s * (0.9 + R() * 0.4), s));
    if (cleared(sp)) return; im.setMatrixAt(drawn, m4); im.setColorAt(drawn++, col.setRGB(1, 1, 1)); if (s) addCollider(x, z, 0.28 * s, 3);
  });
  im.castShadow = im.receiveShadow = true; out.push(im);
  // palms on the beach
  const palmG = palmGeo();
  const pp = [];
  for (let i = 0; i < 30 && pp.length < 14; i++) { const x = -34 + R() * 68, z = 15 + R() * 5.5; if (Math.hypot(x - CX, z - CZ) < 33 && !pp.some(s => Math.hypot(s[0] - x, s[1] - z) < 4)) pp.push([x, z]); }
  const pm = new THREE.InstancedMesh(palmG, toon('vc', { sway: 1 }), pp.length);
  pp.forEach(([x, z], i) => { const s = 0.8 + R() * 0.5; m4.compose(new THREE.Vector3(x, groundHeight(x, z) - 0.1, z), q.setFromEuler(new THREE.Euler((R() - 0.5) * 0.15, R() * 6.28, (R() - 0.5) * 0.15)), new THREE.Vector3(s, s, s)); pm.setMatrixAt(i, m4); addCollider(x, z, 0.25, 3); });
  pm.castShadow = pm.receiveShadow = true; out.push(pm);
  // camp: tents, logs round a fire ring, crash pads
  const parts = [];
  const tent = (x, z, hex, ry) => { const g = new THREE.ConeGeometry(1.9, 1.8, 4, 1); paint(g, hex); T(g, x, groundHeight(x, z) + 0.9, z, 1, 1, 1, 0, 0, ry + Math.PI / 4); parts.push(g); addCollider(x, z, 1.3, 2); };
  tent(-5.5, 5, C.pal.terracotta, 0.4); tent(5.5, 4.5, C.pal.marigold, -0.3);
  const fx = camp[0], fz = camp[1] + 0.5;
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4, x = fx + Math.cos(a) * 2.2, z = fz + Math.sin(a) * 2.2, g = cyl(0.2, 0.2, 1.7, 7, '#8a6f55'); T(g, x, groundHeight(x, z) + 0.2, z, 1, 1, 1, 0, Math.PI / 2, -a); parts.push(g); addCollider(x, z, 0.7, 0.5); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28, g = new THREE.IcosahedronGeometry(0.2, 0); paint(g, '#a9aca0'); T(g, fx + Math.cos(a) * 0.7, groundHeight(fx, fz) + 0.1, fz + Math.sin(a) * 0.7, 1, 0.7, 1); parts.push(g); }
  const emb = new THREE.ConeGeometry(0.3, 0.45, 5); paint(emb, '#d9683c'); T(emb, fx, groundHeight(fx, fz) + 0.22, fz); parts.push(emb); addCollider(fx, fz, 0.8, 0.5);
  [[-2.5, 6.5, C.pal.teal], [3.3, 7.2, C.pal.terracotta]].forEach(([x, z, hex], i) => { const g = new THREE.BoxGeometry(1.8, 0.22, 1.2); paint(g, hex); T(g, x, groundHeight(x, z) + 0.12, z, 1, 1, 1, 0, 0, 0.5 * i - 0.2); parts.push(g); });
  for (const g of gates) { const s = gateParts(g, groundHeight); parts.push(...s.parts); s.colliders.forEach(c => addCollider(...c)); }
  const camp3 = new THREE.Mesh(mk(parts), toon('vc')); camp3.castShadow = camp3.receiveShadow = true; out.push(camp3);
  out.info = { movedTrees: moved, dropped: spots.filter(s => !s[2]).length };
  return out;
}
