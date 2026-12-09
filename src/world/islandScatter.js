// A3: ground scatter on the island zones: grass tufts, wildflowers and pebbles. One InstancedMesh (= one draw call) per kind per zone, no shadows cast,
// all of it static after the fill; the wind is in the vertex shader (one time uniform). Where things stand comes from the zone's field (islandField.js):
// tufts on grass and at path edges and rocks, flowers in drifts, pebbles on paths and stony ground. Nothing stands on a walk marker, a link post, a collider's
// keep-clear ring (rocks, pads) or the zone's worn patches; everything shrinks to nothing towards the zone's edge so the backdrop seam stays clean.
import * as THREE from 'three';
import { rng, smoothstep, vnoise } from './noise.js';
import { fieldNew, FLOWER } from './islandField.js';

export const WIND = { t: { value: 0 } };   // seconds; set by the meshes' onBeforeRender (CPU: one float a frame)

// ---- geometry (all coordinates local, base on y = 0, normals up so the blades light like the ground under them)
function tuftGeo() {
  const pos = [], col = [], nor = [], BL = [[0.0, 0.36, 0.14], [1.15, 0.44, 0.18], [2.2, 0.3, 0.12], [3.3, 0.4, 0.2], [4.4, 0.33, 0.13], [5.5, 0.26, 0.1]];
  for (const [a, h, lean] of BL) {
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz * 0.05, pz = dx * 0.05, r0 = 0.035;
    pos.push(dx * r0 + px, 0, dz * r0 + pz, dx * r0 - px, 0, dz * r0 - pz, dx * (r0 + lean), h, dz * (r0 + lean));
    col.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1.12, 1.12, 1.12); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  return geo(pos, col, nor);
}
function flowerGeo() {
  const pos = [], col = [], nor = [], stem = [], H = 0.27, R = 0.07;
  const tri = (a, b, c, color, st) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { col.push(...color); nor.push(0, 1, 0); stem.push(st); } };
  const G = [0.32, 0.55, 0.2], Y = [0.95, 0.76, 0.2], W = [1, 1, 1];
  for (const a of [0, Math.PI / 2]) {   // stem: two crossed slivers
    const dx = Math.cos(a) * 0.01, dz = Math.sin(a) * 0.01;
    tri([-dx, 0, -dz], [dx, 0, dz], [dx, H, dz], G, 1); tri([-dx, 0, -dz], [dx, H, dz], [-dx, H, -dz], G, 1);
  }
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832, b = (k + 1) / 6 * 6.2832; tri([0, H + 0.015, 0], [Math.cos(a) * R, H, Math.sin(a) * R], [Math.cos(b) * R, H, Math.sin(b) * R], W, 0); }   // the flat head
  for (const a of [0, Math.PI / 2]) { const dx = Math.cos(a) * R, dz = Math.sin(a) * R; tri([-dx, H, -dz], [dx, H, dz], [0, H + R * 0.85, 0], W, 0); tri([-dx, H, -dz], [0, H - R * 0.85, 0], [dx, H, dz], W, 0); }   // crossed rhombi, seen from the side
  for (let k = 0; k < 3; k++) { const a = k / 3 * 6.2832, b = (k + 1) / 3 * 6.2832; tri([0, H + 0.03, 0], [Math.cos(a) * 0.026, H + 0.018, Math.sin(a) * 0.026], [Math.cos(b) * 0.026, H + 0.018, Math.sin(b) * 0.026], Y, 1); }   // the yellow eye
  const g = geo(pos, col, nor); g.setAttribute('aStem', new THREE.Float32BufferAttribute(stem, 1)); return g;
}
function geo(pos, col, nor) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
const pebbleGeo = () => new THREE.OctahedronGeometry(1, 0).translate(0, 0.25, 0);

// ---- materials: the same soft-ramp toon as the ground, instance colours, wind and a far shrink in the vertex shader
let mats = null, gradient = null;
export function scatterMaterials(ramp) {
  if (mats) return mats;
  gradient = ramp();
  const base = o => new THREE.MeshToonMaterial({ gradientMap: gradient, side: THREE.DoubleSide, ...o });
  const patch = (m, key, { wind, far, stem }) => {
    m.onBeforeCompile = sh => {
      sh.uniforms.uT = WIND.t;
      sh.vertexShader = (stem ? 'attribute float aStem;\n' : '') + 'uniform float uT;\n' + sh.vertexShader
        .replace('#include <color_vertex>', '#include <color_vertex>' + (stem ? '\n vColor.rgb = mix(vColor.rgb, color.rgb, aStem);' : ''))
        .replace('#include <begin_vertex>', `#include <begin_vertex>
 { vec4 o4 = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float dd = length((modelViewMatrix * o4).xyz);
   transformed *= 1.0 - smoothstep(${far[0].toFixed(1)}, ${far[1].toFixed(1)}, dd);
   ${wind ? `float ph = uT * 1.6 + o4.x * 0.8 + o4.z * 0.55, k = transformed.y * transformed.y * ${wind.toFixed(3)};
   transformed.x += sin(ph) * k + sin(ph * 2.3 + o4.z) * k * 0.3; transformed.z += cos(ph * 0.8 + 1.3) * k * 0.6;` : ''} }`);
      // two-sided blades keep their up normal on the back face, so a tuft lights the same from every side
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
    };
    m.customProgramCacheKey = () => 'a3-' + key; return m;
  };
  mats = {
    tuft: patch(base({ vertexColors: true }), 'tuft', { wind: 0.2, far: [55, 85] }),
    flower: patch(base({ vertexColors: true }), 'flower', { wind: 0.1, far: [42, 62], stem: true }),
    pebble: patch(base({ side: THREE.FrontSide }), 'pebble', { far: [38, 58] }),
  };
  return mats;
}
let geos = null;
const geometries = () => geos || (geos = { tuft: tuftGeo(), flower: flowerGeo(), pebble: pebbleGeo() });

