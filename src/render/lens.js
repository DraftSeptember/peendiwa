// Single source of the lens distortion (GLSL + JS). source = d*(1+k r2)/(1+k rCorner2) with r2 normalised so rCorner2 = 1 (centre magnification 1+k at every aspect).
import * as THREE from 'three';
import { C } from '../config.js';
export const lens = { k: C.lens.k, aspect: 1, size: { w: 1, h: 1 } };
export function setLensSize(w, h) { lens.size.w = w; lens.size.h = h; lens.aspect = w / h; }
const rc2 = () => lens.aspect * lens.aspect + 1;
export const lensGLSL = `
uniform float uK; uniform float uAspect;
vec2 lensMap(vec2 uv){ vec2 n=uv*2.-1.; vec2 p=n*vec2(uAspect,1.); float rc=uAspect*uAspect+1.; float r2=dot(p,p)/rc;
  n*=(1.+uK*r2)/(1.+uK); return n*.5+.5; }`;
// output ndc -> source ndc
export function distort(nx, ny) {
  const a = lens.aspect, px = nx * a, r2 = (px * px + ny * ny) / rc2(), f = (1 + lens.k * r2) / (1 + lens.k);
  return [nx * f, ny * f];
}
// source ndc -> output ndc (inverse, radial bisection)
export function undistort(sx, sy) {
  const a = lens.aspect, px = sx * a, py = sy, s = Math.hypot(px, py);
  if (s < 1e-9) return [0, 0];
  const den = 1 + lens.k, q = rc2(); let lo = 0, hi = s * 3 + 1;
  for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; if (t * (1 + lens.k * t * t / q) / den < s) lo = t; else hi = t; }
  const t = (lo + hi) / 2, f = t / s;
  return [px * f / a, py * f];
}
const _v = new THREE.Vector3();
export function screenToRay(x, y, camera) {
  const [sx, sy] = distort((x / lens.size.w) * 2 - 1, 1 - (y / lens.size.h) * 2);
  _v.set(sx, sy, 0.5).unproject(camera);
  const o = camera.getWorldPosition(new THREE.Vector3());
  return new THREE.Ray(o, _v.sub(o).normalize());
}
export function worldToScreen(v, camera, out = new THREE.Vector2()) {
  _v.copy(v).project(camera);
  const [ox, oy] = undistort(_v.x, _v.y);
  return out.set((ox * 0.5 + 0.5) * lens.size.w, (0.5 - oy * 0.5) * lens.size.h);
}
