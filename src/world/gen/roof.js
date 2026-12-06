// L6: the Drip Cave roof lines. A "developed" wall: face coords (u across, s = metres along the line, not height) laid on a profile that starts on a 31-45 deg overhang,
// bends over and ends as a horizontal roof at the cave mouth. caveRoutes() is plain seeded data; buildCave() makes the rock (strip grids, the buttress body) and the places in the sector.
// Also the cave roof's own shape (world/sector.js draws it), recessed round the line so that the line's underside is the surface under the mouth.
import * as THREE from 'three';
import { C } from '../../config.js';
import { vnoise, smoothstep, lerp } from '../noise.js';
import { stream } from './rng.js';
import { genLeadRoute } from './leadRoute.js';
import { faceFeatures, field } from '../boulders.js';

const K = C.climb.lead.cave, DS = 0.05, S0 = -1.2, D2R = Math.PI / 180;

// ---- the profile: angle (deg past vertical) by s; d = metres out towards the mouth, h = metres up, both from the face base
export const angleAt = s => (s < K.bend[0] ? lerp(K.low, K.mid, smoothstep(0, K.bend[0], s)) : lerp(K.mid, 90, smoothstep(K.bend[0], K.bend[1], s)));
const PD = [], PH = [];
{ let d = 0, h = 0; const back = Math.round(-S0 / DS);   // integrate from s = 0 both ways
  for (let i = 0, bd = 0, bh = 0; i <= back; i++) { PD[back - i] = bd; PH[back - i] = bh; const a = angleAt(-(i + 0.5) * DS) * D2R; bd -= Math.sin(a) * DS; bh -= Math.cos(a) * DS; }
  for (let i = 1; i <= 24 / DS; i++) { const a = angleAt((i - 0.5) * DS) * D2R; d += Math.sin(a) * DS; h += Math.cos(a) * DS; PD[back + i] = d; PH[back + i] = h; } }
export function profile(s, o = {}) {
  const f = Math.min(PD.length - 1.001, Math.max(0, (s - S0) / DS)), i = Math.floor(f), t = f - i, a = angleAt(s) * D2R, ex = s - Math.min(Math.max(s, S0), S0 + (PD.length - 1) * DS);
  o.d = lerp(PD[i], PD[i + 1], t) + Math.sin(a) * ex; o.h = lerp(PH[i], PH[i + 1], t) + Math.cos(a) * ex; o.a = a; return o;
}
// the s whose profile point is nearest (d, h)
export function nearestS(d, h) {
  let best = 0, bd = 1e9;
  const at = i => { const q = (PD[i] - d) ** 2 + (PH[i] - h) ** 2; if (q < bd) { bd = q; best = i; } };
  for (let i = 0; i < PD.length; i += 8) at(i);
  for (let i = Math.max(0, best - 8), e = Math.min(PD.length - 1, best + 8); i <= e; i++) at(i);
  // between the samples: project on the tangent
  const s = S0 + best * DS, a = angleAt(s) * D2R; return s + Math.max(-DS, Math.min(DS, (d - PD[best]) * Math.sin(a) + (h - PH[best]) * Math.cos(a)));
}

