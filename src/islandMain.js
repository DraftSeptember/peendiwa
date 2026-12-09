// The game on the island (owner 2026-12-09 "เอาโลกเดิมออก"): index.html starts here. The old world (Camp Bay, the karst ring, the sectors,
// the Drip Cave) is no longer loaded; its files (main.js, world/karst.js, world/sector.js, world/gen/*, climb/leadRoutes.js ...) stay in the repo, unused.
// G-I3a: the six land zones of src/data/island.json as graybox scenes in island coords (metres, +X east, +Z south, sea at C.world.seaLevel),
// the island backdrop around them, walking from zone to zone through the trail links, and the climbing systems on the old problems
// (the three boulders in Mossy Woods, the lead wall in Canopy Crags). Not yet: pitches and the summit, boat, rappel, NPCs (Nok, belay), journal, weather.
import * as THREE from 'three';
import { C } from './config.js';
import { createPost } from './render/post.js';
import { toon, ramp, groundLook } from './render/toon.js';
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
import { createJournal } from './ui/journal.js';   // N4
import { startAudio, toggleAudio, setAudio, audioInfo } from './audio.js';
import { createClimb } from './climb/climber.js';
import { createInspect } from './climb/inspect.js';
import { createCliff } from './climb/cliff.js';
import D from './data/island.json';
import { islandModel, EDGE, parseUnlock, ISLAND_FILES } from './world/island.js';
import { makeBackdrop, islandHeight, setIslandData, islandData } from './world/islandBackdrop.js';
import { zoneGround } from './world/islandGround.js';   // A3: the zone ground (heightfield, painted texture, trails) and its scatter
import { planCliffs, rappelWall } from './world/islandCliffs.js';
import { loadTrees, farPieces as farTrees, nearTrees, TREES } from './world/islandTrees.js';
import { loadProps, farPieces as farProps, zoneProps } from './world/islandProps.js';
import { createKarstRoutes } from './climb/leadRoutes.js';
import { createRappel } from './climb/rappel.js';
import { makeBubble } from './ui/bubble.js';
import { getTicks } from './core/save.js';
import { t as tr, onLang } from './data/lang.js';
import { setNokHere } from './data/dialogue.js';
import { createNpcs, wallSpot, routeSpot } from './world/npcs.js';   // N5
import { createBelay } from './climb/belay.js';   // N5
import { createLife } from './world/life.js'; import { FIELD } from './world/islandField.js';   // N7

// G-I4: the island's own data (blender/export_island.py -> public/island/): ground height, far mesh, trees, props. Fetched before anything is built.
const BIN = Object.fromEntries(await Promise.all(ISLAND_FILES.map(async f => { const r = await fetch(`${import.meta.env.BASE_URL}island/${f}.bin`); if (!r.ok) throw new Error('island data ' + f + ': ' + r.status); return [f, await r.arrayBuffer()]; })));
setIslandData({ height: BIN.height, backdrop: BIN.backdrop });
const TR = loadTrees(BIN.kits, BIN.trees), PR = loadProps(BIN.props), dataMs = Math.round(performance.now());
setNokHere(false);   // N5: Nok is in the Canopy Crags only (goTo turns it on there): elsewhere the belay line says "On belay", with no name
let npcs = null, belay = null;   // N5 (made after the cliffs and the routes)
const M = islandModel(D), SEA = C.world.seaLevel, mono = M.monolith;
const LAND = D.zones.filter(z => z.id !== 'summit').map(z => M.zone(z.id)),   // the summit comes with the pitches (G-I3b)
      GATE_R = 3, CELL = 2, MARGIN = 12;   // MARGIN: the backdrop's cut (10 m) + 2 m of skirt under it
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const post = createPost(renderer);
const L = C.light, scene = new THREE.Scene(); scene.background = new THREE.Color(C.pal.skyHor);
scene.fog = new THREE.FogExp2(L.haze, L.hazeDensity);   // A1 air haze: far cliffs and backdrop lighter and bluer, near things keep full colour