// ---- one zone: empty meshes now (capacity = the style's caps), filled on first draw by fill()
export function makeScatter(field, ramp) {
  const S = field.style, M = scatterMaterials(ramp), G = geometries(), group = new THREE.Group(); group.name = 'scatter-' + field.id;
  const kinds = {};
  for (const [kind, cap] of [['tuft', S.tufts], ['flower', S.flowers], ['pebble', S.pebbles]]) {
    if (!cap) continue;
    const m = new THREE.InstancedMesh(G[kind], M[kind], cap); m.count = 0; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.name = kind + '-' + field.id;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.onBeforeRender = () => { WIND.t.value = performance.now() / 1000; };
    group.add(m); kinds[kind] = m;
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
      return true;
    };
    const nearRock = (x, q) => { let k = 0; for (const c of ctx.colliders) { if (c.h > 12) continue; const d = Math.hypot(x - c.x, q - c.z) - c.r; if (d < 7) k = Math.max(k, 1 - smoothstep(2.5, 7, d)); } return k; };
    const place = (mesh, x, q, y, yaw, sx, sy, color) => {
      const i = mesh.count++; dummy.position.set(x, y, q); dummy.rotation.set(0, yaw, 0); dummy.scale.set(sx, sy, sx); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, color);
    };
    const run = (kind, accept) => {
      const mesh = kinds[kind]; if (!mesh) return;
      const cap = mesh.instanceMatrix.count;
      for (let tries = 0; tries < cap * 14 && mesh.count < cap; tries++) {
        const x = x0 - PAD + r() * W, q = z0 - PAD + r() * Hh, rd = field.rectDist(x, q), fade = 1 - smoothstep(0, PAD, rd);
        if (fade <= 0.02 || !keep(x, q)) continue;
        const y = ctx.height(x, q);
        field.sample(x, q, y - ctx.sea, F);
        accept(x, q, y, fade, F, mesh);
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    };
    run('tuft', (x, q, y, fade, f, mesh) => {
      const edge = smoothstep(0.02, 0.2, f.path) * (1 - smoothstep(0.5, 0.95, f.path)), p = f.grass * (1 - f.path) * (0.42 + 1.3 * edge + 0.9 * nearRock(x, q)) * (0.7 + 0.6 * vnoise(x * 0.35, q * 0.35));
      if (r() > p) return;
      col.copy(tc[Math.floor(r() * tc.length)]); col.offsetHSL(0, 0, (f.hi - f.lo) * 0.07 + (r() - 0.5) * 0.06);
      const s = (0.75 + r() * 0.8) * fade; place(mesh, x, q, y - 0.03, r() * 6.2832, s, s * (0.8 + r() * 0.5), col);
    });
    run('flower', (x, q, y, fade, f, mesh) => {
      if (f.path > 0.02 || r() > f.drift * 0.95 * (0.5 + 0.7 * vnoise(x * 0.5 + 9, q * 0.5))) return;
      const idx = r() < 0.7 ? Math.floor(vnoise(x * 0.13 + 3, q * 0.13 + 8) * fc.length * 0.999) % fc.length : Math.floor(r() * fc.length);
      col.copy(fc[idx]); col.offsetHSL(0, 0, (r() - 0.5) * 0.05);
      const s = (0.8 + r() * 0.6) * fade; place(mesh, x, q, y - 0.02, r() * 6.2832, s, s * (0.8 + r() * 0.5), col);
    });
    run('pebble', (x, q, y, fade, f, mesh) => {
      const p = 0.07 + f.path * 0.55 * (1 - f.path * 0.4) + f.stony * 0.9 + nearRock(x, q) * 0.5 + (field.style.base === 'sand' ? 0.3 : 0);
      if (r() > p) return;
      const g = 0.3 + r() * 0.3, tint = r(); col.setRGB(g, g * (0.94 + tint * 0.05), g * (0.8 + tint * 0.1)); if (field.style.base === 'sand') col.set(r() < 0.5 ? '#e2d4b0' : '#b9a67c').offsetHSL(0, 0, (r() - 0.5) * 0.06);
      const s = (0.05 + r() * r() * 0.16) * fade; place(mesh, x, q, y - 0.012, r() * 6.2832, s * (1 + r() * 0.8), s * (0.55 + r() * 0.5), col);
    });
  }
  return { group, fill, kinds, get filled() { return done; } };
}
