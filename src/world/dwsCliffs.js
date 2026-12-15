// D1: the Azure sea cliffs, for deep water solo (owner 2026-12-14). Original limestone buttresses that rise straight out of deep water in front of the ledge (island.json `ledge`)
// and lean out over it, a rock bridge across one bay, a dark tide band at the waterline, deep water with a foam ring and lapping waves round the foot.
// A route's face is a "developed" wall (climb/wall.js, as world/gen/roof.js): face coords (x across, s = metres up the line), the line's lean from island.json `lean`.
// Part of the lazy Azure chunk (world/azure.js): none of this is in the JS at start.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { vnoise, smoothstep, lerp } from './noise.js';
import { stream } from './gen/rng.js';
import { genLeadRoute, LEAD_GRADES } from './gen/leadRoute.js';
import { ROUTES } from './gen/names.js';
import { faceFeatures, field } from './boulders.js';

const SEA = C.world.seaLevel, D2R = Math.PI / 180, DS = 0.05, S0 = -1.5, SW = 3.6, CELL = 0.4, ROW = 0.45;
export const BASE = SEA - 0.95;   // s = 0: under water; the start holds (s 1.6) are 0.65 m over the still sea
const TOP_OVER = 1.3, MARK = 1.8, WATERLINE = 1.05, BAND = 1.55;   // rock over a route's top (m of s); a route's start: the water MARK m out from the face's foot
const q2 = v => Math.round(v * 100) / 100;
const PAL = Object.fromEntries(['lime', 'limeShade', 'stain', 'leafDark', 'leaf'].map(k => [k, new THREE.Color(C.pal[k])]));

// lean [[s, deg past vertical], ...] -> the line's side view: d metres out over the water, h metres up, both from the face's foot, by s metres along the line
function makeProfile(lean, reach) {
  const angle = s => { if (s <= lean[0][0]) return lean[0][1]; for (let i = 1; i < lean.length; i++) if (s <= lean[i][0]) { const [a, x] = lean[i - 1], [b, y] = lean[i]; return lerp(x, y, smoothstep(a, b, s)); } return lean.at(-1)[1]; };
  const n = Math.ceil((30 - S0) / DS), zero = Math.round(-S0 / DS), PD = new Float64Array(n + 1), PH = new Float64Array(n + 1);
  for (let i = zero + 1; i <= n; i++) { const a = angle(S0 + (i - 0.5) * DS) * D2R; PD[i] = PD[i - 1] + Math.sin(a) * DS; PH[i] = PH[i - 1] + Math.cos(a) * DS; }
  for (let i = zero - 1; i >= 0; i--) { const a = angle(S0 + (i + 0.5) * DS) * D2R; PD[i] = PD[i + 1] - Math.sin(a) * DS; PH[i] = PH[i + 1] - Math.cos(a) * DS; }
  function profile(s, o = {}) {
    const f = Math.min(n - 0.001, Math.max(0, (s - S0) / DS)), i = Math.floor(f), t = f - i, a = angle(s) * D2R, ex = s - Math.min(Math.max(s, S0), 30);
    o.d = reach + lerp(PD[i], PD[i + 1], t) + Math.sin(a) * ex; o.h = lerp(PH[i], PH[i + 1], t) + Math.cos(a) * ex; o.a = a; return o;
  }
  function nearestS(d, h) {
    const x = d - reach; let best = 0, bd = 1e9;
    const at = i => { const k = (PD[i] - x) ** 2 + (PH[i] - h) ** 2; if (k < bd) { bd = k; best = i; } };
    for (let i = 0; i <= n; i += 8) at(i);
    for (let i = Math.max(0, best - 8), e = Math.min(n, best + 8); i <= e; i++) at(i);
    const s = S0 + best * DS, a = angle(s) * D2R; return s + Math.max(-DS, Math.min(DS, (x - PD[best]) * Math.sin(a) + (h - PH[best]) * Math.cos(a)));
  }
  return { angle, profile, nearestS };
}

