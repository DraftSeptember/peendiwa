// O1: one look for the island's ground. The zone grounds (islandGround.js) and the backdrop's terrain (islandBackdrop.js) are drawn by this same shader code, from the
// island's position of each pixel: the same palette (islandField PAL), the same patches, ripples, clover and grain at the same size in metres everywhere, and the same
// paths. So there is no line where a zone's ground meets the backdrop or the next zone. What is not a formula comes from two island-wide maps (islandField bakeGround):
// the paths (0.5 m) and the ground kind (sand / grass / forest weights and how stony, 2 m: the zone's style near a zone, Blender's terrain colour further out).
// The colour work follows islandField groundColor (the A3 / N7 ground) term by term; the fine terms fade out where a pixel covers more ground than they are big (no shimmer).
import * as THREE from 'three';
import { PAL } from './islandField.js';
import { C } from '../config.js';
import { noiseTex } from '../render/toon.js';
import { DET, DET_PARS } from '../render/detailTex.js';

let maps = null;
const tex = m => {
  const t = new THREE.DataTexture(m.data, m.nx, m.nz, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true; return t;
};
// baked: islandField bakeGround's result. Call once before any ground material is drawn (both builders below share the textures and uniforms)
export function setGroundMaps(baked) {
  const box = m => new THREE.Vector4(m.x0, m.z0, 1 / (m.nx * m.cell), 1 / (m.nz * m.cell));
  maps = { gPath: { value: tex(baked.path) }, gKind: { value: tex(baked.kind) }, gPathBox: { value: box(baked.path) }, gKindBox: { value: box(baked.kind) } };
  return maps;
}
export const groundMaps = () => maps;

const c3 = k => `vec3(${PAL[k].map(v => (v / 255).toFixed(4)).join(', ')})`;
const GLSL = `
uniform sampler2D gPath, gKind; uniform vec4 gPathBox, gKindBox;
float gH(vec2 p) { p = mod(p, 289.0); return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); float a = gH(i), b = gH(i + vec2(1.0, 0.0)), c = gH(i + vec2(0.0, 1.0)), d = gH(i + vec2(1.0)); return a + (b - a) * f.x + (c - a) * f.y + (a - b - c + d) * f.x * f.y; }
// the old ground texture's fine terms (one random value per cell, bilinear between texels): the same, as linear value noise (no hard squares up close)
float gL(vec2 p) { vec2 i = floor(p), f = p - i; return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), f.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0)), f.x), f.y); }
vec3 gLin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 gTri(vec2 p, float h, vec3 n, float s, float slope) {
  vec3 a = texture2D(uTG, p * s).rgb; if (slope < 0.3) return a;vec3 w = n * n; w *= w; w /= w.x + w.y + w.z + 1e-4; vec3 b = texture2D(uTG, vec2(p.y, h) * s).rgb, c = texture2D(uTG, vec2(p.x, h) * s).rgb;
  return mix(a, a * w.y + b * w.x + c * w.z, smoothstep(0.3, 0.55, slope));
}
// the ground's colour (linear) at island point p (x, z), h m over the sea, n the surface normal
vec3 groundLook(vec2 p, float h, vec3 n) {
  vec4 K = texture2D(gKind, (p - gKindBox.xy) * gKindBox.zw), PW = texture2D(gPath, (p - gPathBox.xy) * gPathBox.zw);
  float fw = length(fwidth(p)), fine = 1.0 - smoothstep(0.08, 0.3, fw), midOn = 1.0 - smoothstep(0.5, 1.4, fw);
  float rg = gN(p * 2.4 + vec2(3.0, 8.0)) * 0.6 + gN(p * 6.3) * 0.4;
  float path = mix(PW.r, smoothstep(0.34, 0.66, PW.r + (rg - 0.5) * 1.1 * (1.0 - abs(2.0 * PW.r - 1.0))), 0.75), wear = PW.g * path, free = 1.0 - path, ws = K.r, wg = K.g + K.b + 1e-4, stoneK = K.a;
  float L0 = gN(p * 0.045 + vec2(7.0, 3.0)), n2 = gN(p * 0.13 + vec2(1.0, 9.0)), L2 = gN(p * 0.05 + vec2(40.0, 17.0)), L3 = gN(p * 0.07 + vec2(13.0, 2.0)) * 0.7 + n2 * 0.3, L4 = gN(p * 0.09 + vec2(20.0, 5.0));
  float mid = mix(0.5, gN(p * 0.9 + vec2(2.0, 8.0)), midOn), grain = mix(0.5, gL(p * 5.0), fine);
  float hi = smoothstep(0.48, 0.74, L0) * free, lo = smoothstep(0.5, 0.76, L2) * free;
  float slope = sqrt(max(0.0, 1.0 - n.y * n.y)) / max(n.y, 0.05);
  float steep = smoothstep(0.32, 0.95, slope) * free, low = (1.0 - smoothstep(0.4, 2.6, h)) * free, high = smoothstep(6.0, 60.0, h) * free;
  // grass and forest ground
  vec3 g = mix(${c3('grass')}, ${c3('forest')}, K.b / wg);
  g = mix(g, ${c3('grassHi')}, hi * 0.8); g = mix(g, ${c3('grassYel')}, hi * smoothstep(0.55, 0.9, mid) * 0.6); g = mix(g, ${c3('grassLo')}, lo * 0.85);
  g = mix(g, ${c3('moss')}, lo * smoothstep(0.5, 0.9, 1.0 - mid) * 0.4);
  float clover = smoothstep(0.62, 0.76, L4) * mix(0.6, 1.0, K.b / wg) * free, cl = gL(p * 4.5 + vec2(3.0, 9.0));
  g = mix(g, ${c3('clover')}, clover * (0.35 + 0.45 * smoothstep(0.5, 0.62, cl) * fine + 0.225 * (1.0 - fine))); g = mix(g, vec3(0.925, 0.933, 0.871), clover * 0.45 * smoothstep(0.8, 0.86, cl) * fine);
  g = mix(g, ${c3('dry')}, smoothstep(0.7, 0.9, mid) * 0.18 * (1.0 - lo));
  { float pa = gN(p * 0.23 + 31.0), pb = gN(p * 0.34 + 47.0);
    g = mix(g, ${c3('grassYel')}, smoothstep(0.56, 0.8, pa) * 0.4 * free); g = mix(g, ${c3('grassLo')}, smoothstep(0.58, 0.82, pb) * 0.38 * free); }
  float stony = stoneK > 0.004 ? smoothstep(0.46, 0.66, n2 * 0.6 + L0 * 0.4 + (stoneK - 0.5) * 0.25) * free : 0.0;
  g = mix(g, ${c3('stone')}, stony * 0.6); g = mix(g, ${c3('stoneHi')}, stony * smoothstep(0.6, 0.85, mid) * 0.5); g = mix(g, ${c3('stoneLo')}, stony * smoothstep(0.7, 0.78, grain) * 0.5);
  g = mix(g, ${c3('stone')}, steep * 0.55); g = mix(g, ${c3('stoneLo')}, steep * smoothstep(0.7, 1.4, slope) * 0.35); g = mix(g, ${c3('grassLo')}, low * 0.3); g = mix(g, ${c3('dry')}, high * 0.22);
  { float st = smoothstep(0.62, 0.95, slope) * free * (1.0 - ws);
    g = mix(g, mix(${c3('dirtWorn')}, ${c3('dry')}, 0.8), st * 0.62); }
  // sand
  float wet = smoothstep(0.7, 0.05, h + (n2 - 0.5) * 0.5), dune = smoothstep(0.55, 0.7, L3) * free;
  vec3 s = ${c3('sand')}; s = mix(s, ${c3('sandHi')}, hi * 0.7); s = mix(s, ${c3('sandLo')}, lo * 0.7); s = mix(s, ${c3('wet')}, wet * 0.55); s = mix(s, ${c3('duneGrass')}, dune * 0.55);
  s = mix(s, ${c3('sandLo')}, smoothstep(0.62, 0.8, mid) * 0.35); s = mix(s, ${c3('sandLo')}, steep * 0.55); s = mix(s, ${c3('wet')}, low * 0.25);
  vec3 c = mix(g, s, ws / (ws + wg));
  // paths: dusty edge, worn core, flecks (sandy where the ground is sand)
  if (path > 0.003) {
    float sandy = ws / (ws + wg), fk = gL(p * 7.0 + vec2(5.0, 1.0));
    vec3 t = mix(mix(${c3('dirtEdge')}, ${c3('sandHi')}, sandy), mix(${c3('dirt')}, ${c3('trod')}, sandy), smoothstep(0.2, 0.8, path));
    t = mix(t, mix(${c3('dirtWorn')}, ${c3('trodWorn')}, sandy), wear);
    t = mix(t, ${c3('fleckHi')}, 0.3 * smoothstep(0.78, 0.84, fk) * fine); t = mix(t, ${c3('fleckLo')}, 0.3 * smoothstep(0.22, 0.16, fk) * fine);
    c = mix(c, t, min(1.0, path * 1.15));
  }
  // A4: photo detail from three free ground textures (R sand = coast_sand_01, G grass and forest floor = forrest_ground_01, B trail and stones = rocky_trail), two sizes so it never reads as a tile
  { vec3 a = gTri(p, h, n, 0.42, slope), b = gTri(p + vec2(3.4, 5.5), h, n, 0.11, slope), t = mix(a, b, 0.4);
    float d = mix(t.g, t.r, ws / (ws + wg)); d = mix(d, t.b, clamp(max(path * 0.8, stony * 0.7 + steep * 0.8), 0.0, 1.0));
    c *= 1.0 + (d - 0.5) * 0.7 * uDet * (1.0 - 0.6 * smoothstep(0.62, 0.95, slope) * free); }
  c += (grain - 0.5) * 7.0 / 255.0;
  return gLin(clamp(c, 0.0, 1.0));
}
`;
// N7's soft grain and broad drift (render/toon.js lookPatch, ground: the same noise texture and numbers). islandMain puts N7's patch on the zone grounds itself
// (groundLook in toon.js, after they are built); the backdrop's terrain gets the same terms here, so both sides of a seam have them.
const N7 = () => { const G = C.n7.ground; return `
 { vec4 n = texture2D(uN, vGW.xz * 0.37), m = texture2D(uN, vGW.xz * 0.043); float fd = 1.0 - smoothstep(45.0, 140.0, length(vViewPosition));
 diffuseColor.rgb *= 1.0 + ((n.b - 0.5) * ${G.grain.toFixed(2)} + (n.g - 0.5) * ${G.mid.toFixed(2)}) * fd + (m.r - 0.5) * ${G.broad.toFixed(2)}; }`; };
// patch a MeshToonMaterial: its diffuse colour becomes the ground's. off = sea level in the mesh's position.y (the zone ground is absolute, the backdrop over the sea);
// when = a GLSL condition (the backdrop: only its terrain part, which also gets N7's grain: n7), or null for the whole mesh. The varyings use the position attribute:
// island coordinates in both meshes. A patch put on the material later (onBeforeCompile / customProgramCacheKey assigned, as islandMain does with N7's) runs after
// this one instead of replacing it.
export function groundMaterial(mat, { off = 0, when = null, n7 = false, key }) {
  const base = mat.onBeforeCompile, baseKey = mat.customProgramCacheKey;
  let later = null, laterKey = null;
  const own = (sh, r) => {
    base?.call(mat, sh, r);
    Object.assign(sh.uniforms, maps, DET); if (n7) sh.uniforms.uN = { value: noiseTex() };
    sh.vertexShader = 'varying vec3 vGIsl; varying vec3 vGN; varying vec3 vGW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGIsl = position; vGN = normal; vGW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vGIsl; varying vec3 vGN; varying vec3 vGW;\n' + (n7 ? 'uniform sampler2D uN;\n' : '') + DET_PARS + GLSL + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 ${when ? `if (${when}) {` : '{'} diffuseColor.rgb = groundLook(vGIsl.xz, vGIsl.y - ${off.toFixed(3)}, normalize(vGN)); ${n7 ? N7() : ''} }`);
    later?.call(mat, sh, r);
  };
  const ownKey = () => (baseKey && baseKey !== THREE.Material.prototype.customProgramCacheKey ? baseKey.call(mat) : '') + '|o1-ground-' + key + (laterKey ? '|' + laterKey.call(mat) : '');
  Object.defineProperty(mat, 'onBeforeCompile', { get: () => own, set: f => { later = f; }, configurable: true });
  Object.defineProperty(mat, 'customProgramCacheKey', { get: () => ownKey, set: f => { laterKey = f; }, configurable: true });
  return mat;
}
