// V1: the A1 clouds (what main drew before the graphics overhaul), kept for ?v1=0 (the before shots). Loaded only then (a lazy chunk).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './noise.js';
export function oldClouds(g, SUN) {
  // A1 cumulus: a wide flat-bottomed base of puffs with a taller heap on top; vertex colour = soft light from the sun side and from above
  // (lit tops warm white, undersides blue-grey). One merged mesh, unlit, one draw call as before.
  const r = rng(11), geos = [], LIT = new THREE.Color('#fffbf2'), RIM = new THREE.Color('#fff0d6'), SH = new THREE.Color('#a7b5c9'), c = new THREE.Color(), n = new THREE.Vector3();
  const puff = (x, y, z, rx, ry, rz, flat) => {
    const s = new THREE.SphereGeometry(1, 9, 6); s.deleteAttribute('uv'); const p = s.attributes.position, nn = s.attributes.normal, col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const yy = Math.max(p.getY(k), flat); n.set(nn.getX(k), nn.getY(k), nn.getZ(k));
      const li = Math.min(1, Math.max(0, 0.45 + 0.55 * n.y + 0.35 * n.dot(SUN)));
      c.copy(SH).lerp(LIT, li * li * (3 - 2 * li)); if (n.dot(SUN) > 0.5) c.lerp(RIM, (n.dot(SUN) - 0.5) * 0.5); c.toArray(col, k * 3);
      p.setXYZ(k, x + p.getX(k) * rx, y + yy * ry, z + p.getZ(k) * rz);
    }
    s.deleteAttribute('normal'); s.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(s);
  };
  const cl = [];   // P3: where each cloud's puffs start in geos
  for (let i = 0; i < 14; i++) {
    cl.push(geos.length); const a = (i < 9 ? (-165 + i * 16 + r() * 8) * Math.PI / 180 : (i - 9) / 5 * 6.283 + 0.5), d = 560 + r() * 260, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = d * Math.tan((14 + r() * 22) * Math.PI / 180), sc = 70 + r() * 60;
    const tx = Math.cos(a + 1.57), tz = Math.sin(a + 1.57), heap = 2 + Math.floor(r() * 3);
    for (let j = 0; j < 4; j++) { const o = (j - 1.5) * sc * 0.6; puff(cx + tx * o, cy, cz + tz * o, sc * (0.55 + 0.2 * r()), sc * 0.32, sc * 0.5, -0.2); }   // base
    for (let j = 0; j < heap; j++) { const o = (j - (heap - 1) / 2) * sc * 0.55 + (r() - 0.5) * sc * 0.3, rr = sc * (0.42 + 0.22 * r()); puff(cx + tx * o, cy + sc * (0.25 + 0.2 * r()), cz + tz * o, rr, rr * 0.85, rr * 0.8, -0.35); }   // heap
  }
  const clouds = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); clouds.renderOrder = -1; g.add(clouds);
  // P3: only the clouds in view are drawn (a cloud is a run of the merged index; the run of each cloud in view goes to the GPU when that set changes). A cloud is
  // left out only when its bounding sphere is wholly outside the view: no pixel changes (most views see 4..6 of the 14). islandMain calls g.cull(camera) before each render.
  {
    const ix = clouds.geometry.index, full = ix.array.slice(), runs = [], sp = new THREE.Sphere(), box = new THREE.Box3(), pv = new THREE.Matrix4(), fr = new THREE.Frustum(); cl.push(geos.length);
    let at = 0; for (let i = 0; i + 1 < cl.length; i++) { box.makeEmpty(); let n = 0; for (let j = cl[i]; j < cl[i + 1]; j++) { geos[j].computeBoundingBox(); box.union(geos[j].boundingBox); n += geos[j].index.count; } runs.push({ start: at, count: n, sphere: box.getBoundingSphere(new THREE.Sphere()) }); at += n; }
    ix.setUsage(THREE.DynamicDrawUsage); const vis = new Uint8Array(runs.length), was = new Uint8Array(runs.length).fill(2);
    g.cull = camera => {
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pv); let same = true;
      for (let i = 0; i < runs.length; i++) { vis[i] = fr.intersectsSphere(sp.copy(runs[i].sphere).applyMatrix4(clouds.matrixWorld)) ? 1 : 0; if (vis[i] !== was[i]) same = false; }
      if (same) return; was.set(vis); let n = 0;
      for (let i = 0; i < runs.length; i++) if (vis[i]) { ix.array.set(full.subarray(runs[i].start, runs[i].start + runs[i].count), n); n += runs[i].count; }
      ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; clouds.geometry.setDrawRange(0, n);
    };
  }
}
