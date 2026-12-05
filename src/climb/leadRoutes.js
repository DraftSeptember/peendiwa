// L1b: the lead routes of the karst ring in play. At start-up only data (world/gen/leadFaces.js): where each route stands, the walk apron and shelves at the cliff foot, signposts and belay spots.
// A face is built when the player comes near (its rock strips, the climbing walls, one merged mesh for its holds + bolts + signpost) and kept; far parts are not drawn (hub budget).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { holdMat } from './wall.js';
import { layoutFaces, layoutBack, stripGeo, ledgeZ, LEDGE } from '../world/gen/leadFaces.js';
import { addCollider, resolve, setApron } from '../world/colliders.js';
import { setPads } from '../world/terrain.js';
import { hubGates } from '../world/gen/layout.js';
import { makeBubble } from '../ui/bubble.js';
import { pname, t, fmtDate, lang } from '../data/lang.js';
import { getProj, getTicks } from '../core/save.js';
import { isProject, metres } from './project.js';

const K = C.climb.lead, N = K.near, [CX, CZ] = C.world.center;
const LOOK = ['rv', 'ca', 'br'];
const polar = v => [Math.atan2(CZ - v.z, v.x - CX), Math.hypot(v.x - CX, v.z - CZ)];

// call after the karst colliders exist and before the terrain is built; pads: the hub's other flat sites. -> {faces, routes, trails}
export function planKarstRoutes(pillars, ground, pads, back) {
  const faces = layoutFaces(pillars, ground), routes = faces.flatMap(f => f.routes);
  for (const f of faces) f.colliders.forEach(c => addCollider(...c));
  // the walk area reaches along the cliff foot, except across the passes behind the gates
  const pts = routes.map(r => polar(r.marker)).sort((a, b) => a[0] - b[0]), gates = hubGates().map(g => polar({ x: g.pos[0], z: g.pos[1] })[0]);
  const ring = a => {
    if (a < -1.7) a += Math.PI * 2;
    if (gates.some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.07) || a < pts[0][0] - 0.07 || a > pts.at(-1)[0] + 0.07) return 0;
    let i = 0; while (i < pts.length - 2 && pts[i + 1][0] < a) i++;
    const [a0, d0] = pts[i], [a1, d1] = pts[i + 1], k = Math.min(1, Math.max(0, (a - a0) / (a1 - a0 || 1)));
    return d0 + (d1 - d0) * k + 1.5;
  };
  setApron(a => Math.max(ring(a), back ? back.apron(a) : 0));
  setPads([...pads, ...routes.map(r => ({ pos: [r.marker.x, r.marker.z], r: [2.2, 4.5] }))]);
  const trails = routes.map(r => { const [a, d] = polar(r.marker); return [[CX + Math.cos(a) * 29, CZ - Math.sin(a) * 29], [CX + Math.cos(a) * (29 + d) / 2, CZ - Math.sin(a) * (29 + d) / 2], [r.marker.x, r.marker.z]]; });
  belays(faces);
  C.karstWalls.splice(0, C.karstWalls.length, ...routes);
  for (const r of routes) r.marker.y = ground(r.marker.x, r.marker.z);
  return { faces, routes, trails };
}

// Nok's belay spot: beside each route, on the side away from its neighbour; and the signpost's collision
function belays(faces) {
  for (const f of faces) {
    for (const r of f.routes) {
      const s = 2.5 * (f.side || Math.sign(r.u0) || 1), [x, z] = resolve(r.marker.x + f.fz * s - f.fx * 0.3, r.marker.z - f.fx * s - f.fz * 0.3, 0.35);
      r.belay = { wall: r.id, x, z, yaw: Math.atan2(r.marker.x - f.fx * 2 - x, r.marker.z - f.fz * 2 - z) };
    }
    addCollider(f.sign.x, f.sign.z, 0.12, 2);
  }
}
// L4: the back mountain's long lines, in two steps round planKarstRoutes: plan (data, pads, trails, walk area; before the ring's), finish (belay spots, journal; after it)
export function planBackRoutes(pillars, ground) {
  const faces = layoutBack(pillars, ground), routes = faces.flatMap(f => f.routes);
  for (const f of faces) f.colliders.forEach(c => addCollider(...c));
  const pts = routes.map(r => polar(r.marker)), lo = Math.min(...pts.map(p => p[0])) - 0.09, hi = Math.max(...pts.map(p => p[0])) + 0.09, far = Math.max(...pts.map(p => p[1])) + 1.8;
  const apron = a => (a > lo && a < hi ? far : 0);   // past both sides of the Drip Cave gate to the foot of the mountain
  const pads = routes.map(r => ({ pos: [r.marker.x, r.marker.z], r: [2, 3.8] }));
  const trails = routes.map(r => [[r.marker.x * 0.55, -31], [r.marker.x * 1.15, -39.5], [r.marker.x, r.marker.z]]);
  return { faces, routes, apron, pads, trails, finish() { belays(faces); C.karstWalls.push(...routes); for (const r of routes) r.marker.y = ground(r.marker.x, r.marker.z); } };
}

