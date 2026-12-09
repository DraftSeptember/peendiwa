// L1d: the lead routes of the karst ring and the back mountain, on the natural rock. No rock is added: each route stands at a hand-picked spot on a pillar (C.climb.lead.ring / back.lines),
// its climbing surface is the pillar triangles that are there, cut to the route's rectangle (skinGeo). The same seed = the same rock = the same routes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frontZ } from './raster.js';
import { C } from '../../config.js';
import { stream } from './rng.js';
import { genLeadRoute, LEAD_GRADES } from './leadRoute.js';
import { ROUTES } from './names.js';

const K = C.climb.lead.face, HW = 3, STEP = 0.2, LOW = 1.2, q = v => Math.round(v * 100) / 100;

// the pillars round a spot as one mesh in the face frame (x along the face from the spot, y world, z out of the face)
const nearRock = (p, rock, ox, oz, yaw) => mergeGeometries(rock.filter(o => Math.hypot(o.x - p.x, o.z - p.z) <= 26).map(o => o.g.clone().translate(-ox, 0, -oz).rotateY(-yaw)));
// front-most surface of that mesh: (u, world y) -> depth, -99 where there is none
function sampler(geo) {
  const y0 = -6, nu = Math.round(2 * HW / STEP) + 1, ny = Math.round(58 / STEP) + 1, Z = frontZ(geo, nu, ny, HW, y0, STEP, STEP);
  return (u, y) => {
    const fu = Math.min(nu - 1.001, Math.max(0, (u + HW) / STEP)), fv = Math.min(ny - 1.001, Math.max(0, (y - y0) / STEP)), i = Math.floor(fu), j = Math.floor(fv), tu = fu - i, tv = fv - j;
    let s = 0, w = 0; for (const [di, dj, k] of [[0, 0, (1 - tu) * (1 - tv)], [1, 0, tu * (1 - tv)], [0, 1, (1 - tu) * tv], [1, 1, tu * tv]]) { const z = Z[(j + dj) * nu + i + di]; if (z > -98) { s += z * k; w += k; } }
    return w > 0.2 ? s / w : -99;
  };
}
// one convex polygon cut by a half plane: keeps the side where sign * (v[axis] - at) <= 0
function cut(poly, axis, at, sign) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = sign * (a[axis] - at), db = sign * (b[axis] - at);
    if (da <= 0) out.push(a);
    if (da * db < 0) { const k = da / (da - db); out.push(a.map((v, n) => v + (b[n] - v) * k)); }
  }
  return out;
}
// the climbing surface of a route: the front-facing pillar triangles inside |x| <= w / 2, -LOW <= y <= h (y from the base), each corner as the pillar has it (place, normal, colour),
// K.lift out of the face so it is drawn in front of the pillar it lies on
export function skinGeo(face, r) {
  const g = face.geo, A = ['position', 'normal', 'color'].map(k => g.attributes[k]), ix = g.index.array, pos = [], nor = [], col = [], idx = [], hw = r.w / 2;
  const vert = i => A.flatMap((a, n) => [a.getX(i), a.getY(i) - (n ? 0 : face.base), a.getZ(i)]);
  for (let t = 0; t < ix.length; t += 3) {
    let poly = [vert(ix[t]), vert(ix[t + 1]), vert(ix[t + 2])];
    const [a, b, c] = poly; if ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) <= 1e-8) continue;
    for (const [axis, at, sign] of [[0, -hw, -1], [0, hw, 1], [1, -LOW, -1], [1, r.h, 1]]) { poly = cut(poly, axis, at, sign); if (poly.length < 3) break; }
    if (poly.length < 3) continue;
    const v0 = pos.length / 3;
    for (const v of poly) { pos.push(v[0], v[1], v[2] + K.lift); nor.push(v[3], v[4], v[5]); col.push(v[6], v[7], v[8]); }
    for (let i = 2; i < poly.length; i++) idx.push(v0, v0 + i - 1, v0 + i);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out.setIndex(idx);
  return out;
}

