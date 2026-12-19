import * as THREE from 'three';
import { C, V1 } from '../config.js';
import { rng } from '../world/noise.js';
import { DET, DET_PARS } from './detailTex.js';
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

// V1 painterly shade (every toon material: zone ground, rock, trees, props, hero, backdrop): the directional light's shadow-map value is kept (v1Sh), and what the key does not reach, a cast shadow or a surface turned
// away from the sun (ndl under light.shade.to), gets its own cool lift (light.shade.col x k x the surface colour) on top of the sky fill: a blue-violet shade that is brighter than the old grey one and never black.
if (V1) {
  const H = C.light.shade, sc = new THREE.Color(H.col), g = x => x.toFixed(4);
  swap('lights_toon_pars_fragment', 'struct ToonMaterial {', 'float v1Sh = 1.0, v1s = 1.0;\nstruct ToonMaterial {');
  { const E = '( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;';
    swap('lights_fragment_begin', 'directLight.color *= ' + E, `#ifdef TOON\n\t\tv1s = ${E}\n\t\tdirectLight.color *= v1s;\n\t\tv1Sh = min( v1Sh, v1s );\n\t\t#else\n\t\tdirectLight.color *= ${E}\n\t\t#endif`); }
  swap('opaque_fragment', 'gl_FragColor = vec4( outgoingLight, diffuseColor.a );', `#ifdef TOON
 { float v1d = 1.0;
 #if NUM_DIR_LIGHTS > 0
  v1d = smoothstep(${g(H.from)}, ${g(H.to)}, dot(normal, directionalLights[0].direction));
 #endif
  outgoingLight += diffuseColor.rgb * vec3(${g(sc.r * H.k)}, ${g(sc.g * H.k)}, ${g(sc.b * H.k)}) * (1.0 - min(v1Sh, v1d));
  // leaves and grass (what is green): sunlit tops go yellow-green and bright, a thin warm edge on the sun side; the shade goes deep blue-green
  float gr = smoothstep(0.0, 0.06, diffuseColor.g - max(diffuseColor.r, diffuseColor.b) * 1.04);
 #ifdef V1ROCKM
  gr *= 0.2;
 #endif
 #ifdef V1LEAF
  gr = 1.0;
 #endif
  float sl = min(v1Sh, v1d), up = clamp(dot(normal, vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1])) * 0.6 + 0.5, 0.0, 1.0);
  outgoingLight *= mix(vec3(1.0), vec3(1.03, 1.08, 0.92), gr * sl * up * ${g(H.leafLit)});
  outgoingLight *= mix(vec3(1.0), vec3(0.62, 0.86, 1.14), gr * (1.0 - sl) * ${g(H.leafShade)});
  outgoingLight += vec3(1.0, 0.78, 0.38) * gr * sl * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0) * ${g(H.leafRim)}; }
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`);
}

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
const WARM = V1 ? { '#e9e2cf': '#e8d6ae', '#a9aca0': '#9c9ea8', '#8a6f55': '#b59a74' } : { '#e9e2cf': '#ebdfc2' };   // V1: warm cream-tan limestone in the sun, blue-grey crevices, a warmer stain (the goal picture's cliffs)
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
// O2 (owner 2026-12-11 item 6): every rock's surface, in world space (three projections of the noise texture, so it never stretches or swims and needs no UVs):
// strata (beds about 0.45 m thick, warped and tilted a little, each its own tone, a broken dark bedding line between them, the top lip of a bed lit, its foot in shade),
// joints (thin dark cracks, mostly vertical, in patches), water streaks (long grey-black and rust runs down steep faces), flutes (grooves and ridges down the fall line,
// following the rock's own shape), the old lichen on the tops. Lines are anti-aliased by their screen width and fade out with distance, so far rock stays calm.
const RK = {
  strata: 1.45, warp: 0.0, tilt: 0.05, bedTone: 0.1, lip: 0.12, bedLine: 0.3,   // A4: warp 1.8 -> 0.3 (the warped bed lines closed into rings like wood grain), beds and lines calmer: the CC0 rock texture leads
  flute: 3.6, fluteDeep: 0.08, fluteLit: 0.03,   // A4: the flutes' phase noise made closed contour rings (wood grain): weaker, and nearly straight now
  crack: 0.6, crackW: 0.012, streakDark: 0.34, streakRust: 0.3, mottle: 0.4,
  ink: V1 ? '#665a66' : '#3d3530', dark: V1 ? '#746f80' : '#5f625c', rust: V1 ? '#b89468' : '#a0683f', near: [28, 85], edge: [0.1, 0.32], edgeAmt: V1 ? 0.2 : 0.42, inkFar: [40, 110],   // V1: the dark lines are a soft plum-grey, not near-black
};
function rockSurface(N) {
  return `
 { vec3 Nw = normalize(vWN), w = pow(abs(Nw), vec3(4.0)); w /= w.x + w.y + w.z;
   vec4 n = texture2D(uN, vWP.zy * 0.085) * w.x + texture2D(uN, vWP.xz * 0.085) * w.y + texture2D(uN, vWP.xy * 0.085) * w.z;
   vec4 m = texture2D(uN, vWP.zy * 0.31) * w.x + texture2D(uN, vWP.xz * 0.31) * w.y + texture2D(uN, vWP.xy * 0.31) * w.z;
   float dist = length(vViewPosition), fd = 1.0 - smoothstep(110.0, 320.0, dist), fn = 1.0 - smoothstep(${RK.near[0].toFixed(1)}, ${RK.near[1].toFixed(1)}, dist);
   float steep = smoothstep(0.25, 0.75, 1.0 - abs(Nw.y)), wx = w.x / max(w.x + w.z, 1e-4), wz = 1.0 - wx;
   // strata: bed number and the place inside the bed (0 foot .. 1 top); beds of uneven thickness; a line only where a bed boundary is marked (about half of them)
   float yy = vWP.y + (n.r - 0.5) * ${RK.warp.toFixed(2)} + (vWP.x * 0.7 + vWP.z) * ${RK.tilt.toFixed(3)};
   float bed = (yy + 0.32 * sin(yy * 0.61 + 1.7)) * ${RK.strata.toFixed(2)}, lay = fract(bed), bid = floor(bed);
   float hb = fract(sin(bid * 12.9898 + 4.1) * 43758.5453), hu = fract(sin((bid + 1.0) * 12.9898 + 4.1) * 43758.5453), aw = fwidth(bed);
   float mk = step(0.45, lay < 0.5 ? hb : hu);   // the boundary nearest to this point is marked
   float bl = (1.0 - smoothstep(0.0, aw * 1.1 + 0.028, min(lay, 1.0 - lay))) * smoothstep(0.35, 0.5, m.g * 0.6 + n.b * 0.4) * steep * mk;
   float ledge = mk * steep * (smoothstep(0.78, 0.97, lay) - 0.8 * (1.0 - smoothstep(0.02, 0.16, lay)));   // a marked bed's top lip catches the light, the foot of the bed above it sits in shade
   // flutes: grooves (-1) and ridges (+1) down the fall line, read across it in each side projection
   float gr = sin(vWP.z * ${RK.flute.toFixed(2)} * (0.8 + 0.4 * n.r) + (n.g - 0.5) * 1.6 + m.g * 0.6) * wx + sin(vWP.x * ${RK.flute.toFixed(2)} * (0.8 + 0.4 * n.r) + (n.g - 0.5) * 1.6 + m.g * 0.6) * wz;
   float fl = steep * smoothstep(0.48, 0.68, n.a * 0.6 + m.r * 0.4) * fd;
   // joints: where a stretched noise crosses its middle; in patches, on the steep faces
   float cv = mix(texture2D(uN, vec2(vWP.x * 0.05, vWP.y * 0.0055)).g, texture2D(uN, vec2(vWP.z * 0.05, vWP.y * 0.0055)).g, wx) - 0.5;
   float ck = (1.0 - smoothstep(0.0, fwidth(cv) * 1.3 + ${RK.crackW.toFixed(3)}, abs(cv))) * smoothstep(0.45, 0.62, n.a) * steep;
   // water streaks: long runs down the steep faces, darker just under a bed's lip
   float sv = mix(texture2D(uN, vec2(vWP.x * 0.16, vWP.y * 0.009 + 0.3)).r, texture2D(uN, vec2(vWP.z * 0.16, vWP.y * 0.009 + 0.3)).r, wx);
   float su = mix(texture2D(uN, vec2(vWP.x * 0.11 + 0.5, vWP.y * 0.007)).b, texture2D(uN, vec2(vWP.z * 0.11 + 0.5, vWP.y * 0.007)).b, wx);
   float sd = smoothstep(0.56, 0.74, sv) * steep * (0.75 + 0.25 * lay), sr = smoothstep(0.66, 0.8, su) * steep * (1.0 - sd);
   float li = smoothstep(${N.rock.lichen[0].toFixed(2)}, ${N.rock.lichen[1].toFixed(2)}, m.a * 0.6 + n.g * 0.4) * (0.2 + 0.8 * smoothstep(0.15, 0.7, Nw.y + 0.2));
   vec3 c = diffuseColor.rgb;
   c *= 1.0 + fd * ((n.g - 0.5) * ${RK.mottle.toFixed(2)} + (hb - 0.5) * ${RK.bedTone.toFixed(2)} + ledge * ${RK.lip.toFixed(2)} + (m.b - 0.5) * 0.08);
   // A4: the photo rock's grey detail in 3 toon levels (dark / mid / light with soft steps), its darkest bits as cracks, and a lit chisel line where two faces meet
   float rq = smoothstep(0.30, 0.36, rkL) * 0.5 + smoothstep(0.62, 0.68, rkL) * 0.5, rcr = 1.0 - smoothstep(0.05, 0.15, rkL);
   c *= 1.0 + ((rq - 0.5) * ${ROCK_TEX.band.toFixed(2)} + (rkL - 0.5) * ${ROCK_TEX.lum.toFixed(2)}) * uDet;
   c = mix(c, ${lin(RK.ink)}, rcr * ${ROCK_TEX.crack.toFixed(2)} * uDet * fn);
   { vec3 gn = normalize(cross(dFdx(vWP), dFdy(vWP))); float eg = smoothstep(0.08, 0.4, length(fwidth(gn))); c *= 1.0 + ${ROCK_TEX.edge.toFixed(2)} * eg * fn; }
   c *= 1.0 - ${RK.fluteDeep.toFixed(2)} * smoothstep(0.35, 0.95, -gr) * fl;
   c += ${RK.fluteLit.toFixed(2)} * smoothstep(0.55, 1.0, gr) * fl;
   c = mix(c, ${lin(RK.dark)} * (0.85 + n.b * 0.3), ${RK.streakDark.toFixed(2)} * sd * fd);
   c = mix(c, ${lin(RK.rust)} * (0.85 + m.b * 0.3), ${RK.streakRust.toFixed(2)} * sr * fd);
   c = mix(c, ${lin(N.rock.lichenCol)} * (0.9 + m.b * 0.3), li * fd * ${N.rock.lichenAmt.toFixed(2)} * 0.8);
   ${V1 ? `float tp = smoothstep(${N.rock.top[0].toFixed(2)}, ${N.rock.top[1].toFixed(2)}, Nw.y + (n.g - 0.5) * 0.34 + (m.a - 0.5) * 0.22);   // V1: what faces the sky grows green (moss, grass), ragged by the noise
   c = mix(c, ${lin(N.rock.topCol)} * (0.86 + m.b * 0.28), tp * ${N.rock.topAmt.toFixed(2)});` : ''}
   c = mix(c, ${lin(RK.ink)}, max(bl * ${RK.bedLine.toFixed(2)}, ck * ${RK.crack.toFixed(2)}) * fn);
   diffuseColor.rgb = c; }`;
}
// N7 look, one patch for the lot. f = { rim (0 = none), rock (strata, drips and lichen from the noise texture in world space, three projections), ground (soft world-space grain) }
// rim: a thin warm light on the sun side of the silhouette, so the hero and the rock keep their outline against the green without any ink
// O2: rockMask (a GLSL bool expression) limits the rock surface and its ink to some fragments of a mixed mesh, e.g. the island backdrop's Monolith and rocks:
//   lookPatch(sh, { rock: true, rockMask: '(vPart > 0.5 && vPart < 1.5) || (vPart > 2.5 && vPart < 3.5)' })
// A4: declare the detail textures' uniforms once per program (islandGround's own ground shader and lookPatch can both reach the same fragment shader)
export function detailPars(sh) { Object.assign(sh.uniforms, DET); if (!sh.fragmentShader.includes('uniform float uDet')) sh.fragmentShader = DET_PARS + sh.fragmentShader; }
// A4: cloth and wood from the free textures (Poly Haven weathered_planks, rough_linen, denim_fabric), in the TOON look: a soft grey grain over the colour, near only (the weave fades by 14-45 m).
// mode 'attr': the mesh has a per-vertex `aKind` (1 wood, 2 cloth: world space, islandProps.js); 'wood' / 'cloth': one kind for the whole mesh; 'hero': the instanced body parts, in each
// part's own metres (so the weave moves with the body), the denim weave, and the skin tones left alone.
const CLOTH = { plank: 0.45, linen: 0.85, denim: 1.15, wood: 1.5, cloth: 1.6, hero: 0.8, cap: 0.22 };   // A4 (2nd pass): coarser repeats so the weave survives the mip levels at 3 m, and a stronger swing, clamped to +-cap so it stays a soft toon pattern
export function clothPatch(sh, mode) {
  detailPars(sh); const attr = mode === 'attr', hero = mode === 'hero';
  sh.vertexShader = (attr ? 'attribute float aKind; varying float vKind;\n' : '') + 'varying vec3 vCP; varying vec3 vCN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
 vCP = ${hero ? 'transformed * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz))' : '(modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz'}; vCN = objectNormal;
#else
 vCP = (modelMatrix * vec4(transformed, 1.0)).xyz; vCN = mat3(modelMatrix) * objectNormal;
#endif
 ${attr ? 'vKind = aKind;' : ''}`);
  const kind = attr ? 'vKind' : mode === 'wood' ? '1.0' : '2.0';
  sh.fragmentShader = (attr ? 'varying float vKind;\n' : '') + 'varying vec3 vCP; varying vec3 vCN;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `
 { vec3 Nc = normalize(vCN), wc = pow(abs(Nc), vec3(4.0)); wc /= wc.x + wc.y + wc.z; float fdc = uDet * (1.0 - smoothstep(14.0, 45.0, length(vViewPosition)));
 ${hero ? `vec3 q = diffuseColor.rgb; float sk = step(q.g, q.r) * step(q.b, q.g) * step(0.2, (q.g - q.b) / max(q.r - q.b, 1e-3)) * (1.0 - step(0.45, (q.g - q.b) / max(q.r - q.b, 1e-3))) * step(0.1, q.r - q.b);
 float d = texture2D(uTK, vCP.zy * ${CLOTH.denim}).b * wc.x + texture2D(uTK, vCP.xz * ${CLOTH.denim}).b * wc.y + texture2D(uTK, vCP.xy * ${CLOTH.denim}).b * wc.z;
 diffuseColor.rgb *= 1.0 + clamp((d - 0.5) * ${CLOTH.hero}, -${CLOTH.cap}, ${CLOTH.cap}) * fdc * (1.0 - sk);` : `float k = ${kind};
 float dw = texture2D(uTK, vCP.zy * ${CLOTH.plank}).r * wc.x + texture2D(uTK, vCP.xz * ${CLOTH.plank}).r * wc.y + texture2D(uTK, vCP.xy * ${CLOTH.plank}).r * wc.z,
   dc = texture2D(uTK, vCP.zy * ${CLOTH.linen}).g * wc.x + texture2D(uTK, vCP.xz * ${CLOTH.linen}).g * wc.y + texture2D(uTK, vCP.xy * ${CLOTH.linen}).g * wc.z;
 float dr = texture2D(uTR, vCP.zy * 0.3).r * wc.x + texture2D(uTR, vCP.xz * 0.3).r * wc.y + texture2D(uTR, vCP.xy * 0.3).r * wc.z;
 float rq = smoothstep(0.30, 0.36, dr) * 0.5 + smoothstep(0.62, 0.68, dr) * 0.5, rcr = 1.0 - smoothstep(0.05, 0.15, dr);
 float rockT = (rq - 0.5) * ${ROCK_TEX.band.toFixed(2)} + (dr - 0.5) * ${ROCK_TEX.lum.toFixed(2)} - rcr * 0.3;   // A4: the lumps added to the beach boulders (kind 3) read like the boulders
 diffuseColor.rgb *= 1.0 + (k > 2.5 ? clamp(rockT, -0.4, 0.4) : clamp(k > 1.5 ? (dc - 0.5) * ${CLOTH.cloth} : k > 0.5 ? (dw - 0.66) * ${CLOTH.wood} : 0.0, -${CLOTH.cap}, ${CLOTH.cap})) * fdc;`} }
#include <emissivemap_fragment>`);
}
// A4: the rock's photo detail (Poly Haven rock_boulder_dry on the round faces, cliff_side on the steep ones), three projections in world space: its grey detail goes to rkL (the colour pass
// below multiplies it in) and its normal tilts the shading normal a little, near only. Until the files have loaded uDet is 0 and rkL stays 0.5: the shader draws what it drew before.
const ROCK_TEX = { s1: 0.3, s2: 0.16, lum: 0.25, band: 0.5, crack: 0.5, edge: 0.3, bump: 0.95, near: [22, 70] };   // A4 2nd pass: three toon levels (band), cracks, chisel edges, a stronger normal
const rockDetail = mk => `
 float rkL = 0.5; ${mk} { vec3 Nd = normalize(vWN), wd = pow(abs(Nd), vec3(4.0)); wd /= wd.x + wd.y + wd.z;
   float st = smoothstep(0.3, 0.75, 1.0 - abs(Nd.y)) * 0.7, kd = uDet * (1.0 - smoothstep(${ROCK_TEX.near[0].toFixed(1)}, ${ROCK_TEX.near[1].toFixed(1)}, length(vViewPosition)));
   vec3 tX = mix(texture2D(uTR, vWP.zy * ${ROCK_TEX.s1}).rgb, texture2D(uTC, vWP.zy * ${ROCK_TEX.s2}).rgb, st), tY = mix(texture2D(uTR, vWP.xz * ${ROCK_TEX.s1}).rgb, texture2D(uTC, vWP.xz * ${ROCK_TEX.s2}).rgb, st), tZ = mix(texture2D(uTR, vWP.xy * ${ROCK_TEX.s1}).rgb, texture2D(uTC, vWP.xy * ${ROCK_TEX.s2}).rgb, st);
   rkL = tX.r * wd.x + tY.r * wd.y + tZ.r * wd.z;
   vec2 nX = tX.gb * 2.0 - 1.0, nY = tY.gb * 2.0 - 1.0, nZ = tZ.gb * 2.0 - 1.0;
   vec3 dN = wd.x * vec3(0.0, nX.y, nX.x) + wd.y * vec3(nY.x, 0.0, nY.y) + wd.z * vec3(nZ.x, nZ.y, 0.0);
   normal = normalize(mat3(viewMatrix) * normalize(Nd + dN * ${ROCK_TEX.bump} * kd)); }`;
