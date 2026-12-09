import * as THREE from 'three';
import { C } from './config.js';
import { createPost } from './render/post.js';
import { toon } from './render/toon.js';
import { lens, screenToRay, worldToScreen, distort, undistort } from './render/lens.js';
import { createCam } from './render/cam.js';
import { makeBoulders, boulderColliders, coarseShadow } from './world/boulders.js';
import { setPads, setGround, groundHeight, makeTerrain } from './world/terrain.js';
import { colliders, addCollider, setColliders, setBounds } from './world/colliders.js';
import { buildSector, ENV } from './world/sector.js';
import { hubGates, SECTOR_IDS, GATE_R } from './world/gen/layout.js';
import { updateGateLabels, hideGateLabels } from './world/gates.js';
import { makeKarst, trimUnseen } from './world/karst.js';
import { planKarstRoutes, planBackRoutes, createKarstRoutes } from './climb/leadRoutes.js';
import { createCliff } from './climb/cliff.js';
import { readFaces, saveFaces, cacheInfo } from './climb/faceCache.js';
import { createCaveRoutes } from './climb/caveRoutes.js';
import { caveRoutes } from './world/gen/roof.js';
import { makeProps } from './world/props.js';
import { makeSky, makeSea } from './world/sky.js';
import { createRig } from './char/rig.js';
import { createShoes } from './char/shoes.js';
import { createHero } from './char/hero.js';
import { startLoop } from './core/loop.js';
import { input, initInput } from './core/input.js';
import { modes } from './core/modes.js';
import { load, save, getSector, setSector, recordLook, getSharp, setSharp } from './core/save.js';
import { updateJoystick } from './ui/joystick.js';
import { makeLabel, reduced } from './ui/bubble.js';
import { createButtons } from './ui/buttons.js';
import { startAudio, toggleAudio, setAudio, setWind, audioInfo } from './audio.js';
import * as cond from './world/conditions.js';
import { createRest } from './ui/camp.js';
import { SWAY } from './render/toon.js';
import { createNpcs } from './world/npcs.js';
import { createJournal } from './ui/journal.js';
import { createClimb } from './climb/climber.js';
import { createInspect } from './climb/inspect.js';
import { createBelay } from './climb/belay.js';
import { trainSession, modifiers } from './climb/progress.js';

const facesRead = readFaces();   // PERF1: faces kept from the last load of this build
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const post = createPost(renderer);
const scene = new THREE.Scene(); scene.background = new THREE.Color(C.pal.skyHor);
scene.fog = new THREE.Fog(C.pal.skyHor, 70, 520);

// ---- world
setPads([...C.boulders, ...C.leadWalls]);
C.caveWalls.splice(0, C.caveWalls.length, ...caveRoutes());   // L6: the Drip Cave roof lines' data (journal, saves); their rock comes with the sector
const boulders = makeBoulders(groundHeight), leads = makeBoulders(groundHeight, C.leadWalls);   // L1: lead walls stand in the hub but outside the bouldering lists
const campWalls = [...boulders, ...leads];
const trails = boulders.map((b, i) => { const c = C.world.camp, m = [(c[0] + b.marker.x) / 2 + (i - 1) * 2.5, (c[1] + b.marker.z) / 2 + (i === 1 ? -3 : 2)]; return [c, m, [b.marker.x, b.marker.z], [b.marker.x + b.front.x * 0.8, b.marker.z + b.front.z * 0.8]]; });
for (const b of leads) { const c = C.world.camp, m = [(c[0] + b.marker.x) / 2, (c[1] + b.marker.z) / 2 + 1.6]; trails.push([c, m, [b.marker.x, b.marker.z], [b.marker.x + b.front.x * 0.8, b.marker.z + b.front.z * 0.8]]); }
const hubGroup = new THREE.Group(); scene.add(hubGroup); // everything that belongs to Camp Bay
boulderColliders(campWalls).forEach(c => addCollider(c.x, c.z, c.r, c.h));
const [walls, islets] = makeKarst(groundHeight, addCollider); hubGroup.add(walls); scene.add(islets);
const back = planBackRoutes([...walls.userData.pillars, ...walls.userData.massif], groundHeight);   // L4: the long lines on the mountain behind the camp
const karst = planKarstRoutes([...walls.userData.pillars, ...walls.userData.massif], groundHeight, [...C.boulders, ...C.leadWalls, ...back.pads], back); back.finish();   // L1b: lead routes on the ring's faces (flattens their foot, widens the walk area)
trimUnseen(walls);
const cragTrails = [...karst.trails, ...back.trails], terrain = makeTerrain(trails.concat(hubGates().map(g => g.path), cragTrails)); hubGroup.add(terrain);
campWalls.forEach(b => hubGroup.add(b.mesh));
makeProps(groundHeight, trails.slice(0, boulders.length), boulders, addCollider, leads, cragTrails).forEach(o => hubGroup.add(o));
const sky = makeSky(); trimUnseen(sky.children[1], 4, 40, [0, 0]); scene.add(sky); const sea = makeSea(); scene.add(sea);

