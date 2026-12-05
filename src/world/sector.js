// Builds one seeded sector scene from its plain layout (gen/layout.js): clearing terrain, own karst arc, boulders, biome props, gate back, markers.
// Everything created here is owned by the returned object and freed by dispose() (toon materials come from the shared cache and stay).
import * as THREE from 'three';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { fbm, vnoise, smoothstep, lerp } from './noise.js';
import { pillar } from './karst.js';
import { paint, T, blob, mk, cyl, treeGeo, palmGeo } from './props.js';
import { makeBoulders, boulderColliders } from './boulders.js';
import { distPath, sectorLayout } from './gen/layout.js';
import { stream } from './gen/rng.js';
import { gateParts } from './gates.js';
import { buildCave, cavePads, caveMarkers, inCorridor } from './gen/roof.js';
import { signGeos } from '../climb/leadRoutes.js';

// look of each sector (DESIGN "light grade"): sky, fog, lights, ground / rock palettes
export const ENV = {
  hub: { top: C.pal.skyTop, hor: C.pal.skyHor, fog: [70, 520], amb: ['#e4f3ec', 1.5], sun: ['#fff0d0', 2.0], dir: [-30, 26, 18], shadow: C.shadow.half, islets: true },
  garden: { top: '#5cb6a2', hor: '#cdeac2', fog: [34, 230], amb: ['#d3edc4', 1.55], sun: ['#ffe7ac', 2.25], dir: [-22, 30, 14], shadow: 19, islets: false, ground: 'garden', rock: 'rockGarden' },
  shell: { top: '#4fc2c8', hor: '#daf4e8', fog: [90, 560], amb: ['#f6f4e2', 1.75], sun: ['#fff6da', 2.25], dir: [-26, 30, -10], shadow: 19, islets: true, ground: 'shell', rock: 'rockShell' },
  drip: { top: '#58b4bc', hor: '#bfe6dc', fog: [45, 380], amb: ['#d8e0f0', 1.8], sun: ['#fff2d4', 1.9], dir: [-14, 32, 20], shadow: 19, islets: true, ground: 'drip', rock: 'rockDrip' },
};

function groundFn(L) {
  const k = L.id.length * 3.1, hill = { garden: 6.5, shell: 2.6, drip: 7 }[L.id];
  const raw = (x, z) => {
    const d = Math.hypot(x, z), out = d - L.rOf(Math.atan2(z, x));
    let h = 1 + (fbm(x * 0.07 + k, z * 0.07) - 0.5) * 0.7;
    h = lerp(h, 1, 1 - smoothstep(3, 8, Math.hypot(x - L.gate.pos[0], z - L.gate.pos[1])));
    const sc = L.sea ? (L.sea.axis ? z : x) : 99, notch = z > 20 ? 1 - smoothstep(3.5, 9, Math.abs(x)) : 0;
    h += smoothstep(1, 13, out) * hill * (1 - notch) * (L.sea ? smoothstep(-26, -13, sc) : 1);
    if (L.sea) h = lerp(h, -1.7, smoothstep(-22, -34, sc));
    return h;
  };
  const pads = L.boulders.map(b => ({ x: b.pos[0], z: b.pos[1], h: raw(b.pos[0], b.pos[1]), r: [4.6, 7.5] }));
  if (L.id === 'drip') pads.push(...cavePads().map(p => ({ ...p, h: raw(p.x, p.z) })));   // L6: flat under the roof lines
  return (x, z) => { let h = raw(x, z); for (const p of pads) h = lerp(h, p.h, 1 - smoothstep(p.r[0], p.r[1], Math.hypot(x - p.x, z - p.z))); return h; };
}