// one route of island.json -> the problem def the climbing uses (holds as world/gen/leadRoute.js lays them; no bolts)
function routeDef(D, c, r) {
  const P = makeProfile(r.lean, c.reach), ch = ROUTES[r.id], o = {}, p = {};
  P.profile(1.2, o); P.profile(2.9 + 1.67 * r.bolts, p);
  const steep = Math.atan2(p.d - o.d, p.h - o.h) / D2R, mix = Math.max(0, r.gi - Math.max(0, Math.round((steep - 4) / 5)));   // as world/gen/leadFaces.js: a steeper line gets better holds
  const gen = genLeadRoute(stream(D.seed + '|v1', 'lead', 'natural', r.id), mix, r.bolts, { restEvery: steep > 9 || mix >= 4 ? 1 : 2, crux: r.crux, feat: ch.feat });
  if (steep > 9) for (const h of gen.holds) if (h.type === 'sloper') h.type = 'pocket';
  for (const h of gen.holds) if (P.angle(h.y) > 35) h.type = h.rest || h.i % 2 ? 'jug' : 'tufa';   // nothing thin under a roof
  const def = { id: r.id, lead: false, dws: true, bolts: null, u0: 0, w: SW, h: q2(gen.anchor[1] + 1.1), d: 3, holds: gen.holds, crux: r.crux, maxS: 64, name: ch.name[0], nameTh: ch.name[1], grade: LEAD_GRADES[r.gi], gi: r.gi, oldAs: 'V' + (2 + Math.floor(r.gi / 3)),
    side: r.u < 0 ? -1 : 1, angle: q2(steep), zone: c.zone, cliff: c.id, sea: SEA - 1.1 };
  def.kind = r.lean.some(([, a]) => a >= 45) ? 'roof' : 'vertical';
  def.seed = 11 + r.u + c.pos[1] * 0.13; def.feat = faceFeatures(def, def.seed);
  return { def, P, u: r.u };
}

const rough = (x, s, seed) => (vnoise(x * 0.55 + seed, s * 0.38) - 0.5) * 1.1 + (vnoise(x * 1.7, s * 1.2 + seed) - 0.5) * 0.35;

function colourOf(c, x, s, a, relief, sTop, seed) {
  c.copy(PAL.lime).lerp(PAL.limeShade, smoothstep(0.6, 0.72, vnoise(x * 0.5 + 3 + seed, s * 0.33 + 2)));
  const streak = vnoise(x * 2.4 + 7 + seed, s * 0.14 + 4.2); c.lerp(PAL.limeShade, smoothstep(0.64, 0.74, streak) * 0.9).lerp(PAL.stain, smoothstep(0.76, 0.86, streak) * 0.55);
  c.lerp(PAL.limeShade, smoothstep(35, 50, a) * 0.7).lerp(PAL.stain, smoothstep(-0.05, -0.1, relief) * 0.85);
  if (s < 1.35) c.lerp(PAL.stain, 0.75 * (1 - smoothstep(0.9, 1.35, s)) + 0.25);
  if (s > sTop - 1.5 && vnoise(x * 1.3 + seed, s * 1.7) > 0.45) c.copy(vnoise(x * 2.1, s * 2.3 + seed) > 0.5 ? PAL.leaf : PAL.leafDark);
  return c;
}