export function lookPatch(sh, f) {
  const N = C.n7;
  if (f.rock) { detailPars(sh); if (V1) sh.fragmentShader = '#define V1ROCKM\n' + sh.fragmentShader; }
  if (f.rock || f.ground) {
    sh.uniforms.uN = { value: noiseTex() };
    sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
  }
  let add = '';
  const mk = f.rockMask ? `if (${f.rockMask})` : '';
  if (f.rock) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + rockDetail(mk));
  if (f.rock) add += mk + rockSurface(N);
  if (f.ground) add += `
 { vec4 n = texture2D(uN, vWP.xz * 0.37), m = texture2D(uN, vWP.xz * 0.043); float fd = 1.0 - smoothstep(45.0, 140.0, length(vViewPosition));
 diffuseColor.rgb *= 1.0 + ((n.b - 0.5) * ${N.ground.grain.toFixed(2)} + (n.g - 0.5) * ${N.ground.mid.toFixed(2)}) * fd + (m.r - 0.5) * ${N.ground.broad.toFixed(2)}; }`;
  if (add) sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN; uniform sampler2D uN;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', add + '\n#include <emissivemap_fragment>');
  // O2: the rock's ink: a soft dark-warm line where the surface turns away from the eye (its silhouette and every fold), near only
  if (f.rock) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
 ${V1 ? `${mk} {
#if NUM_DIR_LIGHTS > 0
   float rs = 1.0 - min(v1Sh, smoothstep(${C.light.shade.from.toFixed(3)}, ${C.light.shade.to.toFixed(3)}, dot(normal, directionalLights[0].direction))), rl = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
   outgoingLight = mix(outgoingLight, vec3(0.92, 0.97, 1.06) * rl, rs * ${C.light.shade.rock.toFixed(3)});   // V1: the shade on rock is a pale blue-grey over the rock's own colour (not a coloured wash)
#endif
 }` : ''}
 ${mk} { float nv = abs(dot(normalize(normal), normalize(vViewPosition))), near = 1.0 - smoothstep(${RK.inkFar[0].toFixed(1)}, ${RK.inkFar[1].toFixed(1)}, length(vViewPosition));
   outgoingLight = mix(outgoingLight, ${lin(RK.ink)}, (1.0 - smoothstep(${RK.edge[0].toFixed(2)}, ${RK.edge[1].toFixed(2)}, nv)) * ${RK.edgeAmt.toFixed(2)} * near); }
