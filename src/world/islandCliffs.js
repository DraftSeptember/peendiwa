// G-I3b1: the rock on the island. Cliffs (island.json `cliffs`) are limestone pillars from world/karst.js; the lead routes on them (island.json `routes`; G-I3b2: kind 'dws' too) are laid by the
// same code as the old ring (world/gen/leadFaces.js layOn), built once at load. Also here: the graybox ramp from the Crags floor up to the rim ledge (crags-top, end of the
// rappel link) and the wall the rappel to Azure goes down. Pure data + geometry: islandMain.js puts them in the scenes.
import * as THREE from 'three';
import { pillar } from './karst.js';
import { layOn } from './gen/leadFaces.js';
import { frontZ } from './gen/raster.js';
import { hashStr, stream } from './gen/rng.js';
import { vnoise, hash } from './noise.js';
import { toon } from '../render/toon.js';
import { C } from '../config.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const RAD = Math.PI / 180, CAP = 3, BURY = 4;   // a pillar stands CAP m over the top of its tallest route and BURY m in the ground

// R1: the Crags cliffs are crag faces (world/cragRock.js: flat broad slabs with strata ledges, blocks, roofs, joints, rockfall); the lean (rad, + out over the foot) of each is
// about what its pillar had under the route, so the grades and heights stay. A cliff `shape: 'pillar'` in island.json keeps the old round pillar.
const LEAN = { 'crags-sw': -0.05, 'crags-n': 0.07, 'crags-nw': 0.17, 'crags-w': 0.03 };
const clearOf = (D, zoneId) => {   // the places rockfall keeps off: trails, the ramp, the zone's spawn and the gates
  const Z = D.zones.find(z => z.id === zoneId), segs = [];
  for (const t of D.trails || []) for (let i = 1; i < t.points.length; i++) segs.push([t.points[i - 1], t.points[i], 2.6]);
  for (let i = 1; i < RAMP.pts.length; i++) segs.push([RAMP.pts[i - 1], RAMP.pts[i], RAMP.hw + 1.6]);
  const pts = [[...Z.spawn.pos, 6], ...(D.links || []).flatMap(l => [l.a, l.b]).filter(e => e.zone === zoneId).map(e => [...e.pos, 5])];
  return (x, z, r) => pts.some(([px, pz, pr]) => Math.hypot(x - px, z - pz) < pr + r) || segs.some(([[ax, az], [bx, bz], w]) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t) < w + r; });
};

// the limestone cliffs of a zone: [{ deg: id, x, z, rad, top, g, cores: [{ x, z, r }], cliff }] (deg: the id leadFaces.js finds the cliff by)
export function cliffRock(D, zoneId, ground, cragFace) {   // cragFace: world/cragRock.js, a lazy chunk the caller loads (the start JS has no room); without it a cliff is a pillar
  const avoid = clearOf(D, zoneId);
  return (D.cliffs || []).filter(c => c.zone === zoneId && c.shape !== 'sea').map(c => {   // (D1: the sea cliffs are built by world/dwsCliffs.js)
    const [x, z] = c.pos, R = c.w / 2, y0 = ground(x, z) - BURY, H = c.h + BURY + CAP, seed = (hashStr(c.seed || c.id) % 1000) / 37;
    if (c.shape === 'pillar' || !cragFace) return { deg: c.id, x, z, rad: R, top: y0 + H, g: pillar(x, z, y0, R, H, seed, true, 20, 16, 1), cores: [{ x, z, r: R * 0.75 }], cliff: c };
    const corridors = (D.routes || []).filter(r => r.cliff === c.id).map(r => [r.u || 0, C.climb.lead.face.width / 2 + 0.4]);
    const f = cragFace({ deps: { C, hash, stream }, x, z, y0, H, W: c.w, yaw: c.yaw * RAD, seed: c.seed || c.id, ground, corridors, tilt: LEAN[c.id] ?? 0, zpush: c.push || 0, roofs: c.h > 20 ? 2 : 1, avoid });
    return { deg: c.id, x, z, rad: R, top: y0 + H, g: f.g, cores: f.cores, cliff: c };
  });
}

