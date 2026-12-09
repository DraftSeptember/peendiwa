// The game on the island (owner 2026-12-09 "เอาโลกเดิมออก"): index.html starts here. The old world (Camp Bay, the karst ring, the sectors,
// the Drip Cave) is no longer loaded; its files (main.js, world/karst.js, world/sector.js, world/gen/*, climb/leadRoutes.js ...) stay in the repo, unused.
// G-I3a: the six land zones of src/data/island.json as graybox scenes in island coords (metres, +X east, +Z south, sea at C.world.seaLevel),
// the island backdrop around them, walking from zone to zone through the trail links, and the climbing systems on the old problems
// (the three boulders in Mossy Woods, the lead wall in Canopy Crags). Not yet: pitches and the summit, boat, rappel, NPCs (Nok, belay), journal, weather.
import * as THREE from 'three';
import { C } from './config.js';
import { createPost } from './render/post.js';
import { toon } from './render/toon.js';
import { lens, screenToRay, worldToScreen, distort, undistort } from './render/lens.js';
import { createCam } from './render/cam.js';
import { makeBoulders, boulderColliders, coarseShadow } from './world/boulders.js';
import { setGround, groundHeight } from './world/terrain.js';
import { colliders, setColliders, setBounds } from './world/colliders.js';
import { makeSky, makeSea } from './world/sky.js';
import { createRig } from './char/rig.js';
import { createShoes } from './char/shoes.js';
import { createHero } from './char/hero.js';
import { startLoop } from './core/loop.js';
import { input, initInput } from './core/input.js';
import { modes } from './core/modes.js';
import { load, save, recordLook } from './core/save.js';
import { updateJoystick } from './ui/joystick.js';
import { makeLabel } from './ui/bubble.js';
import { createButtons } from './ui/buttons.js';
import { startAudio, toggleAudio, setAudio, audioInfo } from './audio.js';
import { createClimb } from './climb/climber.js';
import { createInspect } from './climb/inspect.js';
import { createCliff } from './climb/cliff.js';
import D from './data/island.json';
import { islandModel, EDGE, parseUnlock } from './world/island.js';
import { makeBackdrop, islandHeight, ISLAND_FOG } from './world/islandBackdrop.js';
import { planCliffs, makeRamp, rappelWall, RAMP } from './world/islandCliffs.js';
import { createKarstRoutes } from './climb/leadRoutes.js';
import { createRappel } from './climb/rappel.js';
import { makeBubble } from './ui/bubble.js';
import { getTicks } from './core/save.js';
import { t as tr, onLang } from './data/lang.js';
import { setNokHere } from './data/dialogue.js';

setNokHere(false);   // G-I3b1: Nok is not on the island until G-I3c: the belay line says "On belay", with no name
const M = islandModel(D), SEA = C.world.seaLevel, mono = M.monolith;
const LAND = D.zones.filter(z => z.id !== 'summit').map(z => M.zone(z.id)),   // the summit comes with the pitches (G-I3b)
      GATE_R = 3, CELL = 2, MARGIN = 12;   // MARGIN: the backdrop's cut (10 m) + 2 m of skirt under it
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const post = createPost(renderer);
const scene = new THREE.Scene(); scene.background = new THREE.Color(C.pal.skyHor);
scene.fog = new THREE.Fog(C.pal.skyHor, ISLAND_FOG.near, ISLAND_FOG.far);

