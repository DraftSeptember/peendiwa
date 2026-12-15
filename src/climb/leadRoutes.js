// L1b: the lead routes of the karst ring in play: where each route stands (world/gen/leadFaces.js), the walk apron and shelves at the cliff foot, signposts and belay spots.
// L1c: every face is built once at load and stays (climb/cliff.js).
import * as THREE from 'three';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { asHold } from './cliff.js';
import { layoutFaces, layoutBack, skinGeo } from '../world/gen/leadFaces.js';
import { addCollider, resolve, setApron } from '../world/colliders.js';
import { setPads } from '../world/terrain.js';
import { hubGates } from '../world/gen/hub.js';   // P3
import { makeBubble, peerBelay } from '../ui/bubble.js';
import { pname, t, fmtDate, lang } from '../data/lang.js';
import { getProj, getTicks, isBelayTired } from '../core/save.js';
import { isProject, metres } from './project.js';

const N = C.climb.lead.near, [CX, CZ] = C.world.center;
const polar = v => [Math.atan2(CZ - v.z, v.x - CX), Math.hypot(v.x - CX, v.z - CZ)];

// call after the karst colliders exist and before the terrain is built; rock: the ring's pillars and the back mountain's; pads: the hub's other flat sites. -> {faces, routes, trails}
export function planKarstRoutes(rock, ground, pads, back) {
  const faces = layoutFaces(rock, ground), routes = faces.flatMap(f => f.routes);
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
  setPads([...pads, ...routes.map(r => ({ pos: [r.marker.x, r.marker.z], r: [r.flat, r.flat + 2.3] }))]);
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

// L4 / L1d the rest ledge: a thin flat lip along the natural rock, at most LIP out of it, a tuft of leaves at each end
const LIP = 0.1;
function ledgeGeos(f, r) {
  const g = r.ledge, m = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(r.pos[0], f.base, r.pos[1]), N = 6, W = 0.8;
  const at = i => { const u = g.u - W + i / N * 2 * W; return [u, f.Z(u, g.y - 0.03)]; };
  // cross section, from inside the rock at the top, out along the top, down the nose and back in: [depth from the rock, height]
  const sec = [[-0.12, g.y + 0.01], [LIP, g.y], [LIP - 0.03, g.y - 0.08], [-0.12, g.y - 0.2]], pos = [], idx = [];
  const thin = i => (i === 0 || i === N ? 0.4 : 1);
  for (let k = 0; k < sec.length - 1; k++) {
    const v0 = pos.length / 3;
    for (let i = 0; i <= N; i++) { const [u, z] = at(i); for (const [d, y] of [sec[k], sec[k + 1]]) pos.push(u, y, z + (d > 0 ? d * thin(i) : d)); }
    for (let i = 0; i < N; i++) { const a = v0 + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const lip = new THREE.BufferGeometry(); lip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lip.setIndex(idx); lip.computeVertexNormals();
  const tuft = i => { const [u, z] = at(i), t = new THREE.IcosahedronGeometry(0.11, 0); t.scale(1.2, 0.7, 0.8); t.translate(u, g.y + 0.03, z); t.setIndex([...Array(t.attributes.position.count).keys()]); return t; };
  return [painted(lip, '#b9ae8e'), painted(tuft(0), C.pal.leaf), painted(tuft(N), C.pal.leafDark)].map(q => q.applyMatrix4(m));
}

function painted(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return asHold(g); }
export function signGeos(f) {
  const { x, y, z } = f.sign, m = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(x, y, z);
  return [[0.08, 1.15, 0.08, 0, 0.5, '#6b4f3a'], [0.62, 0.34, 0.05, 0, 1.12, '#c9a56e'], [0.62, 0.07, 0.07, 0, 1.31, '#d9683c']].map(([w, h, d, , yy, col]) => painted(new THREE.BoxGeometry(w, h, d).translate(0, yy, 0).applyMatrix4(m), col));
}

export function createKarstRoutes({ faces, climb, group, camera, cliff, ringMat, arrowMat, onBuilt, onBelay = null, seed = 97 }) {
  const routes = faces.flatMap(f => f.routes);
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.55, 0.78, 20).rotateX(-Math.PI / 2), ringMat, routes.length), arrows = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI), arrowMat, routes.length);
  for (const m of [rings, arrows]) { m.frustumCulled = false; m.count = 0; group.add(m); } rings.renderOrder = 2;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
  // the paper label over a face's signpost: each route and its grade
  let label = null, html = '', read = '';
  function sign(f) {
    if (!label) {
      if (!f) return; label = makeBubble('', { seed }); label.el.classList.add('gatelb', 'routesign');
      if (onBelay) {   // M1: pick the line Nok climbs from the sign (the face is taken from the click, so a redraw cannot change what you tapped)
        label.el.addEventListener('pointerdown', e => { if (e.target.closest('.brow')) e.stopPropagation(); });
        label.el.addEventListener('click', e => { const b = e.target.closest('.brow'); if (b) { e.stopPropagation(); onBelay(b.dataset.r); } });
      }
    }
    label.show(!!f); if (!f) { read = ''; return; }
    const friend = !!peerBelay.name, rest = !friend && onBelay && isBelayTired(), key = f.id + lang + rest + friend;
    if (read !== key) { read = key; const now = f.routes.map(r => `<div class="t1">${pname(r)} · ${r.grade}</div>` + hpLine(r) + belayRow(r, rest, friend ? 'belayFriend' : rest ? 'nokRest' : 'belayNok')).join(''); if (now !== html) label.set(html = now); }   // the save is read when the label comes up, not every frame
    label.place(P.set(f.sign.x, f.sign.y + 1.42, f.sign.z), camera);
  }

  const belayRow = (r, rest, k) => (onBelay ? `<button class="brow" data-r="${r.id}"${rest ? ' disabled' : ''} aria-label="${t(k)}: ${pname(r)}">${t(k)}</button>` : '');
  // P1: a project not yet sent shows its high point under its name
  const hpLine = r => { const p = isProject(r) && !getTicks()[r.id] && getProj(r.id); return p && p.hp ? `<div class="t2 hp">${t('hpAt', metres(p.hp).toFixed(1), fmtDate(p.date))}</div>` : ''; };

  // L1c: a face, once, at load: the climbing walls on the rock cut from the pillar (L1d), then everything fixed handed to the cliff's static meshes (climb/cliff.js)
  const skin = (f, r) => { const m = r.mesh = new THREE.Mesh(skinGeo(f, r), toon('vc', { pal: 'rock' })); m.position.set(r.pos[0], f.base, r.pos[1]); m.rotation.y = r.yaw; m.updateMatrixWorld(); };
  function build(f) { for (const r of f.routes) skin(f, r); hang(f, climb.addWalls(f.routes)); }
  // B4: a face raised while you play (the Monolith): the same, over several frames
  async function buildEased(f, pause) { for (const r of f.routes) { skin(f, r); await pause(); } hang(f, await climb.addWallsEased(f.routes, pause)); }
  function hang(f, walls) {
    group.add(walls.group);
    const chunk = f.tall ? 'back' : 'ring' + Math.min(2, Math.max(0, Math.floor((f.deg + 22) / 75)));
    f.walls = f.routes.map(r => climb.walls[r.id]);
    f.walls.forEach((w, i) => { const h = w.hardware, r = f.routes[i]; h?.removeFromParent(); w.hardware = null; cliff.add(w, r.mesh, chunk, [...(h ? [asHold(h.geometry)] : []), ...(i ? [] : signGeos(f)), ...(r.ledge ? ledgeGeos(f, r) : [])]); });   // (G-I3b2: a deep water route has no bolts, so no hardware)
    onBuilt(f);
  }

  const dist = (r, p) => Math.hypot(p.x - r.marker.x, p.z - r.marker.z);
  // p: the hero; markers near by and the signpost's label (the routes themselves never change with distance)
  function update(p, walking, t) {
    let signAt = null, sd = N.sign, n = 0;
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
  }
  // PERF1: make the signpost label once, behind the loading card
  const warm = () => { sign(faces[0]); sign(null); };
  return { faces, routes, update, build, buildEased, warm, hideSign: () => sign(null) };
}
