// A climbable face: a raycast grid over the boulder mesh (surface point + normal at face coords u,y), the holds placed on it, a crash pad.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from '../render/toon.js';
import { C } from '../config.js';
import { PROBLEMS } from './problems.js';
import { holdTiers } from '../core/save.js';

const STEP = 0.14;
const FACEC = ['#e9e2cf', '#a9aca0', '#8a6f55', '#3f7a45', '#5f9b4c'];   // the boulder's base vertex colours (render/toon.js ROCK): light, shade, stain, foliage
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _bx = new THREE.Vector3(), _by = new THREE.Vector3();

// hold silhouettes in the hold frame (x right, y wall-up, z out of the wall). Every shape is a solid, closed form that sits ON the rock:
// its back is buried ~0.08 m, its front reaches DEPTH (the grip surface). No scaling hacks, so the contact point equals the drawn form.
// G11: holds wear the colours of the rock they sit on (body = the rock's shade colour, like a worn polished hold; details lighter; hollows dark); type is told by shape and shadow; chalk marks the grip.
// flare: the part of a form near the wall grows outwards, so a hold meets the rock at a shallow angle (no depth step and no hard crease at its foot: the ink pass draws no ring round it)
function flare(g, cx, cy, z0 = 0.05, k = 1.3) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z < z0) { const f = 1 + k * (z0 - z) / (z0 + 0.1); p.setX(i, cx + (p.getX(i) - cx) * f); p.setY(i, cy + (p.getY(i) - cy) * f); } } return g; }
const ell = (sx, sy, sz, x, y, z, col, w = 10, h = 6, fl = true) => { const g = new THREE.SphereGeometry(1, w, h); g.scale(sx, sy, sz); g.translate(x, y, z); if (fl) flare(g, x, y); return tint(g, col); };
const box = (sx, sy, sz, x, y, z, col) => { const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(x, y, z); return tint(g, col); };
function tint(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('ch', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setAttribute('br', new THREE.BufferAttribute(new Float32Array(n), 1)); return g; }
// a smooth bump on a grid: height f(u, v) (u, v in -1..1 over wx x hy), buried 3 cm at its edge (so it grows out of the rock with no step); colour fades to `low` towards the bottom (soft shadow under it)
function bump(wx, hy, x, y, col, low, f, nx = 12, ny = 8) {
  const g = new THREE.PlaneGeometry(2, 2, nx, ny), p = g.attributes.position, c = new THREE.Color(col), l = new THREE.Color(low), a = new Float32Array(p.count * 3), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), z = f(u, v); p.setXYZ(i, x + u * wx, y + v * hy, Math.max(-0.03, z)); t.copy(c).lerp(l, Math.max(0, Math.min(1, 0.45 - v * 0.55)) * 0.8 * Math.min(1, Math.max(0, z) / 0.03)); a.set([t.r, t.g, t.b], i * 3); }
  g.deleteAttribute('normal'); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('ch', new THREE.BufferAttribute(new Float32Array(p.count), 1)); g.setAttribute('br', new THREE.BufferAttribute(new Float32Array(p.count), 1)); g.computeVertexNormals(); return g;
}
// rock colours per sector (the same swaps as render/toon.js): [light, shade]
const ROCKC = { garden: ['#e8e3c8', '#8fa877'], shell: ['#f3ecd6', '#b5b4a0'], drip: ['#e9e2cf', '#8f93a8'] }, HUBC = ['#e9e2cf', '#a9aca0'];
// G13b: one geometry per hold morphs between a plain knob (every type alike) and its full shape. Per vertex the way to the knob is stored as deltas
// (dp position, dn normal, dc colour, dch chalk weight; all zero on the full shape and on ticks); the attribute rv (0 knob .. 1 full, one value per hold) mixes them in the vertex shader.
// Knob colour, normal and height are functions of the knob position only, so parts of any shape that lie on it look the same whatever their tessellation.
const KN = C.climb.knob;
const knobZ = (x, y) => KN.h * Math.pow(Math.max(0, 1 - (x / KN.a) ** 2 - (y / KN.b) ** 2), KN.p) - KN.bury;
const knobN = (x, y, o) => { const q = Math.max(0, 1 - (x / KN.a) ** 2 - (y / KN.b) ** 2), k = KN.h * KN.p * Math.pow(q, KN.p - 1) * 2; return o.set(k * x / KN.a ** 2, k * y / KN.b ** 2, 1).normalize(); };
function morphAttrs(g, to) {   // to(i, o) -> o = {x, y, z, n: Vector3, c: Color, ch}; null: the vertex never changes
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, ch = g.attributes.ch, m = p.count, dp = new Float32Array(m * 3), dn = new Float32Array(m * 3), dc = new Float32Array(m * 3), dch = new Float32Array(m), o = { n: new THREE.Vector3(), c: new THREE.Color() };
  if (to) for (let i = 0; i < m; i++) { to(i, o); dp.set([o.x - p.getX(i), o.y - p.getY(i), o.z - p.getZ(i)], i * 3); dn.set([o.n.x - n.getX(i), o.n.y - n.getY(i), o.n.z - n.getZ(i)], i * 3); dc.set([o.c.r - c.getX(i), o.c.g - c.getY(i), o.c.b - c.getZ(i)], i * 3); dch[i] = o.ch - ch.getX(i); }
  g.setAttribute('dp', new THREE.BufferAttribute(dp, 3)); g.setAttribute('dn', new THREE.BufferAttribute(dn, 3)); g.setAttribute('dc', new THREE.BufferAttribute(dc, 3)); g.setAttribute('dch', new THREE.BufferAttribute(dch, 1)); g.setAttribute('rv', new THREE.BufferAttribute(new Float32Array(m).fill(1), 1)); return g;
}
// where each vertex of a shape part lies on the knob, as [u, v, depth under the skin] (u, v in the unit disc). Each form is laid down the way it faces the climber, so half-way looks like the shape growing out.
function disc(g, part) {
  const q = g.parameters, type = g.type, p = g.attributes.position;
  // the tufa's two end balls (6 x 4) are its skin: laid out as a disc (poles top and bottom), the second one turned half a side so the outline is round
  if (type === 'SphereGeometry' && q.widthSegments === 6) { const turn = part === 2 ? Math.PI / 8 : 0, c = Math.cos(turn), s = Math.sin(turn); return i => { const ix = i % 7, iy = Math.floor(i / 7), v = Math.cos(iy / 4 * Math.PI) * 0.85 + (iy === 0 ? 0.15 : iy === 4 ? -0.15 : 0), u = (ix / 3 - 1) * Math.sqrt(1 - v * v); return [u * c - v * s, u * s + v * c, part === 2 ? 0.004 : 0]; }; }
  if (type === 'SphereGeometry') { const W = q.widthSegments, H = q.heightSegments; return i => { const a = (i % (W + 1)) / W * Math.PI * 2, b = Math.floor(i / (W + 1)) / H * Math.PI, x = -Math.cos(a) * Math.sin(b), y = Math.cos(b), back = Math.sin(a) * Math.sin(b) < -1e-6; return back ? [x * 0.7, y * 0.7, 0.05] : [x, y, W === 5 ? 0.022 : part ? 0.018 : 0]; }; }   // a shape's first ball is the knob's skin, further ones lie hidden under it
  if (type === 'PlaneGeometry') { const W = q.widthSegments, H = q.heightSegments; return i => { const u = (i % (W + 1)) / W * 2 - 1, v = 1 - Math.floor(i / (W + 1)) / H * 2; return [u * Math.sqrt(1 - v * v / 2), v * Math.sqrt(1 - u * u / 2), 0]; }; }
  if (g.userData.ring) { const { radii, S } = g.userData.ring; return i => { const r = radii[Math.floor(i / S)], a = (i % S) / S * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, 0]; }; }
  if (type === 'CircleGeometry') return i => { if (i === 0) return [0, 0, 0.001]; const a = (i - 1) / q.segments * Math.PI * 2; return [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0]; };
  g.computeBoundingBox(); const b = g.boundingBox, cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2, hx = (b.max.x - b.min.x) / 2 || 1, hy = (b.max.y - b.min.y) / 2 || 1;   // thin boxes and the tufa column: tucked under the middle
  return i => [(p.getX(i) - cx) / hx * 0.4, (p.getY(i) - cy) / hy * 0.4, 0.035];
}
const _kg = new THREE.Color(), _kd = new THREE.Color();
function knobColor(o, c) { _kg.set(c.G); _kd.set(c.D); const t = Math.max(0, Math.min(1, 0.45 - o.y / KN.b * 0.55)) * 0.55 * Math.min(1, Math.max(0, o.z) / 0.03); o.c.copy(_kg).lerp(_kd, t); }
function knobPart(g, part, c) { const at = disc(g, part); return morphAttrs(g, (i, o) => { const [u, v, sink] = at(i); o.x = u * KN.a; o.y = v * KN.b; const z = knobZ(o.x, o.y); knobN(o.x, o.y, o.n); o.z = z; knobColor(o, c); o.z = z - sink; o.ch = 0; }); }
// the chalk patch at reveal 0: the same soft smear for every type (a start hold's a little bigger), on the knob
function knobChalk(g, h, c) {
  const ring = h.type === 'pocket', S = ring ? 14 : 9, k = h.i < 2 ? KN.start : 1, rx = KN.chalk[0] * k, ry = KN.chalk[1] * k, skew = (((h.i * 37) % 7) - 3) / 12;
  return morphAttrs(g, (n, o) => { const i = ring ? Math.floor(n / S) : n === 0 ? 0 : 1 + Math.floor((n - 1) / S), j = ring ? n % S : n === 0 ? 0 : (n - 1) % S, t = i / 3, a = j / S * Math.PI * 2, v = Math.sin(a) * ry * t - 0.28 * ry * t * t;
    o.x = Math.cos(a) * rx * t + skew * rx * v / ry; o.y = 0.012 + v; o.z = knobZ(o.x, o.y); knobN(o.x, o.y, o.n); knobColor(o, c); o.z += [0.007, 0.006, 0.004, 0.001][i]; o.ch = [1, 0.9, 0.55, 0][i]; });
}
// move a hold geometry into the world: the deltas turn with it
const _r3 = new THREE.Matrix3(), _dv = new THREE.Vector3();
function place(g, m) { g.applyMatrix4(m); _r3.setFromMatrix4(m); for (const k of ['dp', 'dn']) { const a = g.attributes[k]; for (let i = 0; i < a.count; i++) { _dv.fromBufferAttribute(a, i).applyMatrix3(_r3); a.setXYZ(i, _dv.x, _dv.y, _dv.z); } } return g; }
// hold material: unsnapped vertex colours + a lit band and a shade band from the view-space normal, both gentle (form, not a dark piece).
// Chalk (G11 r2): matte powder. vertex attribute ch = how much chalk, br = 0..1 in-reach lift (written by wall.reach). Mixed in after the lighting (no toon band, no highlight): an off-white,
// ragged edge, a little patchy and streaked downwards (3D value noise in rock space, so it never swims).
let HOLDMAT = null;
export function holdMat() {
  if (HOLDMAT) return HOLDMAT;
  HOLDMAT = toon('#ffffff', { vertexColors: true });
  HOLDMAT.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float ch; attribute float br; attribute float rv; attribute float dch; attribute vec3 dp; attribute vec3 dn; attribute vec3 dc; varying float vCh; varying float vBr; varying vec3 vW;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb += dc * (1.0 - rv);').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(normal + dn * (1.0 - rv));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += dp * (1.0 - rv); vCh = ch + dch * (1.0 - rv); vBr = br; vW = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vCh; varying float vBr; varying vec3 vW;
float h3(vec3 p){ p=fract(p*0.3183099+vec3(.1,.2,.3)); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`).replace('#include <color_fragment>', `#include <color_fragment>
 { float hs = dot(normalize(vNormal), normalize(vec3(-0.7, 0.55, 0.45)));
   float lit = smoothstep(0.6, 0.66, hs), dark = 1.0 - smoothstep(0.16, 0.22, hs);
   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.08 * lit);
   diffuseColor.rgb *= mix(vec3(1.0), vec3(0.8, 0.83, 0.9), dark); }`).replace('#include <dithering_fragment>', `#include <dithering_fragment>
 if (vCh > 0.0) {
   vec3 q = vW * vec3(70., 22., 70.);
   float n = n3(q) * 0.65 + n3(q * 2.7 + 7.) * 0.35, a = smoothstep(0.1, 0.5, vCh + (n - 0.5) * 0.55);
   vec3 cc = mix(vec3(0.855, 0.825, 0.76), vec3(1.0, 0.99, 0.94), vBr) * (0.985 + 0.03 * n);
   gl_FragColor.rgb = mix(gl_FragColor.rgb, cc, a);
 }`);
  };
  HOLDMAT.customProgramCacheKey = () => 'g13b-hold';
  return HOLDMAT;
}
// c = { G: body (the face's own colour at that spot), R: slightly lighter detail, D: dark (hollows, thin shadow lines) }
const SHAPES = {
  // jug: deep incut under a thick lip, dark inside
  jug: (h, c) => { const k = h.rest ? 1.75 : 1; return [ell(0.17 * k, 0.08, 0.075, 0, -0.05, 0.02, c.G, 12, 7), ell(0.14 * k, 0.055, 0.07, 0, 0.0, 0.055, c.D, 10, 6, false), ell(0.165 * k, 0.055, 0.085, 0, 0.07, 0.07, c.R, 12, 6)]; },
  // tufa: rough vertical column, faceted, with lumps and a groove
  tufa: (h, c) => { const g = new THREE.CylinderGeometry(0.058, 0.07, 0.5, 6, 1); g.scale(1, 1, 1.25); g.translate(0, 0, 0.03); return [tint(g, c.G), ell(0.075, 0.075, 0.09, 0, 0.26, 0.03, c.G, 6, 4, false), ell(0.085, 0.085, 0.1, 0, -0.26, 0.03, c.G, 6, 4, false), ell(0.05, 0.06, 0.06, -0.03, 0.1, 0.07, c.R, 5, 4, false), ell(0.045, 0.07, 0.06, 0.035, -0.1, 0.075, c.R, 5, 4, false), box(0.012, 0.3, 0.05, 0.03, 0.02, 0.085, c.D)]; },
  // pocket: a ridge round a round dark hole, flaring out into the rock
  pocket: (h, c) => {
    const RR = [0.085, 0.1, 0.125, 0.15, 0.18, 0.23, 0.3], ZZ = [0.03, 0.055, 0.075, 0.062, 0.035, 0.012, -0.03], S = 14, pos = [], idx = [];
    for (let i = 0; i < RR.length; i++) for (let j = 0; j < S; j++) { const a = j / S * Math.PI * 2; pos.push(Math.cos(a) * RR[i], Math.sin(a) * RR[i] * 0.92, ZZ[i]); }
    for (let i = 0; i < RR.length - 1; i++) for (let j = 0; j < S; j++) { const a = i * S + j, b = i * S + (j + 1) % S, d = (i + 1) * S + j, e = (i + 1) * S + (j + 1) % S; idx.push(a, d, b, b, d, e); }
    const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); t.setIndex(idx); t.computeVertexNormals(); t.userData.ring = { radii: [0.3, 0.43, 0.56, 0.69, 0.81, 0.91, 1], S };
    const d = new THREE.CircleGeometry(0.098, 16); d.scale(1, 0.92, 1); d.translate(0, 0, 0.03); return [tint(t, c.G), tint(d, c.D)];
  },
  // pinch: a vertical rib, deep at the bottom, tapering up; soft shade towards its foot
  pinch: (h, c) => [bump(0.115, 0.22, 0, 0, c.G, c.D, (u, v) => (0.17 - 0.05 * v) * Math.pow(Math.max(0, 1 - u * u), 1.6) * Math.pow(Math.max(0, 1 - v * v * v * v), 1.4) - 0.03, 12, 6)],
  // sloper: smooth rounded bulge, soft shade under it
  sloper: (h, c) => [bump(0.27, 0.2, 0, 0, c.G, c.D, (u, v) => 0.14 * Math.pow(Math.max(0, 1 - u * u - v * v), 2) - 0.03, 10, 8)],
  // crimp: thin flat edge with a thin dark line under it
  crimp: (h, c) => [bump(0.2, 0.045, 0, 0.015, c.G, c.D, (u, v) => { const e = Math.pow(Math.max(0, 1 - Math.pow(u, 6)), 1.2), r = v >= -0.334 ? Math.pow(1 - (v + 0.334) / 1.334, 0.7) : Math.max(0, 1 - (-0.334 - v) / 0.333); return 0.115 * e * r - 0.03; }, 8, 6), box(0.36, 0.01, 0.07, 0, -0.016, 0.04, c.D)],
};
// chalk patch on the grip surface in the hold frame: [cx, cy, rx, ry, inner radius share (ring)]
const CHALK = { jug: [0, 0.075, 0.12, 0.034, 0], crimp: [0, 0.024, 0.17, 0.027, 0], sloper: [0, 0.03, 0.15, 0.09, 0], pinch: [0, -0.03, 0.033, 0.14, 0], tufa: [0, 0, 0.05, 0.19, 0], pocket: [0, 0, 0.15, 0.14, 0.66] };
const CCACHE = {}, MB = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), RC = new THREE.Raycaster(), RO = new THREE.Vector3(), RD = new THREE.Vector3(0, 0, -1);
// a soft-edged chalk disc (or ring round a pocket) laid on the hold's surface (rays along -z hit the drawn form), smeared a little down and sideways. Start holds and jugs/rests: a bigger patch.
function chalk(h, shape) {
  const [cx, cy, rx0, ry0, rin] = CHALK[h.type], big = h.i < 2 || h.rest || h.type === 'jug', k = big ? 1.3 : 1, rx = rx0 * k * (h.rest && h.type === 'jug' ? 1.75 : 1), ry = ry0 * (h.type === 'crimp' ? 1 : k), skew = (((h.i * 37) % 7) - 3) / 12;
  const key = h.type + (h.rest ? 1 : 0) + (big ? 1 : 0) + (h.i * 37) % 7, hit0 = CCACHE[key]; if (hit0) return patch(hit0[0], hit0[1], hit0[2], shape[0].attributes.color.array);   // the patch only depends on type, rest, size and skew: built once
  const tm = new THREE.Mesh(mergeGeometries(shape), MB), R = 3, ring = rin > 0, S = ring ? 14 : 9, prof = ring ? [0, 1, 1, 0] : [1, 1, 0.6, 0], pos = [], chv = [], idx = [];
  for (let i = 0; i <= R; i++) for (let j = 0; j < (!ring && i === 0 ? 1 : S); j++) {   // solid: centre vertex then 3 rings; ring: 4 rings
    const t = ring ? rin + (1 - rin) * i / R : i / R, a = j / S * Math.PI * 2, v = Math.sin(a) * ry * t - 0.28 * ry * t * t, u = Math.cos(a) * rx * t + skew * rx * v / ry;
    RO.set(cx + u, cy + v, 0.6); RC.set(RO, RD); const hit = RC.intersectObject(tm, false)[0];
    pos.push(cx + u, cy + v, hit ? 0.6 - hit.distance + (h.type === 'tufa' ? 0.02 : 0.011) : -0.03); chv.push(hit ? prof[i] : 0);
  }
  tm.geometry.dispose();
  const at = (i, j) => (ring ? i * S + j % S : i === 0 ? 0 : 1 + (i - 1) * S + j % S);
  for (let j = 0; j < S; j++) { if (!ring) idx.push(0, at(1, j), at(1, j + 1)); for (let i = ring ? 0 : 1; i < R; i++) idx.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1)); }
  CCACHE[key] = [pos, chv, idx]; return patch(pos, chv, idx, shape[0].attributes.color.array);
}
// geometry from positions + chalk weights, lit by its own normals; colour = the hold's body colour (rgb of the first vertex of the shape)
function patch(pos, chv, idx, col) {
  const g = new THREE.BufferGeometry(), n = chv.length, cl = new Float32Array(n * 3); for (let i = 0; i < n; i++) cl.set(col.subarray(0, 3), i * 3);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); g.setAttribute('ch', new THREE.Float32BufferAttribute(chv, 1)); g.setAttribute('br', new THREE.BufferAttribute(new Float32Array(n), 1)); return g;
}
// chalk tick: a short slanted chalk stroke on the rock (built in world space from the wall surface). Start holds have one under them; the player adds more (G13).
function tick(wall, u0, yC, to, rock, dx = 0.09, dy = 0.13, N = 3, wd = 0.011) {
  const pos = [], chv = [], idx = [], nor = [];
  for (let s = 0; s <= N; s++) for (let l = -1; l <= 1; l++) {
    wall.surf(u0 + (s / N - 0.5) * dx + l * wd, yC + (s / N - 0.5) * dy, to); pos.push(to.p.x + to.n.x * 0.006, to.p.y + to.n.y * 0.006, to.p.z + to.n.z * 0.006); nor.push(to.n.x, to.n.y, to.n.z); chv.push(l ? 0 : 1);
  }
  for (let s = 0; s < N; s++) for (let l = 0; l < 2; l++) { const a = s * 3 + l; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  const g = patch(pos, chv, idx, new Float32Array(new THREE.Color(rock[0]).toArray())); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return morphAttrs(g, null);
}
// geometry of one hold in its own frame (shape + its chalk patch); rock = [light, shade]. Exported for the type sheet (scripts/g11Sheet.js).
export function holdGeos(h, rock = HUBC) { const base = new THREE.Color(rock[h.shade ? 1 : 0]), c = { G: '#' + base.getHexString(), R: '#' + base.clone().lerp(new THREE.Color('#ffffff'), 0.1).getHexString(), D: '#' + new THREE.Color(rock[1]).multiplyScalar(0.5).getHexString() }, s = SHAPES[h.type](h, c), k = chalk(h, s); s.forEach((g, n) => knobPart(g, n, c)); return [...s, knobChalk(k, h, c)]; }
// half sizes (m) of the drawn hold along its side and up axes: the HUD uses them to keep cards and the rope off holds within reach
const HALF = { jug: [0.17, 0.13], tufa: [0.085, 0.3], pocket: [0.165, 0.15], pinch: [0.075, 0.22], sloper: [0.26, 0.2], crimp: [0.21, 0.07] };
export const holdHalf = (h, o = [0, 0]) => { o[0] = HALF[h.type][0] * (h.type === 'jug' && h.rest ? 1.75 : 1); o[1] = HALF[h.type][1]; return o; };
const DEPTH = { jug: 0.15, tufa: 0.125, pocket: 0.075, pinch: 0.13, sloper: 0.09, crimp: 0.09 };


// front-most surface under every grid point, by rasterising the front-facing triangles in boulder space (x = u, z = depth)
function faceGrid(geo, P, { nu, ny, hw, y0, du, dy, base, right, front }) {
  const p = geo.attributes.position, ix = geo.index.array, Z = new Float32Array(nu * ny).fill(-Infinity);
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2], ax = p.getX(a), ay = p.getY(a), bx = p.getX(b), by = p.getY(b), cx = p.getX(c), cy = p.getY(c), area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (area <= 1e-10) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + hw) / du - 1e-6)), i1 = Math.min(nu - 1, Math.floor((Math.max(ax, bx, cx) + hw) / du + 1e-6));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / dy - 1e-6)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / dy + 1e-6));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = -hw + i * du, y = y0 + j * dy, wa = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area, wb = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area, wc = 1 - wa - wb;
      if (wa < -1e-5 || wb < -1e-5 || wc < -1e-5) continue;
      const z = wa * p.getZ(a) + wb * p.getZ(b) + wc * p.getZ(c); if (z > Z[j * nu + i]) Z[j * nu + i] = z;
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) {
    const u = -hw + i * du, z = Z[j * nu + i] === -Infinity ? 0 : Z[j * nu + i], k = (j * nu + i) * 3;
    P[k] = base.x + right.x * u + front.x * z; P[k + 1] = base.y + y0 + j * dy; P[k + 2] = base.z + right.z * u + front.z * z;
  }
}

export function makeWall(b, groundHeight) {
  const mesh = b.mesh, right = new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw)), front = b.front, base = mesh.position;
  mesh.updateMatrixWorld();
  const hw = b.w / 2 * 0.8, y0 = 0.15, y1 = b.h - 0.2, nu = Math.round(2 * hw / STEP) + 1, ny = Math.round((y1 - y0) / STEP) + 1;
  const du = 2 * hw / (nu - 1), dy = (y1 - y0) / (ny - 1);
  const P = new Float32Array(nu * ny * 3), N = new Float32Array(nu * ny * 3), rc = new THREE.Raycaster(), org = new THREE.Vector3(), dir = front.clone().negate();
  if (b.sector) faceGrid(mesh.geometry, P, { nu, ny, hw, y0, du, dy, base, right, front }); // generated boulders: same surface, no per-ray pass over every triangle
  else for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) {
    const u = -hw + i * du, y = y0 + j * dy;
    org.copy(base).addScaledVector(right, u).addScaledVector(front, 9); org.y = base.y + y;
    rc.set(org, dir); const hit = rc.intersectObject(mesh, false)[0], k = (j * nu + i) * 3;
    if (hit) { P[k] = hit.point.x; P[k + 1] = hit.point.y; P[k + 2] = hit.point.z; }
    else { P[k] = org.x - front.x * 9; P[k + 1] = org.y; P[k + 2] = org.z - front.z * 9; }
  }
  const pt = (i, j, o) => { const k = (Math.min(ny - 1, Math.max(0, j)) * nu + Math.min(nu - 1, Math.max(0, i))) * 3; return o.set(P[k], P[k + 1], P[k + 2]); };
  const a = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3();
  for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) {
    a.subVectors(pt(i + 1, j, c), pt(i - 1, j, d)); e.subVectors(pt(i, j + 1, c), pt(i, j - 1, d)); a.cross(e).normalize(); const k = (j * nu + i) * 3; N[k] = a.x; N[k + 1] = a.y; N[k + 2] = a.z;
  }
  const UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  const wall = {
    b, id: b.id, right, front, base, hw, y0, y1, h: b.h, holds: [], group: new THREE.Group(),
    // surface at face coords -> o = {p, n, t}; clamped to the grid
    surf(u, y, o) {
      const fu = Math.min(nu - 1.001, Math.max(0, (u + hw) / du)), fy = Math.min(ny - 1.001, Math.max(0, (y - y0) / dy)), i = Math.floor(fu), j = Math.floor(fy), tu = fu - i, ty = fy - j;
      const g = (arr, out, ii, jj) => { const k = (jj * nu + ii) * 3; return out.set(arr[k], arr[k + 1], arr[k + 2]); };
      const mix = (arr, out) => { out.set(0, 0, 0); out.addScaledVector(g(arr, v1, i, j), (1 - tu) * (1 - ty)).addScaledVector(g(arr, v2, i + 1, j), tu * (1 - ty)).addScaledVector(g(arr, v3, i, j + 1), (1 - tu) * ty).addScaledVector(g(arr, v4, i + 1, j + 1), tu * ty); return out; };
      mix(P, o.p); mix(N, o.n).normalize();
      // extrapolate past the grid edges along the tangent plane so far-off coords stay on the wall plane
      const ex = u - Math.min(hw, Math.max(-hw, u)), ey = y - Math.min(y1, Math.max(y0, y));
      if (ex || ey) { o.p.addScaledVector(right, ex).addScaledVector(UP, ey); }
      o.t.copy(UP).addScaledVector(o.n, -o.n.y).normalize(); return o;
    },
    uy(p, o = {}) { o.u = (p.x - base.x) * right.x + (p.z - base.z) * right.z; o.y = p.y - base.y; return o; },
    // signed clearance of world point p from the face (>0 outside). Used by ragdoll.
    clearance(p, o) { const q = wall.uy(p), cu = Math.min(hw, Math.max(-hw, q.u)), cy = Math.min(y1, Math.max(y0, q.y)); wall.surf(cu, cy, o); return o.p.distanceTo(p) * Math.sign(v1.subVectors(p, o.p).dot(o.n) || 1); },
  };
  // ---- holds
  const prob = b.holds ? b : PROBLEMS[b.id], o = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() }, to = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() }, geos = [], rockC = ROCKC[b.id.split('-')[0]] || HUBC;
  let vc = 0;
  // the face's own colour under a hold: grey (shade) where the boulder's vertex colour is the shade grey, else the light stone
  const fcol = mesh.geometry.attributes.color, FC = FACEC.map(x => new THREE.Color(x)), cc = new THREE.Color(), cv = new THREE.Color(), so = new THREE.Vector3(), sd = new THREE.Vector3();
  const shadeAt = hd => { if (!fcol) return false; rc.set(so.copy(hd.pos).addScaledVector(hd.n, 0.6), sd.copy(hd.n).negate()); const hit = rc.intersectObject(mesh, false)[0]; if (!hit) return false; cc.setRGB(0, 0, 0); for (const k of [hit.face.a, hit.face.b, hit.face.c]) { cv.fromBufferAttribute(fcol, k); cc.add(cv); } cc.multiplyScalar(1 / 3); let bi = 0, bd = 9; FC.forEach((q, i) => { const d = (q.r - cc.r) ** 2 + (q.g - cc.g) ** 2 + (q.b - cc.b) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi === 1; };
  for (const h of prob.holds) {
    wall.surf(h.u, h.y, o);
    const shade = shadeAt({ pos: o.p, n: o.n });
    const hold = { i: h.i, shade, type: h.type, rest: h.rest, wide: h.wide, u: h.u, y: h.y, pos: o.p.clone(), n: o.n.clone(), t: o.t.clone(), side: new THREE.Vector3().crossVectors(o.t, o.n).negate(), slots: !h.wide ? [[0, 0]] : (h.type === 'tufa' || h.type === 'pinch') ? [[0, -0.13], [0, 0.13]] : [[-0.13, 0], [0.13, 0]], depth: DEPTH[h.type] };
    wall.holds.push(hold);
    _bx.copy(hold.side).negate(); _by.copy(hold.t);   // right-handed basis (x = t cross n): a left-handed one flips the winding and the holds render inside-out
    _m.makeBasis(_bx, _by, hold.n).setPosition(hold.pos);
    const gs = holdGeos({ ...h, shade }, rockC), v0 = vc; for (const g of gs) { place(g, _m); geos.push(g); vc += g.attributes.position.count; }
    hold.vr = [v0, vc]; hold.rv = 1; hold.br = 0; hold.cr = [vc - gs.at(-1).attributes.position.count, vc];   // the chalk patch's vertex range (in-reach lift)
    if (h.i < 2) { const tk = tick(wall, h.u, h.y - HALF[h.type][1] - 0.12, to, rockC); geos.push(tk); hold.cr[1] = vc += tk.attributes.position.count; }   // start holds: a short chalk tick under them
  }
  const baseGeo = mergeGeometries(geos), hm = new THREE.Mesh(baseGeo, holdMat()); hm.castShadow = false; hm.receiveShadow = false; hm.name = 'holds-' + b.id;
  wall.group.add(hm); wall.holdMesh = hm; hm.updateMatrixWorld(true);
  // in-reach cue: the chalk of the holds in `on` (a Set of hold indices, or null) eases a little brighter (only the chalk). Reduced motion: no easing, just the step.
  let brA = hm.geometry.attributes.br; const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  wall.reach = (on, dt) => {
    let dirty = false;
    for (const h of wall.holds) { const tg = on && on.has(h.i) ? 1 : 0; let v = still ? tg : h.br + (tg - h.br) * Math.min(1, dt * 8); if (Math.abs(v - tg) < 0.01) v = tg; if (v !== h.br) { h.br = v; brA.array.fill(v, h.cr[0], h.cr[1]); dirty = true; } }
    if (dirty) brA.needsUpdate = true; return dirty;
  };
  // G13b: how much of its type shape each hold shows follows its tier (saved mastery, tick marks). A new wall shows it at once; later learn() sets new looks and morph(dt) eases to them
  // over revealT (reduced motion: step). Only called when the player is at the wall (climb start, inspect).
  const fillRv = h => hm.geometry.attributes.rv.array.fill(h.rv, h.vr[0], h.vr[1]);
  wall.learn = (now = false) => {
    const tiers = holdTiers(b.id, wall.holds.length);
    for (const h of wall.holds) { const to = C.climb.mastery.reveal[tiers[h.i]]; if (now || still) { if (h.rv !== to) { h.rv = to; fillRv(h); hm.geometry.attributes.rv.needsUpdate = true; } h.ease = null; h.rvTo = to; } else if (to !== h.rvTo) { h.rvTo = to; h.ease = { from: h.rv, t: 0 }; } }
  };
  wall.morph = dt => {
    let dirty = false;
    for (const h of wall.holds) { const e = h.ease; if (!e) continue; e.t += dt; const x = Math.min(1, e.t / C.climb.mastery.revealT); h.rv = x >= 1 - 1e-6 ? h.rvTo : e.from + (h.rvTo - e.from) * x * x * (3 - 2 * x); if (h.rv === h.rvTo) h.ease = null; fillRv(h); dirty = true; }
    if (dirty) hm.geometry.attributes.rv.needsUpdate = true; return dirty;
  };
  wall.learn(true);
  // G13 player tick marks [{h} | {u, y}]: merged into the holds' own mesh (no new material, no new draw call). A tick sits under its hold (below the start tick on start holds) or at its foot spot.
  let tickKey = '[]';
  wall.tickSpot = m => (m.h === undefined ? [m.u, m.y] : (hd => hd && [hd.u, hd.y - HALF[hd.type][1] - (hd.i < 2 ? 0.25 : 0.1)])(wall.holds[m.h]));
  wall.setTicks = list => {
    wall.learn(); const key = JSON.stringify(list); if (key === tickKey) return; tickKey = key;
    const add = list.map(m => wall.tickSpot(m)).filter(Boolean).map(([u, y]) => { const g = tick(wall, u, y, to, rockC, 0.13, 0.08, 6, 0.017), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { wall.uy(v1.fromBufferAttribute(p, i), uyT); v2.copy(base).addScaledVector(right, uyT.u).addScaledVector(front, 9).y = base.y + uyT.y; rc.set(v2, dir); const hit = rc.intersectObject(mesh, false)[0]; const lift = i % 3 === 1 && i > 2 && i < p.count - 3 ? 0.006 : 0.0005; if (hit) { v2.copy(hit.point).addScaledVector(front, lift); p.setXYZ(i, v2.x, v2.y, v2.z); } }   // on the drawn rock (not the coarse climbing grid); only the spine stands proud, so the ink pass draws no line round it
      const ch = g.attributes.ch; for (let i = 3; i < p.count - 3; i++) if (i % 3 !== 1) ch.setX(i, 0.3);   // a bolder stroke than a start tick: chalk reaches across it
      return g; });
    const old = hm.geometry; hm.geometry = add.length ? mergeGeometries([baseGeo, ...add]) : baseGeo; old.dispose(); add.forEach(g => g.dispose());
    brA = hm.geometry.attributes.br; for (const h of wall.holds) { brA.array.fill(h.br, h.cr[0], h.cr[1]); fillRv(h); } brA.needsUpdate = hm.geometry.attributes.rv.needsUpdate = true;
  };
  const uyT = {};
  // grip point of a hold for a slot: 3 cm above the DRAWN surface under that slot (measured by ray, so the hand never floats or sinks whatever the shape: pocket hole, fin taper, dome edge)
  const rcH = new THREE.Raycaster(), ro = new THREE.Vector3(), rd = new THREE.Vector3();
  for (const hold of wall.holds) hold.sd = hold.slots.map(q => {
    ro.copy(hold.pos).addScaledVector(hold.side, q[0]).addScaledVector(hold.t, q[1]).addScaledVector(hold.n, 0.5); rd.copy(hold.n).negate(); rcH.set(ro, rd);
    const hit = rcH.intersectObject(hm, false)[0]; return hit ? (0.5 - hit.distance) : hold.depth;
  });
  wall.gripPos = (hold, slot, out) => { const si = hold.slots[slot] ? slot : 0, q = hold.slots[si]; return out.copy(hold.pos).addScaledVector(hold.side, q[0]).addScaledVector(hold.t, q[1]).addScaledVector(hold.n, hold.sd[si] + 0.03); };
  // ---- crash pad
  // size and place: a body let go falls roughly straight down from where it hangs, so the pad sits under the hang line of the route (hips about 1.1 m under the hand, standing off the rock by padHang),
  // reaches back to the foot of the rock, and stops padGap short of the walk marker. Width follows the holds' spread. Never larger than padMax.
  const K = C.climb, ref = wall.surf(0, 1.0, o).p.clone(), outAt = y => (wall.surf(0, y, o).p.x - ref.x) * front.x + (o.p.z - ref.z) * front.z;
  const hy = prob.holds.map(h => h.y), hu = prob.holds.map(h => h.u), yHi = Math.max(0.8, Math.max(...hy) - 1.1);
  let lo = 9, hi = -9; for (let k = 0; k <= 8; k++) { const q = outAt(Math.max(0.3, 0.7 + (yHi - 0.7) * k / 8)) + K.padHang; lo = Math.min(lo, q); hi = Math.max(hi, q); }
  const mk = b.marker ? (b.marker.x - ref.x) * front.x + (b.marker.z - ref.z) * front.z : 9, rock = outAt(0.25);
  let z1 = Math.min(hi + K.padMargin, mk - K.padGap), z0 = Math.max(rock, lo - K.padMargin);
  if (z1 - z0 < K.padSize[1]) z1 = Math.min(z0 + K.padSize[1], mk - K.padGap);
  z0 = Math.min(z0, z1 - K.padSize[1]); z0 = Math.max(z0, z1 - K.padMax[1]); if (z0 < rock - 0.4) z0 = rock - 0.4;   // base depth when the route is short, never more than padMax
  const uc = (Math.min(...hu) + Math.max(...hu)) / 2, PD = z1 - z0, PW = Math.min(K.padMax[0], Math.max(K.padSize[0], Math.max(...hu) - Math.min(...hu) + 1.8)), zc = (z0 + z1) / 2;
  const cx = ref.x + front.x * zc + right.x * uc, cz = ref.z + front.z * zc + right.z * uc, gh = groundHeight(cx, cz);
  const padGeo = new THREE.BoxGeometry(PW, C.climb.padH, PD), side = toon('#2fa3a0');
  if (b.sector) { // generated pads are vertex coloured so a sector's pads merge into one draw call
    const cl = [], a = new THREE.Color('#2fa3a0'), t = new THREE.Color('#f2b441'); for (let i = 0; i < padGeo.attributes.position.count; i++) { const c = padGeo.attributes.normal.getY(i) > 0.5 ? t : a; cl.push(c.r, c.g, c.b); }
    padGeo.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); padGeo.deleteAttribute('uv'); padGeo.clearGroups();
  }
  const pad = new THREE.Mesh(padGeo, b.sector ? toon('vc') : [side, side, toon('#f2b441'), side, side, side]);
  pad.position.set(cx, gh + C.climb.padH / 2 - 0.01, cz); pad.rotation.y = b.yaw; pad.castShadow = true; pad.receiveShadow = false; wall.group.add(pad);
  wall.pad = { x: cx, z: cz, hw: PW / 2, hd: PD / 2, top: gh + C.climb.padH - 0.01, mesh: pad };
  // floor under (x,z): pad top inside the pad, else terrain
  wall.floor = (x, z) => { const dx = x - cx, dz = z - cz, lu = dx * right.x + dz * right.z, lf = dx * front.x + dz * front.z; return (Math.abs(lu) < PW / 2 && Math.abs(lf) < PD / 2) ? Math.max(groundHeight(x, z), wall.pad.top) : groundHeight(x, z); };
  wall.onPad = (x, z) => wall.floor(x, z) > groundHeight(x, z) + 0.01;
  return wall;
}
