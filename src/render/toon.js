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
function snapPatch(sh, list) {
  const PAL = list;
  const arr = PAL.map(h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; }).join(',');
  sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `
#ifdef USE_COLOR
 { const vec3 PAL[${PAL.length}] = vec3[${PAL.length}](${arr}); vec3 bc=PAL[0]; float bd=9.; for(int i=0;i<${PAL.length};i++){ vec3 d=vColor.rgb-PAL[i]; float dd=dot(d,d); if(dd<bd){bd=dd;bc=PAL[i];} } diffuseColor.rgb*=bc; }
#endif`);
}
// 3-step toon material; colour string or 'vc' for vertex colours (white base).
export function toon(color = '#ffffff', opts = {}) {
  const key = color + JSON.stringify(opts); const rock = opts.pal === 'rock'; opts = { ...opts }; delete opts.pal;
  let m = cache.get(key); if (m) return m;
  m = new THREE.MeshToonMaterial({ color: color === 'vc' ? '#ffffff' : color, gradientMap: gradient(), vertexColors: color === 'vc', ...opts });
  if (color === 'vc') { m.onBeforeCompile = sh => snapPatch(sh, rock ? ROCK : PALL); m.customProgramCacheKey = () => rock ? 'snapR' : 'snapA'; }
  cache.set(key, m); return m;
}
