// L1b: which faces of the hub karst ring carry lead routes, and their climbing surface. Every ring pillar tall enough gets a buttress strip (1 or 2 routes) laid on the pillar:
// its depth is an upper envelope of the pillar surfaces in front of it (slab / overhang limited), with relief under the holds; its edges and top sink into the rock behind.
// layoutFaces() is cheap plain data at start-up (same seed = same routes); stripGeo() builds a route's rock mesh only when the player walks near.
import * as THREE from 'three';
import { C } from '../../config.js';
import { vnoise, smoothstep, lerp } from '../noise.js';
import { stream } from './rng.js';
import { genLeadRoute, LEAD_GRADES, BOLT } from './leadRoute.js';
import { LEAD_NAMES } from './names.js';
import { faceFeatures, field } from '../boulders.js';

const K = C.climb.lead.face, U0 = -5, DU = 0.4, DY = 0.4;
const q = v => Math.round(v * 100) / 100;

// front-most pillar surface in a face frame (origin at pillar p, depth along (fx, fz)), rasterised on a (u, world y) grid
function raster(p, pillars, fx, fz, y0, ny) {
  const nu = Math.round(-2 * U0 / DU) + 1, Z = new Float32Array(nu * ny).fill(-99);
  for (const o of pillars) {
    if (Math.hypot(o.x - p.x, o.z - p.z) > 24) continue;
    const a = o.g.attributes.position, ix = o.g.index.array, v = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let t = 0; t < ix.length; t += 3) {
      for (let k = 0; k < 3; k++) { const i = ix[t + k], dx = a.getX(i) - p.x, dz = a.getZ(i) - p.z; v[k][0] = dx * fz - dz * fx; v[k][1] = a.getY(i); v[k][2] = dx * fx + dz * fz; }
      const [A, B, D] = v, area = (B[0] - A[0]) * (D[1] - A[1]) - (D[0] - A[0]) * (B[1] - A[1]); if (area <= 1e-8) continue;
      const i0 = Math.max(0, Math.ceil((Math.min(A[0], B[0], D[0]) - U0) / DU)), i1 = Math.min(nu - 1, Math.floor((Math.max(A[0], B[0], D[0]) - U0) / DU));
      const j0 = Math.max(0, Math.ceil((Math.min(A[1], B[1], D[1]) - y0) / DY)), j1 = Math.min(ny - 1, Math.floor((Math.max(A[1], B[1], D[1]) - y0) / DY));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = U0 + i * DU, y = y0 + j * DY, wa = ((B[0] - x) * (D[1] - y) - (D[0] - x) * (B[1] - y)) / area, wb = ((D[0] - x) * (A[1] - y) - (A[0] - x) * (D[1] - y)) / area, wc = 1 - wa - wb;
        if (wa < -1e-5 || wb < -1e-5 || wc < -1e-5) continue;
        const z = wa * A[2] + wb * B[2] + wc * D[2]; if (z > Z[j * nu + i]) Z[j * nu + i] = z;
      }
    }
  }
  // bilinear sample at (u, world y); -99 = no rock
  return (u, y) => {
    const fu = Math.min(nu - 1.001, Math.max(0, (u - U0) / DU)), fv = Math.min(ny - 1.001, Math.max(0, (y - y0) / DY)), i = Math.floor(fu), j = Math.floor(fv), tu = fu - i, tv = fv - j;
    let s = 0, w = 0; for (const [di, dj, k] of [[0, 0, (1 - tu) * (1 - tv)], [1, 0, tu * (1 - tv)], [0, 1, (1 - tu) * tv], [1, 1, tu * tv]]) { const z = Z[(j + dj) * nu + i + di]; if (z > -98) { s += z * k; w += k; } }
    return w > 0.2 ? s / w : -99;
  };
}
// the buttress depth by height (rel. base): at least the rock behind, no more than `slab` m back and `over` m out per metre up
function envelope(P, W, base, h) {
  const n = Math.ceil((h + 1.2) / DY) + 1, E = new Float32Array(n);
  for (let j = 0; j < n; j++) { let m = -99; for (let u = -W / 2 + 0.3; u <= W / 2 - 0.29; u += 0.4) m = Math.max(m, P(u, base + Math.max(0.2, -1.2 + j * DY))); E[j] = m > -98 ? m + K.proud : -99; }
  for (let j = 1; j < n; j++) E[j] = Math.max(E[j], E[j - 1] - K.slab * DY);
  for (let j = n - 2; j >= 0; j--) E[j] = Math.max(E[j], E[j + 1] - K.over * DY);
  const raw = E.slice();
  for (let it = 0; it < 4; it++) { const c = E.slice(); for (let j = 1; j < n - 1; j++) E[j] = (c[j - 1] + 2 * c[j] + c[j + 1]) / 4; }
  for (let j = 0; j < n; j++) E[j] = Math.max(E[j], raw[j] - 0.12);
  return y => { const f = Math.min(n - 1.001, Math.max(0, (y + 1.2) / DY)), j = Math.floor(f); return lerp(E[j], E[j + 1], f - j); };
}
// depth of the strip surface at face u (from the face centre), height y: envelope + calm noise + relief under the holds; outer edges and the top sink into the rock
function depth(face, r, u, y) {
  const x = u - r.u0, two = face.routes.length > 1;
  let relief = 0; const fw = smoothstep(0.1, 0.5, y) * (1 - smoothstep(r.h - 0.5, r.h - 0.1, y)) * (1 - smoothstep(r.w / 2 - 0.35, r.w / 2 - 0.05, Math.abs(x)));
  if (fw > 0) relief = field(r, r.feat, r.seed, x, y) * fw;
  let z = face.E(y) + relief + (vnoise(u * 0.9 + face.seed, y * 0.7) - 0.5) * 0.16;
  const outer = two ? Math.sign(r.u0) === Math.sign(u) : true, s = outer ? smoothstep(face.W / 2 - 0.9, face.W / 2, Math.abs(u)) : 0, top = smoothstep(r.anchor[1] + 0.35, r.h, y), k = Math.max(s, top);
  if (k > 0) { const back = face.P(u, face.base + y); z = lerp(z, Math.min(z - 0.3, back > -98 ? back - 0.3 : z - 1.4), k); }
  return { z, relief };
}