// ---- routes (plain data, the same every load)
let routes = null;
export function caveRoutes() {
  if (routes) return routes;
  const seed = C.world.seed + '|v' + C.world.genVersion, q = v => Math.round(v * 100) / 100;
  routes = K.lines.map((l, i) => {
    const gen = genLeadRoute(stream(seed, 'cave', l.id, 'holds'), l.gi, l.bolts, { restEvery: l.restEvery }), h = q(gen.anchor[1] + K.over);
    // nothing to lie on under a roof: a sloper becomes a pinch; past the bend every rest is a two-hand jug
    for (const hd of gen.holds) if (hd.type === 'sloper') hd.type = 'pinch';
    // `tufas`: from the bend on, the drip cave's own tufas stand where the crimps would be (the easier of the two lines)
    if (l.tufas) for (const hd of gen.holds) if (hd.type === 'crimp' && hd.y >= K.bend[0]) hd.type = 'tufa';
    // past the bend the bolts sit beside the holds, on the camera's side (towards the middle of the cave), so the next draw shows past the climber's body
    for (const b of gen.bolts) if (b[1] >= K.bend[0]) b[0] = q(-Math.sign(l.u0) * K.boltOut);
    for (const [, by] of gen.bolts) { if (by < K.bend[1]) continue; let hd = null; for (const c of gen.holds) if (c.i > 1 && c.y <= by + 0.02) hd = c; Object.assign(hd, { type: 'jug', u: 0, rest: true, wide: true }); }
    return { id: l.id, lead: true, cave: true, shade: true, kind: 'roof', u0: l.u0, w: K.width, h, d: 3, bolts: gen.bolts, anchor: gen.anchor, holds: gen.holds, nBolts: l.bolts, maxS: 64, yaw: 0, angle: q(angleAt(1.5)), roofFrom: K.bend[1], name: l.name, nameTh: l.nameTh, grade: l.grade, oldAs: l.oldAs };
  });
  return routes;
}

// ---- the cave roof over the north half of the drip clearing
export const lip0 = x => -3 + (vnoise(x * 0.16 + 2, 4) - 0.5) * 7 + (vnoise(x * 0.55, 9) - 0.5) * 2.2 - 9 * (x / 36) ** 4;
const ROOF_Z0 = -39;
const under0 = (x, z, lip) => { const t = (z - ROOF_Z0) / (lip - ROOF_Z0); return 8.4 + 2.6 * t + (vnoise(x * 0.22, z * 0.22 + 3) - 0.5) * 2.2 + (vnoise(x * 0.7 + 5, z * 0.7) - 0.5) * 0.7 - 1.1 * smoothstep(0.86, 1, t); };
// where the line stands: its base line z0 follows from the cave's own lip, so the anchor sits just inside the mouth
const end = () => Math.max(...caveRoutes().map(r => r.h));
export const placeZ0 = () => Math.round((lip0(K.x) - profile(end()).d - K.lipPast) * 100) / 100;
export const markerD = () => profile(1).d + K.stand;