// light
const amb = new THREE.AmbientLight('#e4f3ec', 1.5); scene.add(amb);
const sun = new THREE.DirectionalLight('#fff0d0', 2.0), sunDir = new THREE.Vector3(-30, 26, 18).normalize();
sun.castShadow = true; sun.shadow.mapSize.set(C.shadow.size, C.shadow.size); const sc = sun.shadow.camera, H = C.shadow.half;
Object.assign(sc, { left: -H, right: H, top: H, bottom: -H, near: 1, far: 110 }); sun.shadow.bias = C.shadow.bias; sun.shadow.normalBias = C.shadow.normalBias; sun.shadow.radius = C.shadow.radius;   // radius 0: one hardware bilinear compare, the edge follows the true line (no stair steps) and stays about one texel wide
scene.add(sun, sun.target);

// hero + rig
const rig = createRig(8); scene.add(rig.mesh);
const hero = createHero();
const cam = createCam(), camera = cam.camera;

// markers: ring + arrow
const ringMat = new THREE.MeshBasicMaterial({ color: C.pal.marigold, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
const arrowMat = toon(C.pal.marigold);
for (const b of campWalls) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 28).rotateX(-Math.PI / 2), ringMat); ring.position.set(b.marker.x, b.marker.y + 0.04, b.marker.z); ring.renderOrder = 2;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI), arrowMat); arrow.castShadow = !b.lead;
  hubGroup.add(ring, arrow); b.ring = ring; b.arrow = arrow;
}
// boulder labels: one per problem, made on first visit and kept for the session
const pills = new Map();
let belay = null;   // B1 (made after Nok)
const pillFor = b => { let p = pills.get(b.id); if (!p) { p = makeLabel(b, () => modes.enterClimb(b.id), 11 + pills.size, () => { if (inspect.enter(b.id) && b.lead) recordLook(b.id); }, b.lead ? () => belay.start(b.id) : null); pills.set(b.id, p); } return p; };
campWalls.forEach(b => { b.pill = pillFor(b); });
const active = [...boulders]; // boulders of the location you stand in
const hubSpots = [...campWalls, ...karst.routes, ...back.routes];
const spots = [...hubSpots]; // everything you can climb where you stand (shared with shoes): the boulders, plus the lead walls in the camp and on the karst ring
const shoes = createShoes(hero, spots);
let npcs = null;
await facesRead;
const climb = createClimb({ boulders: campWalls, groundHeight, hero, cam, belayer: out => npcs.ropeEnd(out) }); scene.add(climb.group);
const inspect = createInspect({ climb, cam });   // G13: look at a face from its marker
// L1c: every lead face is built here, once, behind the loading card (one face a frame, so the card stays alive)
const cliff = createCliff(hubGroup, 'rock', true), onBuilt = f => f.routes.forEach(r => { r.pill = pillFor(r); });
const crag = createKarstRoutes({ faces: karst.faces, climb, group: hubGroup, camera, cliff, ringMat, arrowMat, onBuilt });
const mount = createKarstRoutes({ faces: back.faces, climb, group: hubGroup, camera, cliff, ringMat, arrowMat, seed: 99, onBuilt });
// PERF1: the card gets a frame every YIELD ms (its spinner runs on the compositor), not one a face: no waiting for the screen between faces
const YIELD = 120; let drawn = 0;
for (const set of [crag, mount]) for (const f of set.faces) { if (performance.now() - drawn > YIELD) { await new Promise(r => requestAnimationFrame(r)); drawn = performance.now(); } set.build(f); }
for (const b of leads) cliff.add(climb.walls[b.id], null, 'ring0');   // the camp's lead wall: its holds and ticks go the same way
cliff.finish(); cliff.tiles(walls); cliff.tiles(terrain);
campWalls.forEach(b => coarseShadow(b.mesh));
let near = null;
function nearestMarker() { let best = null, bd = C.world.markerRange; for (const b of spots) { const d = Math.hypot(hero.s.x - b.marker.x, hero.s.z - b.marker.z); if (d < bd) { bd = d; best = b; } } return best; }
input.on('key', c => { if (c === 'KeyE' && near && modes.mode === 'walk') modes.enterClimb(near.id); });
input.on('key', c => { if (c === 'KeyL' && near?.lead && modes.mode === 'walk') recordLook(near.id); });
input.on('key', c => { if (c !== 'KeyL') return; if (modes.mode === 'inspect') inspect.exit(); else if (near && modes.mode === 'walk') inspect.enter(near.id); });