// ---- ground: the island's own height (the backdrop is made from it too, so the seams meet); Azure gets a flat ledge above the sea
const inRect = (z, x, q, m = 0) => x > z.rect[0] - m && x < z.rect[2] + m && q > z.rect[1] - m && q < z.rect[3] + m;
const ledges = LAND.filter(z => z.water && z.groundY <= 0);
function ground(x, q) { let h = islandHeight(D, x, q); for (const z of ledges) if (inRect(z, x, q)) h = Math.max(h, z.groundY + 0.4); return h + SEA; }
// G-I3b1: the ramp up to the rim ledge of the Crags is walkable (its own mesh below; the zone's ground mesh is made from `ground`, without it)
const ramp = makeRamp(ground(-160, 15));
const walk = (x, q) => Math.max(ground(x, q), ramp.yAt(x, q));
setGround(walk);
const SAND = new THREE.Color('#d9c79b'), GRASS = new THREE.Color('#7f9a5c'), DIRT = new THREE.Color('#9a8f78'), tmp = new THREE.Color();
function zoneGround(z) {   // one heightfield per zone over its cut-out; the outer ring drops 0.3 m to tuck under the backdrop
  const [x0, z0] = [z.rect[0] - MARGIN, z.rect[1] - MARGIN], nx = Math.ceil((z.rect[2] - z.rect[0] + 2 * MARGIN) / CELL), nz = Math.ceil((z.rect[3] - z.rect[1] + 2 * MARGIN) / CELL);
  const g = new THREE.PlaneGeometry(nx * CELL, nz * CELL, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + x0 + nx * CELL / 2, q = p.getZ(i) + z0 + nz * CELL / 2, h = ground(x, q) - (inRect(z, x, q, 10) ? 0 : 0.3);
    p.setXYZ(i, x, h, q);
    tmp.copy(h - SEA < 1.8 ? SAND : GRASS).lerp(DIRT, 0.25 * Math.max(0, Math.sin(x * 0.37) * Math.cos(q * 0.29))); tmp.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ vertexColors: true })); m.receiveShadow = true; m.visible = false; m.name = 'ground-' + z.id; return m;
}
const zones = new Map();   // id -> { z, ground, group, walls, colliders, gates }
const world = new THREE.Group(); scene.add(world);
for (const z of LAND) { const gr = zoneGround(z), group = new THREE.Group(); group.visible = false; group.add(gr); world.add(group); zones.set(z.id, { z, ground: gr, group, walls: [], colliders: [], gates: [] }); }

// ---- trail links: two yellow posts at each end, on the zone's edge; walking in moves you to the other end
const postMat = toon(C.pal.marigold), postGeo = new THREE.CylinderGeometry(0.16, 0.2, 2.2, 6).translate(0, 1.1, 0);
for (const L of D.links.filter(l => l.kind === 'trail')) for (const [here, there] of [[L.a, L.b], [L.b, L.a]]) {
  const Z = zones.get(here.zone); if (!Z) continue;
  const [cx, cz] = Z.z.center, [px, pz] = here.pos, l = Math.hypot(cx - px, cz - pz), ix = (cx - px) / l, iz = (cz - pz) / l;
  for (const s of [-1.4, 1.4]) { const m = new THREE.Mesh(postGeo, postMat); m.position.set(px - iz * s, ground(px - iz * s, pz + ix * s), pz + ix * s); m.castShadow = true; Z.group.add(m); }
  const T = zones.get(there.zone), [tx, tz] = there.pos, tl = Math.hypot(T.z.center[0] - tx, T.z.center[1] - tz), tix = (T.z.center[0] - tx) / tl, tiz = (T.z.center[1] - tz) / tl;
  Z.gates.push({ id: L.id, pos: here.pos, to: there.zone, arrive: [tx + tix * (GATE_R + 2), tz + tiz * (GATE_R + 2)], yaw: Math.atan2(tix, tiz) });
}

// ---- rock to climb: the old problems, moved onto the island (ids, holds and saves unchanged)
const at = (id, x, z, yaw) => ({ ...[...C.boulders, ...C.leadWalls].find(b => b.id === id), pos: [x, z], ...(yaw !== undefined && { yaw }) });
const PLACE = { woods: [at('easy', -17, 100), at('mid', 15, 93), at('hard', -3, 81)], crags: [at('lead1', -152, -12)] };
const allWalls = [];
for (const [id, defs] of Object.entries(PLACE)) {
  const Z = zones.get(id), list = makeBoulders(groundHeight, defs);
  list.forEach(b => Z.group.add(b.mesh)); Z.walls = list; allWalls.push(...list);
  Z.colliders = boulderColliders(list).map(c => ({ ...c }));
}

