// G-I2 / G-I4: the whole island as ONE far mesh, shown behind every island scene. Geometry is in island coordinates (m, Y up, +X east, +Z south, sea y = 0).
// G-I4: the island now comes from Blender (docs/world/BLENDER_ISLAND.md): the ground height is height.bin (2 m grid, bilinear), the far mesh is backdrop.bin
// (terrain on an 8 m grid, the Monolith, the rocks) plus the far trees (islandTrees.js) and the props (islandProps.js). setIslandData() takes the files once
// (islandMain.js fetches them, the node checks read them from disk). The part of the island a scene builds for real is cut out in the shader (setHide).
import * as THREE from 'three';
import { ramp } from '../render/toon.js';
import { islandModel, readHeight, readBackdrop } from './island.js';
import { bakeGround } from './islandField.js';
import { smoothstep, lerp } from './noise.js';
import { setGroundMaps, groundMaps, groundMaterial } from './groundLook.js';

export const ISLAND_FOG = { near: 250, far: 1400 };   // the G-I2 debug view's fog; the game's air haze is C.light (A1)
const HIDE_MARGIN = 10, HIDE_UP = 25, SEA_CELL = -2.5, BOXES = 4;   // N1: up to BOXES zones are cut out at once (the open island streams its zones)
// parts of the far mesh: what cuts each one out (cut point = the vertex for the ground and the Monolith, the base of a tree, the foot of a prop)
export const PART = { ground: 0, mono: 1, tree: 2, rock: 3, prop: 4 };
// A3 colour keys the zone ground fades into at the cut (islandField STYLE.edge); G-I4: the ground's seam now takes the backdrop's own colour (backdropColor)
export const BACKDROP_COL = { sand: '#d9c79b', grass: '#829a5f', forest: '#6a8a4c' };

let HF = null, BK = null;
export function setIslandData({ height, backdrop }) { HF = height instanceof ArrayBuffer ? readHeight(height) : height; BK = backdrop instanceof ArrayBuffer ? readBackdrop(backdrop) : backdrop; }
export const islandData = () => ({ height: HF, backdrop: BK });

// ground height of the island (Blender's terrain: no Monolith, rocks or trees) at island (x, z); outside the grid its edge (open sea floor)
export function islandHeight(D, x, z) {
  const { nx, nz, x0, z0, cell, h } = HF, fx = Math.min(nx - 1.0001, Math.max(0, (x - x0) / cell)), fz = Math.min(nz - 1.0001, Math.max(0, (z - z0) / cell));
  const i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = j * nx + i;
  return (h[k] * (1 - u) + h[k + 1] * u) * (1 - w) + (h[k + nx] * (1 - u) + h[k + nx + 1] * u) * w;
}