// B3: a cliff is knobbly: where its rock stands 0.5 .. 1.6 m over the ground outside its circles (`cores`) you walked into it. Those 0.6 m cells get small circles.
function bulges(p, cores, ground) {
  const a = p.g.attributes.position, ix = p.g.index, n = ix ? ix.count : a.count, S = 0.6, cells = new Map(), V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], q = new THREE.Vector3();
  for (let t = 0; t + 2 < n; t += 3) {
    V.forEach((v, k) => v.fromBufferAttribute(a, ix ? ix.getX(t + k) : t + k));
    const gs = V.map(v => ground(v.x, v.z));
    if (Math.min(V[0].y, V[1].y, V[2].y) > Math.max(...gs) + 2.6 || Math.max(V[0].y, V[1].y, V[2].y) < Math.min(...gs) - 0.5) continue;   // nowhere near the band: not sampled
    const m = Math.max(1, Math.ceil(Math.max(V[0].distanceTo(V[1]), V[0].distanceTo(V[2])) / (S / 2)));
    for (let u = 0; u <= m; u++) for (let v = 0; u + v <= m; v++) {
      q.set(0, 0, 0).addScaledVector(V[0], (m - u - v) / m).addScaledVector(V[1], u / m).addScaledVector(V[2], v / m);
      const i = Math.round(q.x / S), j = Math.round(q.z / S), k = i + ',' + j; if (cells.has(k) || cores.some(c => Math.hypot(q.x - c.x, q.z - c.z) < c.r)) continue;
      const h = q.y - ground(q.x, q.z); if (h > 0.5 && h < 1.6) cells.set(k, { x: q.x, z: q.z, r: 0.4, h: 99 });   // R1: at the sample itself (not the cell's centre), a bit wider: the hero cannot be put 0.45 m inside the face and stay there
    }
  }
  return [...cells.values()];
}