// ui
npcs = createNpcs(camera, hero); hubGroup.add(npcs.group);
belay = createBelay({ climb, npcs, hero, camera });
input.on('key', c => { if (c === 'KeyB' && near?.lead && modes.mode === 'walk' && !modes.uiOpen) belay.start(near.id); });
const hubColliders = colliders.slice();

// ---- locations: the hub stays built (hidden while away); a sector is built on entry and disposed on leaving
let place = { id: 'hub', gates: hubGates() };
const buildMs = {}; // first build of each sector this session
function look(base) {
  const env = cond.grade(base); setWind(cond.windy());
  sky.children[1].material.color.set(env.cloud); sea.material.uniforms.h.value.set(env.hor);
  const u = sky.children[0].material.uniforms; u.top.value.set(env.top); u.hor.value.set(env.hor); scene.background.set(env.hor); scene.fog.color.set(env.hor); [scene.fog.near, scene.fog.far] = env.fog;
  amb.color.set(env.amb[0]); amb.intensity = env.amb[1]; sun.color.set(env.sun[0]); sun.intensity = env.sun[1]; sunDir.set(...env.dir).normalize(); islets.visible = env.islets;
  Object.assign(sc, { left: -env.shadow, right: env.shadow, top: env.shadow, bottom: -env.shadow }); sc.updateProjectionMatrix();
}
function goTo(id) {
  const from = place.id, t0 = performance.now();
  hideGateLabels(from);
  for (const b of spots) b.pill?.show(false);
  crag.hideSign(); mount.hideSign();
  npcs.visit(null);
  if (from !== 'hub') { place.cave?.dispose(); place.walls.dispose(); place.sector.dispose(); }
  if (id === 'hub') {
    setGround(null); setBounds(null); setColliders(hubColliders); hubGroup.visible = true; climb.firstWalls.group.visible = true;
    place = { id, gates: hubGates() }; active.splice(0, active.length, ...boulders); spots.splice(0, spots.length, ...hubSpots);
  } else {
    hubGroup.visible = false; climb.firstWalls.group.visible = false; npcs.hide();
    const sector = buildSector(id);
    setGround(sector.ground); setBounds(sector.bounds); setColliders(sector.colliders); scene.add(sector.group);
    const w = climb.addWalls(sector.boulders);
    sector.boulders.forEach(b => { b.pill = pillFor(sector.layout.boulders.find(q => q.id === b.id)); });
    const cave = sector.cave && createCaveRoutes({ sector, climb, pillFor });   // L6
    if (cave) { npcs.visit(cave.wait); nokAt = null; }
    place = { id, gates: sector.gates, sector, walls: w, cave }; active.splice(0, active.length, ...sector.boulders); spots.splice(0, spots.length, ...sector.boulders, ...(cave?.routes ?? []));
  }
  look(ENV[id]); shoes.reset(); modes.lastProblem = null; near = null;
  // arrive at the gate that leads back to where you came from, facing inward
  const g = place.gates.find(q => q.to === from) ?? place.gates[0];
  hero.teleport(g.spawn[0], g.spawn[1], g.yaw); hero.s.speed = 0; cam.st.yaw = g.yaw; cam.st.pitch = 0;
  hero.update(0, NOMOVE, cam.st.yaw); cam.update(1, hero, T0);
  setSector(id);
  if (id !== 'hub') { const ms = Math.round(performance.now() - t0), first = !(id in buildMs); if (first) buildMs[id] = ms; console.info(`[sector] ${id} ${first ? 'first build' : 'rebuild'} ${ms} ms`); }
}
// walking into a gate zone: fade out, swap, fade in
const veil = document.createElement('div'); veil.id = 'gatefade'; veil.style.cssText = 'position:fixed;inset:0;z-index:40;background:#f4ecd8;opacity:0;pointer-events:none'; document.body.appendChild(veil);
const trip = { to: null, t: 0, phase: 'idle', armed: true };
function gates(dt) {
  const F = C.world.gateFade;
  if (trip.phase === 'idle') {
    if (modes.mode !== 'walk') return;
    const g = place.gates.find(q => Math.hypot(hero.s.x - q.pos[0], hero.s.z - q.pos[1]) < GATE_R);
    if (!g) { trip.armed = true; return; }
    if (!trip.armed || modes.uiOpen) return;
    Object.assign(trip, { to: g.to, t: 0, phase: 'out', armed: false }); modes.uiOpen = true; return;
  }
  trip.t += dt; const k = Math.min(1, trip.t / F);
  veil.style.opacity = trip.phase === 'out' ? k : 1 - k;
  if (k < 1) return;
  if (trip.phase === 'out') { goTo(trip.to); trip.phase = 'in'; trip.t = 0; } else { trip.phase = 'idle'; modes.uiOpen = false; }
}
input.on('key', c => { if (place.id === 'hub' || place.cave) npcs.key(c); });
look(ENV.hub);   // W1: the slot and the day grade the camp from the first frame
const camping = createRest({ hero, veil, home: () => place.id === 'hub' && trip.phase === 'idle', onRest: () => look(ENV[place.id]) });
const music = C.sound && load().music !== false; setAudio(music);   // saved music setting is applied before the first tap
// PERF1: a touch screen draws fewer picture pixels (battery, frame rate) unless the journal setting asks for the sharp picture
const touch = matchMedia('(pointer: coarse)').matches, pixels = () => Math.min(devicePixelRatio || 1, touch && !getSharp() ? C.render.dprTouch : C.render.dpr);
const journal = createJournal({ onMusic: C.sound ? () => toggleMusic() : null, isMusic: () => audioInfo().on, onSharp: touch && (devicePixelRatio || 1) > C.render.dprTouch ? v => { setSharp(v); size(); } : null }); input.on('key', c => { if (c === 'KeyJ' && trip.phase === 'idle' && !camping.busy) journal.toggle(); });
const buttons = createButtons({ onJournal: () => { if (trip.phase === 'idle' && !camping.busy) journal.toggle(); }, onMusic: C.sound ? () => toggleMusic() : null, music });
function toggleMusic() { const o = toggleAudio(); const s = load(); s.music = o; save(s); buttons.setMusic(o); return o; }
climb.ui.bind(climb.debug, camera);
// "Sent" card: shown once the climb has ended and the player is back at the boulder
let sentId = null; addEventListener('climb:complete', e => { sentId = e.detail.id; });
modes.listeners.push(m => { if (m === 'walk' && sentId) { journal.showSent(sentId); sentId = null; } });
initInput(canvas);
addEventListener('pointerdown', () => { if (C.sound && load().music !== false) startAudio(); }, { once: true });
addEventListener('keydown', () => { if (C.sound && load().music !== false) startAudio(); }, { once: true });

