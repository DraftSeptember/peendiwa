// N6 / VG2: the camp's own mesh (lazy chunk, with the fire and the placer): the tent, the sign, the three logs and the pile of wood as one mesh (one draw call), and the colliders of what
// stands solid in it. It lives in its own file (not in campProps.js, which the start chunk also imports for its geometry helpers) so the start bundle does not carry the tent.
import * as THREE from 'three';
import { groundHeight } from './terrain.js';
import { L } from './campLayout.js';
import { part, tri, solid } from './campProps.js';

// VG2: a thin rope of a 3-sided tube between two points [x, y, z] (local frame), in the colour hex (a few triangles: it merges into the camp's one mesh)
const UPY = new THREE.Vector3(0, 1, 0);
function link(p, q, r, hex) {
  const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), len = d.length(), g = new THREE.CylinderGeometry(r, r, len, 3, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UPY, d.normalize()));
  return part(g, hex, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
}
// VG2: the tent like the goal picture's: brick orange canvas (the shade side a little darker), fold seams, a mustard ridge and mustard door flaps, the door open on its dark inside,
// and guy ropes from the ridge ends and the sides to little pegs in the grass (a thin line each: no extra draw call). local frame: ridge along z, door at +z
function tentParts() {   // 2.3 m wide, 1.45 m high, 2.3 m long
  const a = 1.15, H = 1.45, Lz = 2.3, s = Math.hypot(a, H), phi = Math.atan2(H, a), sn = Math.sin(phi), cs = Math.cos(phi), P = [];
  const BR = '#b4552a', BRS = '#a14a25', SEAM = '#8f3f1f', MUST = '#dba92f', ROPE = '#dcc79a', PEG = '#8a6f55';
  P.push(part(new THREE.BoxGeometry(s, 0.05, Lz), BR, a / 2, H / 2, 0, 0, 0, -phi), part(new THREE.BoxGeometry(s, 0.05, Lz), BRS, -a / 2, H / 2, 0, 0, 0, phi));
  for (const z of [-0.65, 0.05, 0.75]) {   // fold seams down the slopes
    P.push(part(new THREE.BoxGeometry(s, 0.02, 0.05), SEAM, a / 2 + 0.03 * sn, H / 2 + 0.03 * cs, z, 0, 0, -phi), part(new THREE.BoxGeometry(s, 0.02, 0.05), SEAM, -a / 2 - 0.03 * sn, H / 2 + 0.03 * cs, z, 0, 0, phi));
  }
  P.push(tri([-a, 0, -Lz / 2], [a, 0, -Lz / 2], [0, H, -Lz / 2], '#8f4222'));   // back wall
  P.push(part(new THREE.BoxGeometry(2 * a - 0.15, 0.04, Lz - 0.1), '#7a5a3c', 0, 0.03, 0));   // floor
  P.push(part(new THREE.CylinderGeometry(0.035, 0.035, Lz + 0.7, 5), '#8a6f55', 0, H + 0.02, 0.1, 0, Math.PI / 2));   // ridge pole sticks out a little
  P.push(part(new THREE.BoxGeometry(0.3, 0.07, Lz + 0.02), MUST, 0, H - 0.02, 0, 0, 0, 0));   // a mustard stripe along the ridge
  const zf = Lz / 2;
  P.push(tri([-a, 0, zf - 0.04], [a, 0, zf - 0.04], [0, H, zf - 0.04], BRS));   // the front gable, canvas
  P.push(tri([-0.5, 0, zf - 0.02], [0.5, 0, zf - 0.02], [0.18, H - 0.06, zf - 0.02], '#3a2518'), tri([-0.5, 0, zf - 0.02], [0.18, H - 0.06, zf - 0.02], [-0.18, H - 0.06, zf - 0.02], '#3a2518'));   // the door, open on the dark
  for (const sd of [-1, 1]) P.push(tri([sd * a, 0, zf], [sd * 0.18, H - 0.06, zf], [sd * 0.5, 0.0, zf], MUST));   // the door flaps, tied back
  P.push(part(new THREE.ConeGeometry(0.13, 0.4, 4), '#d9683c', 0, H + 0.25, -zf + 0.05));   // a small pennant on the ridge's end
  // guy ropes: the ridge ends out to pegs (along the ridge), and each side from the slope's upper third out to a peg
  for (const sz of [-1, 1]) { const e = [0, H + 0.02, sz * (zf + 0.35)], g = [0, 0.1, sz * (zf + 1.35)]; P.push(link(e, g, 0.012, ROPE), link([g[0], 0.02, g[2]], [g[0] + 0.05, 0.3, g[2] + sz * 0.05], 0.03, PEG)); }
  for (const sx of [-1, 1]) for (const z of [-0.7, 0.7]) { const e = [sx * a * 0.55, H * 0.45, z], g = [sx * (a + 0.95), 0.1, z * 1.5]; P.push(link(e, g, 0.012, ROPE), link([g[0], 0.02, g[2]], [g[0] + sx * 0.05, 0.3, g[2]], 0.03, PEG)); }
  return P;
}
function signParts() { return [part(new THREE.CylinderGeometry(0.06, 0.08, 1.45, 6), '#8a6f55', 0, 0.72, 0), part(new THREE.BoxGeometry(0.95, 0.32, 0.06), '#d8c08f', 0, 1.25, 0.03), part(new THREE.BoxGeometry(1.0, 0.05, 0.08), '#8a6f55', 0, 1.43, 0.03), part(new THREE.ConeGeometry(0.13, 0.2, 4), '#f2b441', 0, 1.6, 0)]; }
function logParts() {   // a seat log lies along local x; its top is 0.38 m up
  return [part(new THREE.CylinderGeometry(0.19, 0.19, 1.4, 7), '#8a6f55', 0, 0.19, 0, 0, 0, Math.PI / 2), ...[-1, 1].map(s => part(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 7), '#d8c08f', s * 0.705, 0.19, 0, 0, 0, Math.PI / 2))];
}
function woodPile() { const P = []; for (let i = 0; i < 6; i++) { const row = i < 3 ? 0 : 1, k = i < 3 ? i : i - 3; P.push(part(new THREE.CylinderGeometry(0.09, 0.09, 0.95, 6), i % 2 ? '#8a6f55' : '#9a7d5f', (k - (row ? 0.5 : 1)) * 0.2, 0.1 + row * 0.17, 0, Math.PI / 2 + (i % 3 - 1) * 0.05, 0, Math.PI / 2)); } return P; }