function terrain(L, ground, pal) {
  const S = 96, g = new THREE.PlaneGeometry(S, S, 70, 70).rotateX(-Math.PI / 2); g.deleteAttribute('uv');
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const n = g.attributes.normal, col = new Float32Array(p.count * 3), c = new THREE.Color(), K = h => new THREE.Color(h), paths = L.trails.concat(L.spurs, L.id === 'drip' ? caveMarkers().map(m => [CAVE_PATH, m]) : []);
  const leaf = K(C.pal.leaf), leafD = K(C.pal.leafDark), light = K('#7db25a'), sand = K(C.pal.sand), dirt = K(C.pal.dirt), lime = K(C.pal.lime), shade = K(C.pal.limeShade), foam = K('#eef6ea'), wet = K('#d8c08f'), aqua = K('#9fc7a8');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = n.getY(i), sc = L.sea ? (L.sea.axis ? z : x) : 99;
    const patch = vnoise(x * 0.14 + 3, z * 0.14), fleck = vnoise(x * 0.42 + 11, z * 0.42 + 5);
    if (L.id === 'garden') { c.copy(leaf).lerp(leafD, smoothstep(0.4, 0.62, patch)); if (fleck > 0.64) c.copy(light); }
    else if (L.id === 'shell') { c.copy(sand); if (fleck > 0.74) c.copy(wet); c.lerp(leaf, smoothstep(2, 6, Math.hypot(x, z) - L.rOf(Math.atan2(z, x)))); }
    else { c.copy(sand); if (z < -3 + (patch - 0.5) * 8) c.copy(wet); if (fleck > 0.74) c.copy(wet); /* warm floor, a step darker under the roof */ c.lerp(leaf, smoothstep(2, 6, Math.hypot(x, z) - L.rOf(Math.atan2(z, x)))); if (sc < -17 + (fleck - 0.5) * 6) c.copy(aqua); }
    c.lerp(dirt, (1 - smoothstep(0.7, 1.5, distPath(x, z, paths))) * 0.95);
    const rock = smoothstep(3.5, 7, y) * 0.8 + smoothstep(0.85, 0.5, ny) * smoothstep(2, 4, y);
    c.lerp(lime, Math.min(1, rock)); c.lerp(shade, smoothstep(0.7, 0.4, ny) * smoothstep(2, 5, y) * 0.5);
    if (L.sea) { c.lerp(wet, smoothstep(0.45, 0.2, y)); c.lerp(foam, smoothstep(0.14, -0.04, y) * smoothstep(-0.4, -0.1, y)); if (y < -0.4) c.copy(aqua); }
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, toon('vc', { pal })); m.receiveShadow = true; return m;
}

const CAVE_PATH = [-6.6, -8.86];   // L6: a bend of the drip trail, from which the paths to the roof lines leave

// ---- prop shapes (instanced; trees and palms are the hub's own)
const SHAPE = {
  tree: () => treeGeo(),
  palm: () => palmGeo(),
  column: () => mk([pillar(0, 0, -0.3, 0.42, 3.4, 3, false, 8, 6), blob(0.22, 1.1, 0.2, 0.3, 1.5, '#e9e2cf', '#8a6f55', 4, 0), blob(-0.25, 2.2, 0.1, 0.24, 1.8, '#e9e2cf', '#8a6f55', 9, 0), blob(0, 3.15, 0, 0.5, 0.45, '#5f9b4c', '#3f7a45', 6, 0)]),
  root: () => mk([paint(new THREE.TorusGeometry(0.75, 0.09, 4, 9, Math.PI), '#6b4f3a').scale(1, 0.42, 1).translate(0, -0.04, 0), paint(new THREE.TorusGeometry(0.45, 0.065, 4, 7, Math.PI), '#8a6f55').scale(1, 0.4, 1).rotateY(1.2).translate(0.35, -0.03, 0.2)]),
  fern: () => mk([blob(0, 0.14, 0, 0.36, 0.55, '#7db25a', '#3f7a45', 2, 0), blob(0.32, 0.08, 0.16, 0.24, 0.55, '#5f9b4c', '#3f7a45', 5, 0)]),
  rock: () => mk([blob(0, 0.2, 0, 0.55, 0.65, '#e9e2cf', '#a9aca0', 7, 0), blob(0.45, 0.08, 0.2, 0.28, 0.7, '#e9e2cf', '#8a6f55', 8, 0)]),
  stalagmite: () => mk([paint(new THREE.ConeGeometry(0.42, 1.5, 7, 2), '#e9e2cf').translate(0, 0.65, 0), paint(new THREE.ConeGeometry(0.24, 0.8, 6, 1), '#a9aca0').translate(0.38, 0.32, 0.12), blob(0, 0.08, 0, 0.5, 0.35, '#a9aca0', '#8a6f55', 3, 0)]),
  log: () => mk([cyl(0.17, 0.22, 1.9, 7, '#8a6f55').rotateZ(Math.PI / 2).translate(0, 0.17, 0), cyl(0.06, 0.09, 0.6, 5, '#6b4f3a').rotateZ(0.5).translate(0.3, 0.42, 0)]),
  shell: () => mk([paint(new THREE.ConeGeometry(0.13, 0.07, 7, 1), '#eef6ea').scale(1, 1, 0.8).translate(0, 0.045, 0), paint(new THREE.ConeGeometry(0.055, 0.16, 5, 1), '#d9683c').rotateZ(1.4).translate(0.2, 0.05, 0.08)]),
};
const SHADOW = { tree: 1, palm: 1, column: 1, stalagmite: 1, log: 1 }, TALL = { tree: 3, palm: 3, column: 3 };