// what a scene builds for real and the backdrop leaves out, as boxes [min, max] of [x, y, z] in island coords:
//   ground: cuts the terrain and the props (a full-height column), mono: cuts only the Monolith (a pitch its band, the summit its top).
//   G-I4: a land zone no longer cuts the Monolith (no zone builds its own part of it yet: the foot of the wall stays whole until G-I3b3); its trees are cut by the
//   zone's own tree box (islandTrees.js nearTrees), handed to cutFor.
export function hideBoxFor(model, id) {
  const z = model.zone(id); if (!z) return null;
  if (z.pitch) {
    const pf = model.data.pitchFace, p = z.pitch;
    return { ground: null, mono: [[pf.center[0] - pf.width / 2 - 5, p.base - 5, pf.center[1] - 15], [pf.center[0] + pf.width / 2 + 5, p.base + p.length + 5, pf.center[1] + 10]] };
  }
  const [x0, z0, x1, z1] = z.rect, m = HIDE_MARGIN;
  if (id === 'summit') return { ground: null, mono: [[x0 - m, z.groundY - HIDE_UP, z0 - m], [x1 + m, 1e4, z1 + m]] };
  return { ground: [[x0 - m, -1e4, z0 - m], [x1 + m, 1e4, z1 + m]], mono: null };
}
// the backdrop terrain's own height at a point (its 8 m grid, the same two triangles per cell as the mesh), or null where it has no cell (open sea).
// The zone ground tucks under it at the cut, so no sea or sky shows between the two.
const cellAt = (x, z) => {
  const G = BK.grid, fx = (x - G.x0) / G.cell, fz = (z - G.z0) / G.cell, i = Math.floor(fx), j = Math.floor(fz);
  return i < 0 || j < 0 || i >= G.nx - 1 || j >= G.nz - 1 ? null : { G, i, j, u: fx - i, w: fz - j, k: j * G.nx + i };
};
export function backdropHeight(D, x, z) {
  const c = cellAt(x, z); if (!c) return null;
  const { G: { h, nx }, k, u, w } = c, ha = h[k], hb = h[k + 1], hc = h[k + nx + 1], hd = h[k + nx];
  if (Math.max(ha, hb, hc, hd) < SEA_CELL) return null;
  return u + w <= 1 ? ha + u * (hb - ha) + w * (hd - ha) : hc + (1 - u) * (hd - hc) + (1 - w) * (hb - hc);
}
// its colour there (sRGB 0..255 into out), bilinear over the grid points
export function backdropColor(x, z, out) {
  const c = cellAt(x, z); if (!c) return null;
  const { G: { rgb, nx }, k, u, w } = c, wt = [(1 - u) * (1 - w), u * (1 - w), (1 - u) * w, u * w], ks = [k, k + 1, k + nx, k + nx + 1];
  for (let a = 0; a < 3; a++) out[a] = ks.reduce((s, q, i) => s + rgb[q * 3 + a] * wt[i], 0);
  return out;
}
// O1: the island's ground normal (smooth: from the terrain grid's height, central differences), interpolated over the same two triangles per cell as the mesh.
// The backdrop's terrain uses it per vertex and the zone ground blends to it at its seam, so the two light the same where they meet.
let GN = null;
const gridNormals = () => {
  if (GN) return GN; const { nx, nz, cell, h } = BK.grid; GN = new Float32Array(nx * nz * 3);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const H = (a, b) => h[Math.min(nz - 1, Math.max(0, b)) * nx + Math.min(nx - 1, Math.max(0, a))], dx = (H(i + 1, j) - H(i - 1, j)) / (2 * cell), dz = (H(i, j + 1) - H(i, j - 1)) / (2 * cell), l = Math.hypot(dx, 1, dz), k = (j * nx + i) * 3;
    GN[k] = -dx / l; GN[k + 1] = 1 / l; GN[k + 2] = -dz / l;
  }
  return GN;
};
export function backdropNormal(x, z, out) {
  const c = cellAt(x, z); if (!c) return null; const N = gridNormals(), { G: { nx }, k, u, w } = c;
  const tri = u + w <= 1 ? [[k, 1 - u - w], [k + 1, u], [k + nx, w]] : [[k + nx + 1, u + w - 1], [k + nx, 1 - u], [k + 1, 1 - w]];
  out[0] = out[1] = out[2] = 0; for (const [q, f] of tri) for (let a = 0; a < 3; a++) out[a] += N[q * 3 + a] * f;
  const l = Math.hypot(out[0], out[1], out[2]) || 1; out[0] /= l; out[1] /= l; out[2] /= l; return out;
}
// O1: the ground maps (islandField bakeGround: paths, ground kind), baked once from island.json, the zones' rects and Blender's terrain colour
export function ensureGround(D) {
  if (groundMaps()) return groundMaps();
  const model = islandModel(D), zones = D.zones.filter(z => z.id !== 'summit').map(z => model.zone(z.id)).filter(z => z?.rect);
  return setGroundMaps(bakeGround(D, zones, (x, z, out) => backdropColor(x, z, out), (x, z) => islandHeight(D, x, z)));
}
// D1: where a water zone's flat ledge is (island.json zones[].ledge): its whole rectangle, but between from..to only the strip west of x (and the spurs out to spurX,
// where the rope ladders hang): the sea cliffs of the deep water solo rise straight from deep water in front of it
export function onLedge(D, id, x, q) {
  const L = D.zones.find(z => z.id === id)?.ledge; if (!L || q <= L.from || q >= L.to || x <= L.x) return true;
  return x <= L.spurX && L.spurs.some(([a, b]) => q >= a && q <= b);
}
// O1: the walk height of the open island, the same function as islandMain.js ground() (which the game sets with setGround, after the island files are read): the island's
// own height inside the zones (Azure's ledge raised over the sea), blending to the backdrop's low-poly surface 5..10 m outside them. The props and trees are settled on it
// when their files are read (islandProps.js, islandTrees.js), before islandMain has made its own. land: the zones that are built (not the summit).
export function walkGround(D, sea) {
  const model = islandModel(D), land = D.zones.filter(z => z.id !== 'summit').map(z => model.zone(z.id)), ledges = land.filter(z => z.water && z.groundY <= 0);
  const inR = (z, x, q) => x >= z.rect[0] && x <= z.rect[2] && q >= z.rect[1] && q <= z.rect[3];   // B3: edges included: the zone ground has vertices on them (Azure ledge: the drawn ledge stopped 2 m short of the walk height)
  const gap = (r, x, q) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - q, 0, q - r[3]));
  const raw = (x, q) => { let h = islandHeight(D, x, q); for (const z of ledges) if (inR(z, x, q) && onLedge(D, z.id, x, q)) h = Math.max(h, z.groundY + 0.4); return h + sea; };
  const near = (x, q) => { let d = 1e9; for (const z of land) d = Math.min(d, gap(z.rect, x, q)); return d; };
  const ground = (x, q) => { const h = raw(x, q), d = near(x, q); if (d <= 5) return h; const t = smoothstep(5, 10, d), hb = backdropHeight(D, x, q); return hb === null ? h - 0.3 * t : lerp(h, hb + sea - 0.05, t); };
  return { raw, ground, near, land };
}
export const inBox = (q, b) => !!b && q[0] > b[0][0] && q[0] < b[1][0] && q[1] > b[0][1] && q[1] < b[1][1] && q[2] > b[0][2] && q[2] < b[1][2];
// is an island point cut out of the backdrop for this scene (part: 'mono' for the Monolith, anything else for the rest)
export const hiddenAt = (h, q, part) => !!h && inBox(q, part === 'mono' ? h.mono : h.ground);