function size() { const w = innerWidth, h = innerHeight; post.resize(w, h, pixels()); cam.setAspect(w / h); }
addEventListener('resize', size); size();

// debug
const stats = { calls: 0, tris: 0, fps: 0 }; const dbg = document.getElementById('dbg');
if (C.debug) {
  dbg.style.display = 'block';
  window.__game = { faceCache: cacheInfo, post, leads, crag, mount, cliff, spots, shoes: shoes.S, climb: climb.debug, inspect, trails, rig, state: hero.s, stats, renderer, scene, camera, cam, hero, boulders, colliders, lens, THREE, input, modes, groundHeight, screenToRay, worldToScreen, distort, undistort,
    npcs, belay: belay.debug, journal, buttons, audioInfo, cond, camping, look: () => look(ENV[place.id]), sway: SWAY, sun, amb, sunDir, goTo, trip, buildMs, active, hubGates, get place() { return place; }, trainSession, progress: modifiers, teleport: (x, z, yaw) => hero.teleport(x, z, yaw), setMode: m => modes.setMode(m), nearMarker: () => near?.id ?? null };
}

// L1b: Nok belays where you are about to climb: the lead marker you come near (or the route you are on); at the start of a climb she is never far behind
let nokAt = null, climbing = null;
function callNok(onWall) {
  const N = C.climb.lead.near, list = place.cave ? place.cave.routes : [...leads, ...karst.routes, ...back.routes]; let to = list.find(b => b.id === onWall);
  if (!to && modes.mode === 'walk') { let bd = N.nok; for (const b of list) { const d = Math.hypot(hero.s.x - b.marker.x, hero.s.z - b.marker.z) - (b.id === nokAt ? 1 : 0); if (d < bd) { bd = d; to = b; } } }
  if (to && to.id !== nokAt) { nokAt = to.id; npcs.belayAt(to.belay || null); }
  if (onWall && onWall !== climbing && to) npcs.hurry(N.nokSnap);
  climbing = onWall;
}