// one buttress: a loft of plan outlines (columns round it, rows up the line). Its own frame: x = right of the face, y = up from BASE, z = out over the water from the back.
function buttress(D, c, made) {   // made: its routes' defs
  const yaw = c.yaw * D2R, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx, hw = c.w / 2, [px, pz] = c.pos;
  const lines = made.sort((a, b) => a.u - b.u);
  const seed = (c.pos[1] % 37) / 3.1, sTop = Math.max(...lines.map(l => l.def.h)) + TOP_OVER, E = hw - 0.5;
  // columns round the outline: left flank (back to front), the front (strips exactly), right flank, the back
  const cols = [];
  for (const [du, k] of [[0, 0], [-0.35, 0.3], [-0.2, 0.66], [0.1, 0.9]]) cols.push({ x: -hw + du, k, ex: -E, side: -1 });
  { let at = -E; const span = (x0, x1, strip) => { const n = Math.max(1, Math.round((x1 - x0) / CELL)); for (let i = cols.length && cols.at(-1).k === 1 && Math.abs(cols.at(-1).x - x0) < 1e-6 ? 1 : 0; i <= n; i++) cols.push({ x: x0 + (x1 - x0) * i / n, k: 1, ex: x0 + (x1 - x0) * i / n, strips: strip === undefined ? [] : [strip] });
      if (strip !== undefined) for (const q of cols) if (q.k === 1 && q.x >= x0 - 1e-6 && q.x <= x1 + 1e-6 && !q.strips.includes(strip)) q.strips.push(strip); };
    lines.forEach((l, k) => { const x0 = l.u - SW / 2, x1 = l.u + SW / 2; if (x0 > at + 0.05) span(at, x0); span(x0, x1, k); at = x1; });
    if (at < E - 0.05) span(at, E); }
  for (const [du, k] of [[-0.1, 0.9], [0.2, 0.66], [0.35, 0.3], [0, 0]]) cols.push({ x: hw + du, k, ex: E, side: 1 });
  for (const x of [hw * 0.5, 0, -hw * 0.5]) cols.push({ x, k: 0, ex: x > 0 ? E : x < 0 ? -E : 0, back: true });
  // rows: a grid in s, with every route's top, the waterline and the band's edge exactly
  const must = [...new Set([...lines.map(l => l.def.h), sTop, WATERLINE, BAND])], rows = [...must];
  for (let s = S0; s < sTop; s += ROW) if (must.every(m => Math.abs(m - s) > 0.15)) rows.push(s);
  rows.sort((a, b) => a - b);
  // a column's side view: a strip's own inside it, blended across the gaps
  const A = {}, B = {};
  const sideAt = (x, s, o) => {
    let L = null, R = null; for (const l of lines) { if (l.u + SW / 2 <= x + 1e-6) L = l; else if (l.u - SW / 2 >= x - 1e-6 && !R) R = l; else if (Math.abs(x - l.u) <= SW / 2 + 1e-6) return l.P.profile(s, o); }
    if (!L || !R) return (L || R).P.profile(s, o);
    const t = (x - L.u - SW / 2) / Math.max(1e-6, R.u - L.u - SW); L.P.profile(s, A); R.P.profile(s, B); o.d = lerp(A.d, B.d, t); o.h = lerp(A.h, B.h, t); o.a = lerp(A.a, B.a, t); return o;
  };
  const N = cols.length, M = rows.length, pos = new Float32Array((N * M + N + 1) * 3), col = new Float32Array(pos.length), idx = [], o = {}, cc = new THREE.Color();
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const q = cols[i], s = rows[j], k = (j * N + i) * 3; sideAt(q.ex, s, o); let x = q.x, y = o.h, z, relief = 0;
    const under = 0.35 * (1 - smoothstep(0.2, 0.9, s));   // the sea has bitten in under the tide line
    if (q.k === 1) {
      let r = (vnoise(q.x * 0.9 + seed, s * 0.7) - 0.5) * 0.14, amp = 1;
      for (const l of lines) { const xr = q.x - l.u, gap = Math.abs(xr) - SW / 2; amp = Math.min(amp, Math.max(smoothstep(0, 1.1, gap), smoothstep(l.def.h, l.def.h + 1.2, s)));
        const fw = smoothstep(0.1, 0.5, s) * (1 - smoothstep(l.def.h - 0.5, l.def.h - 0.1, s)) * (1 - smoothstep(SW / 2 - 0.35, SW / 2 - 0.05, Math.abs(xr)));
        if (fw > 0) { relief = field(l.def, l.def.feat, l.def.seed, xr, s) * fw; r += relief; } }
      r += rough(q.x, s, seed) * amp; y = o.h - Math.sin(o.a) * r; z = o.d + Math.cos(o.a) * r - under;
    } else if (q.k > 0) { z = (o.d - under) * q.k + rough(q.k * 7 + q.side * 3, s, seed) * 0.35; x = q.x + rough(s * 0.8 + q.side * 11, q.k * 5 + s, seed) * 0.45; }
    else { z = rough(q.x, s, seed + 5) * 0.2; x = q.x + (q.back ? 0 : rough(s + q.side * 5, s, seed) * 0.3); }
    pos.set([x, y, z], k); colourOf(cc, x + (q.k < 1 ? z : 0), s, o.a / D2R, relief, sTop, seed); col.set([cc.r, cc.g, cc.b], k);
  }
  // the cap: the top outline drawn in to a rounded crown
  { const top = (M - 1) * N, mid = M * N, c0 = [0, 0, 0]; for (let i = 0; i < N; i++) for (let a = 0; a < 3; a++) c0[a] += pos[(top + i) * 3 + a] / N;
    for (let i = 0; i < N; i++) { const k = (mid + i) * 3; for (let a = 0; a < 3; a++) pos[k + a] = lerp(pos[(top + i) * 3 + a], c0[a], 0.45); pos[k + 1] += 0.8 + (vnoise(i * 0.7, seed) - 0.5) * 0.7;
      const g = vnoise(i * 0.55, seed + 2); cc.copy(g > 0.6 ? PAL.leaf : g > 0.35 ? PAL.leafDark : PAL.lime); col.set([cc.r, cc.g, cc.b], k); }
    const k = (mid + N) * 3; pos.set([c0[0], c0[1] + 1.4, c0[2]], k); col.set([PAL.leafDark.r, PAL.leafDark.g, PAL.leafDark.b], k); }
  const quad = (a, b, d, e) => idx.push(a, b, d, b, e, d);
  const inStrip = []; for (let j = 0; j < M - 1; j++) for (let i = 0; i < N; i++) { const i2 = (i + 1) % N, a = cols[i], b = cols[i2];
    const strip = a.k === 1 && b.k === 1 ? a.strips.find(k => b.strips.includes(k) && rows[j + 1] <= lines[k].def.h + 1e-6) : undefined;
    if (strip === undefined) quad(j * N + i, j * N + i2, (j + 1) * N + i, (j + 1) * N + i2); else (inStrip[strip] ||= []).push([i, i2, j]);
  }
  for (let i = 0; i < N; i++) { const i2 = (i + 1) % N, top = (M - 1) * N, mid = M * N; quad(top + i, top + i2, mid + i, mid + i2); idx.push(mid + i, mid + i2, mid + N); }
  // one set of normals for the whole loft (body and strips), so no seam shows between them
  const full = new THREE.BufferGeometry(); full.setAttribute('position', new THREE.BufferAttribute(pos, 3)); full.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const all = idx.slice(); for (const list of inStrip) for (const [i, i2, j] of list || []) all.push(j * N + i, j * N + i2, (j + 1) * N + i, j * N + i2, (j + 1) * N + i2, (j + 1) * N + i);
  full.setIndex(all); full.computeVertexNormals();
  const nor = full.attributes.normal.array.slice();
  const body = full.clone(); body.setIndex(idx);
  const world = new THREE.Matrix4().makeRotationY(yaw).setPosition(px, BASE, pz); body.applyMatrix4(world);
  // the same loft seen from another zone: every few columns and rows of the grid (the strips included), so the far shape and colours are the near ones
  let far; { const fi = [], quadF = (a, b, d, e) => fi.push(a, b, d, b, e, d), ci = cols.map((q, i) => i).filter(i => cols[i].k < 1 || i % 5 === 0 || cols[i - 1]?.k < 1 || cols[i + 1]?.k < 1), rj = rows.map((s, j) => j).filter(j => j % 5 === 0 || j === M - 1);
    ci.forEach((i, n) => { const i2 = ci[(n + 1) % ci.length], top = (M - 1) * N, mid = M * N; for (let m = 0; m + 1 < rj.length; m++) quadF(rj[m] * N + i, rj[m] * N + i2, rj[m + 1] * N + i, rj[m + 1] * N + i2); quadF(top + i, top + i2, mid + i, mid + i2); fi.push(mid + i, mid + i2, mid + N); });
    const g = full.clone(); g.setIndex(fi); far = g.toNonIndexed(); far.applyMatrix4(world); }
  // the strips: each route's own face mesh (climb/wall.js reads it, climb/cliff.js draws it)
  const routes = lines.map((l, li) => {
    const sc = cols.map((q, i) => [q, i]).filter(([q]) => q.k === 1 && q.strips.includes(li)).map(([, i]) => i), nx = sc.length - 1, ns = rows.findIndex(s => Math.abs(s - l.def.h) < 1e-6);
    const P = new Float32Array((nx + 1) * (ns + 1) * 3), Nn = new Float32Array(P.length), Cl = new Float32Array(P.length), fc = new Float32Array(P.length), ix = [];
    for (let j = 0; j <= ns; j++) sc.forEach((i, c2) => { const from = (j * N + i) * 3, k = (j * (nx + 1) + c2) * 3; P.set([pos[from] - l.u, pos[from + 1], pos[from + 2]], k); Nn.set(nor.subarray(from, from + 3), k); Cl.set(col.subarray(from, from + 3), k); fc.set([cols[i].x - l.u, rows[j], 0], k); });
    for (let j = 0; j < ns; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; ix.push(a, b, d, b, e, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(Cl, 3)); g.setAttribute('fc', new THREE.BufferAttribute(fc, 3)); g.setIndex(ix);
    const at = (i, j, out) => { const k = (j * (nx + 1) + i) * 3; return out.set(P[k], P[k + 1], P[k + 2]); }, V = [0, 1, 2, 3].map(() => new THREE.Vector3());
    function point(x, s, out) {
      const gx = Math.min(nx - 0.001, Math.max(0, (x + SW / 2) / SW * nx)), i = Math.floor(gx), tx = gx - i; let lo = 0, hi = ns; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rows[m] <= s) lo = m; else hi = m; }
      const ts = Math.min(1, Math.max(0, (s - rows[lo]) / (rows[lo + 1] - rows[lo])));
      at(i, lo, V[0]); at(i + 1, lo, V[1]); at(i, lo + 1, V[2]); at(i + 1, lo + 1, V[3]); return out.copy(V[0]).lerp(V[1], tx).lerp(V[2].lerp(V[3], tx), ts);
    }
    const r = l.def, x = px + rx * l.u, z = pz + rz * l.u;
    r.pos = [x, z]; r.base = BASE; r.yaw = yaw; r.front = new THREE.Vector3(fx, 0, fz);
    r.mesh = new THREE.Mesh(g, toon('vc', { pal: 'rock' })); r.mesh.position.set(x, BASE, z); r.mesh.rotation.y = yaw; r.mesh.updateMatrixWorld();
    r.dev = { s0: S0, point, angle: l.P.angle, profile: l.P.profile, nearestS: l.P.nearestS };
    const m = c.reach + MARK; r.marker = new THREE.Vector3(x + fx * m, SEA, z + fz * m);
    return r;
  });
  // where the rock meets the water (world x, z), for the foam and the tide band
  const jw = rows.findIndex(s => Math.abs(s - WATERLINE) < 1e-6), v = new THREE.Vector3();
  const shore = cols.map((q, i) => { v.fromArray(pos, (jw * N + i) * 3).applyMatrix4(world); return [v.x, v.z]; }); shore.push(shore[0]);
  // the tide band: the outline's rows up to BAND, a hair off the rock, dark and fading out upwards
  const bp = [], bc = [], put = (i, j) => { const k = (j * N + i) * 3; v.set(pos[k] + nor[k] * 0.04, pos[k + 1] + nor[k + 1] * 0.04, pos[k + 2] + nor[k + 2] * 0.04).applyMatrix4(world); bp.push(v.x, v.y, v.z); bc.push(0.05, 0.09, 0.07, 0.62 * (1 - smoothstep(SEA + 0.2, SEA + 0.62, v.y))); };
  for (let j = 0; j < M - 1; j++) { if (rows[j] < 0.4 || rows[j + 1] > BAND + 1e-6) continue; for (let i = 0; i < N; i++) { const i2 = (i + 1) % N; put(i, j); put(i2, j); put(i, j + 1); put(i2, j); put(i2, j + 1); put(i, j + 1); } }
  const band = new THREE.BufferGeometry(); band.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); band.setAttribute('color', new THREE.Float32BufferAttribute(bc, 4));
  // solid for walkers, swimmers and kayaks
  const colliders = [], circle = (u, zl, r) => colliders.push({ x: px + rx * u + fx * zl, z: pz + rz * u + fz * zl, r, h: 99 });
  for (let u = -E; u <= E + 0.01; u += E / 4) circle(u, c.reach - 0.55, 0.8);
  for (let zl = 0.5; zl < c.reach - 0.6; zl += 1.1) for (const s of [-1, 1]) circle(s * (hw - 0.5), zl, 0.65);
  for (let u = -E; u <= E + 0.01; u += E / 3) circle(u, 0.55, 0.65);
  // closed to a swimmer: the rock's own plan at the height of a head over the water (the faces come up to a metre out past `reach` there)
  let out = c.reach, wide = hw; for (let k = 0; k < N * M * 3; k += 3) if (pos[k + 1] > 1.2 && pos[k + 1] < 2.8) { wide = Math.max(wide, Math.abs(pos[k])); out = Math.max(out, pos[k + 2]); }
  const inside = (x, z, m = 0.1) => { const u = (x - px) * rx + (z - pz) * rz, zl = (x - px) * fx + (z - pz) * fz; if (zl < -m || zl > out + m || Math.abs(u) > wide + m) return false;
    const du = Math.abs(u) - (wide - 1.1), dz = zl - (out - 1.1); return !(du > 0 && dz > 0 && Math.hypot(du, dz) > 1.1 + m); };
  return { c, body, far, routes, shore, band, colliders, inside, top: sTop, world };
}