// the rock mesh of one route: local frame x = from the route centre, y = above the base, z = depth (what climb/wall.js expects of a boulder)
export function stripGeo(face, r) {
  const nx = Math.ceil(r.w / K.cell[0]), ny = Math.ceil((r.h + 1.2) / K.cell[1]), g = new THREE.PlaneGeometry(r.w, r.h + 1.2, nx, ny); g.translate(0, (r.h - 1.2) / 2, 0); g.deleteAttribute('uv');
  const p = g.attributes.position, nr = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color(), n = new THREE.Vector3(), m = new THREE.Vector3(), e = 0.07;
  const lime = new THREE.Color(C.pal.lime), shade = new THREE.Color(C.pal.limeShade), stain = new THREE.Color(C.pal.stain), moss = new THREE.Color(C.pal.leafDark), leaf = new THREE.Color(C.pal.leaf);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), u = x + r.u0, d = depth(face, r, u, y); p.setZ(i, d.z);
    const du = (depth(face, r, u + e, y).z - depth(face, r, u - e, y).z) / (2 * e), dv = (depth(face, r, u, y + e).z - depth(face, r, u, y - e).z) / (2 * e), dE = (face.E(y + 0.3) - face.E(y - 0.3)) / 0.6;
    n.set(-du, -dv, 1).normalize(); m.set((vnoise(u * 0.5 + face.seed, y * 0.45) - 0.5) * 0.5, -dE + (vnoise(u * 0.45, y * 0.5 + face.seed + 4) - 0.5) * 0.5, 1).normalize(); n.lerp(m, 0.6).normalize(); nr.setXYZ(i, n.x, n.y, n.z);   // calm normals: broad toon bands, relief stays in the geometry
    c.copy(lime).lerp(shade, smoothstep(0.62, 0.74, vnoise(u * 0.42 + face.seed * 0.7, y * 0.3 + 2) + dE * 0.35));
    const streak = vnoise(u * 2.6 + face.seed * 1.9, y * 0.13 + 4.2); c.lerp(shade, smoothstep(0.64, 0.74, streak) * 0.9).lerp(stain, smoothstep(0.76, 0.86, streak) * 0.45);
    c.lerp(stain, smoothstep(-0.05, -0.1, d.relief) * 0.85).lerp(moss, smoothstep(0.55, 0.1, y)).lerp(leaf, smoothstep(r.h - 0.55, r.h - 0.2, y));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// pillars: world/karst.js makeKarst().pillars; ground: terrain height before the route shelves; -> faces, each {id, deg, W, base, seed, routes: [problem defs]}