// ---- G-I3b1: Canopy Crags: the cliffs (limestone pillars, one mesh), the ramp to the rim ledge, and the lead routes laid on the cliffs (built once, below, after the climbing systems)
const crags = planCliffs(D, 'crags', ground), CZ = zones.get('crags');
CZ.group.add(crags.mesh, ramp.mesh); CZ.colliders.push(...crags.colliders, ...ramp.colliders); CZ.walls.push(...crags.routes);
const ropeLink = D.links.find(l => l.id === 'crags-azure'), AZ = zones.get('azure'), azZone = D.zones.find(z => z.id === 'azure'), azLedge = azZone.groundY + 0.4 + SEA, azWall = rappelWall(ropeLink, azLedge, azZone.center[1] - 9);
AZ.group.add(azWall.mesh); AZ.colliders.push(azWall.collider);
{ const [px, pz] = ropeLink.a.pos; for (const s of [-1.4, 1.4]) { const m = new THREE.Mesh(postGeo, postMat); m.position.set(px + s, RAMP.top, pz); m.castShadow = true; CZ.group.add(m); } }
CZ.gates.push({ id: ropeLink.id, rappel: true, pos: ropeLink.a.pos, to: 'azure', unlock: ropeLink.unlock, minY: RAMP.top - 3, arrive: ropeLink.b.pos });

const sky = makeSky(); scene.add(sky); const sea = makeSea(); scene.add(sea);
const backdrop = makeBackdrop(D); scene.add(backdrop);
const amb = new THREE.AmbientLight('#e4f3ec', 1.5); scene.add(amb);
const sun = new THREE.DirectionalLight('#fff0d0', 2.0), sunDir = new THREE.Vector3(-30, 26, 18).normalize();
sun.castShadow = true; sun.shadow.mapSize.set(C.shadow.size, C.shadow.size); const sc = sun.shadow.camera, H = C.shadow.half;
Object.assign(sc, { left: -H, right: H, top: H, bottom: -H, near: 1, far: 110 }); sun.shadow.bias = C.shadow.bias; sun.shadow.normalBias = C.shadow.normalBias; sun.shadow.radius = C.shadow.radius;
scene.add(sun, sun.target);

const rig = createRig(8); scene.add(rig.mesh);
const hero = createHero();
const cam = createCam(), camera = cam.camera;

const rappel = createRappel({ scene, hero, cam, modes });
// markers: ring + arrow + paper label, as in the old camp
const ringMat = new THREE.MeshBasicMaterial({ color: C.pal.marigold, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }), arrowMat = toon(C.pal.marigold);
for (const b of allWalls) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 28).rotateX(-Math.PI / 2), ringMat); ring.position.set(b.marker.x, b.marker.y + 0.04, b.marker.z); ring.renderOrder = 2;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI), arrowMat); arrow.castShadow = !b.lead;
  b.mesh.parent.add(ring, arrow); b.ring = ring; b.arrow = arrow;
}
const spots = [];   // what you can climb in the zone you stand in (shared with shoes)
const shoes = createShoes(hero, spots);
const climb = createClimb({ boulders: allWalls, groundHeight, hero, cam }); scene.add(climb.group);
const inspect = createInspect({ climb, cam });
let n = 0; for (const b of allWalls) b.pill = makeLabel(b, () => modes.enterClimb(b.id), 11 + n++, () => { if (inspect.enter(b.id) && b.lead) recordLook(b.id); }, null);
const cliff = createCliff(CZ.group, 'rock', true);
for (const b of allWalls) if (b.lead) cliff.add(climb.walls[b.id], null, 'ring0');   // the lead wall's holds and ticks (L1c)
let labelN = 0;
const routeSet = createKarstRoutes({ faces: crags.faces, climb, group: CZ.group, camera, cliff, ringMat, arrowMat, seed: 97,
  onBuilt: f => f.routes.forEach(r => { r.pill = makeLabel(r, () => modes.enterClimb(r.id), 31 + labelN++, () => { if (inspect.enter(r.id)) recordLook(r.id); }, null); }) });
