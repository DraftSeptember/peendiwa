// N6: the things My Camp is made of (lazy chunk with the fire, the placer and the buttons): the small geometry helpers every piece uses (one vertex colour per piece, pieces merge into one
// mesh). The camp's own mesh (tent, sign, logs, wood pile) is world/campBuild.js (lazy).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ramp } from '../render/toon.js';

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
