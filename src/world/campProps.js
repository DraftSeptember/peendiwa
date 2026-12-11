// N6: the things My Camp is made of (lazy chunk with the fire, the placer and the buttons): the small geometry helpers every piece uses (one vertex colour per piece, pieces merge into one
// mesh), and the tent, the sign, the three logs and the pile of wood as one mesh (one draw call).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ramp } from '../render/toon.js';
import { groundHeight } from './terrain.js';
import { L } from './campLayout.js';

// ---- small geometry helpers (shared with the lazy chunk): every piece gets one vertex colour, then pieces merge into one geometry
export function part(g, hex, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv');
  g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z);
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
export const tri = (a, b, c, hex) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); g.computeVertexNormals(); return part(g, hex); };
let mat = null;
export const propMat = () => (mat ||= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp(), side: THREE.DoubleSide }));
export const solid = (parts, name) => { const m = new THREE.Mesh(mergeGeometries(parts), propMat()); m.castShadow = m.receiveShadow = true; if (name) m.name = name; return m; };

function tentParts() {   // local frame: ridge along z, door at +z; 2.3 m wide, 1.45 m high, 2.3 m long
  const a = 1.15, H = 1.45, Lz = 2.3, s = Math.hypot(a, H), phi = Math.atan2(H, a), P = [];
  P.push(part(new THREE.BoxGeometry(s, 0.05, Lz), '#2fa3a0', a / 2, H / 2, 0, 0, 0, -phi), part(new THREE.BoxGeometry(s, 0.05, Lz), '#2a9794', -a / 2, H / 2, 0, 0, 0, phi));
  P.push(tri([-a, 0, -Lz / 2], [a, 0, -Lz / 2], [0, H, -Lz / 2], '#23807e'));   // back wall
  P.push(part(new THREE.BoxGeometry(2 * a - 0.15, 0.04, Lz - 0.1), '#7a5a3c', 0, 0.03, 0));   // floor
  P.push(part(new THREE.CylinderGeometry(0.035, 0.035, Lz + 0.7, 5), '#8a6f55', 0, H + 0.02, 0.1, 0, Math.PI / 2));   // ridge pole sticks out a little
  P.push(part(new THREE.BoxGeometry(0.36, 0.07, Lz + 0.02), '#f4ecd8', 0, H - 0.02, 0, 0, 0, 0));   // cream stripe along the ridge
  for (const sd of [-1, 1]) P.push(tri([sd * a, 0, Lz / 2], [sd * 0.18, H - 0.06, Lz / 2], [sd * 0.5, 0.0, Lz / 2], '#f2b441'));   // the door flaps, tied back
  P.push(part(new THREE.ConeGeometry(0.13, 0.4, 4), '#d9683c', 0, H + 0.25, -Lz / 2 + 0.05));   // a small pennant on the ridge's end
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