// the routes of a zone: faces laid on the pillars. -> { rock, mesh (all the pillars, one mesh), faces, routes, colliders: [{x, z, r, h}] }
export function planCliffs(D, zoneId, ground, cragFace) {
  const rock = cliffRock(D, zoneId, ground, cragFace), mesh = new THREE.Mesh(mergeGeometries(rock.map(p => p.g.clone())), toon('vc', { pal: 'rock' }));
  mesh.name = 'cliffs-' + zoneId; mesh.receiveShadow = true;
  { let off = 0; mesh.userData.solid = rock.map(p => { const n = p.g.index ? p.g.index.count / 3 : p.g.attributes.position.count / 3, r = [off, off + (p.g.userData.bodyTris ?? n)]; off += n; return r; }); }   // R1: the closed rock of each cliff (triangle ranges): the grass fringe and the talus after it are open sheets (for the checks)
  const faces = [], routes = [], colliders = rock.flatMap(p => p.cores.map(c => ({ ...c, h: 99 })));
  rock.forEach(p => colliders.push(...bulges(p, p.cores, ground)));   // B3
  for (const r of (D.routes || [])) {
    const cl = D.cliffs.find(c => c.id === r.cliff); if (!cl || cl.zone !== zoneId) continue;
    const p = rock.find(q => q.deg === cl.id), tall = true;
    const face = layOn({ ...r, side: r.side }, p, rock, ground, { yaw: (cl.yaw + (r.turn || 0)) * RAD, tall, seed: D.seed + '|v1', maxS: C.climb.lead.back.maxS });
    face.routes.forEach(q => { q.zone = zoneId; q.cliff = cl.id; if (r.kind === 'dws') Object.assign(q, { lead: false, dws: true, bolts: null }); });   // G-I3b2: deep water solo: the same rock and holds, no bolts, no rope (the climbing is the boulder mode; the sea is the floor: climb/dws.js)
    for (const [x, z, rad] of face.colliders) colliders.push({ x, z, r: rad, h: 99 });
    colliders.push({ x: face.sign.x, z: face.sign.z, r: 0.12, h: 2 });
    faces.push(face); routes.push(...face.routes);
  }
  return { rock, mesh, faces, routes, colliders };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// the ramp: a zigzag of straight legs (deck HW m each side of its line) from the floor up to a rim ledge. Walkable: yAt(x, z) is the deck height or -Infinity.
export const RAMP = {
  hw: 1.9, top: 35,
  pts: [[-148, 22], [-176, 22], [-176, 15], [-148, 15], [-148, 8], [-176, 8], [-171, -25]],
  ledge: [-176, -31.5, -166, -25],   // the rim ledge (x0, z0, x1, z1), flat at `top`
};
export function makeRamp(floorY) {
  const { hw, pts, top, ledge } = RAMP, n = pts.length;
  const len = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const y0 = floorY + 0.04, hs = len.map(l => y0 + (top - y0) * l / len[n - 1]);
  const segs = []; for (let i = 0; i < n - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = len[i + 1] - len[i], dx = (bx - ax) / L, dz = (bz - az) / L; segs.push({ ax, az, dx, dz, nx: -dz, nz: dx, L, ya: hs[i], yb: hs[i + 1] }); }
  const [lx0, lz0, lx1, lz1] = ledge;
  const bx0 = Math.min(lx0, ...pts.map(q => q[0])) - hw - 1, bx1 = Math.max(lx1, ...pts.map(q => q[0])) + hw + 1, bz0 = Math.min(lz0, ...pts.map(q => q[1])) - hw - 1, bz1 = Math.max(lz1, ...pts.map(q => q[1])) + hw + 1;
  function yAt(x, z) {
    if (x < bx0 || x > bx1 || z < bz0 || z > bz1) return -Infinity;
    let best = -Infinity;
    if (x >= lx0 && x <= lx1 && z >= lz0 && z <= lz1) best = top;
    for (const s of segs) {
      const t = (x - s.ax) * s.dx + (z - s.az) * s.dz, w = (x - s.ax) * s.nx + (z - s.az) * s.nz;
      if (Math.abs(w) > hw || t < -hw || t > s.L + hw) continue;
      const y = s.ya + (s.yb - s.ya) * Math.min(1, Math.max(0, t / s.L)); if (y > best) best = y;
    }
    return best;
  }
  // geometry: top quads (lead-in, slope, lead-out) of every leg and the ledge, and a wall down to the floor under each edge
  const pos = [], col = [], FL = floorY - 0.3, THICK = 0.45, DECK = new THREE.Color('#d8c08f'), SIDE = new THREE.Color('#c9a56e'), POST = new THREE.Color('#8a6f55'), tmp = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  // one triangle, wound so that it faces nrm
  const tri = (a, b, c, color, nrm) => { tmp.fromArray(b).sub(e1.fromArray(a)); e2.fromArray(c).sub(e1.fromArray(a)); tmp.cross(e2); const o = tmp.x * nrm[0] + tmp.y * nrm[1] + tmp.z * nrm[2] < 0 ? [a, c, b] : [a, b, c]; for (const v of o) { pos.push(...v); col.push(color.r, color.g, color.b); } };
  const quad = (a, b, c, d) => { tri(a, b, c, DECK, [0, 1, 0]); tri(a, c, d, DECK, [0, 1, 0]); };
  const wall = (a, b, outX, outZ) => {   // a, b: deck points [x, y, z] on one edge; the deck's fascia, THICK down, facing (outX, outZ)
    const A = [a[0], a[1] - THICK, a[2]], B = [b[0], b[1] - THICK, b[2]], nrm = [outX, 0, outZ]; tri(a, b, B, SIDE, nrm); tri(a, B, A, SIDE, nrm);
  };
  const post = (x, z, yTop) => {   // a square post from the floor up to the deck's underside
    const h = 0.3, y = yTop - THICK; if (y - FL < 0.3) return;
    const c = [[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]];
    for (let i = 0; i < 4; i++) { const [p, q] = [c[i], c[(i + 1) % 4]], nx = (p[0] + q[0]) / 2 - x, nz = (p[1] + q[1]) / 2 - z, a = [p[0], y, p[1]], b = [q[0], y, q[1]]; tri(a, b, [q[0], FL, q[1]], POST, [nx, 0, nz]); tri(a, [q[0], FL, q[1]], [p[0], FL, p[1]], POST, [nx, 0, nz]); }
  };
  for (const s of segs) {
    for (const [t0, t1, ya, yb] of [[-hw, 0, s.ya, s.ya], [0, s.L, s.ya, s.yb], [s.L, s.L + hw, s.yb, s.yb]]) {
      const at = (t, w, y) => [s.ax + s.dx * t + s.nx * w, y, s.az + s.dz * t + s.nz * w];
      quad(at(t0, -hw, ya), at(t1, -hw, yb), at(t1, hw, yb), at(t0, hw, ya));
      wall(at(t0, hw, ya), at(t1, hw, yb), s.nx, s.nz); wall(at(t0, -hw, ya), at(t1, -hw, yb), -s.nx, -s.nz);
    }
  }
  for (const s of segs) for (let t = 0; t <= s.L + 1e-6; t += 8) post(s.ax + s.dx * t, s.az + s.dz * t, yAt(s.ax + s.dx * t, s.az + s.dz * t));
  post((lx0 + lx1) / 2, (lz0 + lz1) / 2, top);
  quad([lx0, top, lz0], [lx1, top, lz0], [lx1, top, lz1], [lx0, top, lz1]);
  wall([lx0, top, lz0], [lx1, top, lz0], 0, -1); wall([lx0, top, lz0], [lx0, top, lz1], -1, 0); wall([lx1, top, lz0], [lx1, top, lz1], 1, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, toon('vc')); mesh.name = 'crags-ramp'; mesh.castShadow = true; mesh.receiveShadow = true;
  // the walk area: circles along the open edges where the deck is more than 1.2 m up, none where another leg (or the ledge) continues the deck
  const colliders = [], inDeck = (x, z, m) => { if (x > lx0 + m && x < lx1 - m && z > lz0 + m && z < lz1 - m) return true; return segs.some(s => { const t = (x - s.ax) * s.dx + (z - s.az) * s.dz, w = (x - s.ax) * s.nx + (z - s.az) * s.nz; return Math.abs(w) < hw - m && t > -hw + m && t < s.L + hw - m; }); };
  const put = (x, z, y) => { if (y - floorY > 1.2 && !inDeck(x, z, -0.2)) colliders.push({ x, z, r: 0.5, h: y + 0.5 }); };
  for (const s of segs) for (let t = -hw; t <= s.L + hw + 1e-6; t += 1.4) for (const sd of [-1, 1]) { const x = s.ax + s.dx * t + s.nx * sd * (hw + 0.5), z = s.az + s.dz * t + s.nz * sd * (hw + 0.5); put(x, z, yAt(s.ax + s.dx * t, s.az + s.dz * t)); }
  for (let x = lx0 - 0.5; x <= lx1 + 0.5; x += 1.4) put(x, lz0 - 0.5, top);
  for (let z = lz0; z <= lz1; z += 1.4) { put(lx0 - 0.5, z, top); put(lx1 + 0.5, z, top); }
  return { mesh, colliders, yAt, floorY, end: [(lx0 + lx1) / 2, (lz0 + lz1) / 2], length: len[n - 1], slope: (top - y0) / len[n - 1] };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// the wall of the rappel in Azure: one pillar behind the landing (link end b). depth(y) = how far in front of the landing the rock is at height y (along the way the
// wall faces: `yaw`, as (sin, cos); yaw 0 = the wall faces +z), in the shape the rappel feet bounce on. G-I4: the azure ledge is on the east coast, the wall faces the sea there.
export function rappelWall(link, ledgeY, yaw = Math.PI, height = 24) {
  // built in its own frame (landing at 0,0, rock in -z, facing +z) and turned by yaw
  const [lx, lz] = link.b.pos, R = 13, y0 = ledgeY - BURY, H = height + BURY + CAP, g = pillar(0, -12, y0, R, H, 3.1, true, 20, 16, 1);
  // where the rock stands at the foot: 3 m in front of the landing, whatever the pillar's own shape did to its radius
  const probe = geo => {   // front-most rock along +z at the landing's x, by height
    const ny = Math.ceil((H + 2) / 0.25), ys = y0 - 1, Z = frontZ(geo, 3, ny, 0.3, ys, 0.3, 0.25);
    return y => { const j = Math.min(ny - 1, Math.max(0, Math.round((y - ys) / 0.25))); let z = Z[j * 3 + 1]; for (let k = 1; z < -1e8 && k < 8; k++) z = Z[Math.min(ny - 1, j + k) * 3 + 1]; return z; };
  };
  const dz = -3.0 - probe(g)(ledgeY + 1.2); g.translate(0, 0, dz);
  const at = probe(g); g.rotateY(yaw); g.translate(lx, 0, lz);
  const mesh = new THREE.Mesh(g, toon('vc', { pal: 'rock' })); mesh.name = 'rappel-wall'; mesh.receiveShadow = true;
  const back = -12 + dz;   // the pillar's centre in its own frame (0, back), turned
  return { mesh, x: lx, z: lz, yaw, depth: y => at(y), ledgeY, topY: ledgeY + height, collider: { x: lx + back * Math.sin(yaw), z: lz + back * Math.cos(yaw), r: R * 0.7, h: 99 } };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// O2 (owner 2026-12-11 items 6, 7): the skin of Blender's climbable rocks (the beach rocks of the backdrop, the moss boulders of the props). Those meshes keep their flat
// colours and are drawn as they were; the skin is the same triangles (cut finer, so the colours can make patches), drawn a hair in front of them (polygon offset, no z-fight)
// with the rock material (render/toon.js: strata, joints, streaks, flutes, ink). Nothing moves: the climbing still raycasts the rock's own triangles.
// A rock with a problem on it reads clean and pale (chalked limestone); a rock without one weathered: grey, rust patches, algae at its foot, moss on its top.
const SKIN = { edge: 1.25, cuts: { foot: 4, prop: 2 }, algae: 0.9, mossUp: [0.55, 0.42] };
const PALC = ['lime', 'limeShade', 'stain', 'leafDark', 'leaf'].map(k => new THREE.Color(C.pal[k]));   // the rock palette (render/toon.js ROCK), so the snap keeps every patch
const [LI, SH, ST, MD, ML] = PALC;
function skinColour(p, ny, route, low, r, gh) {
  const [x, y, z] = p, nz = vnoise(x * 0.55 + z * 0.4 + r.seed, y * 0.45), nb = vnoise(x * 0.23 - z * 0.31 + 7 + r.seed, y * 0.2 + 3), streak = vnoise((x + z) * 0.9 + r.seed, y * 0.12);
  if (route) {   // clean limestone: pale, the overhangs in shade, a few rust runs, a little moss on flat tops (and, in the woods, round the foot)
    if (r.src === 'prop' && (y < gh(x, z) + 0.25 + 0.5 * nb || (ny > 0.35 && nb > 0.55))) return nb > 0.6 ? ML : MD;
    if (ny < -0.3 || (ny < 0.15 && nz > 0.8)) return SH;
    if (Math.abs(ny) < 0.6 && streak > 0.86) return ST;
    if (ny > (r.src === 'prop' ? 0.55 : 0.75) && nb > 0.5) return r.src === 'prop' ? ML : SH;
    return LI;
  }
  // weathered: grey with rust and pale patches, green at the foot (algae by the sea, moss in the woods) and on the tops
  if (y < low || y < gh(x, z) + 0.35 + 0.3 * nb) return MD;
  if (ny > SKIN.mossUp[r.src === 'prop' ? 1 : 0] && nb > 0.35) return nb > 0.6 ? ML : MD;
  if (nz > 0.8 || (Math.abs(ny) < 0.6 && streak > 0.84)) return ST;
  if (nb < 0.25 && ny > -0.2) return LI;
  return SH;
}
// rocks: listRocks() entries; routed: Set (or Map) of rock keys with a problem; sea: the sea level; gh(x, z): the ground height (the weathered foot). -> a Mesh, or null when there is nothing to skin
export function rockSkin(rocks, routed, sea, gh = () => -1e9) {
  if (!rocks.length) return null;
  const pos = [], col = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), q = [0, 0, 0];
  let cast = true;
  for (const r of rocks) {
    const route = routed.has(r.key), P = r.pos; r.seed ??= (hashStr(r.key) % 997) / 13;
    const low = r.src === 'foot' ? sea + SKIN.algae : r.ymin + 0.35; if (r.src !== 'foot') cast = false;
    for (let t = 0; t < P.length; t += 9) {
      a.fromArray(P, t); b.fromArray(P, t + 3); c.fromArray(P, t + 6);
      const ny = e1.subVectors(b, a).cross(e2.subVectors(c, a)).normalize().y, L = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)), k = Math.min(SKIN.cuts[r.src] ?? 2, Math.max(1, Math.ceil(L / SKIN.edge)));
      const at = (i, j) => { const u = i / k, v = j / k, w = 1 - u - v; q[0] = a.x * w + b.x * u + c.x * v; q[1] = a.y * w + b.y * u + c.y * v; q[2] = a.z * w + b.z * u + c.z * v; pos.push(q[0], q[1], q[2]); const cc = skinColour(q, ny, route, low, r, gh); col.push(cc.r, cc.g, cc.b); };
      for (let i = 0; i < k; i++) for (let j = 0; j < k - i; j++) {   // k * k small triangles, wound as the rock's own
        at(i, j); at(i + 1, j); at(i, j + 1);
        if (j < k - i - 1) { at(i + 1, j); at(i + 1, j + 1); at(i, j + 1); }
      }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();   // not indexed: flat facets, as the low-poly rock it covers
  const m = new THREE.Mesh(g, toon('vc', { pal: 'rock', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));
  m.name = 'rock-skin'; m.receiveShadow = true; m.castShadow = cast;   // the beach rocks of the backdrop cast no shadow of their own; the moss boulders' props do already
  m.userData.tris = pos.length / 9;
  return m;
}