// ---- ground: the island's own height (the backdrop is made from it too, so the seams meet); Azure gets a flat ledge above the sea
const inRect = (z, x, q, m = 0) => x > z.rect[0] - m && x < z.rect[2] + m && q > z.rect[1] - m && q < z.rect[3] + m;
const ledges = LAND.filter(z => z.water && z.groundY <= 0);
function ground(x, q) { let h = islandHeight(D, x, q); for (const z of ledges) if (inRect(z, x, q)) h = Math.max(h, z.groundY + 0.4); return h + SEA; }
// G-I4: the Crags are Blender's terraces now: the rim (the top of the rappel) is walked up to on the ground itself, so the G-I3b1 ramp is not built
setGround(ground);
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
// G-I4: where they stand is island.json `problems` (the woods three by Blender's moss boulders, measured from the M_problem_* markers)
const at = p => ({ ...[...C.boulders, ...C.leadWalls].find(b => b.id === p.id), pos: p.pos, ...(p.yaw !== undefined && { yaw: p.yaw }) });
const PLACE = {}; for (const p of D.problems) (PLACE[p.zone] ||= []).push(at(p));
const allWalls = [];
for (const [id, defs] of Object.entries(PLACE)) {
  const Z = zones.get(id), list = makeBoulders(groundHeight, defs);
  list.forEach(b => Z.group.add(b.mesh)); Z.walls = list; allWalls.push(...list);
  Z.colliders = boulderColliders(list).map(c => ({ ...c }));
}

// ---- G-I3b1: Canopy Crags: the cliffs (limestone pillars, one mesh), the ramp to the rim ledge, and the lead routes laid on the cliffs (built once, below, after the climbing systems)
const crags = planCliffs(D, 'crags', ground), CZ = zones.get('crags');
CZ.group.add(crags.mesh); CZ.colliders.push(...crags.colliders); CZ.walls.push(...crags.routes);
// the rappel: from the rim of the Crags (link end a) down the wall at the azure ledge (end b); the wall faces downhill there (the sea)
const ropeLink = D.links.find(l => l.id === 'crags-azure'), AZ = zones.get('azure'), azZone = D.zones.find(z => z.id === 'azure'), azLedge = azZone.groundY + 0.4 + SEA;
const seaward = ([x, z]) => Math.atan2(islandHeight(D, x - 8, z) - islandHeight(D, x + 8, z), islandHeight(D, x, z - 8) - islandHeight(D, x, z + 8));
const azWall = rappelWall(ropeLink, azLedge, seaward(ropeLink.b.pos)), ropeY = ground(...ropeLink.a.pos);
AZ.group.add(azWall.mesh); AZ.colliders.push(azWall.collider);
{ const [px, pz] = ropeLink.a.pos; for (const s of [-1.4, 1.4]) { const m = new THREE.Mesh(postGeo, postMat); m.position.set(px + s, ground(px + s, pz), pz); m.castShadow = true; CZ.group.add(m); } }
CZ.gates.push({ id: ropeLink.id, rappel: true, pos: ropeLink.a.pos, to: 'azure', unlock: ropeLink.unlock, minY: ropeY - 3, arrive: ropeLink.b.pos });

// ---- G-I4: what Blender built in each zone: the props (one mesh), colliders for them and for Blender's rocks; the near trees go in after the climbing (below)
const { backdrop: BKD } = islandData();
const rectDist = (r, x, z, m = 0) => Math.max(r[0] - m - x, x - r[2] - m, r[1] - m - z, z - r[3] - m);
for (const Z of zones.values()) {
  const r = Z.z.rect, probs = D.problems.filter(p => p.zone === Z.z.id);
  const pr = zoneProps(PR, r, p => /^MossBoulder/.test(p.name) && probs.some(q => Math.hypot(q.pos[0] - p.cx, q.pos[1] - p.cz) < p.r + 3));   // a climbing boulder stands there
  if (pr.mesh) Z.group.add(pr.mesh);
  Z.props = pr; Z.colliders.push(...pr.colliders);
  for (const [x, z, rad, top] of BKD.feet) if (rectDist(r, x, z, rad + EDGE) < 0 && top > ground(x, z) + 1.5) Z.colliders.push({ x, z, r: rad * 0.8, h: 99 });
}