// the rest ledge: a lumpy flat shelf on the swell of the rock, a tuft of leaves at each end
function ledgeGeos(f, r) {
  const g = r.ledge, z = ledgeZ(f, r), m = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(r.pos[0], f.base, r.pos[1]);
  const slab = new THREE.CylinderGeometry(1, 0.7, 0.14, 11, 1); slab.scale(1.12, 1, LEDGE * 0.8); slab.translate(g.u, g.y - 0.05, z + LEDGE * 0.45);
  const tuft = s => { const t = new THREE.IcosahedronGeometry(0.13, 0); t.scale(1.2, 0.7, 1); t.translate(g.u + s * 1.12, g.y + 0.04, z + LEDGE * 0.6); t.setIndex([...Array(t.attributes.position.count).keys()]); return t; };
  return [painted(slab, '#b9ae8e'), painted(tuft(-1), C.pal.leaf), painted(tuft(1), C.pal.leafDark)].map(q => q.applyMatrix4(m));
}

// vertex data of plain painted geometry in the form of the holds' mesh (climb/wall.js): never morphs, no chalk, always shown
function asHold(g) {
  const n = g.attributes.position.count, add = (k, s, v) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s).fill(v), s));
  add('uv', 2, 0); for (const k of ['ch', 'br', 'dch']) add(k, 1, 0); for (const k of ['rv', 'ca', 'bd']) add(k, 1, 1); for (const k of ['dp', 'dn', 'dc']) add(k, 3, 0); return g;
}
function painted(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return asHold(g); }
function signGeos(f) {
  const { x, y, z } = f.sign, m = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(x, y, z);
  return [[0.08, 1.15, 0.08, 0, 0.5, '#6b4f3a'], [0.62, 0.34, 0.05, 0, 1.12, '#c9a56e'], [0.62, 0.07, 0.07, 0, 1.31, '#d9683c']].map(([w, h, d, , yy, col]) => painted(new THREE.BoxGeometry(w, h, d).translate(0, yy, 0).applyMatrix4(m), col));
}

