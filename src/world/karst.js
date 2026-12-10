import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { vnoise, smoothstep, rng } from './noise.js';
import { HUB_GAP_DEG } from './gen/hub.js';   // P3: not layout.js (that pulls the sector generator into the start JS)

export function pillar(cx, cz, y0, R, H, seed, cap = true, sr = 16, sh = 12, amp = 1) {
  const g = new THREE.CylinderGeometry(1, 1, 1, sr, sh, false); g.deleteAttribute('uv');
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i)), t = p.getY(i) + 0.5, cap0 = p.getY(i) > 0.499;
    let r = R * (1 + amp * 0.2 * Math.sin(t * 5 + seed) + amp * 0.25 * (vnoise(Math.cos(a) * 2 + seed, Math.sin(a) * 2 + t * 2.5) - 0.5));
    r *= 1 + 0.07 * Math.sin(a * 7 + seed) + 0.1 * smoothstep(0.6, 0.92, t) - 0.35 * smoothstep(0.93, 1, t) + 0.25 * smoothstep(0.12, 0, t);
    if (cap0) r *= 0.0 + (Math.hypot(p.getX(i), p.getZ(i)) > 0 ? 1 : 0);
    p.setXYZ(i, cx + Math.cos(a) * r * (cap0 ? Math.hypot(p.getX(i), p.getZ(i)) : 1), y0 + t * H, cz + Math.sin(a) * r * (cap0 ? Math.hypot(p.getX(i), p.getZ(i)) : 1));
  }
  g.computeVertexNormals();
  const nr = g.attributes.normal, c = new THREE.Color(), L = new THREE.Color(C.pal.lime), S = new THREE.Color(C.pal.limeShade), T = new THREE.Color(C.pal.stain), G = new THREE.Color(C.pal.leafDark), G2 = new THREE.Color(C.pal.leaf);
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i) - cz, p.getX(i) - cx), t = (p.getY(i) - y0) / H, ny = nr.getY(i);
    c.copy(L).lerp(S, smoothstep(0.9, 0.3, Math.abs(ny) < 0.5 ? 0.6 + Math.sin(a * 1 + seed) * 0.3 : 0.9) * 0.5);
    c.lerp(S, smoothstep(0.0, -0.5, ny) * 0.9);
    const streak = vnoise(a * 4 + seed, 3.3) * 0.7 + vnoise(a * 11 + seed, t * 1.5) * 0.3;
    c.lerp(T, smoothstep(0.55, 0.9, streak) * 0.65 * (1 - t * 0.5));
    c.lerp(G, smoothstep(0.18, 0.02, t) * 0.55 + (cap ? smoothstep(0.6, 0.9, ny) * smoothstep(0.85, 0.97, t) : 0));
    if (cap && t > 0.94 && ny > 0.4) c.lerp(G2, 0.8);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
// L4: the back mountain, behind the camp and the Drip Cave pass (away from the sea): two front buttresses (the long lead lines climb them, world/gen/leadFaces.js) under a summit and two shoulders.
// [x, z, radius, top (world y), shape variation]. Merged into the ring's mesh (no extra draw call); kept out of `pillars`, so the L1b faces are as before
const BACK = [[-5.2, -54.5, 8.2, 29.6, 0.35], [3.2, -55, 8.4, 31.6, 0.35], [-1, -68, 12.5, 49, 0.8], [-14.5, -68, 9.5, 40, 1], [12.5, -69, 10, 37, 1]];
function makeBackMassif(addCollider) {
  return BACK.map(([x, z, rad, top, amp], i) => { const y0 = -3, g = pillar(x, z, y0, rad, top - y0, 17 + i * 7.3, true, i < 2 ? 18 : 14, i < 2 ? 16 : 12, amp); addCollider(x, z, rad * 0.75); return { deg: 'b' + i, x, z, rad, top, g }; });
}
// L1c: triangles no camera can ever see the front of are left out. Eyes: within `reach` of (CX, CZ), y 0..top. Default: the camp's cameras (walk area plus camera distance) for the ring
// and the back mountain (the pillars' far sides and feet); the clouds travel with the camera (reach: its height only)
export function trimUnseen(mesh, reach = 47, top = 36, [CX, CZ] = C.world.center) {
  const g = mesh.geometry, p = g.attributes.position, ix = g.index.array, keep = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e = new THREE.Vector3();
  for (let i = 0; i < ix.length; i += 3) {
    a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); c.fromBufferAttribute(p, ix[i + 2]);
    n.subVectors(b, a).cross(e.subVectors(c, a)).normalize();
    if (n.x * (CX - a.x) + n.z * (CZ - a.z) + reach * Math.hypot(n.x, n.z) + Math.max(0, n.y * top) - n.y * a.y > 0) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  }
  g.setIndex(keep);
}
export function makeKarst(groundHeight, addCollider) {
  const r = rng(7), geos = [], pillars = [], [CX, CZ] = C.world.center;
  for (let deg = -22; deg <= 202; deg += 9) {
    const a = deg * Math.PI / 180, R = 51 + (r() - 0.5) * 5, x = CX + Math.cos(a) * R, z = CZ - Math.sin(a) * R;
    const edge = Math.min(1, Math.min(deg + 22, 202 - deg) / 40), H = (13 + r() * 14) * (0.4 + 0.6 * edge), rad = 7 + r() * 4;
    const ps = r() * 50;
    if (HUB_GAP_DEG.includes(deg)) continue; // gate gaps
    const y0 = groundHeight(x, z) - 4, g = pillar(x, z, y0, rad, H + 4, ps); geos.push(g); pillars.push({ deg, x, z, rad, top: y0 + H + 4, g });
    addCollider(x, z, rad * 0.8);
  }
  const massif = makeBackMassif(addCollider);
  const m = new THREE.Mesh(mergeGeometries([...geos, ...massif.map(p => p.g)]), toon('vc', { pal: 'rock' })); m.receiveShadow = true;
  const isl = [];
  [[40, 110, 7, 14], [-60, 150, 10, 26], [95, 190, 12, 22], [-120, 230, 14, 30], [10, 260, 9, 12], [150, 90, 8, 18], [-150, 80, 9, 20]].forEach(([x, z, R, H], i) => isl.push(pillar(x, z, -6, R, H + 6, i * 9 + 1)));
  const im = new THREE.Mesh(mergeGeometries(isl), toon('vc', { pal: 'rock' }));
  m.userData.massif = massif; m.userData.pillars = pillars;   // L1b: world/gen/leadFaces.js puts the lead routes on these
  return [m, im];
}