const sunDir = new THREE.Vector3(...L.dir).normalize();
const sky = makeSky(sunDir); scene.add(sky); const sea = makeSea(); scene.add(sea);
const backdrop = makeBackdrop(D, [farTrees(TR), farProps(PR)]); scene.add(backdrop);
const amb = new THREE.HemisphereLight(L.sky, L.bounce, L.hemiI); scene.add(amb);   // A1: cool blue-grey fill from the sky, warm bounce from the ground
const sun = new THREE.DirectionalLight(L.sun, L.sunI);   // warm golden sun, high left of the start views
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
const climb = createClimb({ boulders: allWalls, groundHeight, hero, cam, belayer: out => npcs.ropeEnd(out) }); scene.add(climb.group);   // N5: the rope of a lead climb ends in Nok's hands
const inspect = createInspect({ climb, cam });
let n = 0; for (const b of allWalls) b.pill = makeLabel(b, () => modes.enterClimb(b.id), 11 + n++, () => { if (inspect.enter(b.id) && b.lead) recordLook(b.id); }, b.lead ? () => belay.start(b.id) : null);   // N5: the second pill "Belay Nok"
const cliff = createCliff(CZ.group, 'rock', true);
for (const b of allWalls) if (b.lead) cliff.add(climb.walls[b.id], null, 'ring0');   // the lead wall's holds and ticks (L1c)
let labelN = 0;
const routeSet = createKarstRoutes({ faces: crags.faces, climb, group: CZ.group, camera, cliff, ringMat, arrowMat, seed: 97,
  onBuilt: f => f.routes.forEach(r => { r.pill = makeLabel(r, () => modes.enterClimb(r.id), 31 + labelN++, () => { if (inspect.enter(r.id)) recordLook(r.id); }, () => belay.start(r.id)); }) });