#include <opaque_fragment>`);
  if (f.rim) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
#if NUM_DIR_LIGHTS > 0
 { float nv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), lit = smoothstep(-0.25, 0.55, dot(normal, directionalLights[0].direction));
   outgoingLight += ${lin(N.rim.col)} * pow(1.0 - nv, ${N.rim.pow.toFixed(2)}) * lit * ${f.rim.toFixed(3)}; }
#endif
#include <opaque_fragment>`);
}
// soft-ramp toon material (A1); colour string or 'vc' for vertex colours (white base).
export function toon(color = '#ffffff', opts = {}) {
  const key = color + JSON.stringify(opts); const pal = opts.pal || 'ground', sway = opts.sway, cloth = opts.cloth; opts = { ...opts }; delete opts.pal; delete opts.sway; delete opts.cloth;
  let m = cache.get(key); if (m) return m;
  m = new THREE.MeshToonMaterial({ color: color === 'vc' ? '#ffffff' : color, gradientMap: gradient(), vertexColors: color === 'vc', ...opts });
  const rock = color === 'vc' && pal.startsWith('rock'), R = C.n7.rim, rim = rock ? R.rock : color === '#ffffff' && !opts.vertexColors ? R.hero : R.other, vc = color === 'vc';
  m.onBeforeCompile = sh => { if (vc) { snapPatch(sh, PALS[pal]); if (sway) swayPatch(sh); } lookPatch(sh, { rim, rock }); if (cloth) clothPatch(sh, cloth); };
  m.customProgramCacheKey = () => (vc ? 'snap-' + pal + (sway ? '-sway' : '') : 'plain') + '-n7-' + rim + (rock ? 'r' : '') + (cloth ? '-a4' + cloth : '');
  cache.set(key, m); return m;
}
// V1 -> V2: leafLook(material) marks a material as foliage (all of it, whatever its colours): sunlit tops yellow-green, shade blue-green, a warm edge on the sun side. Without it the same look is found by colour
// (green-dominant surfaces, which already includes vertex and instance colours); it keeps the material's own onBeforeCompile and program key.
export function leafLook(m) { const prev = m.onBeforeCompile, key = m.customProgramCacheKey; m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); sh.fragmentShader = '#define V1LEAF\n' + sh.fragmentShader; }; m.customProgramCacheKey = () => (key ? key.call(m) : '') + '-leaf'; return m; }
// the ground's material is made in islandGround.js: islandMain hands it here once (grain and broad colour drift from the noise texture, in world space)
export function groundLook(m) { m.onBeforeCompile = sh => lookPatch(sh, { ground: true }); m.customProgramCacheKey = () => 'n7-ground'; return m; }