export function createKarstRoutes({ faces, climb, group, camera, ringMat, arrowMat, onBuilt, seed = 97 }) {
  const routes = faces.flatMap(f => f.routes);
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.55, 0.78, 20).rotateX(-Math.PI / 2), ringMat, routes.length), arrows = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI), arrowMat, routes.length);
  for (const m of [rings, arrows]) { m.frustumCulled = false; m.count = 0; group.add(m); } rings.renderOrder = 2;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  // the paper label over a face's signpost: each route and its grade
  let label = null, html = '', read = '';
  function sign(f) {
    if (!label) { if (!f) return; label = makeBubble('', { seed }); label.el.classList.add('gatelb', 'routesign'); }
    label.show(!!f); if (!f) { read = ''; return; }
    if (read !== f.id + lang) { read = f.id + lang; const now = f.routes.map(r => `<div class="t1">${pname(r)} · ${r.grade}</div>` + hpLine(r)).join(''); if (now !== html) label.set(html = now); }   // the save is read when the label comes up, not every frame
    label.place(P.set(f.sign.x, f.sign.y + 1.42, f.sign.z), camera);
  }

  // P1: a project not yet sent shows its high point under its name
  const hpLine = r => { const p = isProject(r) && !getTicks()[r.id] && getProj(r.id); return p && p.hp ? `<div class="t2 hp">${t('hpAt', metres(p.hp).toFixed(1), fmtDate(p.date))}</div>` : ''; };

  function build(f) {
    f.rock = f.routes.map(r => { const m = new THREE.Mesh(stripGeo(f, r), toon('vc', { pal: 'rock' })); m.position.set(r.pos[0], f.base, r.pos[1]); m.rotation.y = r.yaw; m.updateMatrixWorld(); m.name = 'rock-' + r.id; r.mesh = m; group.add(m); return m; });
    const g = climb.addWalls(f.routes).group; group.add(g);
    f.walls = f.routes.map(r => climb.walls[r.id]);
    f.extra = [...f.walls.map(w => { const h = w.hardware; h.removeFromParent(); return asHold(h.geometry); }), ...signGeos(f), ...f.routes.filter(r => r.ledge).flatMap(r => ledgeGeos(f, r))];
    for (const w of f.walls) { w.holdMesh.visible = false; w.hardware = null; w.pad.mesh.castShadow = false; }   // each wall's own holds stay as data (rays, ticks, learning); the face draws them
    f.mesh = new THREE.Mesh(new THREE.BufferGeometry(), holdMat()); f.mesh.name = 'karst-' + f.id; group.add(f.mesh); merge(f);
    onBuilt(f);
  }
  // one mesh for the face: rebuilt when a wall swaps its geometry (tick marks), patched when its holds change look (learning, in-reach chalk)
  function merge(f) {
    f.src = f.walls.map(w => w.holdMesh.geometry); f.ver = f.src.map(g => Object.fromEntries(LOOK.map(k => [k, g.attributes[k].version])));
    f.mesh.geometry.dispose(); const g = f.mesh.geometry = mergeGeometries([...f.src, ...f.extra]); g.computeBoundingSphere();
    let at = 0; for (const s of f.src) { const n = s.attributes.position.count; for (const k of LOOK) s.attributes[k].array = g.attributes[k].array.subarray(at, at + n); at += n; }   // the walls write their holds' looks straight into this mesh
    f.full = g.index.array.slice(); if (f.tall) heights(f); let i = 0; f.ix = f.src.map(s => [i, i += s.index.count]); f.keep = f.src.map(() => []); culled = '';
  }
  // flush holds are not drawn by the shader, so they are left out of the index; shown (learned) ones are drawn route by route, nearest first, out of one pool
  // shared by the ring and the back mountain (the nearest route of the ring always). L4: a long line over the pool draws the learned holds nearest the camera's height.
  let culled = '';
  function cull(list, pool) {
    const py = camera.position.y - 1, key = list.map(({ f, i }) => f.id + i + f.ver.map(v => v.rv + v.ca)).join() + pool.left + pool.first + (list.some(e => e.f.tall) ? Math.round(py) : ''); if (key === culled) { pool.left = rest.left; pool.first = rest.first; return; } culled = key;
    list.forEach(({ f, i }) => {
      const a = f.mesh.geometry.attributes, from = f.full, out = [];
      for (let k = f.ix[i][0]; k < f.ix[i][1]; k += 3) { const v = from[k]; if (a.bd.array[v] ? a.rv.array[v] > 0.001 : a.ca.array[v] > 0.001) out.push(v, from[k + 1], from[k + 2]); }
      if (f.tall && out.length > pool.left) { f.keep[i] = window3(f, out, a.bd.array, py, pool); pool.first = false; return; }
      const fits = (pool.first && !f.tall) || out.length <= pool.left; pool.first = false; f.keep[i] = fits ? out : out.filter(v => !a.bd.array[v]); if (fits) pool.left = Math.max(0, pool.left - out.length);   // over the cap: its ticks only
    });
    rest.left = pool.left; rest.first = pool.first;
    for (const f of new Set(list.map(e => e.f))) {
      const ix = f.mesh.geometry.index, tail = f.full.subarray(f.ix.at(-1)[1]); let n = 0;
      for (const l of [...f.keep, tail]) { ix.array.set(l, n); n += l.length; }
      f.mesh.geometry.setDrawRange(0, n); ix.needsUpdate = true;
    }
  }
  const rest = { left: 0, first: false };   // what the last cull left in the pool
  // whole holds (every vertex of a hold carries its height) nearest height y, as many as the pool holds; ticks always
  function window3(f, out, bd, y, pool) {
    const d = [], keep = [];
    for (let k = 0; k < out.length; k += 3) if (bd[out[k]]) d.push(Math.abs(f.hy[out[k]] - y)); else keep.push(out[k], out[k + 1], out[k + 2]);
    d.sort((a, b) => a - b); const cut = d[Math.floor(Math.max(0, pool.left - keep.length) / 3)] ?? Infinity;
    for (let k = 0; k < out.length; k += 3) if (bd[out[k]] && Math.abs(f.hy[out[k]] - y) < cut) keep.push(out[k], out[k + 1], out[k + 2]);
    pool.left = Math.max(0, pool.left - keep.length); return keep;
  }
  function heights(f) {
    const P = f.mesh.geometry.attributes.position; f.hy = Float32Array.from({ length: P.count }, (_, v) => P.getY(v)); let at = 0;
    f.walls.forEach((w, i) => { for (const h of w.holds) f.hy.fill(f.hy[at + h.vr[0]], at + h.vr[0], at + h.vr[1]); at += f.src[i].attributes.position.count; });
  }
  function sync(f) {
    if (f.walls.some((w, i) => w.holdMesh.geometry !== f.src[i])) return merge(f);
    f.src.forEach((g, i) => { for (const k of LOOK) { const v = g.attributes[k].version; if (v === f.ver[i][k]) continue; f.ver[i][k] = v; f.mesh.geometry.attributes[k].needsUpdate = true; } });
  }

  const dist = (r, p) => Math.hypot(p.x - r.marker.x, p.z - r.marker.z);
  // p: the hero; climbing: the problem id on the wall or null; -> true while the player is at a route (main.js then skips far boulder holds)
  // how close the hero is to these routes (-1: on one of them): the nearer set is first in the hold pool
  const near = (p, climbing) => (routes.some(r => r.id === climbing) ? -1 : Math.min(...routes.map(r => dist(r, p))));
  function update(p, walking, climbing, t, pool) {
    let next = null, nd = N.build, at = false, signAt = null, sd = N.sign, n = 0; const shownList = [];
    for (const f of faces) {
      const on = f.routes.some(r => r.id === climbing), d = Math.min(...f.routes.map(r => dist(r, p)));
      if (!f.mesh) { if (d < 3 || on) build(f); else { if (d < nd) { nd = d; next = f; } continue; } }
      if (on || (walking && d < K.far)) at = true;
      f.rock.forEach(m => { m.visible = d < (f.tall && !pool.first ? N.tallAside : N.rock) || on; }); f.mesh.visible = d < K.far || on; f.walls.forEach(w => { w.pad.mesh.visible = d < N.pad || on; });
      if (f.mesh.visible) { sync(f); f.routes.forEach((r, i) => shownList.push({ f, i, d: r.id === climbing ? -1 : dist(r, p) })); }
    }
    if (next) build(next);   // at most one face a frame on the way in
    cull(shownList.sort((a, b) => a.d - b.d), pool);
    for (const f of faces) {
      for (const r of f.routes) {
        const d = dist(r, p); if (!walking || d > N.mark) continue;
        const near = d < C.world.markerRange, k = near ? 1.15 + Math.sin(t * 6) * 0.05 : 1;
        rings.setMatrixAt(n, M.compose(P.set(r.marker.x, r.marker.y + 0.04, r.marker.z), Q.identity(), S.setScalar(k)));
        arrows.setMatrixAt(n++, M.compose(P.set(r.marker.x, r.marker.y + 2.35 + Math.sin(t * 3 + r.pos[0]) * 0.12, r.marker.z), Q.setFromAxisAngle(UP, t * 1.5), S.setScalar(1)));
      }
      const d = Math.hypot(p.x - f.sign.x, p.z - f.sign.z);
      if (walking && d < sd && f.routes.every(r => dist(r, p) >= C.world.markerRange)) { sd = d; signAt = f; }
    }
    rings.count = arrows.count = n; rings.visible = arrows.visible = n > 0; rings.instanceMatrix.needsUpdate = arrows.instanceMatrix.needsUpdate = true;
    sign(signAt);
    return at;
  }
  return { faces, routes, near, update, build, hideSign: () => sign(null) };
}