for (const f of routeSet.faces) routeSet.build(f);   // every face once, now (L1c): nothing is shown or hidden by distance
cliff.finish(); allWalls.forEach(b => coarseShadow(b.mesh));
// ---- G-I4: the near trees of each zone (islandTrees.js): clear of the trails, the gates and spawn, the climbing spots, the rock and the buildings
const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
for (const Z of zones.values()) {
  const id = Z.z.id, sp = Z.z.spawn.pos, segs = [];
  for (const t of D.trails) if (t.id !== 'crags-azure') for (let i = 1; i < t.points.length; i++) segs.push([t.points[i - 1], t.points[i]]);
  for (const g of Z.gates) segs.push([g.pos, sp]);
  const spots = [...Z.walls.map(b => [b.marker.x, b.marker.z]), ...(id === 'crags' ? routeSet.faces.flatMap(f => f.routes.map(r => [r.marker.x, r.marker.z])) : [])];
  const solid = Z.colliders.filter(c => c.r > 0.35);
  const keep = t => !(segs.some(([a, b]) => segDist(t.x, t.z, a, b) < TREES.trail) || spots.some(([x, z]) => Math.hypot(t.x - x, t.z - z) < TREES.spot + 2) || solid.some(c => Math.hypot(t.x - c.x, t.z - c.z) < c.r + 1.2) || (Z.z.water && Z.z.groundY <= 0 && t.y < 2));
  const nt = nearTrees(TR, Z.z.rect, keep, { budget: TREES.zone[id] ?? TREES.budget }); Z.group.add(nt.group); Z.colliders.push(...nt.colliders); Z.trees = nt; Z.treeBox = nt.box;
}
// ---- N5: Nok on the island (Canopy Crags): her spot at lead1 and at the foot of each route, the belay (climb/belay.js: pill "Belay Nok" / key B), and her walk from one to the next
const leadWall = allWalls.find(b => b.lead), nokWalls = [leadWall, ...crags.routes];
for (const f of crags.faces) for (const r of f.routes) r.belay = routeSpot(f, r, CZ.colliders);
npcs = createNpcs(camera, hero, { home: wallSpot(leadWall, CZ.colliders), colliders: CZ.colliders }); CZ.group.add(npcs.group);
belay = createBelay({ climb, npcs, hero, camera });
let nokAt = null, nokWas = null;
function callNok(onWall) {   // she walks to the route you stand at (or are on); a climb starting while she is far brings her close
  const N = C.climb.lead.near; let to = nokWalls.find(b => b.id === onWall);
  if (!to && modes.mode === 'walk') { let bd = N.nok; for (const b of nokWalls) { const d = Math.hypot(hero.s.x - b.marker.x, hero.s.z - b.marker.z) - (b.id === nokAt ? 1 : 0); if (d < bd) { bd = d; to = b; } } }
  if (to && to.id !== nokAt) { nokAt = to.id; npcs.belayAt(to.belay || null); }
  if (onWall && onWall !== nokWas && to) npcs.hurry(N.nokSnap);
  nokWas = onWall;
}
let near = null;
input.on('key', c => { if (c === 'KeyB' && near?.lead && modes.mode === 'walk' && !modes.uiOpen && here === CZ) belay.start(near.id); });   // N5
input.on('key', c => { if (c === 'KeyE' && here === CZ && !near && modes.mode === 'walk') npcs.key(c); });   // N5: talk to Nok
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
  npcs?.hide(); setNokHere(id === 'crags');   // N5
  if (here) here.group.visible = false;
  for (const b of spots) b.pill?.show(false);
  routeSet.hideSign(); ropeLb.show(false);
  here = Z; Z.group.visible = true; Z.ground.visible = true; climb.walls && allWalls.forEach(b => { const w = climb.walls[b.id]; if (w) w.group.visible = Z.walls.includes(b); });
  backdrop.cutFor(id, SEA, Z.treeBox);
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
  const [px, pz] = ropeLink.a.pos, d = Math.hypot(hero.s.x - px, hero.s.z - pz), on = here === CZ && modes.mode === 'walk' && !modes.uiOpen && d < 14 && Math.abs(hero.s.y - ropeY) < 6;
  if (on) { bubV.set(px, ropeY + 2.9, pz); ropeLb.set(ropeText()); ropeLb.show(true); ropeLb.place(bubV, camera); } else ropeLb.show(false);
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
// ---- N4: the journal on the island (Map, Routes, Climber): the pebble and J open and close it; the "Sent" card comes after a top-out. The map page draws from island.json; the hat is where the hero stands.
const journal = createJournal({ onMusic: C.sound ? () => toggleMusic() : null, isMusic: () => audioInfo().on, here: () => ({ id: here.z.id, pos: [hero.s.x, hero.s.z] }) });
const openBook = () => { if (trip.phase === 'idle') journal.toggle(); };
const buttons = createButtons({ onJournal: openBook, onMusic: C.sound ? () => toggleMusic() : null, music });
C.karstWalls.splice(0, C.karstWalls.length, ...routeSet.faces.flatMap(f => f.routes));   // the Crags' routes (name, grade, holds) are found by findProblem: the journal, the Sent card and the climb chip read them there
input.on('key', c => { if (c === 'KeyJ') openBook(); });
let sentId = null; addEventListener('climb:complete', e => { sentId = e.detail.id; }); modes.listeners.push(m => { if (m === 'walk' && sentId) { journal.showSent(sentId); sentId = null; } });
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
  if (modes.mode === 'walk') { hero.update(dt, modes.uiOpen ? NOMOVE : input.move(), cam.st.yaw); cam.update(dt, hero, t); } else if (modes.mode === 'inspect') inspect.update(dt); else if (modes.mode === 'rappel') rappel.update(dt); else if (belay.on) belay.update(dt, t); else climb.update(dt, t);   // N5: belay.update runs the climb itself
  gates(dt); ropeSign(); if (here === CZ) routeSet.update(hero.s, modes.mode === 'walk' && !modes.uiOpen, t);
  const nokHere = here === CZ; if (nokHere) { npcs.update(dt, t); if (!belay.on) callNok(modes.mode !== 'walk' ? modes.lastProblem : null); }   // N5
  rig.begin(); shoes.update(); if (belay.on) rig.draw(hero.pose, belay.outfit, belay.scale, belay.shoes); else if (modes.mode !== 'inspect') rig.draw(hero.pose, climb.outfit, 1, shoes.S); if (nokHere) npcs.draw(rig, shoes.S); rig.end();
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
// G-I4 debug: the view of Blender's Cam_Hero (Blender (-30, -610, 150), 30 mm on 36 mm, looking along (0.0815, 0.9933, -0.0815)) over the whole island, for
// the side-by-side with blender/island_world_hero.png. No zone is shown, nothing is cut out of the backdrop; the haze is thinned (the render has none at 600 m);
// the wide-lens bend is off (lens.k = 0: Blender's camera is a plain 30 mm, the bend would zoom the middle by 1 + k).
let heroCam = null;
function heroView(on = true) {
  if (on && !heroCam) { heroCam = { fog: scene.fog.density, k: lens.k }; here.group.visible = false; backdrop.setHide(null); scene.fog.density = L.hazeDensity * 0.3; lens.k = 0; }
  else if (!on && heroCam) { scene.fog.density = heroCam.fog; lens.k = heroCam.k; heroCam = null; here.group.visible = true; backdrop.cutFor(here.z.id, SEA, here.treeBox); size(); }
  return !!heroCam;
}
function draw(dt) {
  if (heroCam) {
    camera.position.set(-30, 150 + SEA, 610); camera.fov = 2 * Math.atan(Math.tan(Math.atan(18 / 30)) / camera.aspect) * 180 / Math.PI; camera.updateProjectionMatrix();
    camera.lookAt(-30 + 0.0815, 150 + SEA - 0.0815, 610 - 0.9933); sky.position.set(camera.position.x, 0, camera.position.z); sea.update(camera.position, T0);
  }
  cliff.cull(camera); renderer.info.reset(); post.render(scene, camera);
  stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
  fa += dt; fn++; if (fa > 0.5) { stats.fps = Math.round(fn / fa); fa = fn = 0; if (C.debug) dbg.textContent = `${stats.fps}fps ${stats.calls} calls ${(stats.tris / 1000).toFixed(1)}k tris · ${here.z.id}`; }
}
if (C.debug) {
  dbg.style.display = 'block';
  window.__game = { active: spots, crag: routeSet, leads: allWalls.filter(b => b.lead), journal, post, spots, crags, routeSet, rappel, azWall, unlocked, get rappelLog() { return rappelLog; }, shoes: shoes.S, climb: climb.debug, npcs, belay: belay.debug, inspect, rig, state: hero.s, stats, renderer, scene, camera, cam, hero, colliders, lens, THREE, input, modes, groundHeight, screenToRay, worldToScreen, distort, undistort,
    audioInfo, sun, amb, sunDir, trip, island: null, zones, backdrop, loadMs, heroView, islandFiles: BIN, dataMs, get firstLoadMs() { return firstLoadMs; }, goto: id => goTo(id), get here() { return here.z.id; }, teleport: (x, z, yaw) => hero.teleport(x, z, yaw), setMode: m => modes.setMode(m), nearMarker: () => near?.id ?? null, draw: () => draw(0),
    step: (k = 1, dt = 1 / 60) => { for (let i = 0; i < k; i++) { T0 += dt; logic(dt, T0); } } };
}
// ---- N7 (night run): wind, life and the look. render/toon.js (ramp, rim, height fog, rock and ground noise), world/wind.js, world/life.js: grass and trees sway and part round the hero, leaves blow along the
// trails, birds lift off, butterflies, fireflies, the shore's foam, drifting clouds, and the guiding gust (hold G: the wind turns to the nearest problem not climbed, with a streak of leaves)
FIELD.height = groundHeight; zones.forEach(Z => groundLook(Z.ground.children[0].material));   // the ground's slope and height tint its texture; its grain comes from the noise texture
const life = createLife({ scene, camera, hero, sky, sea, D, zones, islandHeight, SEA, here: () => here?.z.id, walking: () => modes.mode === 'walk' && !modes.uiOpen, keys: input.keys,
  goals: () => { const tk = getTicks(), seen = new Set(); return [...allWalls, ...crags.routes].filter(b => !tk[b.id] && !seen.has(b.id) && seen.add(b.id)).map(b => ({ id: b.id, x: b.marker.x, z: b.marker.z })); } });
const logic0 = logic; logic = (dt, t) => { logic0(dt, t); life.update(dt, t); };   // after the hero has moved
if (window.__game) window.__game.life = life;
const saved = load().island?.zone;
goTo(zones.has(saved) ? saved : D.start);
{ logic(0.001, 0); const was = []; scene.traverse(o => { if (o.isMesh) { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); draw(0); for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } }   // every shader on the GPU before the card goes
document.getElementById('load')?.remove();
const firstLoadMs = Math.round(performance.now());   // G-I4: from navigation start to the first frame ready, island files included
startLoop((dt, t) => { T0 = t; logic(dt, t); draw(dt); });
if (import.meta.env.DEV && C.debug) import(/* @vite-ignore */ '/src/world/islandDebug.js').then(m => m.initIslandDebug(window.__game));
