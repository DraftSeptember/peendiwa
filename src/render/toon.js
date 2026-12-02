import * as THREE from 'three';
let grad;
function gradient() {
  if (grad) return grad;
  grad = new THREE.DataTexture(new Uint8Array([170,170,170,255, 215,215,215,255, 255,255,255,255]), 3, 1, THREE.RGBAFormat);
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true; return grad;
}
const cache = new Map();
// Flat-cel palette: vertex colours are snapped to the nearest entry per fragment (hard edges between ground types).
const PALL = ['#f0dfb8','#c9a56e','#5f9b4c','#3f7a45','#7db25a','#e9e2cf','#a9aca0','#8a6f55','#eef6ea','#d8c08f','#9fc7a8','#6b4f3a','#d9683c','#f2b441','#2fa3a0'];
const ROCK = ['#e9e2cf','#a9aca0','#8a6f55','#3f7a45','#5f9b4c'];
// biome variants: vertex colours are classified by the base list, then painted with the swapped colour
const swap = (base, m) => ({ in: base, out: base.map(h => m[h] ?? h) });
const DRIP = { '#f0dfb8': '#dccfd0', '#c9a56e': '#b8988c', '#5f9b4c': '#4e9a86', '#3f7a45': '#35706a', '#7db25a': '#6fb39a', '#e9e2cf': '#dcd5dc', '#a9aca0': '#8f93a8', '#8a6f55': '#83677a', '#eef6ea': '#e4f2f4', '#d8c08f': '#c4aeb4', '#9fc7a8': '#82bcc2' };
const PALS = {
  rock: swap(ROCK, {}),
  ground: swap(PALL, {}),
  garden: swap(PALL, { '#5f9b4c': '#6ba642', '#3f7a45': '#397833', '#7db25a': '#a6c653', '#c9a56e': '#bb915b' }),
  rockGarden: swap(ROCK, { '#e9e2cf': '#e8e3c8', '#a9aca0': '#8fa877', '#3f7a45': '#397833', '#5f9b4c': '#6ba642' }),
  shell: swap(PALL, { '#f0dfb8': '#fcf0c8', '#c9a56e': '#e6c78a', '#d8c08f': '#e9d59d', '#e9e2cf': '#f4eeda' }),
  rockShell: swap(ROCK, { '#e9e2cf': '#f3ecd6', '#a9aca0': '#b5b4a0' }),
  drip: swap(PALL, DRIP),
  rockDrip: swap(ROCK, DRIP),
  cave: swap(['#dcd5dc', '#8f93a8', '#767a9c', '#6aa9ad', '#83677a', '#4e9a86'], {}),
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
// 3-step toon material; colour string or 'vc' for vertex colours (white base).
export function toon(color = '#ffffff', opts = {}) {
  const key = color + JSON.stringify(opts); const pal = opts.pal || 'ground'; opts = { ...opts }; delete opts.pal;
  let m = cache.get(key); if (m) return m;
  m = new THREE.MeshToonMaterial({ color: color === 'vc' ? '#ffffff' : color, gradientMap: gradient(), vertexColors: color === 'vc', ...opts });
  if (color === 'vc') { m.onBeforeCompile = sh => snapPatch(sh, PALS[pal]); m.customProgramCacheKey = () => 'snap-' + pal; }
  cache.set(key, m); return m;
}
