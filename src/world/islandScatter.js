// A3: ground scatter on the island zones: grass tufts, wildflowers and pebbles. One InstancedMesh (= one draw call) per kind per zone, no shadows cast,
// all of it static after the fill; the wind is in the vertex shader (one time uniform). Where things stand comes from the zone's field (islandField.js):
// tufts on grass and at path edges and rocks, flowers in drifts, pebbles on paths and stony ground. Nothing stands on a walk marker, a link post, a collider's
// keep-clear ring (rocks, pads) or the zone's worn patches; everything shrinks to nothing towards the zone's edge so the backdrop seam stays clean.
import * as THREE from 'three';
import { rng, smoothstep, vnoise } from './noise.js';
import { fieldNew, FLOWER, TUFT_K } from './islandField.js';
import { walkTop } from './walkways.js';   // B3
import { colliders as ALLC } from './colliders.js';   // VG1: the island's colliders, for the flowers' late clean-up
import { windPatch } from './wind.js';   // N7: the wind (direction, gusts, the hero parting the grass) is world/wind.js now; life.js advances it
const KIT = await import('./treeKit.js');   // V2: the bush clump's model (the same small chunk as the trees')

// ---- geometry (all coordinates local, base on y = 0, normals up so the blades light like the ground under them)
function tuftGeo() {   // V2: a tall tuft: five blades fanned out and bent over, dark at the foot, light and a little yellow at the tips (3 triangles a blade)
  const pos = [], col = [], nor = [], BL = [[0.0, 0.64, 0.3, 1], [1.26, 0.54, 0.34, 0.8], [2.5, 0.74, 0.26, 1.15], [3.8, 0.5, 0.36, 0.9], [5.05, 0.68, 0.3, 1.1]];
  for (const [a, h, lean, tone] of BL) {
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, r0 = 0.03, w = 0.065;
    const at = (d, y, k) => [dx * d + px * k, y, dz * d + pz * k], P = [at(r0, 0, -w), at(r0, 0, w), at(r0 + lean * 0.5, h * 0.58, -w * 0.62), at(r0 + lean * 0.5, h * 0.58, w * 0.62), at(r0 + lean, h, 0)], C = [0.42, 0.42, 0.8, 0.8, 1.2].map(v => v * tone);
    for (const [i, j, k] of [[0, 1, 2], [1, 3, 2], [2, 3, 4]]) for (const q of [i, j, k]) { pos.push(...P[q]); col.push(C[q], C[q], C[q] * (q === 4 ? 0.86 : 1)); nor.push(0, 1, 0); }
  }
  return geo(pos, col, nor);
}
function flowerGeo() {
  const pos = [], col = [], nor = [], stem = [], H = 0.27, R = 0.07;
  const tri = (a, b, c, color, st) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { col.push(...color); nor.push(0, 1, 0); stem.push(st); } };
  const G = [0.32, 0.55, 0.2], Y = [0.95, 0.76, 0.2], W = [1, 1, 1];
  { const dx = 0.01; tri([-dx, 0, 0], [dx, 0, 0], [dx, H, 0], G, 1); tri([-dx, 0, 0], [dx, H, 0], [-dx, H, 0], G, 1); }   // stem: one sliver (VG1: the crossed second one cost 2 tris of 17 on 500 flowers)
  for (let k = 0; k < 5; k++) { const a = k / 5 * 6.2832, b = (k + 1) / 5 * 6.2832; tri([0, H + 0.015, 0], [Math.cos(a) * R, H, Math.sin(a) * R], [Math.cos(b) * R, H, Math.sin(b) * R], W, 0); }   // the flat head
  for (const a of [0, Math.PI / 2]) { const dx = Math.cos(a) * R, dz = Math.sin(a) * R; tri([-dx, H, -dz], [dx, H, dz], [0, H + R * 0.85, 0], W, 0); tri([-dx, H, -dz], [0, H - R * 0.85, 0], [dx, H, dz], W, 0); }   // crossed rhombi, seen from the side
  tri([0, H + 0.03, 0], [0.03, H + 0.018, -0.017], [-0.03, H + 0.018, -0.017], Y, 1);   // the yellow eye
  const g = geo(pos, col, nor); g.setAttribute('aStem', new THREE.Float32BufferAttribute(stem, 1)); return g;
}
function geo(pos, col, nor) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
const pebbleGeo = () => new THREE.OctahedronGeometry(1, 0).translate(0, 0.25, 0);
const bushGeo = () => { const m = KIT.bushModel(), g = geo(m.pos, m.col, m.nor); return g; };   // V2: three clumps of leaves (60 triangles), smooth normals