// the rock bridge over a bay: from one buttress's flank to the next, high over the water (original shape: a lopsided vault with a thick shoulder)
function bridge(a, b) {
  const end = (k, y, side) => new THREE.Vector3(k.c.pos[0] + k.c.reach - 1.9, SEA + y, k.c.pos[1] + side * (k.c.w / 2 - 0.9));
  const P0 = end(a, 8.6, 1), P2 = end(b, 10.4, -1), P1 = new THREE.Vector3((P0.x + P2.x) / 2 + 1.6, SEA + 15.6, lerp(P0.z, P2.z, 0.42));
  const SEG = 18, SIDE = 10, pos = [], col = [], idx = [], T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), p = new THREE.Vector3(), cc = new THREE.Color();
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG, u = 1 - t; p.set(0, 0, 0).addScaledVector(P0, u * u).addScaledVector(P1, 2 * u * t).addScaledVector(P2, t * t);
    T.set(0, 0, 0).addScaledVector(P0, -u).addScaledVector(P1, u - t).addScaledVector(P2, t).normalize(); U.set(1, 0, 0).addScaledVector(T, -T.x).normalize(); W.crossVectors(T, U);
    const thick = 1 + 1.1 * (1 - smoothstep(0, 0.3, t)) + 0.6 * smoothstep(0.75, 1, t);
    for (let k = 0; k < SIDE; k++) {
      const an = k / SIDE * Math.PI * 2, n = 1 + (vnoise(i * 0.8 + k * 3.1, k * 1.7) - 0.5) * 0.55, x = U.x * Math.cos(an) * 1.5 + W.x * Math.sin(an) * 1.05, y = U.y * Math.cos(an) * 1.5 + W.y * Math.sin(an) * 1.05, z = U.z * Math.cos(an) * 1.5 + W.z * Math.sin(an) * 1.05;
      pos.push(p.x + x * thick * n, p.y + y * thick * n, p.z + z * thick * n);
      const g = vnoise(i * 0.6 + k, 3); cc.copy(y > 0.6 ? (g > 0.5 ? PAL.leaf : PAL.leafDark) : y < -0.4 ? (g > 0.55 ? PAL.stain : PAL.limeShade) : g > 0.62 ? PAL.limeShade : PAL.lime); col.push(cc.r, cc.g, cc.b);
    }
  }
  for (let i = 0; i < SEG; i++) for (let k = 0; k < SIDE; k++) { const a0 = i * SIDE + k, a1 = i * SIDE + (k + 1) % SIDE, b0 = a0 + SIDE, b1 = a1 + SIDE; idx.push(a0, a1, b0, a1, b1, b0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return { geo: g, apex: P1 };
}

// the ledge's seaward outline and spurs (island.json `ledge`), as a rock face down into the water
function ledgeSkirt(zone) {
  const L = zone.ledge, x1 = zone.center[0] + zone.size[0] / 2, line = [[x1, L.from], [L.spurX, L.from]];
  let z = L.from;
  for (const [a, b] of L.spurs) { if (a > z) line.push([L.x, z], [L.x, a], [L.spurX, a]); line.push([L.spurX, b]); z = b; if (b < L.to) line.push([L.x, b]); }
  line.push([x1, L.to]);
  const top = SEA + 0.4, pos = [], col = [], bp = [], bc = [], cc = new THREE.Color();
  for (let s = 0; s + 1 < line.length; s++) {
    const [ax, az] = line[s], [bx, bz] = line[s + 1], len = Math.hypot(bx - ax, bz - az); if (len < 0.01) continue;
    const n = Math.max(1, Math.round(len / 1.2)), nx = (bz - az) / len, nz = -(bx - ax) / len;
    const at = (i, low) => { const x = ax + (bx - ax) * i / n, zz = az + (bz - az) * i / n, out = 0.06 + (low ? 0.15 + vnoise(x * 1.3, zz * 1.3) * 0.45 : 0); return [x + nx * out, low ? SEA - 1.6 : top + 0.02, zz + nz * out]; };
    for (let i = 0; i < n; i++) {
      const a = at(i), b = at(i + 1), c = at(i + 1, 1), d = at(i, 1);
      cc.copy(vnoise((ax + i) * 0.7, az * 0.7 + i) > 0.55 ? PAL.stain : PAL.limeShade);
      for (const v of [a, b, d, b, c, d]) { pos.push(...v); col.push(cc.r, cc.g, cc.b); }
      const lift = (v, dn, al) => { bp.push(v[0] + nx * dn, v[1], v[2] + nz * dn); bc.push(0.05, 0.09, 0.07, al); };
      const m = (v, w, t) => [lerp(v[0], w[0], t), lerp(v[1], w[1], t), lerp(v[2], w[2], t)], e = (top - (SEA + 0.3)) / (top - (SEA - 1.6));
      const a1 = m(a, d, e), b1 = m(b, c, e), a2 = m(a, d, 0.5), b2 = m(b, c, 0.5);
      lift(a1, 0.03, 0.55); lift(b1, 0.03, 0.55); lift(a2, 0.03, 0.62); lift(b1, 0.03, 0.55); lift(b2, 0.03, 0.62); lift(a2, 0.03, 0.62);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const band = new THREE.BufferGeometry(); band.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); band.setAttribute('color', new THREE.Float32BufferAttribute(bc, 4));
  return { geo: g, band, line };
}

// deep water under the cliffs: darker than the open sea near the rock, a white foam ring where rock meets water, and rings of foam that run out from it in a slow rhythm.
// One sheet just over the sea; its texture holds the distance to the rock (metres / 8).
async function water(lines, pause) {
  const X0 = 236, X1 = 270, Z0 = 24, Z1 = 148, CS = 0.4, nx = Math.ceil((X1 - X0) / CS), nz = Math.ceil((Z1 - Z0) / CS), d = new Uint8Array(nx * nz);
  const segs = []; for (const l of lines) for (let i = 0; i + 1 < l.length; i++) { const [ax, az] = l[i], [bx, bz] = l[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz; if (L > 1e-6) segs.push([ax, az, dx, dz, L]); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!i && j % 40 === 0) await pause();
    const x = X0 + (i + 0.5) * CS, z = Z0 + (j + 0.5) * CS; let best = 64;
    for (const [ax, az, dx, dz, L] of segs) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), ex = x - ax - dx * t, ez = z - az - dz * t, q = ex * ex + ez * ez; if (q < best) best = q; }
    d[j * nx + i] = Math.round(Math.min(1, Math.sqrt(best) / 8) * 255);
  }
  const tex = new THREE.DataTexture(d, nx, nz, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const U = { tD: { value: tex }, t: { value: 0 }, deep: { value: new THREE.Color('#14586a') }, foam: { value: new THREE.Color('#f7fffa') } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vW; varying vec2 vU; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vU=uv; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vW; varying vec2 vU; uniform sampler2D tD; uniform float t; uniform vec3 deep, foam;
void main(){
  float d=texture2D(tD,vU).r*8.0, wob=sin(vW.x*2.1+t*1.7)*.07+sin(vW.z*2.7-t*2.2)*.06+sin((vW.x+vW.z)*.9+t*.8)*.05;
  float edge=smoothstep(0.,.12,min(vU.x,1.-vU.x))*smoothstep(0.,.09,min(vU.y,1.-vU.y));
  float dark=(1.-smoothstep(1.2,7.5,d+wob*2.))*.8*edge;
  float ring=1.-smoothstep(.24,.42,d+wob);
  float ph=fract(t*.42), lap=(1.-smoothstep(.04,.16,abs(d+wob-(.3+ph*1.7))))*(1.-ph)*edge;
  float ph2=fract(t*.42+.5), lap2=(1.-smoothstep(.03,.12,abs(d+wob-(.3+ph2*1.7))))*(1.-ph2)*.7*edge;
  float white=clamp(max(ring,max(lap,lap2)),0.,1.);
  float a=max(dark,white*.92);
  if(a<.01) discard;
  gl_FragColor=vec4(mix(deep,foam,white),a);
  #include <colorspace_fragment>
}` });
  const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0).rotateX(Math.PI / 2);   // uv.y follows z
  geo.translate((X0 + X1) / 2, SEA + 0.015, (Z0 + Z1) / 2);
  const idx = geo.index.array; for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];   // face up
  const m = new THREE.Mesh(geo, mat); m.name = 'azure-water'; m.renderOrder = 1;
  return { mesh: m, update: t => { U.t.value = t; } };
}

// everything: -> { routes, body (one mesh), band (one mesh), water, colliders, blocked(x, z) (a swimmer can not be inside rock), buttresses, bridge }
export async function buildSeaCliffs(D, pause) {   // pause(): between the pieces, so a build during play is not one long frame
  const zone = D.zones.find(z => z.id === 'azure'), list = [];
  for (const c of (D.cliffs || []).filter(c => c.zone === 'azure' && c.shape === 'sea')) {
    const lines = []; for (const r of D.routes.filter(r => r.cliff === c.id)) { await pause(); lines.push(routeDef(D, c, r)); }
    await pause(); list.push(buttress(D, c, lines));
  }
  await pause();
  const br = bridge(list[2], list[3]), skirt = ledgeSkirt(zone);
  const geos = [...list.map(b => b.body), br.geo.toNonIndexed(), skirt.geo].map(g => (g.index ? g.toNonIndexed() : g));
  const body = new THREE.Mesh(mergeGeometries(geos), toon('vc', { pal: 'rock' })); body.name = 'cliffs-azure'; body.receiveShadow = true;
  const band = new THREE.Mesh(mergeGeometries([...list.map(b => b.band), skirt.band]), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, side: THREE.DoubleSide }));
  band.name = 'azure-tide'; band.renderOrder = 2;
  const far = new THREE.Mesh(mergeGeometries([...list.map(b => b.far), br.geo.toNonIndexed()]), body.material); far.name = 'cliffs-azure-far'; far.visible = false;
  const sheet = await water([...list.map(b => b.shore), skirt.line], pause);
  return { routes: list.flatMap(b => b.routes), body, far, band, water: sheet, colliders: list.flatMap(b => b.colliders), buttresses: list, bridge: br,
    blocked: (x, z) => list.some(b => b.inside(x, z)) };
}