const _v = new THREE.Vector3(), _pv = new THREE.Matrix4(), _fr = new THREE.Frustum();   // P3 (mesh.cull)
// the far mesh: the terrain cells that reach over the sea floor, the blocks of backdrop.bin, and `extra` pieces ({ pos, col, cut, part }: far trees, props)
export function buildBackdropGeometry(D, extra = []) {
  const G = BK.grid, { nx, nz, x0, z0, cell, h, rgb } = G, stats = { terrain: 0, monolith: 0, rocks: 0, trees: 0, props: 0 };
  const nt = (nx - 1) * (nz - 1) * 2, ext = BK.blocks.reduce((s, b) => s + b.block.tris, 0) + extra.reduce((s, e) => s + e.pos.length / 9, 0), N = (nt + ext) * 3;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), cut = new Float32Array(N * 3), part = new Float32Array(N); let n = 0;
  const lin = c => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const LUT = Array.from({ length: 256 }, (_, i) => lin(i));
  const GNm = gridNormals(), nor = new Float32Array(nt * 9);   // O1: the terrain's smooth normals, put back after computeVertexNormals (which makes them flat)
  const vert = (i, j) => { const k = j * nx + i, o = n * 3; nor.set(GNm.subarray(k * 3, k * 3 + 3), o); pos[o] = cut[o] = x0 + i * cell; pos[o + 1] = cut[o + 1] = h[k]; pos[o + 2] = cut[o + 2] = z0 + j * cell; for (let a = 0; a < 3; a++) col[o + a] = LUT[rgb[k * 3 + a]]; part[n++] = PART.ground; };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i; if (Math.max(h[k], h[k + 1], h[k + nx], h[k + nx + 1]) < SEA_CELL) continue;
    vert(i, j); vert(i, j + 1); vert(i + 1, j); vert(i + 1, j); vert(i, j + 1); vert(i + 1, j + 1); stats.terrain += 2;
  }
  const put = (p, c, ct, pt, key) => {
    pos.set(p, n * 3); col.set(c, n * 3); if (ct) cut.set(ct, n * 3); else cut.set(p, n * 3);
    part.fill(pt, n, n + p.length / 3); n += p.length / 3; stats[key] += p.length / 9;
  };
  for (const b of BK.blocks) put(b.block.pos, b.block.col, null, b.part, b.part === PART.mono ? 'monolith' : 'rocks');
  for (const e of extra) put(e.pos, e.col, e.cut, e.part, e.part === PART.tree ? 'trees' : 'props');
  const g = new THREE.BufferGeometry(), sub = a => a.subarray(0, n * (a === part ? 1 : 3));
  g.setAttribute('position', new THREE.BufferAttribute(sub(pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(sub(col), 3));
  g.setAttribute('cutp', new THREE.BufferAttribute(sub(cut), 3)); g.setAttribute('part', new THREE.BufferAttribute(sub(part), 1));
  g.computeVertexNormals(); g.computeBoundingSphere();   // not indexed: one normal per triangle = flat low-poly shading
  g.attributes.normal.array.set(nor.subarray(0, stats.terrain * 9));   // O1: but the terrain is smooth, like the zone ground it meets
  stats.tris = n / 3; stats.backdrop = stats.terrain + stats.monolith + stats.rocks;
  return { geometry: g, stats };
}

// the mesh: flat soft-ramp toon shading, vertex colours, the scene fog, and the scene's hide boxes (setHide) cut out in the fragment shader
export function makeBackdrop(D, extra) {
  const model = islandModel(D), { geometry, stats } = buildBackdropGeometry(D, extra), v3 = () => ({ value: new THREE.Vector3() });
  const arr = () => ({ value: Array.from({ length: BOXES }, () => new THREE.Vector3()) });
  const U = { gMin: arr(), gMax: arr(), mMin: v3(), mMax: v3(), tMin: arr(), tMax: arr() };
  ensureGround(D);
  const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp() });   // A1: the same soft ramp, lights and haze as the zone ground
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute float part; attribute vec3 cutp; varying vec3 vCut; varying float vPart;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCut = cutp; vPart = part;');
    sh.fragmentShader = `uniform vec3 gMin[${BOXES}], gMax[${BOXES}], tMin[${BOXES}], tMax[${BOXES}], mMin, mMax; varying vec3 vCut; varying float vPart;\n` + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
 if (vPart > 0.5 && vPart < 1.5) { if (all(greaterThan(vCut, mMin)) && all(lessThan(vCut, mMax))) discard; }
 else if (vPart < 2.5 || vPart > 3.5) {
   for (int i = 0; i < ${BOXES}; i++) {
     vec3 lo = vPart > 1.5 && vPart < 2.5 ? tMin[i] : gMin[i], hi = vPart > 1.5 && vPart < 2.5 ? tMax[i] : gMax[i];
     if (all(greaterThan(vCut, lo)) && all(lessThan(vCut, hi))) discard;
   }
 }`);
  };
  mat.customProgramCacheKey = () => 'island-backdrop-n1';
  groundMaterial(mat, { off: 0, when: 'vPart < 0.5', n7: true, key: 'backdrop' });   // O1: its terrain is drawn by the zone ground's own shader (groundLook.js)
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = 'islandBackdrop'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;   // O1: shadows land on it too (you walk on it between zones)
  mesh.userData.stats = stats;
  const put = (lo, hi, b) => { if (b) { lo.value.set(...b[0]); hi.value.set(...b[1]); } else { lo.value.set(0, 0, 0); hi.value.set(0, 0, 0); } };   // an empty box hides nothing
  const putN = (lo, hi, boxes) => { for (let i = 0; i < BOXES; i++) { const b = boxes[i]; if (b) { lo.value[i].set(...b[0]); hi.value[i].set(...b[1]); } else { lo.value[i].set(0, 0, 0); hi.value[i].set(0, 0, 0); } } };
  // ---- P3: draw only the backdrop's tiles in view, without the triangles a cut-out box hides whole (they were discarded in the fragment shader: triangles with no
  // pixels). An index of the triangles left goes to the GPU when that set changes. islandMain calls mesh.cull(camera) from scene.onBeforeRender (every render, its own
  // camera); until then (islandDebug) the mesh draws whole. A tile is dropped only when its box is wholly outside the view, a triangle only when its three corners are
  // inside a box it is cut by (the box is convex: every fragment of it was discarded), so no pixel changes. Rays (trails occl) still see the whole mesh.
  {
    const TILE = 16, P = geometry.attributes.position.array, CP = geometry.attributes.cutp.array, PT = geometry.attributes.part.array, nTri = P.length / 9, tiles = new Map();
    for (let t = 0; t < nTri; t++) {
      const o = t * 9, x = (P[o] + P[o + 3] + P[o + 6]) / 3, z = (P[o + 2] + P[o + 5] + P[o + 8]) / 3, key = Math.floor(x / TILE) + ',' + Math.floor(z / TILE);
      let T = tiles.get(key); if (!T) tiles.set(key, T = { tris: [], box: new THREE.Box3() });
      T.tris.push(t); for (let v = 0; v < 9; v += 3) T.box.expandByPoint(_v.set(P[o + v], P[o + v + 1], P[o + v + 2]));
    }
    const TL = [...tiles.values()].map(T => ({ tris: Uint32Array.from(T.tris), box: T.box, live: null })), idx = new THREE.BufferAttribute(new Uint32Array(nTri * 3), 1);
    idx.setUsage(THREE.DynamicDrawUsage); let hideV = 0, shownV = -1, last = null, lastCam = null; const vis = new Uint8Array(TL.length), was = new Uint8Array(TL.length), wb = new THREE.Box3();
    const inB = (lo, hi, o) => CP[o] > lo.x && CP[o] < hi.x && CP[o + 1] > lo.y && CP[o + 1] < hi.y && CP[o + 2] > lo.z && CP[o + 2] < hi.z;
    const cutBy = (lo, hi, t) => inB(lo, hi, t * 9) && inB(lo, hi, t * 9 + 3) && inB(lo, hi, t * 9 + 6);
    const dead = t => {   // the shader's rule (onBeforeCompile above), for a whole triangle
      const p = PT[t * 3]; if (p > 0.5 && p < 1.5) return cutBy(U.mMin.value, U.mMax.value, t); if (p > 2.5 && p < 3.5) return false;
      const lo = p > 1.5 && p < 2.5 ? U.tMin.value : U.gMin.value, hi = p > 1.5 && p < 2.5 ? U.tMax.value : U.gMax.value;
      for (let i = 0; i < BOXES; i++) if (cutBy(lo[i], hi[i], t)) return true; return false;
    };
    mesh.cull = camera => {
      if (hideV !== shownV) { shownV = hideV; for (const T of TL) T.live = T.tris.filter(t => !dead(t)); last = null; }
      _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv);
      let same = last !== null && lastCam === camera;
      for (let i = 0; i < TL.length; i++) { vis[i] = TL[i].live.length && _fr.intersectsBox(wb.copy(TL[i].box).applyMatrix4(mesh.matrixWorld)) ? 1 : 0; if (vis[i] !== was[i]) same = false; }
      if (same) return; was.set(vis); lastCam = camera; last = 1;
      const a = idx.array; let n = 0;
      for (let i = 0; i < TL.length; i++) if (vis[i]) for (const t of TL[i].live) { a[n] = t * 3; a[n + 1] = t * 3 + 1; a[n + 2] = t * 3 + 2; n += 3; }
      if (geometry.index !== idx) geometry.setIndex(idx);
      idx.clearUpdateRanges(); idx.addUpdateRange(0, n); idx.needsUpdate = true; geometry.setDrawRange(0, n);
    };
    const ray = mesh.raycast.bind(mesh);
    mesh.raycast = (rc, out) => { const ix = geometry.index, dr = geometry.drawRange.count; geometry.index = null; geometry.drawRange.count = Infinity; ray(rc, out); geometry.index = ix; geometry.drawRange.count = dr; };
    mesh.hideChanged = () => { hideV++; };
  }
  mesh.setHide = (h, trees) => { mesh.hideChanged(); putN(U.gMin, U.gMax, h?.ground ? [h.ground] : []); put(U.mMin, U.mMax, h?.mono); putN(U.tMin, U.tMax, (trees || h?.ground) ? [trees || h.ground] : []); };
  // place the island for a scene: the zone centre goes to the scene origin, sea level to seaY, and that scene's own part is cut out
  mesh.showFor = (id, seaY = 0) => { const z = model.zone(id); mesh.position.set(-z.center[0], seaY, -z.center[1]); mesh.setHide(hideBoxFor(model, id)); };
  // the game (islandMain.js) keeps island coords in the scene: only sea level moves, and the scene's own part is cut out (trees: the zone's tree box)
  mesh.cutFor = (id, seaY = 0, trees) => { mesh.position.set(0, seaY, 0); mesh.setHide(hideBoxFor(model, id), trees); };
  // N1: several zones at once: list = [{ id, trees }] (the zones that are built for real right now; at most BOXES, the rest is ignored)
  mesh.cutMany = (list, seaY = 0) => {
    mesh.position.set(0, seaY, 0); const g = [], t = [];
    for (const { id, trees } of list.slice(0, BOXES)) { const h = hideBoxFor(model, id); if (h?.ground) { g.push(h.ground); t.push(trees || h.ground); } }
    putN(U.gMin, U.gMax, g); putN(U.tMin, U.tMax, t); put(U.mMin, U.mMax, null); mesh.hideChanged();
  };
  return mesh;
}
