import * as THREE from 'three';
import { C } from '../config.js';
let grad;
// A1 soft painterly ramp (replaces the hard 3 steps 170/215/255): sun light by n.l as two soft bands, each blended over a short width,
// so the turn into shade reads as a brush edge, not a hard toon step or a full smooth gradient. Floor > 0: shade is never only ambient.
// Used by toon() and by the island ground and backdrop (same ramp, so zone and backdrop meet without a shading seam).
export function ramp() {
  if (grad) return grad;
  const N = 64, d = new Uint8Array(N * 4), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < N; i++) { const c = (i + 0.5) / N, v = 0.08 + 0.42 * ss(0.44, 0.53, c) + 0.5 * ss(0.58, 0.7, c); d.fill(Math.round(v * 255), i * 4, i * 4 + 3); d[i * 4 + 3] = 255; }
  grad = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat);
  grad.minFilter = grad.magFilter = THREE.LinearFilter; grad.needsUpdate = true; return grad;
}
const gradient = ramp;
const cache = new Map();
export const SWAY = { value: 0 };   // W1: phase of the palm sway (main.js runs it, faster in wind)
// Flat-cel palette: vertex colours are snapped to the nearest entry per fragment (hard edges between ground types).
const PALL = ['#f0dfb8','#c9a56e','#5f9b4c','#3f7a45','#7db25a','#e9e2cf','#a9aca0','#8a6f55','#eef6ea','#d8c08f','#9fc7a8','#6b4f3a','#d9683c','#f2b441','#2fa3a0'];
const ROCK = ['#e9e2cf','#a9aca0','#8a6f55','#3f7a45','#5f9b4c'];
// biome variants: vertex colours are classified by the base list, then painted with the swapped colour
const swap = (base, m) => ({ in: base, out: base.map(h => m[h] ?? h) });
const DRIP = { '#a9aca0': '#8f93a8' }; // only the shade side of rock turns cool; limestone, stain, floor and foliage keep the base colours
// A1: limestone in sun reads golden-cream, not white (the warm sun does most of it; the base colour moves a little towards ochre)
const WARM = { '#e9e2cf': '#ebdfc2' };
const PALS = {
  rock: swap(ROCK, WARM),
  ground: swap(PALL, {}),
  garden: swap(PALL, { '#5f9b4c': '#6ba642', '#3f7a45': '#397833', '#7db25a': '#a6c653', '#c9a56e': '#bb915b' }),
  rockGarden: swap(ROCK, { '#e9e2cf': '#e8e3c8', '#a9aca0': '#8fa877', '#3f7a45': '#397833', '#5f9b4c': '#6ba642' }),
  shell: swap(PALL, { '#f0dfb8': '#fcf0c8', '#c9a56e': '#e6c78a', '#d8c08f': '#e9d59d', '#e9e2cf': '#f4eeda' }),
  rockShell: swap(ROCK, { '#e9e2cf': '#f3ecd6', '#a9aca0': '#b5b4a0' }),
  drip: swap(PALL, DRIP),
  rockDrip: swap(ROCK, DRIP),
  cave: swap(['#e9e2cf', '#8f93a8', '#767a9c', '#6aa9ad', '#8a6f55', '#5f9b4c', '#3f7a45'], {}),
};
function snapPatch(sh, P) {
  const PAL = P.in;
  const vecs = l => l.map(h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; }).join(',');
  const arr = vecs(P.in), out = vecs(P.out);
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
#ifdef USE_COLOR
 { const vec3 PAL[${PAL.length}] = vec3[${PAL.length}](${arr}); const vec3 OUTC[${PAL.length}] = vec3[${PAL.length}](${out}); vec3 bc=OUTC[0]; float bd=9.; for(int i=0;i<${PAL.length};i++){ vec3 d=vColor.rgb-PAL[i]; float dd=dot(d,d); if(dd<bd){bd=dd;bc=OUTC[i];} } diffuseColor.rgb*=bc; }
#endif`);
}
// palms bend more towards the crown; each instance a little out of step (colour pass only: the shadow stays put)
function swayPatch(sh) {
  sh.uniforms.uSway = SWAY;
  sh.vertexShader = 'uniform float uSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 { float h = clamp(position.y / 4.6, 0.0, 1.2), ph = uSway + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4; transformed.x += sin(ph) * ${C.cond.sway.amp.toFixed(3)} * h * h; transformed.z += sin(ph * 0.8 + 1.3) * ${(C.cond.sway.amp / 2).toFixed(3)} * h * h; }`);
}
// soft-ramp toon material (A1); colour string or 'vc' for vertex colours (white base).
export function toon(color = '#ffffff', opts = {}) {
  const key = color + JSON.stringify(opts); const pal = opts.pal || 'ground', sway = opts.sway; opts = { ...opts }; delete opts.pal; delete opts.sway;
  let m = cache.get(key); if (m) return m;
  m = new THREE.MeshToonMaterial({ color: color === 'vc' ? '#ffffff' : color, gradientMap: gradient(), vertexColors: color === 'vc', ...opts });
  if (color === 'vc') { m.onBeforeCompile = sh => { snapPatch(sh, PALS[pal]); if (sway) swayPatch(sh); }; m.customProgramCacheKey = () => 'snap-' + pal + (sway ? '-sway' : ''); }
  cache.set(key, m); return m;
}