function instanced(type, list, ground, pal) {
  const m = new THREE.InstancedMesh(SHAPE[type](), toon('vc', type === 'palm' ? { pal, sway: 1 } : { pal }), list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach((p, i) => { m4.compose(new THREE.Vector3(p.x, ground(p.x, p.z) - (type === 'shell' ? 0 : 0.08), p.z), q.setFromEuler(e.set(0, p.rot, 0)), new THREE.Vector3(p.s, p.s * (0.85 + (p.rot % 1) * 0.4), p.s)); m.setMatrixAt(i, m4); });
  m.castShadow = !!SHADOW[type]; m.receiveShadow = true; return m;
}

function pool(p, ground) { // tide / drip pool: flat water disc with a pale lip, laid on the ground
  const out = [];
  for (const [geo, hex, lift] of [[new THREE.CircleGeometry(1.15 * p.s, 14), '#2fa3a0', 0.045], [new THREE.RingGeometry(1.1 * p.s, 1.35 * p.s, 14), '#eef6ea', 0.065]]) {
    geo.rotateX(-Math.PI / 2).scale(1, 1, 0.72).rotateY(p.rot).translate(p.x, 0, p.z); const g = paint(geo, hex), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) a.setY(i, ground(a.getX(i), a.getZ(i)) + lift);
    out.push(g);
  }
  return out;
}

function longtail(x, z, yaw) { // a longtail boat at anchor: teal hull with a raised bow, marigold sunshade, long engine pole astern
  const parts = [], add = (geo, hex, ...t) => parts.push(T(paint(geo, hex), ...t));
  const hull = new THREE.BoxGeometry(6.2, 0.6, 1.5, 8, 1, 2), p = hull.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 3.1; p.setZ(i, p.getZ(i) * (1 - 0.85 * u ** 4) * (p.getY(i) < 0 ? 0.65 : 1)); p.setY(i, p.getY(i) + 0.75 * Math.max(0, u) ** 4 + 0.2 * Math.max(0, -u) ** 4); }
  hull.computeVertexNormals(); add(hull, '#2fa3a0', 0, 0.22, 0);
  add(new THREE.BoxGeometry(4.4, 0.12, 1.58), '#d9683c', -0.2, 0.55, 0);
  add(new THREE.BoxGeometry(2.1, 0.1, 1.5), '#f2b441', -0.7, 1.85, 0);
  for (const sx of [-1.6, 0.2]) for (const sz of [-0.62, 0.62]) add(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 5), '#6b4f3a', sx, 1.2, sz);
  add(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 5), '#6b4f3a', -3.9, 0.55, 0.15, 1, 1, 1, 0, 1.3);
  add(new THREE.BoxGeometry(0.5, 0.35, 0.4), '#8a6f55', -2.75, 0.85, 0.1);
  add(new THREE.CylinderGeometry(0.02, 0.02, 1.6, 4), '#eef6ea', 4.0, 0.35, 0, 1, 1, 1, 0, -0.9);
  return mk(parts).rotateY(yaw).translate(x, C.world.seaLevel, z);
}