for (const f of routeSet.faces) routeSet.build(f);   // every face once, now (L1c): nothing is shown or hidden by distance
cliff.finish(); allWalls.forEach(b => coarseShadow(b.mesh));
let near = null;
function nearestMarker() { let best = null, bd = C.world.markerRange; for (const b of spots) { const d = Math.hypot(hero.s.x - b.marker.x, hero.s.z - b.marker.z); if (d < bd) { bd = d; best = b; } } return best; }
input.on('key', c => { if (c === 'KeyE' && near && modes.mode === 'walk') modes.enterClimb(near.id); });
input.on('key', c => { if (c !== 'KeyL') return; if (modes.mode === 'inspect') inspect.exit(); else if (near && modes.mode === 'walk') { if (inspect.enter(near.id) && near.lead) recordLook(near.id); } });

// ---- zones: one is shown at a time; the backdrop cuts out its part of the island
const NOMOVE = { x: 0, y: 0, mag: 0, run: false };
let here = null, T0 = 0;
const faceMonolith = (x, z) => Math.atan2(mono.center[0] - x, mono.center[1] - z);
function goTo(id, arrive) {
  const Z = zones.get(id); if (!Z) return false;
  const t0 = performance.now();
  if (here) here.group.visible = false;
  for (const b of spots) b.pill?.show(false);
  routeSet.hideSign(); ropeLb.show(false);
  here = Z; Z.group.visible = true; Z.ground.visible = true; climb.walls && allWalls.forEach(b => { const w = climb.walls[b.id]; if (w) w.group.visible = Z.walls.includes(b); });
  backdrop.cutFor(id, SEA);
  setColliders(Z.colliders); setBounds((x, q, rad) => [Math.min(Math.max(x, Z.z.rect[0] - EDGE + rad), Z.z.rect[2] + EDGE - rad), Math.min(Math.max(q, Z.z.rect[1] - EDGE + rad), Z.z.rect[3] + EDGE - rad)]);
  spots.splice(0, spots.length, ...Z.walls); shoes.reset(); modes.lastProblem = null; near = null;
  const [x, z] = arrive?.pos ?? Z.z.spawn.pos, yaw = arrive?.yaw ?? faceMonolith(x, z);
  hero.teleport(x, z, yaw); hero.s.speed = 0; cam.st.yaw = yaw; cam.st.pitch = 0;
  hero.update(0, NOMOVE, cam.st.yaw); cam.update(1, hero, T0);
  const s = load(); s.island = { zone: id }; save(s);
  loadMs[id] = Math.round(performance.now() - t0);
  return true;
}
const loadMs = {};
// walking into a link: fade out, swap, fade in (as the old gates)
const veil = document.createElement('div'); veil.id = 'gatefade'; veil.style.cssText = 'position:fixed;inset:0;z-index:40;background:#f4ecd8;opacity:0;pointer-events:none'; document.body.appendChild(veil);
const trip = { to: null, t: 0, phase: 'idle', armed: true };
// unlock rules (island.json links): only `lead:<zone>>=n` is enforced so far (the others open as before). lead: routes of that zone's cliffs (and the camp wall in the Crags) ticked
const leadIds = zone => [...(zone === 'crags' ? allWalls.filter(b => b.lead).map(b => b.id) : []), ...D.routes.filter(r => r.kind === 'lead' && D.cliffs.find(c => c.id === r.cliff)?.zone === zone).map(r => r.id)];
const unlocked = rule => { const u = parseUnlock(rule); if (!u || u.kind !== 'lead') return true; const tk = getTicks(); return leadIds(u.id).filter(id => tk[id]).length >= u.n; };
// the paper note on the posts of the rappel link: what is needed, or where it goes
const ropeLb = makeBubble('', { seed: 83 }); ropeLb.el.classList.add('gatelb');
const ropeText = () => `<div class="t1">${tr(unlocked(ropeLink.unlock) ? 'ropeOpen' : 'ropeLocked')}</div>`; onLang(() => { if (ropeLb.visible) ropeLb.set(ropeText()); });
const bubV = new THREE.Vector3();
function ropeSign() {
  const [px, pz] = ropeLink.a.pos, d = Math.hypot(hero.s.x - px, hero.s.z - pz), on = here === CZ && modes.mode === 'walk' && !modes.uiOpen && d < 14 && Math.abs(hero.s.y - RAMP.top) < 6;
  if (on) { bubV.set(px, RAMP.top + 2.9, pz); ropeLb.set(ropeText()); ropeLb.show(true); ropeLb.place(bubV, camera); } else ropeLb.show(false);
}
function startRappel(g) {
  rappel.start({ wall: azWall, top: azWall.topY, bottom: azWall.ledgeY + 0.95, onEnd: r => { rappelLog = r; shoes.reset(); } });
}
let rappelLog = null;
function gates(dt) {
  const F = C.world.gateFade;
  if (trip.phase === 'idle') {
    if (modes.mode !== 'walk') return;
    const g = here.gates.find(q => Math.hypot(hero.s.x - q.pos[0], hero.s.z - q.pos[1]) < GATE_R && (!q.rappel || hero.s.y > q.minY));
    if (!g) { trip.armed = true; return; }
    if (!trip.armed || modes.uiOpen || !unlocked(g.unlock)) return;
    Object.assign(trip, { to: g, t: 0, phase: 'out', armed: false }); modes.uiOpen = true; return;
  }
  trip.t += dt; const k = Math.min(1, trip.t / F);
  veil.style.opacity = trip.phase === 'out' ? k : 1 - k;
  if (k < 1) return;
  if (trip.phase === 'out') { goTo(trip.to.to, { pos: trip.to.arrive, yaw: trip.to.yaw ?? 0 }); if (trip.to.rappel) startRappel(trip.to); trip.phase = 'in'; trip.t = 0; } else { trip.phase = 'idle'; if (modes.mode !== 'rappel') modes.uiOpen = false; }
}

