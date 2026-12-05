// L1b: which faces of the hub karst ring carry lead routes, and their climbing surface. Every ring pillar tall enough gets a buttress strip (1 or 2 routes) laid on the pillar:
// its depth is an upper envelope of the pillar surfaces in front of it (slab / overhang limited), with relief under the holds; its edges and top sink into the rock behind.
// layoutFaces() is cheap plain data at start-up (same seed = same routes); stripGeo() builds a route's rock mesh only when the player walks near.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frontZ } from './raster.js';
import { C } from '../../config.js';
import { vnoise, smoothstep, lerp } from '../noise.js';
import { stream } from './rng.js';
import { genLeadRoute, LEAD_GRADES, BOLT } from './leadRoute.js';
import { ADJ, NOUN } from './names.js';
import { faceFeatures, field } from '../boulders.js';

const K = C.climb.lead.face, U0 = -5, DU = 0.4, DY = 0.4;
const q = v => Math.round(v * 100) / 100;

// front-most pillar surface in a face frame (origin at pillar p, depth along (fx, fz)), rasterised on a (u, world y) grid
function raster(p, pillars, fx, fz, y0, ny) {
  const nu = Math.round(-2 * U0 / DU) + 1, yaw = Math.atan2(fx, fz), geo = mergeGeometries(pillars.filter(o => Math.hypot(o.x - p.x, o.z - p.z) <= 24).map(o => o.g.clone().translate(-p.x, -y0, -p.z).rotateY(-yaw))), Z = frontZ(geo, nu, ny, -U0, 0, DU, DY);
  // bilinear sample at (u, world y); -99 = no rock
  return (u, y) => {
    const fu = Math.min(nu - 1.001, Math.max(0, (u - U0) / DU)), fv = Math.min(ny - 1.001, Math.max(0, (y - y0) / DY)), i = Math.floor(fu), j = Math.floor(fv), tu = fu - i, tv = fv - j;
    let s = 0, w = 0; for (const [di, dj, k] of [[0, 0, (1 - tu) * (1 - tv)], [1, 0, tu * (1 - tv)], [0, 1, (1 - tu) * tv], [1, 1, tu * tv]]) { const z = Z[(j + dj) * nu + i + di]; if (z > -98) { s += z * k; w += k; } }
    return w > 0.2 ? s / w : -99;
  };
}
// the buttress depth by height (rel. base): at least the rock behind, no more than `slab` m back and `over` m out per metre up
function envelope(P, W, base, h) {   // h: height covered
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
  const x = u - r.u0, two = face.routes.length > 1, g = r.ledge;
  let relief = 0; const fw = smoothstep(0.1, 0.5, y) * (1 - smoothstep(r.h - 0.5, r.h - 0.1, y)) * (1 - smoothstep(r.w / 2 - 0.35, r.w / 2 - 0.05, Math.abs(x)));
  if (fw > 0) relief = field(r, r.feat, r.seed, x, y) * fw;
  let z = face.E(y) + relief + (vnoise(u * 0.9 + face.seed, y * 0.7) - 0.5) * 0.16;
  const outer = two ? Math.sign(r.u0) === Math.sign(u) : true, s = outer ? smoothstep(face.W / 2 - 0.9, face.W / 2, Math.abs(u)) : 0, top = smoothstep(r.anchor[1] + 0.35, r.h, y), k = Math.max(s, top);
  if (k > 0) { const back = face.P(u, face.base + y); z = lerp(z, Math.min(z - 0.3, back > -98 ? back - 0.3 : z - 1.4), k); }
  const bare = z;
  if (g && k < 0.5) z += ledgeOut(g, x - g.u, y);
  return { z, relief, bare };
}
// L4 rest ledge: the rock under it swells out LEDGE m over 1.4 m and ends in a flat top (the shelf the climber stands on)
export const LEDGE = 0.34;
const ledgeOut = (g, x, y) => LEDGE * (1 - smoothstep(0.65, 1.15, Math.abs(x))) * (y < g.y - 0.07 ? smoothstep(g.y - 1.5, g.y - 0.07, y) : 1 - smoothstep(g.y - 0.07, g.y + 0.07, y));
// the shelf's place: depth of the rock above it
export const ledgeZ = (face, r) => depth(face, r, r.u0 + r.ledge.u, r.ledge.y + 0.35).bare;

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
    if (r.ledge && Math.abs(x - r.ledge.u) < 1) c.lerp(shade, smoothstep(r.ledge.y - 0.7, r.ledge.y - 0.12, y) * smoothstep(r.ledge.y + 0.02, r.ledge.y - 0.1, y));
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
      const r = { id: 'k' + (p.deg < 0 ? 'm' + -p.deg : p.deg) + (two ? 'ab'[k] : ''), lead: true, karst: face.id, kind: 'vertical', u0, w: W / offs.length, h: q(gen.anchor[1] + 1.1), d: 3, bolts: gen.bolts, anchor: gen.anchor, holds: gen.holds, nBolts: bolts, maxS: 60, yaw: face.yaw, deg: p.deg, key: [p.deg, k] };
      r.angle = q(Math.atan2(E(r.anchor[1]) - E(1.2), r.anchor[1] - 1.2) * 180 / Math.PI);
      face.routes.push(r);
    });
    faces.push(face);
  }
  // grades: the steeper the face, the harder (with a seeded nudge), spread evenly over 5c .. 7a; names: a seeded walk through the game's word pairs (names.js; none repeats under 80)
  const all = faces.flatMap(f => f.routes), G = stream(seed, 'lead', 'grades'), na = G.int(0, 15), nn = G.int(0, 19);
  const order = all.map(r => [r.angle + G.range(-5, 5) + r.nBolts * 0.6, r]).sort((a, b) => a[0] - b[0]);
  order.forEach(([, r], i) => { r.gi = Math.min(LEAD_GRADES.length - 1, Math.floor(i / order.length * LEAD_GRADES.length)); });
  all.forEach((r, i) => { const gen = genLeadRoute(stream(seed, 'lead', ...r.key, 'holds'), r.gi, r.nBolts); r.holds = gen.holds; r.bolts = gen.bolts; r.anchor = gen.anchor; r.grade = LEAD_GRADES[r.gi]; r.oldAs = 'V' + (2 + Math.floor(r.gi / 3));   // others' chalk (config climb.bare.old)
    const a = ADJ[(na + i * 5) % ADJ.length], n = NOUN[(nn + i * 3) % NOUN.length]; r.name = a[0] + ' ' + n[0]; r.nameTh = n[1] + a[1]; });
  places(faces);
  return faces;
}
// surfaces and places
function places(faces) {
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
}
// L4: the long lines of the back mountain (C.climb.lead.back): each is a face of its own (built, drawn and signed by itself) on a strip facing the sea.
// pillars: the ring's and the massif's together (the rock behind the strips)
export function layoutBack(pillars, ground) {
  const B = C.climb.lead.back, seed = C.world.seed + '|v' + C.world.genVersion;
  const faces = B.lines.map((l, i) => {
    const p = { x: l.x, z: l.z }, gen = genLeadRoute(stream(seed, 'lead', 'back', i, 'holds'), l.gi, l.bolts, { restEvery: l.restEvery, ledge: l.ledge }), h = q(gen.anchor[1] + 1.1), y0 = -6;
    const P = raster(p, pillars, 0, 1, y0, Math.ceil((h + 14 - y0) / DY) + 2), W = B.width; let z = 10, base = 0, E = null;
    for (let it = 0; it < 4; it++) { base = ground(p.x, p.z + z + K.stand) - 0.15; E = envelope(P, W, base, h + 1); z = E(1); }
    const face = { id: 'face' + l.id, tall: true, deg: 'back' + i, x: p.x, z: p.z, fx: 0, fz: 1, yaw: 0, W, base, P, E, seed: q(7 + i * 11.3), side: l.side, routes: [] };
    const r = { id: l.id, lead: true, tall: true, karst: face.id, kind: 'vertical', u0: 0, w: W, h, d: 3, bolts: gen.bolts, anchor: gen.anchor, holds: gen.holds, ledge: gen.ledge, nBolts: l.bolts, maxS: B.maxS, yaw: 0, name: l.name, nameTh: l.nameTh, grade: l.grade, oldAs: l.oldAs, side: l.side };
    r.angle = q(Math.atan2(E(r.anchor[1]) - E(1.2), r.anchor[1] - 1.2) * 180 / Math.PI);
    face.routes.push(r); return face;
  });
  places(faces);
  return faces;
}