const RIM = 0.7;
// the rock under the line, at face level u (from the middle of both strips) and s: displacement along the profile normal (calm noise + relief under the holds; outer edges and the end sink back)
function offset(r, u, s) {
  const x = u - r.u0, fw = smoothstep(0.1, 0.5, s) * (1 - smoothstep(r.h - 0.5, r.h - 0.1, s)) * (1 - smoothstep(r.w / 2 - 0.35, r.w / 2 - 0.05, Math.abs(x)));
  let z = (vnoise(u * 0.9 + 4.7, s * 0.7) - 0.5) * 0.14, relief = 0;
  if (fw > 0) relief = field(r, r.feat, r.seed, x, s) * fw;
  const outer = Math.sign(r.u0) === Math.sign(x) ? smoothstep(r.w / 2 - 0.7, r.w / 2, Math.abs(x)) : 0, tip = smoothstep(r.anchor[1] + 0.3, r.h, s);
  const k = Math.max(outer, tip);
  return { z: lerp(z + relief, -RIM, k), relief, k };
}
// the strip of one line: a vertex grid in face coords; the climbing surface is that grid (bilinear), so holds sit on the drawn rock
function strip(r) {
  const nx = Math.ceil(r.w / K.cell[0]), ns = Math.ceil((r.h - S0) / K.cell[1]), P = new Float32Array((nx + 1) * (ns + 1) * 3), col = new Float32Array(P.length), nor = new Float32Array(P.length), fc = new Float32Array(P.length), idx = [];
  const lime = new THREE.Color(C.pal.lime), shade = new THREE.Color(C.pal.limeShade), stain = new THREE.Color(C.pal.stain), moss = new THREE.Color(C.pal.leafDark), c = new THREE.Color(), o = {};
  for (let j = 0; j <= ns; j++) for (let i = 0; i <= nx; i++) {
    const x = -r.w / 2 + r.w * i / nx, s = S0 + (r.h - S0) * j / ns, u = x + r.u0, k = (j * (nx + 1) + i) * 3, f = offset(r, u, s); profile(s, o);
    const ny = -Math.sin(o.a), nz = Math.cos(o.a);   // profile normal (up, out)
    P.set([x, o.h + ny * f.z, o.d + nz * f.z], k); fc.set([x, s, 0], k);
    c.copy(lime).lerp(shade, smoothstep(0.6, 0.72, vnoise(u * 0.5 + 3, s * 0.33 + 2)));
    const streak = vnoise(u * 2.4 + 7, s * 0.14 + 4.2); c.lerp(shade, smoothstep(0.64, 0.74, streak) * 0.9).lerp(stain, smoothstep(0.76, 0.86, streak) * 0.5);
    c.lerp(stain, smoothstep(-0.05, -0.1, f.relief) * 0.85).lerp(moss, smoothstep(0.5, 0.0, s)).lerp(shade, f.k * 0.8);
    col.set([c.r, c.g, c.b], k);
  }
  for (let j = 0; j < ns; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; idx.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('fc', new THREE.BufferAttribute(fc, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  // calm normals, turned a little to the sky and the mouth: broad toon bands, and the underside is not one dark sheet
  const n = g.attributes.normal, v = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) { profile(fc[i * 3 + 1], o); v.fromBufferAttribute(n, i); m.set((vnoise(P[i * 3] * 0.7 + r.u0, P[i * 3 + 2] * 0.5) - 0.5) * 0.6, -Math.sin(o.a), Math.cos(o.a)); v.lerp(m, 0.6).lerp(m.set(-0.2, 0.45, 0.85), K.lit).normalize(); nor.set([v.x, v.y, v.z], i * 3); }
  n.array.set(nor);
  // face coords -> local point and normal
  const at = (i, j, out) => { const k = (j * (nx + 1) + i) * 3; return out.set(P[k], P[k + 1], P[k + 2]); };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Cc = new THREE.Vector3(), D = new THREE.Vector3();
  function point(x, s, out) {
    const fx = Math.min(nx - 0.001, Math.max(0, (x + r.w / 2) / r.w * nx)), fs = Math.min(ns - 0.001, Math.max(0, (s - S0) / (r.h - S0) * ns)), i = Math.floor(fx), j = Math.floor(fs), tx = fx - i, ts = fs - j;
    at(i, j, A); at(i + 1, j, B); at(i, j + 1, Cc); at(i + 1, j + 1, D); return out.copy(A).lerp(B, tx).lerp(Cc.lerp(D, tx), ts);
  }
  return { geo: g, nx, ns, point, edge: (side, j) => at(side > 0 ? nx : 0, j, new THREE.Vector3()), sAt: j => S0 + (r.h - S0) * j / ns };
}

// ---- everything for the sector. ground(x, z): the sector's ground (flattened at `pads` first, see cavePads)
export const cavePads = () => { const z0 = placeZ0(), md = markerD(); return [{ x: K.x, z: z0 + md - 0.6, r: [3.6, 6.5] }]; };
export const caveMarkers = () => { const z0 = placeZ0(), md = markerD(); return caveRoutes().map(r => [K.x + r.u0 * K.spread, z0 + md]); };
// props that would stand in the line or hide it are left out of the sector
export const inCorridor = p => Math.abs(p.x - K.x) < K.width + 2.6 && p.z > placeZ0() - 3.5 && p.z < lip0(K.x) + 0.5;

export function buildCave(ground) {
  const z0 = placeZ0(), md = markerD(), base = ground(K.x, z0 + md) - 0.15, list = caveRoutes(), tipD = profile(end()).d, lipZ = z0 + tipD + K.lipPast;
  // the roof of the cave, shaped round the line: the mouth's lip meets the end of the line, the underside is held just behind the rock of the roof
  const near = x => 1 - smoothstep(K.width + 0.4, K.width + 4.5, Math.abs(x - K.x));
  const lip = x => lerp(lip0(x), lipZ + (lip0(x) - lip0(K.x)) * 0.25, near(x));
  const roofY = base + profile(end()).h;
  const under = (x, z) => { const u = under0(x, z, lip(x)), w = near(x) * smoothstep(z0 + profile(K.bend[0]).d - 2.5, z0 + profile(K.bend[1]).d - 0.4, z); return lerp(u, roofY + 0.32 + (vnoise(x * 1.3, z * 1.1) - 0.5) * 0.12, w); };
  const strips = list.map(r => {
    r.seed = 11 + r.u0; r.feat = faceFeatures(r, r.seed); r.front = new THREE.Vector3(0, 0, 1); r.base = base;
    const x = K.x + r.u0; r.pos = [x, z0];
    const s = strip(r);
    r.mesh = new THREE.Mesh(s.geo); r.mesh.position.set(x, base, z0); r.mesh.updateMatrixWorld();
    r.dev = { s0: S0, point: s.point, angle: angleAt, profile, nearestS };
    const mx = K.x + r.u0 * K.spread, mz = z0 + md; r.marker = new THREE.Vector3(mx, ground(mx, mz), mz);
    const side = Math.sign(r.u0) || 1, bx = mx + side * K.belay[0], bz = mz + K.belay[1];
    r.belay = { wall: r.id, x: bx, z: bz, yaw: Math.atan2(x - bx, z0 + 2.5 - bz) };
    return s;
  });
  // the buttress: from each outer edge of the strips up into the cave roof, and closed behind
  const pos = [], col = [], c = new THREE.Color(), v = (p, hex) => { pos.push(p.x, p.y, p.z); c.set(hex); col.push(c.r, c.g, c.b); };
  const quad = (a, b, d, e, hex) => { v(a, hex); v(b, hex); v(d, hex); v(b, hex); v(e, hex); v(d, hex); };
  const tops = [], bots = [];
  for (const side of [-1, 1]) {
    const k = side < 0 ? 0 : list.length - 1, r = list[k], s = strips[k], edge = [], top = [];
    for (let j = 0; j <= s.ns; j += 2) {
      const p = s.edge(side, Math.min(j, s.ns)).add(r.mesh.position), sAt = s.sAt(Math.min(j, s.ns)), out = side * (0.25 + vnoise(sAt * 0.8 + side * 3, 2) * 0.9);
      const tz = p.z - 0.55, t = new THREE.Vector3(p.x + out, Math.max(under(p.x + out, tz) + 0.3, p.y + 0.35), tz); edge.push(p); top.push(t);
    }
    const mid = edge.map((p, i) => p.clone().lerp(top[i], 0.45).add(new THREE.Vector3(side * (0.2 + vnoise(i * 0.7, side) * 0.5), 0, -0.15)));
    for (let i = 0; i + 1 < edge.length; i++) {
      const hex = vnoise(i * 0.9 + side * 5, 7) > 0.55 ? '#8f93a8' : '#e9e2cf';
      quad(edge[i], mid[i], edge[i + 1], mid[i + 1], hex); quad(mid[i], top[i], mid[i + 1], top[i + 1], i % 5 === 2 ? '#8a6f55' : '#8f93a8');
    }
    tops.push(top[0]); bots.push(edge[0]);
  }
  quad(bots[0], bots[1], tops[0], tops[1], '#767a9c');
  const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); body.computeVertexNormals();
  const colliders = []; for (let u = -K.width + 0.6; u <= K.width - 0.55; u += 0.8) colliders.push({ x: K.x + u, z: z0 + profile(1).d - 0.95, r: 0.9, h: 3 });
  const m = list[0].marker, sign = new THREE.Vector3(m.x - 1.25, m.y, m.z - 0.7); colliders.push({ x: sign.x, z: sign.z, r: 0.12, h: 2 });
  const wait = [m.x - 2.6, m.z + 3.4];
  return { routes: list, base, z0, lipZ, lip, under, body, colliders, sign, wait };
}