// ui
const music = C.sound && load().music !== false; setAudio(music);
const touch = matchMedia('(pointer: coarse)').matches, pixels = () => Math.min(devicePixelRatio || 1, touch ? C.render.dprTouch : C.render.dpr);
const buttons = createButtons({ onJournal: () => {}, onMusic: C.sound ? () => toggleMusic() : null, music }); buttons.journal.style.display = 'none';   // the journal comes back with the island map (G-I4)
function toggleMusic() { const o = toggleAudio(); const s = load(); s.music = o; save(s); buttons.setMusic(o); return o; }
climb.ui.bind(climb.debug, camera);
initInput(canvas);
addEventListener('pointerdown', () => { if (C.sound && load().music !== false) startAudio(); }, { once: true });
addEventListener('keydown', () => { if (C.sound && load().music !== false) startAudio(); }, { once: true });
function size() { const w = innerWidth, h = innerHeight; post.resize(w, h, pixels()); cam.setAspect(w / h); }
addEventListener('resize', size); size();

const stats = { calls: 0, tris: 0, fps: 0 }; const dbg = document.getElementById('dbg');
let fa = 0, fn = 0;
function logic(dt, t) {
  if (modes.mode === 'walk') { hero.update(dt, modes.uiOpen ? NOMOVE : input.move(), cam.st.yaw); cam.update(dt, hero, t); } else if (modes.mode === 'inspect') inspect.update(dt); else if (modes.mode === 'rappel') rappel.update(dt); else climb.update(dt, t);
  gates(dt); ropeSign(); if (here === CZ) routeSet.update(hero.s, modes.mode === 'walk' && !modes.uiOpen, t);
  rig.begin(); shoes.update(); if (modes.mode !== 'inspect') rig.draw(hero.pose, climb.outfit, 1, shoes.S); rig.end();
  sky.position.set(camera.position.x, 0, camera.position.z); sea.update(camera.position, t);
  const c = new THREE.Vector3(Math.round(hero.s.x), hero.s.y, Math.round(hero.s.z)); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 55); sun.target.updateMatrixWorld();
  const lookAt = modes.mode === 'walk' ? null : modes.mode === 'inspect' ? inspect.S.id : modes.lastProblem;
  cliff.update(lookAt);
  near = modes.mode === 'walk' && !modes.uiOpen ? nearestMarker() : null;
  for (const b of spots) {
    const isN = b === near;
    if (b.arrow) { b.arrow.position.set(b.marker.x, b.marker.y + 2.35 + Math.sin(t * 3 + b.pos[0]) * 0.12, b.marker.z); b.arrow.rotation.y = t * 1.5; b.ring.scale.setScalar(isN ? 1.15 + Math.sin(t * 6) * 0.05 : 1); b.arrow.visible = b.ring.visible = modes.mode === 'walk'; }   // (the Crags' routes get theirs from routeSet)
    if (isN && !b.pill.visible) b.pill.refresh(); b.pill.show(isN); if (isN) b.pill.place(new THREE.Vector3(b.marker.x, b.marker.y + 2.75, b.marker.z), camera);
  }
  if (modes.mode === 'climb' || modes.mode === 'fall') climb.ui.update(dt);
  updateJoystick();
}
function draw(dt) {
  cliff.cull(camera); renderer.info.reset(); post.render(scene, camera);
  stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
  fa += dt; fn++; if (fa > 0.5) { stats.fps = Math.round(fn / fa); fa = fn = 0; if (C.debug) dbg.textContent = `${stats.fps}fps ${stats.calls} calls ${(stats.tris / 1000).toFixed(1)}k tris · ${here.z.id}`; }
}
if (C.debug) {
  dbg.style.display = 'block';
  window.__game = { active: spots, crag: routeSet, leads: allWalls.filter(b => b.lead), journal: { hideSent() {}, hide() {}, show() {} }, post, spots, crags, ramp, routeSet, rappel, azWall, unlocked, get rappelLog() { return rappelLog; }, shoes: shoes.S, climb: climb.debug, inspect, rig, state: hero.s, stats, renderer, scene, camera, cam, hero, colliders, lens, THREE, input, modes, groundHeight, screenToRay, worldToScreen, distort, undistort,
    audioInfo, sun, amb, sunDir, trip, island: null, zones, backdrop, loadMs, goto: id => goTo(id), get here() { return here.z.id; }, teleport: (x, z, yaw) => hero.teleport(x, z, yaw), setMode: m => modes.setMode(m), nearMarker: () => near?.id ?? null, draw: () => draw(0),
    step: (k = 1, dt = 1 / 60) => { for (let i = 0; i < k; i++) { T0 += dt; logic(dt, T0); } } };
}
const saved = load().island?.zone;
goTo(zones.has(saved) ? saved : D.start);
{ logic(0.001, 0); const was = []; scene.traverse(o => { if (o.isMesh) { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); draw(0); for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } }   // every shader on the GPU before the card goes
document.getElementById('load')?.remove();
startLoop((dt, t) => { T0 = t; logic(dt, t); draw(dt); });
if (import.meta.env.DEV && C.debug) import(/* @vite-ignore */ '/src/world/islandDebug.js').then(m => m.initIslandDebug(window.__game));