export function layoutFaces(pillars, ground) {
  const [CX, CZ] = C.world.center, seed = C.world.seed + '|v' + C.world.genVersion, faces = [];
  for (const p of pillars) {
    const R = stream(seed, 'lead', p.deg), l = Math.hypot(CX - p.x, CZ - p.z), fx = (CX - p.x) / l, fz = (CZ - p.z) / l, y0 = ground(p.x, p.z) - 6;
    const P = raster(p, pillars, fx, fz, y0, Math.ceil((p.top - y0) / DY) + 2), two = p.rad >= K.twoRad, W = two ? K.width2 : K.width, offs = two ? [-W / 4, W / 4] : [0];
    let z = 10, base = 0, E = null;
    for (let it = 0; it < 4; it++) { base = ground(p.x + fx * (z + K.stand), p.z + fz * (z + K.stand)) - 0.15; E = envelope(P, W, base, 16); z = E(1); }
    const room = p.top - base - K.headroom, most = Math.min(7, Math.floor((room - BOLT.first[1]) / BOLT.gap[1])); if (most < 5) continue;   // not a big face
    const face = { id: 'face' + (p.deg < 0 ? 'm' + -p.deg : p.deg), deg: p.deg, x: p.x, z: p.z, fx, fz, yaw: Math.atan2(fx, fz), W, base, P, E, seed: q(R.range(0, 40)), routes: [] };
    offs.forEach((u0, k) => {
      const bolts = R.int(5, most), gen = genLeadRoute(stream(seed, 'lead', p.deg, k, 'holds'), 0, bolts);
      const r = { id: 'k' + (p.deg < 0 ? 'm' + -p.deg : p.deg) + (two ? 'ab'[k] : ''), lead: true, karst: face.id, kind: 'vertical', u0, w: W / offs.length, h: q(gen.anchor[1] + 1.1), d: 3, bolts: gen.bolts, anchor: gen.anchor, holds: gen.holds, nBolts: bolts, maxS: 60, lite: true, yaw: face.yaw, deg: p.deg, key: [p.deg, k] };
      r.angle = q(Math.atan2(E(r.anchor[1]) - E(1.2), r.anchor[1] - 1.2) * 180 / Math.PI);
      face.routes.push(r);
    });
    faces.push(face);
  }
  // grades: the steeper the face, the harder (with a seeded nudge), spread evenly over 5c .. 7a; names: a seeded shuffle
  const all = faces.flatMap(f => f.routes), G = stream(seed, 'lead', 'grades'), N = LEAD_NAMES.slice();
  for (let i = N.length - 1; i > 0; i--) { const j = G.int(0, i); [N[i], N[j]] = [N[j], N[i]]; }
  const order = all.map(r => [r.angle + G.range(-5, 5) + r.nBolts * 0.6, r]).sort((a, b) => a[0] - b[0]);
  order.forEach(([, r], i) => { r.gi = Math.min(LEAD_GRADES.length - 1, Math.floor(i / order.length * LEAD_GRADES.length)); });
  all.forEach((r, i) => { const gen = genLeadRoute(stream(seed, 'lead', ...r.key, 'holds'), r.gi, r.nBolts); r.holds = gen.holds; r.bolts = gen.bolts; r.anchor = gen.anchor; r.grade = LEAD_GRADES[r.gi][0]; r.oldAs = LEAD_GRADES[r.gi][1]; [r.name, r.nameTh] = N[i % N.length]; });
  // surfaces and places
  for (const face of faces) {
    const rx = face.fz, rz = -face.fx;
    for (const r of face.routes) {
      r.seed = q(face.seed + r.u0 * 3 + 5); r.feat = faceFeatures(r, r.seed); r.front = new THREE.Vector3(face.fx, 0, face.fz);
      const x = face.x + rx * r.u0, z = face.z + rz * r.u0; r.pos = [x, z]; r.base = face.base;
      const d = depth(face, r, r.u0, 1).z + K.stand; r.marker = new THREE.Vector3(x + face.fx * d, face.base + 0.15, z + face.fz * d);
    }
    // collision circles along the foot of the buttress, and the signpost beside the first marker
    face.colliders = []; for (let u = -face.W / 2 + 0.8; u <= face.W / 2 - 0.79; u += 0.8) { const d = face.E(1) - 0.95; face.colliders.push([face.x + rx * u + face.fx * d, face.z + rz * u + face.fz * d, 0.9]); }
    const a = face.routes[0], su = -(face.routes.length > 1 ? 1.15 : 1.5);
    face.sign = new THREE.Vector3(a.marker.x + rx * su - face.fx * 0.65, a.marker.y, a.marker.z + rz * su - face.fz * 0.65);
  }
  return faces;
}