// the camp's own mesh, and the colliders of what stands solid in it (the tent, the sign, the pile of wood)
export function buildCamp(group, colliders) {
  // O1: each stands 3 cm into the ground where it is lowest under its footprint (a ring of r m round it), so no edge of it floats
  const low = (x, z, r) => { let m = groundHeight(x, z); for (const f of [0.5, 1]) for (let a = 0; a < 16; a++) m = Math.min(m, groundHeight(x + Math.cos(a * Math.PI / 8) * r * f, z + Math.sin(a * Math.PI / 8) * r * f)); return m - 0.03; };
  const at = (parts, x, z, yaw = 0, r = 0.3) => { const y = low(x, z, r); return parts.map(g => g.clone().rotateY(yaw).translate(x, y, z)); };
  const P = [...at(tentParts(), L.tent[0], L.tent[1], L.tentYaw, 1.7), ...at(signParts(), L.sign[0], L.sign[1], -0.35, 0.1), ...at(woodPile(), L.wood[0], L.wood[1], 0.5, 0.65)];
  for (const s of L.seats) P.push(...at(logParts(), s.x, s.z, s.log, 0.85));
  group.add(solid(P, 'my-camp'));
  colliders.push({ x: L.tent[0], z: L.tent[1], r: 1.55, h: 2 }, { x: L.sign[0], z: L.sign[1], r: 0.3, h: 2 }, { x: L.wood[0], z: L.wood[1], r: 0.6, h: 1 });
}
