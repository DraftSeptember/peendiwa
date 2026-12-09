import * as THREE from 'three';
import { C } from '../config.js';
import { rng } from '../world/noise.js';
let grad;
// N7: three tweaks of the stock shader chunks, made once before any shader compiles (they reach every toon / basic material: the ground, the backdrop, the trees, the rock):
// the toon ramp texture may carry COLOUR (a warm key, a cool shade); the fog gets a height falloff (denser low, over the sea and the beach, clearer high up).
const SC = THREE.ShaderChunk, F7 = C.n7.fog;
const swap = (k, a, b) => { if (SC[k].includes(a)) SC[k] = SC[k].replace(a, b); else console.warn('N7: shader chunk ' + k + ' changed'); };
swap('gradientmap_pars_fragment', 'vec3( texture2D( gradientMap, coord ).r )', 'texture2D( gradientMap, coord ).rgb');
swap('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth; varying float vFogY;');
swap('fog_pars_fragment', 'varying float vFogDepth;', 'varying float vFogDepth; varying float vFogY;');
swap('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vFogY = cameraPosition.y + dot(mvPosition.xyz, vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]));');
swap('fog_fragment', 'fogDensity * fogDensity * vFogDepth * vFogDepth', `pow(fogDensity * (${F7.lo.toFixed(3)} + ${F7.hi.toFixed(3)} * exp(-max(vFogY, 0.0) * ${(1 / F7.h).toFixed(4)})) * vFogDepth, 2.0)`);

