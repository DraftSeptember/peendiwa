// N7: the island's wind. One set of uniforms (time, direction, gust strength, the hero's position) shared by every swaying shader: the grass tufts and flowers
// (islandScatter.js), the near trees (life.js hands their material to windPatch) and the leaves (life.js). Wind blows along WIND.dir (a unit vector in x, z) and
// comes in gusts; the guiding wind (G key) bends it towards a target for as long as the key is held. A wave rolls through the grass along the wind.
import * as THREE from 'three';
import { C } from '../config.js';

export const WIND = {
  t: { value: 0 }, d: { value: new THREE.Vector2(0.8, 0.6) }, g: { value: 1 },
  hero: { value: new THREE.Vector4(0, -999, 0, C.n7.pushR) },   // x, y, z of the hero and the radius in which the grass parts
  trail: { value: new THREE.Vector4(0, -999, 0, 0) }, front: { value: new THREE.Vector4(1, 0, 0, 0) },   // N18 (world/nature.js): the wake behind the hero (radius 0 = none); the gust front: direction x z, where it is along it, strength
  ang: 0, gust: 1,   // the current angle (rad, 0 = +x, towards +z) and strength (JS copies: the leaves read them)
};
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// guide: { k 0..1 (how much of the wind is the guiding gust), ang (rad, the target's direction) } or null
export function updateWind(t, hero, guide) {
  const N = C.n7.wind;
  let a = N.dir + 0.35 * Math.sin(t * 0.045) + 0.18 * Math.sin(t * 0.13 + 1), g = N.base + N.gust * (0.55 * Math.sin(t * 0.21) + 0.45 * Math.sin(t * 0.63 + 2));
  if (guide && guide.k > 0) { a += wrap(guide.ang - a) * guide.k; g += N.guide * guide.k; }
  WIND.ang = a; WIND.gust = g = Math.max(0.25, g); WIND.t.value = t;
  WIND.d.value.set(Math.cos(a), Math.sin(a)); WIND.g.value = g;
  if (hero) WIND.hero.value.set(hero.x, hero.y, hero.z, C.n7.pushR);
}
export const windUniforms = sh => { sh.uniforms.uT = WIND.t; sh.uniforms.uWd = WIND.d; sh.uniforms.uWg = WIND.g; sh.uniforms.uHero = WIND.hero; sh.uniforms.uTrail = WIND.trail; sh.uniforms.uGf = WIND.front; };
// GLSL: windOff(world xz, weight) the sway offset in metres; pushOff(world xz, weight) the offset away from the hero. Both are world xz; the caller turns them into the
// instance's local frame (toLocal)
export const WIND_GLSL = `uniform float uT; uniform float uWg; uniform vec2 uWd; uniform vec4 uHero; uniform vec4 uTrail; uniform vec4 uGf;
float gustK(vec2 wp){ float g = dot(wp, uGf.xy) - uGf.z; return uGf.w * exp(-g * g * 0.03); }
vec2 windOff(vec2 wp, float k){
  float ph = uT * 1.5 + dot(wp, uWd) * 0.42, s = 0.5 + 0.5 * sin(ph) + 0.25 * sin(ph * 2.3 + wp.x * 0.3);
  return (uWd * s + vec2(-uWd.y, uWd.x) * sin(ph * 1.7 + wp.y * 0.5) * 0.3) * uWg * k + uGf.xy * gustK(wp) * 1.6 * k;
}
vec2 pushOne(vec2 wp, vec4 h){ vec2 d = wp - h.xz; float r = length(d) + 1e-3, f = h.w > 0.0 ? 1.0 - smoothstep(0.2, h.w, r) : 0.0; return d / r * f * f; }
vec2 pushOff(vec2 wp, float k){
  vec2 p = pushOne(wp, uHero) + pushOne(wp, uTrail) * 0.8; float l = length(p);
  return (l > 1.0 ? p / l : p) * 0.75 * k;
}
vec3 toLocal(vec2 o, mat3 im){ return (transpose(im) * vec3(o.x, 0.0, o.y)) / max(dot(im[0], im[0]), 1e-4); }`;
// patch a MeshToon/MeshBasic shader that is drawn as an InstancedMesh: sway (amp metres at the top, weight (y / h0)^2), the hero's push, and an optional far shrink [a, b]
export function windPatch(sh, { amp, h0, push = 1, far = null, tip = 1 }) {
  windUniforms(sh);
  sh.vertexShader = WIND_GLSL + '\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 { mat4 wm = modelMatrix * instanceMatrix; mat3 im = mat3(wm); vec2 wp = (wm * vec4(transformed, 1.0)).xz;
   float hk = clamp(transformed.y / ${h0.toFixed(2)}, 0.0, 1.5); hk *= hk;
   ${far ? `float dd = length((viewMatrix * wm * vec4(0.0, 0.0, 0.0, 1.0)).xyz); transformed *= 1.0 - smoothstep(${far[0].toFixed(1)}, ${far[1].toFixed(1)}, dd);` : ''}
   transformed += toLocal(windOff(wp, hk * ${amp.toFixed(3)}) + pushOff(wp, hk * ${push.toFixed(3)} * ${tip.toFixed(2)}), im);
   transformed.y -= length(pushOff(wp, hk)) * 0.25 * ${tip.toFixed(2)};
   #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
   vColor.rgb *= 1.0 + 0.3 * gustK(wp) * min(hk, 1.0);   // N18: the gust front catches the light on the tips
   #endif
 }`);
}