// cave mouth roof over the north half of the drip clearing: bumpy underside, broken lip face, green top. Its lip and underside come from gen/roof.js (shaped round the L6 lines). Returns {geo, lip(x), under(x,z)}
function caveRoof({ lip, under }) {
  const X0 = -36, X1 = 36, Z0 = -39, nx = 60, nz = 18, pos = [], col = [], idx = [], c = new THREE.Color();
  const top = (x, z) => { const t = (z - Z0) / (lip(x) - Z0); return 16.5 - 3.2 * t * t + (vnoise(x * 0.2 + 8, z * 0.2) - 0.5) * 2.4; };
  const push = (x, y, z, hex) => { pos.push(x, y, z); c.set(hex); col.push(c.r, c.g, c.b); };
  const strip = (base, rows) => { for (let j = 0; j < rows; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; idx.push(a, b, d, b, e, d); } };
  const sheet = (fy, colour, rows) => {
    const base = pos.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= nx; i++) { const x = X0 + (X1 - X0) * i / nx, z = Z0 + (lip(x) - Z0) * j / rows; push(x, fy(x, z), z, colour(x, z, j / rows)); }
    strip(base, rows);
  };
  sheet(under, (x, z, t) => { const n = vnoise(x * 0.3 + 1, z * 0.3); if (x < -13 + (n - 0.5) * 12) return n > 0.45 ? '#6aa9ad' : '#8f93a8'; if (t > 0.86) return '#e9e2cf'; return n > 0.58 ? '#767a9c' : '#8f93a8'; }, nz);
  sheet(top, (x, z, t) => (vnoise(x * 0.25, z * 0.25) > 0.35 || t > 0.8 ? (vnoise(x * 0.5, z * 0.5 + 7) > 0.55 ? '#3f7a45' : '#5f9b4c') : '#e9e2cf'), 8);
  const base = pos.length / 3;
  for (let j = 0; j <= 3; j++) for (let i = 0; i <= nx; i++) {
    const x = X0 + (X1 - X0) * i / nx, z = lip(x), bulge = j === 1 || j === 2 ? 0.6 + vnoise(x * 0.6, j) * 0.9 : 0, s = vnoise(x * 0.9 + 3, 2.2);
    push(x, lerp(under(x, z), top(x, z), j / 3), z + bulge, j === 3 ? '#5f9b4c' : s > 0.7 ? '#8a6f55' : '#e9e2cf');
  }
  strip(base, 3);
  const indexed = new THREE.BufferGeometry(); indexed.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); indexed.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); indexed.setIndex(idx);
  const geo = indexed.toNonIndexed(); geo.computeVertexNormals(); indexed.dispose(); geo.setIndex([...Array(geo.attributes.position.count).keys()]);   // L6: indexed, so the cliff's view cull can tile it
  return { geo, lip, under };
}

function stalactites(L, roof) { // hang from the roof, thickest along the lip
  const g = mk([paint(new THREE.ConeGeometry(0.34, 1.9, 6, 2), '#e9e2cf').rotateX(Math.PI).translate(0, -0.85, 0), paint(new THREE.ConeGeometry(0.2, 0.9, 5, 1), '#8f93a8').rotateX(Math.PI).translate(0.36, -0.38, 0.1)]);
  const R = stream(C.world.seed, L.id, 'stalactites'), n = 54, m = new THREE.InstancedMesh(g, toon('vc', { pal: 'cave' }), n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const x = R.range(-30, 30), back = i % 3 === 0, z = back ? R.range(-28, -8) : roof.lip(x) - R.range(0.2, 2.6), s = R.range(0.55, back ? 1.1 : 1.5);
    if (inCorridor({ x, z })) { m.setMatrixAt(i, m4.makeScale(0, 0, 0)); R.range(0, 6.28); R.range(0.8, 1.5); continue; }   // L6: none hang about the lines
    m4.compose(new THREE.Vector3(x, roof.under(x, z) + 0.25, z), q.setFromAxisAngle(Y, R.range(0, 6.28)), new THREE.Vector3(s, s * R.range(0.8, 1.5), s)); m.setMatrixAt(i, m4);
  }
  return m;
}