// A1 soft painterly ramp: sun light by n.l as three soft bands (shade, half light, key), each blended over a short width, so the turn into shade reads as a brush edge.
// N7: the ramp carries colour: the shade band leans cool blue, the key band warm, so the sunlit and the shaded side differ in hue and not only in value.
// Used by toon() and by the island ground and backdrop (same ramp, so zone and backdrop meet without a shading seam).
export function ramp() {
  if (grad) return grad;
  const N = 64, d = new Uint8Array(N * 4), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, R = C.n7.ramp;
  for (let i = 0; i < N; i++) {
    const c = (i + 0.5) / N, v = 0.08 + 0.42 * ss(0.44, 0.53, c) + 0.5 * ss(0.58, 0.7, c), t = ss(0.42, 0.75, c);
    for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.min(255, Math.round(v * (R.shade[k] + (R.key[k] - R.shade[k]) * t) * 255));
    d[i * 4 + 3] = 255;
  }
  grad = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat);
  grad.minFilter = grad.magFilter = THREE.LinearFilter; grad.needsUpdate = true; return grad;
}
const gradient = ramp;
// N7: one tileable noise texture for the rock and the ground detail: r broad, g mid, b fine, a spots (periodic value noise, so the repeat never shows a seam)
let nTex = null;
export function noiseTex() {
  if (nTex) return nTex;
  const N = 128, d = new Uint8Array(N * N * 4), r = rng(5), G = [[4, 8], [8, 16], [32, 32], [16, 16]], L = new Map(), ss = t => t * t * (3 - 2 * t);
  const lat = g => L.get(g) || (L.set(g, Float32Array.from({ length: g * g }, r)), L.get(g)), val = (g, x, y) => { const a = lat(g), fx = x / N * g, fy = y / N * g, i = Math.floor(fx), j = Math.floor(fy), u = ss(fx - i), w = ss(fy - j), p = (a_, b_) => a[(b_ % g) * g + (a_ % g)]; return (p(i, j) * (1 - u) + p(i + 1, j) * u) * (1 - w) + (p(i, j + 1) * (1 - u) + p(i + 1, j + 1) * u) * w; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) { const [a, b] = G[c]; d[(y * N + x) * 4 + c] = Math.round(255 * (c === 2 ? val(a, x, y) : c === 3 ? val(a, x + 40, y + 17) : val(a, x, y) * 0.65 + val(b, x, y) * 0.35)); }
  nTex = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); nTex.wrapS = nTex.wrapT = THREE.RepeatWrapping;
  nTex.magFilter = THREE.LinearFilter; nTex.minFilter = THREE.LinearMipmapLinearFilter; nTex.generateMipmaps = true; nTex.needsUpdate = true; return nTex;
}
const cache = new Map();
export const SWAY = { value: 0 };   // W1: phase of the palm sway (main.js runs it, faster in wind)
// Flat-cel palette: vertex colours are snapped to the nearest entry per fragment (hard edges between ground types).
const PALL = ['#f0dfb8','#c9a56e','#5f9b4c','#3f7a45','#7db25a','#e9e2cf','#a9aca0','#8a6f55','#eef6ea','#d8c08f','#9fc7a8','#6b4f3a','#d9683c','#f2b441','#2fa3a0'];
const ROCK = ['#e9e2cf','#a9aca0','#8a6f55','#3f7a45','#5f9b4c'];
// biome variants: vertex colours are classified by the base list, then painted with the swapped colour
const swapPal = (base, m) => ({ in: base, out: base.map(h => m[h] ?? h) });
const DRIP = { '#a9aca0': '#8f93a8' }; // only the shade side of rock turns cool; limestone, stain, floor and foliage keep the base colours
// A1: limestone in sun reads golden-cream, not white (the warm sun does most of it; the base colour moves a little towards ochre)
const WARM = { '#e9e2cf': '#ebdfc2' };
const PALS = {
  rock: swapPal(ROCK, WARM),
  ground: swapPal(PALL, {}),
  garden: swapPal(PALL, { '#5f9b4c': '#6ba642', '#3f7a45': '#397833', '#7db25a': '#a6c653', '#c9a56e': '#bb915b' }),
  rockGarden: swapPal(ROCK, { '#e9e2cf': '#e8e3c8', '#a9aca0': '#8fa877', '#3f7a45': '#397833', '#5f9b4c': '#6ba642' }),
  shell: swapPal(PALL, { '#f0dfb8': '#fcf0c8', '#c9a56e': '#e6c78a', '#d8c08f': '#e9d59d', '#e9e2cf': '#f4eeda' }),
  rockShell: swapPal(ROCK, { '#e9e2cf': '#f3ecd6', '#a9aca0': '#b5b4a0' }),
  drip: swapPal(PALL, DRIP),
  rockDrip: swapPal(ROCK, DRIP),
  cave: swapPal(['#e9e2cf', '#8f93a8', '#767a9c', '#6aa9ad', '#8a6f55', '#5f9b4c', '#3f7a45'], {}),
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
const lin = h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
// N7 look, one patch for the lot. f = { rim (0 = none), rock (strata, drips and lichen from the noise texture in world space, three projections), ground (soft world-space grain) }
// rim: a thin warm light on the sun side of the silhouette, so the hero and the rock keep their outline against the green without any ink
export function lookPatch(sh, f) {
  const N = C.n7;
  if (f.rock || f.ground) {
    sh.uniforms.uN = { value: noiseTex() };
    sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
  }
  let add = '';
  if (f.rock) add += `
 { vec3 w = pow(abs(normalize(vWN)), vec3(4.0)); w /= w.x + w.y + w.z;
   vec4 n = texture2D(uN, vWP.zy * 0.085) * w.x + texture2D(uN, vWP.xz * 0.085) * w.y + texture2D(uN, vWP.xy * 0.085) * w.z;
 vec4 m = texture2D(uN, vWP.zy * 0.31) * w.x + texture2D(uN, vWP.xz * 0.31) * w.y + texture2D(uN, vWP.xy * 0.31) * w.z;
 float fd = 1.0 - smoothstep(110.0, 320.0, length(vViewPosition));
 float st = smoothstep(0.3, 0.7, sin(vWP.y * ${N.rock.strata.toFixed(2)} + n.r * 7.0) * 0.5 + 0.5);
 float dr = smoothstep(0.55, 0.8, m.g) * (1.0 - abs(normalize(vWN).y)) ;
 float li = smoothstep(${N.rock.lichen[0].toFixed(2)}, ${N.rock.lichen[1].toFixed(2)}, m.a * 0.6 + n.g * 0.4) * (0.3 + 0.7 * smoothstep(0.1, 0.7, normalize(vWN).y + 0.25));
 diffuseColor.rgb *= 1.0 + fd * ((n.g - 0.5) * ${N.rock.mottle.toFixed(2)} + (st - 0.5) * ${N.rock.band.toFixed(2)} + (m.b - 0.5) * 0.1 - dr * 0.12);
 diffuseColor.rgb = mix(diffuseColor.rgb, ${lin(N.rock.lichenCol)} * (0.9 + m.b * 0.3), li * fd * ${N.rock.lichenAmt.toFixed(2)}); }`;
  if (f.ground) add += `
 { vec4 n = texture2D(uN, vWP.xz * 0.37), m = texture2D(uN, vWP.xz * 0.043); float fd = 1.0 - smoothstep(45.0, 140.0, length(vViewPosition));
 diffuseColor.rgb *= 1.0 + ((n.b - 0.5) * ${N.ground.grain.toFixed(2)} + (n.g - 0.5) * ${N.ground.mid.toFixed(2)}) * fd + (m.r - 0.5) * ${N.ground.broad.toFixed(2)}; }`;
  if (add) sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN; uniform sampler2D uN;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', add + '\n#include <emissivemap_fragment>');
  if (f.rim) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
#if NUM_DIR_LIGHTS > 0
 { float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), lit = smoothstep(-0.25, 0.55, dot(normal, directionalLights[0].direction));
   outgoingLight += ${lin(N.rim.col)} * pow(1.0 - nv, ${N.rim.pow.toFixed(2)}) * lit * ${f.rim.toFixed(3)}; }
#endif
#include <opaque_fragment>`);
}
// soft-ramp toon material (A1); colour string or 'vc' for vertex colours (white base).
export function toon(color = '#ffffff', opts = {}) {
  const key = color + JSON.stringify(opts); const pal = opts.pal || 'ground', sway = opts.sway; opts = { ...opts }; delete opts.pal; delete opts.sway;
  let m = cache.get(key); if (m) return m;
  m = new THREE.MeshToonMaterial({ color: color === 'vc' ? '#ffffff' : color, gradientMap: gradient(), vertexColors: color === 'vc', ...opts });
  const rock = color === 'vc' && pal.startsWith('rock'), R = C.n7.rim, rim = rock ? R.rock : color === '#ffffff' && !opts.vertexColors ? R.hero : R.other, vc = color === 'vc';
  m.onBeforeCompile = sh => { if (vc) { snapPatch(sh, PALS[pal]); if (sway) swayPatch(sh); } lookPatch(sh, { rim, rock }); };
  m.customProgramCacheKey = () => (vc ? 'snap-' + pal + (sway ? '-sway' : '') : 'plain') + '-n7-' + rim + (rock ? 'r' : '');
  cache.set(key, m); return m;
}
// the ground's material is made in islandGround.js: islandMain hands it here once (grain and broad colour drift from the noise texture, in world space)
export function groundLook(m) { m.onBeforeCompile = sh => lookPatch(sh, { ground: true }); m.customProgramCacheKey = () => 'n7-ground'; return m; }