// ---- materials: the same soft-ramp toon as the ground, instance colours, wind and a far shrink in the vertex shader
let mats = null, gradient = null;
export function scatterMaterials(ramp) {
  if (mats) return mats;
  gradient = ramp();
  const base = o => new THREE.MeshToonMaterial({ gradientMap: gradient, side: THREE.DoubleSide, ...o });
  const patch = (m, key, { wind, far, stem }) => {
    m.onBeforeCompile = sh => {
      if (stem) sh.vertexShader = 'attribute float aStem;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = mix(vColor.rgb, color.rgb, aStem);');
      if (wind) windPatch(sh, wind);   // N7: sway along the wind, the wave rolling through it, the hero's push, and the far shrink
      else sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 { float dd = length((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz); transformed *= 1.0 - smoothstep(${far[0].toFixed(1)}, ${far[1].toFixed(1)}, dd); }`);
      // two-sided blades keep their up normal on the back face, so a tuft lights the same from every side
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    };
    m.customProgramCacheKey = () => 'a3-' + key; return m;
  };
  mats = {
    tuft: patch(base({ vertexColors: true }), 'tuft', { wind: { amp: 0.24, h0: 0.55, push: 1, far: [44, 66] } }),
    bush: patch(base({ vertexColors: true, side: THREE.FrontSide }), 'bush', { wind: { amp: 0.1, h0: 0.25, push: 0.9, far: [48, 70] } }),
    flower: patch(base({ vertexColors: true }), 'flower', { wind: { amp: 0.1, h0: 0.27, push: 0.8, far: [32, 48] }, stem: true }),
    pebble: patch(base({ side: THREE.FrontSide }), 'pebble', { far: [38, 58] }),
  };
  return mats;
}
let geos = null;
const geometries = () => geos || (geos = { tuft: tuftGeo(), flower: flowerGeo(), pebble: pebbleGeo(), bush: bushGeo() });

// ---- one zone: empty meshes now (capacity = the style's caps), filled on first draw by fill()
export function makeScatter(field, ramp) {
  const S = field.style, M = scatterMaterials(ramp), G = geometries(), group = new THREE.Group(); group.name = 'scatter-' + field.id;
  const kinds = {};
  for (const [kind, cap] of [['tuft', Math.round(S.tufts * TUFT_K)], ['flower', S.flowers], ['pebble', S.pebbles], ['bush', S.bushes]]) {
    if (!cap) continue;
    const m = new THREE.InstancedMesh(G[kind], M[kind], cap); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.name = kind + '-' + field.id;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);    group.add(m); kinds[kind] = m; SCAT.push(m);
  }
  let done = false;
  // fill(ctx): ctx = { height(x, z) -> y, sea, colliders: [{x, z, r, h}], markers: [[x, z]] (walk marker rings), seed }
  function fill(ctx) {
    if (done) return; done = true;
    const r = rng(ctx.seed), F = fieldNew(), [x0, z0, x1, z1] = field.rect, PAD = 5.5, W = x1 - x0 + 2 * PAD, Hh = z1 - z0 + 2 * PAD;
    const dummy = new THREE.Object3D(), col = new THREE.Color(), tc = S.tuft.map(h => new THREE.Color(h)), fc = FLOWER.map(h => new THREE.Color(h));
    const keep = (x, q) => {   // false where nothing may stand
      for (const c of ctx.colliders) { const d = Math.hypot(x - c.x, q - c.z); if (d < c.r + (c.h < 12 ? 2.5 : 0.7)) return false; }
      for (const [mx, mz] of ctx.markers) if (Math.hypot(x - mx, q - mz) < 1.7) return false;
      for (const [px, pz] of field.posts) if (Math.hypot(x - px, q - pz) < 0.9) return false;
      const deck = walkTop(x, q); if (deck > -Infinity && deck > ctx.height(x, q) - 0.1) return false;   // B3: no grass or pebbles on the planks (pier, ramps, decks)
      return true;
    };
    // V2: how close a rock (a prop or a boulder: h < 12) and a tree trunk (h >= 12 and thin) stand, 0..1 each: the tall grass, the flowers and the bushes crowd round both (the goal's rock feet and tree feet)
    const NR = { rock: 0, trunk: 0 };
    const near = (x, q) => {
      let k = 0, t = 0;
      for (const c of ctx.colliders) {
        const d = Math.hypot(x - c.x, q - c.z) - c.r;
        if (c.h < 12) { if (d < 7) k = Math.max(k, 1 - smoothstep(2.5, 7, d)); } else if (c.r < 3.5 && d < 4) t = Math.max(t, 1 - smoothstep(0.7, 4, d));
      }
      NR.rock = k; NR.trunk = t; return NR;
    };
    const nearRock = (x, q) => near(x, q).rock;
    const place = (mesh, x, q, y, yaw, sx, sy, color) => {
      const i = mesh.count++; dummy.position.set(x, y, q); dummy.rotation.set(0, yaw, 0); dummy.scale.set(sx, sy, sx); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, color);
    };
    // V2: a point just beside a trail (1.0-2.1 m from its middle line), for the grass and flowers that show the path in a forest where the open ground is thin
    const segs = field.trail.filter(([ax, az, bx, bz]) => Math.max(ax, bx) > x0 - PAD && Math.min(ax, bx) < x1 + PAD && Math.max(az, bz) > z0 - PAD && Math.min(az, bz) < z1 + PAD), segLen = segs.map(([ax, az, bx, bz]) => Math.hypot(bx - ax, bz - az)), segSum = segLen.reduce((a, b) => a + b, 0);
    const edgePt = o => {   // V2: a point 1.0-2.1 m beside a trail's middle line: the grass and flowers that show the path in a forest, where the open ground is thin
      let u = r() * segSum, k = 0; while (k < segs.length - 1 && u > segLen[k]) u -= segLen[k++];
      const [ax, az, bx, bz] = segs[k], L = segLen[k] || 1, t = u / L, s = (r() < 0.5 ? -1 : 1) * (1 + r() * 1.1);
      o[0] = ax + (bx - ax) * t - s * (bz - az) / L; o[1] = az + (bz - az) * t + s * (bx - ax) / L;
    };
    const run = (kind, accept, tries = 14, edgeFrac = 0) => {
      const mesh = kinds[kind]; if (!mesh) return;
      const cap = mesh.instanceMatrix.count, ep = [0, 0];
      for (let n = 0; n < cap * tries && mesh.count < cap; n++) {
        let x, q; if (edgeFrac && segSum > 0 && r() < edgeFrac) { edgePt(ep); x = ep[0]; q = ep[1]; } else { x = x0 - PAD + r() * W; q = z0 - PAD + r() * Hh; }
        const rd = field.rectDist(x, q), fade = 1 - smoothstep(0, PAD, rd);
        if (fade <= 0.02 || !keep(x, q)) continue;
        const y = ctx.height(x, q);
        field.sample(x, q, y - ctx.sea, F);
        accept(x, q, y, fade, F, mesh);
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      const n = mesh.count; mesh.userData.all = { mat: mesh.instanceMatrix.array.slice(0, n * 16), col: mesh.instanceColor.array.slice(0, n * 3), n, kind };   // P3: the full set (cullScatter draws the part in view)
    };
    run('tuft', (x, q, y, fade, f, mesh) => {
      const edge = smoothstep(0.02, 0.2, f.path) * (1 - smoothstep(0.5, 0.95, f.path)), nr = near(x, q), p = (1 - f.path) * (f.grass * (0.18 + 1.1 * nr.rock + 1.1 * nr.trunk) + 3.2 * edge * (0.45 + 0.8 * f.grass)) * (0.55 + 0.9 * vnoise(x * 0.35, q * 0.35));   // the path's edge shows even in the forest (its grass is thin)
      if (r() > p) return;
      col.copy(tc[Math.floor(r() * tc.length)]); col.offsetHSL((r() - 0.5) * 0.03, 0, (f.hi - f.lo) * 0.07 + (r() - 0.5) * 0.08);
      const s = (0.8 + r() * 0.7) * fade; place(mesh, x, q, y - 0.03, r() * 6.2832, s, s * (0.8 + r() * 0.5), col);
    }, 14, 0.3);
    run('flower', (x, q, y, fade, f, mesh) => {   // V2: in drifts, and a few more where the grass crowds a path's edge, a rock's foot and a tree's
      const edge = smoothstep(0.02, 0.2, f.path) * (1 - smoothstep(0.5, 0.95, f.path)), nr = near(x, q), p = f.drift * 0.95 * (0.5 + 0.7 * vnoise(x * 0.5 + 9, q * 0.5)) + (f.grass * 0.2 * (nr.rock + nr.trunk) + 0.5 * edge) * vnoise(x * 0.9 + 4, q * 0.9);
      if (f.path > 0.35 || r() > p || Math.hypot(x - field.spawn[0], q - field.spawn[1]) < 2.4) return;   // VG1: none on the spawn (the late colliders: pruneFlowers)
      const idx = r() < 0.7 ? Math.floor(vnoise(x * 0.13 + 3, q * 0.13 + 8) * fc.length * 0.999) % fc.length : Math.floor(r() * fc.length);
      col.copy(fc[idx]); col.offsetHSL(0, 0, (r() - 0.5) * 0.05);
      const s = (1.3 + r() * 0.9) * fade; place(mesh, x, q, y - 0.02, r() * 6.2832, s, s * (0.8 + r() * 0.5), col);
    }, 14, 0.25);
    const bushAt = [];   // V2: the bushes: round the feet of trees and rocks and along the zone's edge, never on a path, never within 2 m of one another
    run('bush', (x, q, y, fade, f, mesh) => {
      if (f.path > 0.01 || f.grass < 0.3 || f.slope > 0.6) return;
      for (const [sx, sz, sr] of field.spots) if (Math.hypot(x - sx, q - sz) < sr + 2.2) return;
      for (const c of ctx.colliders) if (Math.hypot(x - c.x, q - c.z) < c.r + (c.h < 12 ? 1.6 : 0.9)) return;
      if (bushAt.some(b => Math.hypot(b[0] - x, b[1] - q) < 2.6)) return;
      const nr = near(x, q);
      if (r() > f.grass * (0.03 + 0.75 * nr.trunk + 0.5 * nr.rock) * (0.5 + vnoise(x * 0.2 + 3, q * 0.2 + 1))) return;
      bushAt.push([x, q]); col.setRGB(0.9 + r() * 0.25, 1, 0.9);
      const s = (5.2 + r() * 3.4) * fade; place(mesh, x, q, y - 0.08, r() * 6.2832, s, s * (0.8 + r() * 0.5), col);
    }, 80);
    run('pebble', (x, q, y, fade, f, mesh) => {
      const p = 0.07 + f.path * 0.55 * (1 - f.path * 0.4) + f.stony * 0.9 + nearRock(x, q) * 0.5 + (field.style.base === 'sand' ? 0.3 : 0);
      if (r() > p) return;
      const g = 0.3 + r() * 0.3, tint = r(); col.setRGB(g, g * (0.94 + tint * 0.05), g * (0.8 + tint * 0.1)); if (field.style.base === 'sand') col.set(r() < 0.5 ? '#e2d4b0' : '#b9a67c').offsetHSL(0, 0, (r() - 0.5) * 0.06);
      const s = (0.05 + r() * r() * 0.16) * fade; place(mesh, x, q, y - 0.012, r() * 6.2832, s * (1 + r() * 0.8), s * (0.55 + r() * 0.5), col);
    });
  }
  return { group, fill, kinds, get filled() { return done; } };
}

// ---- P3: each kind draws only its instances in the camera's view and nearer than its far shrink (the vertex shader scales an instance to nothing past
// FAR), so nothing on screen changes: the ones behind the camera or past FAR were triangles with no pixels (Basecamp: ~10k of its 22k).
// islandMain calls this from scene.onBeforeRender, before three uploads the buffers, for every render with its own camera (the game, photos, the hero view).
// The arrays are refilled when the camera has moved 0.5 m or turned 2 degrees; the margin (0.5 m + 5% of the distance) covers that lag.
// The full set stays in mesh.userData.all (the butterflies pick their flowers from it).
const SCAT = [], FAR = { tuft: 66, flower: 48, pebble: 58, bush: 70 }, RAD = { tuft: 1.3, flower: 0.9, pebble: 0.6, bush: 1.8 }, COS2 = Math.cos(2 * Math.PI / 180);
const _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere(), _dir = new THREE.Vector3();
const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
// VG1: a flower keeps 2.6 m clear of every rock, prop and pad that stands when the zone is drawn. The zone's fill sees the colliders that exist at its first draw; the ones added after
// (the camp's tent and fire, ledges, pitch boulders, a pad you put down) are met here: when the list has grown, the flowers within 2.6 m of a new low collider are dropped (a few per zone).
let prune = null; import('./scatterPrune.js').then(q => prune = q.pruneFlowers);   // the clean-up is a chunk of its own (scatterPrune.js: it imports nothing, the start chunk is at its limit); until it has loaded nothing is pruned
export function cullScatter(camera) {
  let ready = false; const e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], pe = camera.projectionMatrix.elements;
  for (const m of SCAT) {
    const A = m.userData.all; if (!A || !shown(m)) continue;
    if (prune && A.kind === 'flower' && A.pl !== ALLC.length) { A.pl = ALLC.length; prune(A, ALLC); }
    if (!ready) { camera.getWorldDirection(_dir); _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv); ready = true; }
    const c = m.userData.cam || (m.userData.cam = {});
    if (c.cam === camera && c.n === A.n && Math.hypot(cx - c.x, cy - c.y, cz - c.z) < 0.5 && _dir.x * c.dx + _dir.y * c.dy + _dir.z * c.dz > COS2 && c.p0 === pe[0] && c.p5 === pe[5]) continue;
    Object.assign(c, { cam: camera, n: A.n, x: cx, y: cy, z: cz, dx: _dir.x, dy: _dir.y, dz: _dir.z, p0: pe[0], p5: pe[5] });
    const far = FAR[A.kind] + 1, rad = RAD[A.kind] + 0.5, dst = m.instanceMatrix.array, dc = m.instanceColor.array; let k = 0;
    for (let i = 0; i < A.n; i++) {
      const j = i * 16, x = A.mat[j + 12], y = A.mat[j + 13], z = A.mat[j + 14], d = Math.hypot(x - cx, y - cy, z - cz); if (d > far) continue;
      _sp.center.set(x, y, z); _sp.radius = rad + d * 0.05; if (!_fr.intersectsSphere(_sp)) continue;
      dst.set(A.mat.subarray(j, j + 16), k * 16); dc.set(A.col.subarray(i * 3, i * 3 + 3), k * 3); k++;
    }
    m.count = k;
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, k * 16); m.instanceMatrix.needsUpdate = true;
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, k * 3); m.instanceColor.needsUpdate = true;
  }
}
