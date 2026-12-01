// Three climbing boulders. Front face = +Z in local space; faceFront(b) gives world pos/normal.
import * as THREE from 'three';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { vnoise, fbm, smoothstep } from './noise.js';

function profile(b, y) { // forward shear of the face at height y (m): slab leans back, overhangs lean out
  const a = Math.tan(b.angle * Math.PI / 180);
  if (b.id === 'easy') return a * y;                                  // slab: top moves back
  if (b.id === 'mid') return a * Math.max(0, y - 0.9) * 1.1;          // vertical, then up to 15 deg over
  return a * Math.max(0, y - 0.8) * 1.15 + 0.25 * Math.sin(Math.min(1, y / b.h) * Math.PI) ; // roof bulge
}
export function boulderGeo(b, seed) {
  const g = new THREE.BoxGeometry(b.w, b.h, b.d, 12, 14, 8);
  const p = g.attributes.position, hx = b.w / 2, hy = b.h / 2, hz = b.d / 2;
  const col = new Float32Array(p.count * 3), tmp = new THREE.Color();
  const cl = new THREE.Color(C.pal.lime), cs = new THREE.Color(C.pal.limeShade), cst = new THREE.Color(C.pal.stain), cg = new THREE.Color(C.pal.leafDark);
  for (let i = 0; i < p.count; i++) {
    let qx = p.getX(i) / hx, qy = p.getY(i) / hy, qz = p.getZ(i) / hz;
    const inf = Math.max(Math.abs(qx), Math.abs(qy), Math.abs(qz)), l2 = Math.hypot(qx, qy, qz) || 1;
    const k = 1 + (inf / l2 - 1) * 0.5;               // round the box towards an ellipsoid
    qx *= k; qy *= k; qz *= k;
    let x = qx * hx, y = (qy * hy) + hy, z = qz * hz;  // y from 0
    const side = qz > 0.5 ? 0.35 : 1;                 // keep the climbing face calm
    const n = (vnoise(x * 0.9 + seed, y * 0.9 + z) - 0.5) * 0.28 * side;
    x += n * 0.6 + (vnoise(y * 1.7 + seed, z) - 0.5) * 0.1; z += n; y = Math.max(0, y + n * 0.3);
    z += profile(b, y);
    if (qz < 0) z -= smoothstep(0, b.h, y) * 0.0;
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = nrm.getY(i);
    const streak = vnoise(x * 1.6 + seed, z * 0.8) * 0.8 + vnoise(x * 4 + seed, 1.7) * 0.3;
    tmp.copy(cl).lerp(cs, smoothstep(0.1, -0.6, ny) * 0.5);
    tmp.lerp(cst, smoothstep(0.55, 0.95, streak) * 0.5 * (0.5 + 0.5 * smoothstep(b.h, 0, y)));
    tmp.lerp(cst, smoothstep(0.7, 0, y) * 0.28);
    if (ny > 0.75 && y > b.h * 0.7) tmp.lerp(cg, 0.7);   // moss/foliage cap on top
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
export function makeBoulders(groundHeight) {
  const list = [];
  C.boulders.forEach((b, i) => {
    const m = new THREE.Mesh(boulderGeo(b, i * 13.7), toon('vc', { pal: 'rock' }));
    const [x, z] = b.pos; m.position.set(x, groundHeight(x, z) - 0.15, z); m.rotation.y = b.yaw;
    m.castShadow = m.receiveShadow = true; m.updateMatrixWorld();
    const f = new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw)); // world front dir
    const marker = new THREE.Vector3(x + f.x * (b.d / 2 + 2.3), 0, z + f.z * (b.d / 2 + 2.3));
    marker.y = groundHeight(marker.x, marker.z);
    list.push({ ...b, mesh: m, front: f, marker });
  });
  return list;
}
// collision circles covering the base footprint
export function boulderColliders(list) {
  const out = [];
  for (const b of list) {
    const right = new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw));
    const n = Math.ceil(b.w / 1.6);
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1) - 0.5) * (b.w - 1.6);
      const r = b.d / 2 + 0.2;
      out.push({ x: b.pos[0] + right.x * t, z: b.pos[1] + right.z * t, r, h: b.h });
    }
  }
  return out;
}