export function buildSector(id) {
  const L = sectorLayout(id), env = ENV[id], ground = groundFn(L), group = new THREE.Group(), colliders = [];
  group.name = 'sector-' + id;
  group.add(terrain(L, ground, env.ground));
  // karst arc
  const arc = L.arc.map(a => pillar(a.x, a.z, ground(a.x, a.z) - 5, a.r, a.h + 5, a.seed, true, 12, 9));
  const walls = new THREE.Mesh(mk(arc), toon('vc', { pal: env.rock })); walls.receiveShadow = true; group.add(walls);
  const ground0 = group.children[0]; let cave = null; arc.forEach(g => g.dispose());
  L.arc.forEach(a => colliders.push({ x: a.x, z: a.z, r: a.r * 0.8, h: 99 }));
  // boulders
  const boulders = makeBoulders(ground, L.boulders, env.rock); boulders.forEach(b => group.add(b.mesh)); colliders.push(...boulderColliders(boulders));
  // props
  const byType = {}; for (const p of L.props) { if (id === 'drip' && inCorridor(p)) continue; (byType[p.type] ||= []).push(p); if (p.r) colliders.push({ x: p.x, z: p.z, r: p.r * p.s, h: TALL[p.type] ?? 0.9 }); }
  const still = [];
  for (const [type, list] of Object.entries(byType)) if (type === 'pool') list.forEach(p => still.push(...pool(p, ground))); else group.add(instanced(type, list, ground, env.ground));
  // gate back to the hub
  const gp = gateParts(L.gate, ground); still.push(...gp.parts); gp.colliders.forEach(([x, z, r, h]) => colliders.push({ x, z, r, h }));
  const sm = new THREE.Mesh(mk(still), toon('vc', { pal: env.ground })); sm.castShadow = sm.receiveShadow = true; group.add(sm);
  if (id === 'shell') { const bm = new THREE.Mesh(longtail(7, -37, 0.35), toon('vc', { pal: env.ground })); bm.receiveShadow = true; group.add(bm); }
  if (id === 'drip') {
    cave = buildCave(ground);   // L6: the roof lines' rock (their walls, bolts and the fixed cliff meshes: climb/caveRoutes.js)
    const roof = caveRoof(cave), rm = new THREE.Mesh(roof.geo, toon('vc', { pal: 'cave', side: THREE.DoubleSide })); rm.castShadow = true; group.add(rm);
    group.add(stalactites(L, roof));
    const bm = new THREE.Mesh(cave.body, toon('vc', { pal: 'cave', side: THREE.DoubleSide })); bm.castShadow = false; group.add(bm);
    colliders.push(...cave.colliders); cave.big = [ground0, rm, bm]; cave.signGeos = signGeos({ sign: cave.sign, yaw: 0 });
  }
  // markers: one instanced set of rings and arrows for the whole sector
  const ringMat = new THREE.MeshBasicMaterial({ color: C.pal.marigold, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  const marked = [...boulders, ...(cave?.routes ?? [])];
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.55, 0.78, 24).rotateX(-Math.PI / 2), ringMat, marked.length);
  const arrows = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI), toon(C.pal.marigold), marked.length);
  rings.renderOrder = 2; arrows.castShadow = true; rings.frustumCulled = arrows.frustumCulled = false; group.add(rings, arrows);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  function markers(near, t, show) {
    rings.visible = arrows.visible = show;
    marked.forEach((b, i) => {
      const k = b === near ? 1.15 + Math.sin(t * 6) * 0.05 : 1;
      rings.setMatrixAt(i, m4.compose(v.set(b.marker.x, b.marker.y + 0.04, b.marker.z), q.identity(), s.set(k, k, k)));
      arrows.setMatrixAt(i, m4.compose(v.set(b.marker.x, b.marker.y + 2.35 + Math.sin(t * 3 + b.pos[0]) * 0.12, b.marker.z), q.setFromAxisAngle(Y, t * 1.5), s.set(1, 1, 1)));
    });
    rings.instanceMatrix.needsUpdate = arrows.instanceMatrix.needsUpdate = true;
  }
  markers(null, 0, true);
  // walk area: the noise blob, stopping at the water on the open side
  const bounds = (x, z, rad) => {
    const d = Math.hypot(x, z), r = L.rOf(Math.atan2(z, x)) - rad; if (d > r) { x *= r / d; z *= r / d; }
    if (L.sea) { if (L.sea.axis) z = Math.max(z, L.sea.limit + rad); else x = Math.max(x, L.sea.limit + rad); }
    return [x, z];
  };
  function dispose() {
    group.removeFromParent();
    group.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); });
    ringMat.dispose(); group.clear(); colliders.length = 0;
  }
  return { id, layout: L, env, group, boulders, cave, ground, bounds, colliders, gates: [L.gate], markers, dispose };
}