// one line -> one face {id, routes: [problem def]}; rock: world/karst.js pillars and massif; ground: terrain height before the route shelves
function lay(line, rock, ground, tall) {
  const [CX, CZ] = C.world.center, p = rock.find(o => o.deg === line.rock);
  return layOn(line, p, rock, ground, { yaw: (tall ? 0 : Math.atan2(CX - p.x, CZ - p.z)) + line.turn * Math.PI / 180, tall, seed: C.world.seed + '|v' + C.world.genVersion, maxS: tall ? C.climb.lead.back.maxS : 60 });
}
// G-I3b1: the same laying, with the pillar, the way it faces and the seed handed in (the island's lines come from src/data/island.json, world/islandCliffs.js).
// line: {id, u, bolts, gi, crux, ledge, restEvery, grade, oldAs, side, ...}; p: the pillar {x, z}; o: {yaw (rad, the way the face looks out), tall, seed, maxS, chunk}
export function layOn(line, p, rock, ground, o) {
  const { yaw, tall, seed, maxS } = o, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
  const x = p.x + rx * line.u, z = p.z + rz * line.u, geo = nearRock(p, rock, x, z, yaw), Z = sampler(geo);
  // d: the front-most rock where the climber stands up from; base: the ground a stand's width out from it. Walked in from far out (the ground falls away, so guessing and correcting can
  // jump between two places and leave the marker inside the rock); three heights, since two pillars can cross there
  const level = d => ground(x + fx * (d + K.stand), z + fz * (d + K.stand)) - 0.15, front = b => Math.max(Z(0, b + 0.4), Z(0, b + 1), Z(0, b + 1.6));
  let d = 30; while (d > 0 && front(level(d)) < d) d -= 0.05;
  const base = level(d);
  // the rock's own lean: the grade on the sign counts it, so a steeper line gets better holds (one grade step per 5 degrees past 4) and a rest under every clip
  const ch = ROUTES[line.id], lean = (to, from) => Math.atan2(Z(0, base + to) - Z(0, base + from), to - from) * 180 / Math.PI;
  const steep = lean(2.85 + 1.67 * line.bolts, 1.2), mix = Math.max(0, line.gi - Math.max(0, Math.round((steep - 4) / 5)));
  const gen = genLeadRoute(stream(seed, 'lead', 'natural', line.id), mix, line.bolts, { restEvery: line.restEvery ?? (steep > 9 || mix >= 4 ? 1 : 2), ledge: line.ledge, crux: line.crux, feat: ch.feat });
  if (steep > 9) for (const h of gen.holds) if (h.type === 'sloper') h.type = 'pocket';   // a sloper does not hold on rock leaning that far
  const face = { id: 'face' + line.id, tall, deg: o.deg ?? (tall ? line.id : line.rock), x, z, fx, fz, yaw, W: K.width, base, geo, Z: (u, y) => Z(u, base + y), side: line.side, routes: [] };
  const r = { id: line.id, lead: true, tall, karst: face.id, kind: 'vertical', u0: 0, w: K.width, h: q(gen.anchor[1] + 1.1), d: 3, bolts: gen.bolts, anchor: gen.anchor, holds: gen.holds, ledge: gen.ledge, nBolts: line.bolts, crux: line.crux,
    maxS, yaw, name: ch.name[0], nameTh: ch.name[1], grade: line.grade || LEAD_GRADES[line.gi], oldAs: line.oldAs || 'V' + (2 + Math.floor(line.gi / 3)), side: line.side };
  r.angle = q(Math.atan2(face.Z(0, r.anchor[1]) - face.Z(0, 1.2), r.anchor[1] - 1.2) * 180 / Math.PI);
  r.front = new THREE.Vector3(fx, 0, fz); r.pos = [x, z]; r.base = base;
  const m = d + K.stand; r.marker = new THREE.Vector3(x + fx * m, base + 0.15, z + fz * m);
  // the flat shelf round the marker reaches in to under the first holds (a foot that leans back would leave the hill standing there)
  r.flat = q(Math.min(3.6, Math.max(2.2, m - face.Z(0, 1.6) + 0.2)));
  // Nok stands, and the signpost is, on the side where the rock comes out least
  if (!face.side) face.side = r.side = face.Z(2.2, 1) <= face.Z(-2.2, 1) ? 1 : -1;
  // collision circles along the foot of the rock, and the signpost beside the marker
  face.colliders = []; for (let u = -1.4; u <= 1.41; u += 0.7) { const f = face.Z(u, 1); if (f > -98) face.colliders.push([x + rx * u + fx * (f - 0.95), z + rz * u + fz * (f - 0.95), 0.9]); }
  const su = -1.4 * face.side;
  face.sign = new THREE.Vector3(r.marker.x + rx * su - fx * 0.65, r.marker.y, r.marker.z + rz * su - fz * 0.65);
  face.routes.push(r);
  return face;
}
export const layoutFaces = (rock, ground) => C.climb.lead.ring.map(l => lay(l, rock, ground, false));
// L4: the long lines of the back mountain, facing the sea
export const layoutBack = (rock, ground) => C.climb.lead.back.lines.map(l => lay(l, rock, ground, true));
