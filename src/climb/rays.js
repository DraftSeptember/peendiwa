// PERF1: Raycaster.intersectObject(mesh)[0] for a fixed mesh, with the triangles binned once in a 3D grid (the same test, point and distance as THREE.Mesh.raycast).
import * as THREE from 'three';

const CELL = 0.4, key = (i, j, k) => ((i + 512) * 1024 + j + 512) * 1024 + k + 512;

export function rayMesh(mesh) {
  const g = mesh.geometry, P = g.attributes.position.array, I = g.index?.array, T = (I ? I.length : P.length / 3) / 3, bins = new Map(), seen = new Int32Array(T), box = new THREE.Box3();
  const at = i => (I ? I[i] : i) * 3, cell = v => Math.floor(v / CELL);
  for (let t = 0; t < T; t++) {
    const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2), lo = [0, 1, 2].map(k => cell(Math.min(P[a + k], P[b + k], P[c + k]))), hi = [0, 1, 2].map(k => cell(Math.max(P[a + k], P[b + k], P[c + k])));
    for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const q = key(i, j, k); let l = bins.get(q); if (!l) bins.set(q, l = []); l.push(t); }
  }
  g.computeBoundingBox(); box.copy(g.boundingBox).expandByScalar(0.01);
  const inv = new THREE.Matrix4(), ray = new THREE.Ray(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), p = new THREE.Vector3(), w = new THREE.Vector3(), s0 = new THREE.Vector3(), s1 = new THREE.Vector3();
  let stamp = 0;
  // origin, dir: world space -> {distance, point, face: {a, b, c}} of the nearest hit, or null
  return (origin, dir) => {
    inv.copy(mesh.matrixWorld).invert(); ray.origin.copy(origin); ray.direction.copy(dir).normalize(); ray.applyMatrix4(inv);
    // the stretch of the ray inside the mesh's box, walked in short pieces from the near end
    let t0 = 0, t1 = Infinity;
    for (const k of ['x', 'y', 'z']) { const o = ray.origin[k], d = ray.direction[k]; if (Math.abs(d) < 1e-12) { if (o < box.min[k] || o > box.max[k]) return null; continue; } const a = (box.min[k] - o) / d, b = (box.max[k] - o) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (t0 > t1) return null;
    const side = mesh.material.side; let best = Infinity, bt = -1, local = Infinity; const point = new THREE.Vector3(); stamp++;
    for (let s = t0; s <= t1 && local > s; s += CELL) {
      ray.at(s, s0); ray.at(Math.min(t1, s + CELL), s1);
      for (let i = cell(Math.min(s0.x, s1.x) - 1e-4); i <= cell(Math.max(s0.x, s1.x) + 1e-4); i++) for (let j = cell(Math.min(s0.y, s1.y) - 1e-4); j <= cell(Math.max(s0.y, s1.y) + 1e-4); j++) for (let k = cell(Math.min(s0.z, s1.z) - 1e-4); k <= cell(Math.max(s0.z, s1.z) + 1e-4); k++) {
        const l = bins.get(key(i, j, k)); if (!l) continue;
        for (const t of l) {
          if (seen[t] === stamp) continue; seen[t] = stamp;
          vA.fromArray(P, at(t * 3)); vB.fromArray(P, at(t * 3 + 1)); vC.fromArray(P, at(t * 3 + 2));
          const hit = side === THREE.BackSide ? ray.intersectTriangle(vC, vB, vA, true, p) : ray.intersectTriangle(vA, vB, vC, side === THREE.FrontSide, p); if (!hit) continue;
          const lt = p.distanceTo(ray.origin); w.copy(p).applyMatrix4(mesh.matrixWorld); const d = origin.distanceTo(w);
          if (d < best || (d === best && t < bt)) { best = d; bt = t; local = lt; point.copy(w); }
        }
      }
    }
    return bt < 0 ? null : { distance: best, point, face: { a: at(bt * 3) / 3, b: at(bt * 3 + 1) / 3, c: at(bt * 3 + 2) / 3 } };
  };
}