const NOMOVE = { x: 0, y: 0, mag: 0, run: false };
let fa = 0, fn = 0;
let T0 = 0;
function logic(dt, t) {
  if (modes.mode === 'walk') { hero.update(dt, modes.uiOpen ? NOMOVE : input.move(), cam.st.yaw); const tk = place.id === 'hub' ? npcs.list.find(n => n.talking) : null; cam.update(dt, hero, t, tk && { x: tk.x, z: tk.z, head: tk.pose.head }); } else if (modes.mode === 'inspect') inspect.update(dt); else if (belay.on) belay.update(dt, t); else climb.update(dt, t);
  gates(dt); camping.update(dt);
  if (!reduced()) SWAY.value += dt * C.cond.sway.rate * (cond.windy() ? C.cond.sway.windMul : 1);
  const home = place.id === 'hub';
  const nokHere = home || !!place.cave; npcs.haul(climb.debug.leadMode.L?.steer ?? 0);
  if (nokHere) npcs.update(dt, t);
  rig.begin(); shoes.update(); if (belay.on) rig.draw(hero.pose, belay.outfit, belay.scale, belay.shoes); else if (modes.mode !== 'inspect') rig.draw(hero.pose, climb.outfit, 1, shoes.S); if (nokHere) npcs.draw(rig, shoes.S); rig.end();
  sky.position.set(camera.position.x, 0, camera.position.z); sea.update(camera.position, t);
  // sun/shadow follows the hero
  const c = new THREE.Vector3(Math.round(hero.s.x), hero.s.y, Math.round(hero.s.z)); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 55); sun.target.updateMatrixWorld();
  // L1b: the lead routes' markers and labels; send Nok to the lead route being chosen
  const onWall = nokHere && modes.mode !== 'walk' ? modes.lastProblem : null;
  if (home) for (const set of [crag, mount]) set.update(hero.s, modes.mode === 'walk', t);
  const lookAt = modes.mode === 'walk' ? null : modes.mode === 'inspect' ? inspect.S.id : modes.lastProblem;
  cliff.update(home ? lookAt : null); place.cave?.cliff.update(lookAt);   // L1c: the 3D holds of the lead route you look at or climb
  if (nokHere && !belay.on) callNok(onWall);
  // markers
  near = modes.mode === 'walk' && !modes.uiOpen ? nearestMarker() : null;
  place.sector?.markers(near, t, modes.mode === 'walk');
  for (const b of spots) {
    const isN = b === near;
    if (b.arrow) { b.arrow.position.set(b.marker.x, b.marker.y + 2.35 + Math.sin(t * 3 + b.pos[0]) * 0.12, b.marker.z); b.arrow.rotation.y = t * 1.5; b.ring.scale.setScalar(isN ? 1.15 + Math.sin(t * 6) * 0.05 : 1); b.arrow.visible = b.ring.visible = modes.mode === 'walk'; }
    const show = isN; if (!b.pill) continue; if (show && !b.pill.visible) b.pill.refresh(); b.pill.show(show); if (show) b.pill.place(new THREE.Vector3(b.marker.x, b.marker.y + 2.75, b.marker.z), camera);
  }
  updateGateLabels(place.id, place.gates, hero, camera, groundHeight);
  if (modes.mode === 'climb' || modes.mode === 'fall') climb.ui.update(dt);
  updateJoystick();
}
function draw(dt) {
  cliff.cull(camera); place.cave?.cliff.cull(camera); renderer.info.reset(); post.render(scene, camera);
  stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
  fa += dt; fn++; if (fa > 0.5) { stats.fps = Math.round(fn / fa); fa = fn = 0; if (C.debug) dbg.textContent = `${stats.fps}fps ${stats.calls} calls ${(stats.tris / 1000).toFixed(1)}k tris`; }
}
// reload inside a sector: start at its gate (old or unknown saves start in the hub as before)
if (SECTOR_IDS.includes(getSector())) goTo(getSector());
// L1c: one frame with everything in it, so every buffer and shader is on the GPU before the loading card goes
// PERF1: so are the first paper label (its fonts and ink outline) and the instanced markers (an empty one is skipped, and its shader would compile on the first walk up to a route)
{ logic(0.001, 0); const was = []; scene.traverse(o => { if (o.isMesh) { was.push([o, o.visible, o.frustumCulled, o.isInstancedMesh && o.count]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; } }); draw(0); for (const [o, v, f, n] of was) { o.visible = v; o.frustumCulled = f; if (n === 0) o.count = 0; }
  const r = karst.routes[0]; r.pill.show(true); r.pill.place(r.marker, camera); r.pill.show(false); crag.warm(); }
document.getElementById('load')?.remove();
setTimeout(saveFaces, 2500);
startLoop((dt, t) => { T0 = t; logic(dt, t); draw(dt); });
if (C.debug) window.__game.draw = () => draw(0);
// G-I1 island map (M): dev server + ?debug only; the path is left to the dev server so the build carries no preload helper (+0.8 KB gzip otherwise)
if (import.meta.env.DEV && C.debug) import(/* @vite-ignore */ '/src/world/islandDebug.js').then(m => m.initIslandDebug(window.__game));
if (C.debug) window.__game.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { T0 += dt; logic(dt, T0); } };
