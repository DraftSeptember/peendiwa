// The game on the island (owner 2026-12-09 "เอาโลกเดิมออก"): index.html starts here. The old world (Camp Bay, the karst ring, the sectors,
// the Drip Cave) is no longer loaded; its files (main.js, world/karst.js, world/sector.js, world/gen/*, climb/leadRoutes.js ...) stay in the repo, unused.
// G-I3a: the six land zones of src/data/island.json as graybox scenes in island coords (metres, +X east, +Z south, sea at C.world.seaLevel),
// the island backdrop around them, walking from zone to zone through the trail links, and the climbing systems on the old problems
// (the three boulders in Mossy Woods, the lead wall in Canopy Crags). Not yet: pitches and the summit, boat, rappel, NPCs (Nok, belay), journal, weather.
import * as THREE from 'three';
import { C } from './config.js';
import { createPost } from './render/post.js';
import { toon, ramp, groundLook } from './render/toon.js';
import { loadDetail, detailStats } from './render/detailTex.js';
import { lens, screenToRay, worldToScreen, distort, undistort } from './render/lens.js';
import { createCam } from './render/cam.js';
import { makeBoulders, boulderColliders, coarseShadow } from './world/boulders.js';
import { drape, settle } from './world/footing.js';   // O1b
import { setGround, groundHeight } from './world/terrain.js';
import { colliders, setColliders, setBounds, setWalkable } from './world/colliders.js';
import { smoothstep, lerp } from './world/noise.js';   // N1
import { makeSky, makeSea } from './world/sky.js';
import { createRig, OUTFITS } from './char/rig.js';
import { createShoes } from './char/shoes.js';
import { createHero } from './char/hero.js';
import { startLoop } from './core/loop.js';
import { createGlide } from './render/glide.js';
import { input, initInput } from './core/input.js';
import { modes } from './core/modes.js';
import { load, save, recordLook, getLook } from './core/save.js';
import { applyLook } from './data/look.js';
import { updateJoystick } from './ui/joystick.js';
import { makeLabel } from './ui/bubble.js';
import { createButtons, pebble, icon } from './ui/buttons.js';   // N14: pebble, icon (the camera pebble)
import { panels } from './ui/panels.js';   // N14
import { applyTheme, dock } from './ui/theme.js';   // N8: the UI kit (tokens, the four corners, button states)
import { inkEl } from './ui/ink.js';   // N8: the place card's outline
import { startAudio, toggleAudio, setAudio, audioInfo } from './audio.js';
import { createClimb } from './climb/climber.js';
import { createInspect } from './climb/inspect.js';
import { createCliff } from './climb/cliff.js';
import D from './data/island.json';
import { islandModel, EDGE, parseUnlock, ISLAND_FILES } from './world/island.js';
import { islandBin } from './world/islandBin.js';   // S1
import { makeBackdrop, islandHeight, setIslandData, islandData, backdropHeight, onLedge } from './world/islandBackdrop.js';
import { zoneGround } from './world/islandGround.js'; import { cullScatter } from './world/islandScatter.js';   // P3: cullScatter   // A3: the zone ground (heightfield, painted texture, trails) and its scatter
import { planCliffs, rockSkin } from './world/islandCliffs.js';
import { cliffWall } from './world/rappelCliff.js';   // O6: the rappel on the real cliff above the Azure ledge
import { loadTrees, farPieces as farTrees, farTrunks, nearTrees, trunkOf, TREES, SHADOW_LAYER } from './world/islandTrees.js';   // P2: SHADOW_LAYER
import { loadProps, farPieces as farProps, zoneProps, propColliders, deckSlabs } from './world/islandProps.js';
import { listRocks, footprint, rockLedges } from './world/boulderRocks.js';   // N2
import { defs as boulderDefs } from './world/islandBoulders.js';
import { createKarstRoutes } from './climb/leadRoutes.js';
import { netAvailable } from './net/available.js';
import { createRappel } from './climb/rappel.js';
import { makeBubble, setSpeechGate } from './ui/bubble.js';
import { getTicks } from './core/save.js';
import { t as tr, onLang } from './data/lang.js';
import { S } from './data/strings.js';   // N17 (the scan's words are added from its lazy chunk)
import { padHook } from './climb/gearHook.js';   // N17
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';   // N17 (handed to the scan's lazy chunk); P3: the trail posts too
import { setNokHere } from './data/dialogue.js';
import { createNpcs, wallSpot, routeSpot, createFriend } from './world/npcs.js';   // N5 (createFriend: N15)
import { createBelay } from './climb/belay.js';   // N5
import { warp, WARP_ZONES } from './ui/warp.js';   // O5: fast travel from the map
import { createMyCamp } from './world/myCamp.js';   // N6 (its ground style is set when this module loads, before the zones are built)
import { initWalkways, walkTop, walkRuns, buildWalkways, nearWalkway, bedAt, setSlabs, walkBlocked } from './world/walkways.js';   // O4: the boardwalk to the Azure ledge, the ramps up to the Crags and the Monolith foot
import { createLife } from './world/life.js'; import { FIELD } from './world/islandField.js';   // N7
applyLook(OUTFITS.hero, getLook());   // CC1: the figure you made in the creator (skin, hair, body, face, clothes styles); its colours come from gear.dress() when the gear chunk loads

// G-I4: the island's own data (blender/export_island.py -> public/island/): ground height, far mesh, trees, props. Fetched before anything is built.
// N2: the problems on the Blender rocks (scripts/n2Gen.mjs -> public/island/boulders.json) are data beside the other island files, not JS
const BOULDERS = await fetch(`${import.meta.env.BASE_URL}island/boulders.json`).then(r => { if (!r.ok) throw new Error('island data boulders: ' + r.status); return r.json(); });
const BIN = Object.fromEntries(await Promise.all(ISLAND_FILES.map(async f => [f, await islandBin(f)])));
setIslandData({ height: BIN.height, backdrop: BIN.backdrop });
const TR = loadTrees(BIN.kits, BIN.trees), PR = loadProps(BIN.props), dataMs = Math.round(performance.now());
setNokHere(false);   // N5: Nok is in the Canopy Crags only (goTo turns it on there): elsewhere the belay line says "On belay", with no name
let npcs = null, belay = null, n9 = null;   // N5; G-I3b2 (deep water solo, the boat: made below, after the Azure cliffs) (made after the cliffs and the routes)
const M = islandModel(D), SEA = C.world.seaLevel, mono = M.monolith;
const LAND = D.zones.filter(z => z.id !== 'summit').map(z => M.zone(z.id)),   // the summit comes with the pitches (G-I3b)
      GATE_R = 3, CELL = 2, MARGIN = 12;   // MARGIN: the backdrop's cut (10 m) + 2 m of skirt under it
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const post = createPost(renderer);
const L = C.light, scene = new THREE.Scene(); scene.background = new THREE.Color(C.pal.skyHor);
scene.onBeforeRender = (r, s, cam) => cullScatter(cam);   // P3: the grass, flowers and pebbles in view only (world/islandScatter.js)
scene.fog = new THREE.FogExp2(L.haze, L.hazeDensity);   // A1 air haze: far cliffs and backdrop lighter and bluer, near things keep full colour

// ---- ground: the island's own height (the backdrop is made from it too, so the seams meet); Azure gets a flat ledge above the sea
const inRect = (z, x, q, m = 0) => x >= z.rect[0] - m && x <= z.rect[2] + m && q >= z.rect[1] - m && q <= z.rect[3] + m;   // B3: with its edges (the ground mesh has vertices on them)
const ledges = LAND.filter(z => z.water && z.groundY <= 0);
function rawGround(x, q) { let h = islandHeight(D, x, q); for (const z of ledges) if (inRect(z, x, q) && onLedge(D, z.id, x, q)) h = Math.max(h, z.groundY + 0.4); return h + SEA; }
// N1: the open island. The walk height is the island's own height inside the zones and blends to the backdrop's low-poly surface 5..10 m outside them (the same blend the zones'
// ground meshes use at their seam), so the player never floats over or sinks into what is drawn. Anywhere on the landmass can be walked: the sea (deeper than C.open.deep) and
// ground steeper than C.open.slope are what stop you, not boxes.
const rectGap = (r, x, q) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - q, 0, q - r[3]));
function land(x, q) { const h = rawGround(x, q); let d = 1e9; for (const z of LAND) d = Math.min(d, rectGap(z.rect, x, q)); if (d <= 5) return h; const t = smoothstep(5, 10, d), hb = backdropHeight(D, x, q); return hb === null ? h - 0.3 * t : lerp(h, hb + SEA - 0.05, t); }
initWalkways(land, D);
const DECK = deckSlabs(PR); setSlabs(DECK.slabs);   // B3: the cliff camp's decks are floors
function ground(x, q) { const h = land(x, q), w = walkTop(x, q); return w > h ? w : h; }   // O4: the walkways' decks are ground too (world/walkways.js)
setGround(ground);
const OPEN = C.open, TANS = Math.tan(OPEN.slope * Math.PI / 180);
const slopeAt = (x, q) => { const e = 0.8; return Math.hypot(ground(x + e, q) - ground(x - e, q), ground(x, q + e) - ground(x, q - e)) / (2 * e); };
setBounds((x, q) => [x, q]);   // no box round a zone any more
const zones = new Map();   // id -> { z, ground, group, walls, colliders, gates }
const world = new THREE.Group(); scene.add(world);
for (const z of LAND) { const gr = zoneGround(z, rawGround), group = new THREE.Group(); group.visible = false; group.add(gr); world.add(group); zones.set(z.id, { z, ground: gr, group, walls: [], colliders: [], gates: [] }); }

// ---- trail links: two yellow posts at each end, on the zone's edge. N1: they are plain signposts now (you just walk on); the entries stay in Z.gates (post: true) so the trees keep clear of them
const postMat = toon(C.pal.marigold), postGeo = new THREE.CylinderGeometry(0.16, 0.2, 2.2, 6).translate(0, 1.1, 0);
const posts = new Map(), addPost = (Z, x, q) => { if (!posts.has(Z)) posts.set(Z, []); const g = postGeo.clone().translate(x, ground(x, q), q); settle(g, ground); posts.get(Z).push(g); };   // P3: merged per zone below. O1b: its whole foot in the ground (world/footing.js)
for (const L of D.links.filter(l => l.kind === 'trail')) for (const [here, there] of [[L.a, L.b], [L.b, L.a]]) {
  const Z = zones.get(here.zone); if (!Z) continue;
  const [cx, cz] = Z.z.center, [px, pz] = here.pos, l = Math.hypot(cx - px, cz - pz), ix = (cx - px) / l, iz = (cz - pz) / l;
  for (const s of [-1.4, 1.4]) addPost(Z, px - iz * s, pz + ix * s);
  const T = zones.get(there.zone), [tx, tz] = there.pos, tl = Math.hypot(T.z.center[0] - tx, T.z.center[1] - tz), tix = (T.z.center[0] - tx) / tl, tiz = (T.z.center[1] - tz) / tl;
  Z.gates.push({ id: L.id, post: true, pos: here.pos, to: there.zone, arrive: [tx + tix * (GATE_R + 2), tz + tiz * (GATE_R + 2)], yaw: Math.atan2(tix, tiz) });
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
const { cragFace } = /[?&]pillars\b/.test(location.search) ? {} : await import('./world/cragRock.js');   // R1: a lazy chunk (the crag faces' code is not in the start JS); ?pillars: the old round pillars, for the before shots
const crags = planCliffs(D, 'crags', ground, cragFace), CZ = zones.get('crags');
CZ.group.add(crags.mesh); CZ.colliders.push(...crags.colliders); CZ.walls.push(...crags.routes);
// the rappel (O6): from the rim of the cliff above the Azure ledge (link end a) down the island's own face to the ledge (end b): no pillar, no warp
const ropeLink = D.links.find(l => l.id === 'crags-azure'), AZ = zones.get('azure');
const azWall = cliffWall(ropeLink, ground), ropeY = ground(...ropeLink.a.pos);
{ const [px, pz] = ropeLink.a.pos; for (const s of [-1.4, 1.4]) addPost(AZ, px, pz + s); }
// P3: a zone's posts are one mesh (was one mesh per post: Basecamp's six were 12 draw calls with their shadows)
for (const [Z, list] of posts) { const m = new THREE.Mesh(mergeGeometries(list), postMat); m.castShadow = true; m.name = 'posts-' + Z.z.id; Z.group.add(m); list.forEach(q => q.dispose()); }
AZ.gates.push({ id: ropeLink.id, rappel: true, pos: ropeLink.a.pos, to: 'azure', unlock: ropeLink.unlock, minY: ropeY - 3 });

// ---- G-I4: what Blender built in each zone: the props (one mesh per zone); the near trees go in after the climbing (below)
// N1: the colliders of the island are one list, built once: every prop, the footprint of every rock (a ring of small circles round it, not one disc over it), the feet of the big
// rocks (the Monolith's pillars, the cliff pillars, the sea stacks), every tree trunk (below). Nothing can be walked through; the zones only decide what is drawn.
const { backdrop: BKD } = islandData();
const ALL = [], ROCKS = listRocks(PR, BKD, SEA), oldAt = D.problems.map(p => p.pos);
for (const Z of zones.values()) {
  const r = Z.z.rect, probs = D.problems.filter(p => p.zone === Z.z.id);
  const pr = zoneProps(PR, r, p => /^MossBoulder/.test(p.name) && probs.some(q => Math.hypot(q.pos[0] - p.cx, q.pos[1] - p.cz) < p.r + 3));   // a climbing boulder stands there
  if (pr.mesh) Z.group.add(pr.mesh);
  Z.props = pr;
}
for (const p of PR) { if (/^MossBoulder/.test(p.name)) continue; ALL.push(...propColliders(p, ground)); }
ALL.push(...DECK.rails);
const ownRock = new Set();
for (const r of ROCKS) {
  if (oldAt.some(([x, z]) => Math.hypot(x - r.cx, z - r.cz) < r.r + 3)) continue;   // the old procedural boulder stands there instead (its own colliders)
  ALL.push(...footprint(r, ground)); if (r.src === 'foot') ownRock.add(+r.key.slice(4));
}
BKD.feet.forEach(([x, z, rad, top], i) => { if (!ownRock.has(i) && top > ground(x, z) + 1.5) ALL.push({ x, z, r: rad * 0.8, h: 99 }); });
// N2: the problems on Blender's rocks (scripts/n2Gen.mjs -> public/island/boulders.json): defined now (markers, so the trees keep clear), built when their zone is first shown
const XDEF = boulderDefs(BOULDERS);
for (const b of XDEF) { const yaw = b.yaw; b.front = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)); b.marker = new THREE.Vector3(b.markerAt[0], ground(...b.markerAt), b.markerAt[1]); (zones.get(b.zone).extra ||= []).push(b); }
// O2: Blender's rocks in (or within 6 m of) a zone get the rock surface: a skin over them in that zone (world/islandCliffs.js rockSkin); the rocks with a problem read pale and clean, the rest weathered
{ const routed = new Map(XDEF.map(b => [b.rock, b.zone])), skins = new Map(), inZ = (Z, r) => { const q = Z.z.rect; return r.cx > q[0] - 6 && r.cx < q[2] + 6 && r.cz > q[1] - 6 && r.cz < q[3] + 6; };
  for (const r of ROCKS) { if (oldAt.some(([x, z]) => Math.hypot(x - r.cx, z - r.cz) < r.r + 3)) continue; const Z = zones.get(routed.get(r.key)) ?? [...zones.values()].find(q => inZ(q, r)); if (Z) (skins.get(Z) ?? skins.set(Z, []).get(Z)).push(r); }
  for (const [Z, list] of skins) { const m = rockSkin(list, routed, SEA, ground); if (m) Z.group.add(m); } }

const sunDir = new THREE.Vector3(...L.dir).normalize();
const walkways = buildWalkways(); scene.add(walkways.mesh);   // O4
const sky = makeSky(sunDir); scene.add(sky); const sea = makeSea(); scene.add(sea);
const amb = new THREE.HemisphereLight(L.sky, L.bounce, L.hemiI); scene.add(amb);   // A1: cool blue-grey fill from the sky, warm bounce from the ground
const sun = new THREE.DirectionalLight(L.sun, L.sunI);   // warm golden sun, high left of the start views
sun.castShadow = true; sun.shadow.mapSize.set(C.shadow.size, C.shadow.size); const sc = sun.shadow.camera, H = C.shadow.half;
Object.assign(sc, { left: -H, right: H, top: H, bottom: -H, near: 1, far: 110 }); sun.shadow.bias = C.shadow.bias; sun.shadow.normalBias = C.shadow.normalBias; sun.shadow.radius = C.shadow.radius;
scene.add(sun, sun.target);
sc.layers.enable(SHADOW_LAYER);   // P2: the trees' shadow proxy is drawn by the sun's shadow camera only (islandTrees.js)

const rig = createRig(9); scene.add(rig.mesh);   // (M1: one more figure, your friend)
const hero = createHero();
let heroModel = { draw: () => false, hide() {} };   // HM1/HM2: the owner's rigged model is the player's ONLY figure (char/heroModel.js, a lazy chunk fetched now; the loading card waits for it, see firstFrame). rig.js draws NPCs, the friend and the plaza.
const heroLoad = import('./char/heroModel.js').then(m => { heroModel = m.createHeroModel(scene); return heroModel.loaded; }).catch(() => false);
const drawMe = (pose, out) => heroModel.draw(pose, out);   // (nothing is drawn while the model is not in; never the ellipsoid figure)
const cam = createCam(), camera = cam.camera;

const rappel = createRappel({ scene, hero, cam, modes });
// markers: ring + arrow + paper label, as in the old camp
const ringMat = new THREE.MeshBasicMaterial({ color: C.pal.marigold, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }), arrowMat = toon(C.pal.marigold);
function markUp(b) {   // N2: one function for the woods boulders, the lead wall and the problems on Blender's rocks (built when their zone is shown)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 28).rotateX(-Math.PI / 2), ringMat); ring.position.set(b.marker.x, b.marker.y + 0.04, b.marker.z); ring.renderOrder = 2; drape(ring.geometry, ground, 0.03, ring.position);   // O1b: flat on the slope
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI), arrowMat); arrow.castShadow = !b.lead && !b.onRock;
  b.mesh.parent.add(ring, arrow); b.ring = ring; b.arrow = arrow;
}
allWalls.forEach(markUp);
const spots = [];   // what you can climb in the zone you stand in (shared with shoes)
const shoes = createShoes(hero, spots);
const climb = createClimb({ boulders: allWalls, groundHeight, hero, cam, belayer: out => npcs.ropeEnd(out), onEnd: i => dws?.onEnd(i) ?? false, onTop: () => dws?.onTop() }); scene.add(climb.group);   // N5: the rope of a lead climb ends in Nok's hands
const inspect = createInspect({ climb, cam });
// M1: two players (net/friend.js, a lazy chunk, loaded from the journal's "Play with a friend"). With a friend in the room the belay pills and the signs belay them
let net = null, netLoad = null;
const loadFriend = () => (netLoad ||= import('./net/friend.js').then(m => (net = m.createFriend({ climb, npcs, hero, camera, belay, modes }))));
const belayLine = id => (net?.paired ? net.ask(id) : belay.start(id));
let n = 0; const pillUp = b => { b.pill = makeLabel(b, () => modes.enterClimb(b.id), 11 + n++, () => { if (inspect.enter(b.id) && b.lead) recordLook(b.id); }, b.lead ? () => belayLine(b.id) : null); }; allWalls.forEach(pillUp);   // N5: the second pill "Belay Nok" on lead walls
const cliff = createCliff(CZ.group, 'rock', true);
for (const b of allWalls) if (b.lead) cliff.add(climb.walls[b.id], null, 'ring0');   // the lead wall's holds and ticks (L1c)
let labelN = 0;
const routeSet = createKarstRoutes({ faces: crags.faces, climb, group: CZ.group, camera, cliff, ringMat, arrowMat, seed: 97, onBelay: id => belayLine(id),
  onBuilt: f => f.routes.forEach(r => { r.pill = makeLabel(r, () => modes.enterClimb(r.id), 31 + labelN++, () => { if (inspect.enter(r.id)) recordLook(r.id); }, () => belayLine(r.id)); }) });
for (const f of routeSet.faces) routeSet.build(f);   // every face once, now (L1c): nothing is shown or hidden by distance
cliff.finish(); allWalls.forEach(b => coarseShadow(b.mesh));
// ---- G-I3b2 / D1: the Azure Cliffs, deep water solo: sea cliffs out of deep water, the routes d1..d7, the rope ladders, the rowboat, Nok's laps and the cheer. A lazy chunk
// (world/azure.js, with climb/dws.js): fetched when the game is idle, before the first frame if you wake there (and with ?debug). Until it is in, this stands in for it.
let azure = null, azLoad = null;
const dws = { on: false, npcOn: false, mode: 'none', st: { mode: 'none', splashes: 0, cheer: 0 }, paddle: null, falling: false, update() {}, onEnd: () => false, onTop() {}, cheer() {}, draw(r) { boards?.draw(r); } };
// ---- G-I4: the near trees of each zone (islandTrees.js): clear of the trails, the gates and spawn, the climbing spots, the rock and the buildings
const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const nearSet = new Set(), dropSet = new Set();
for (const Z of zones.values()) {
  const id = Z.z.id, sp = Z.z.spawn.pos, segs = [];
  for (const t of D.trails) if (t.id !== 'crags-azure') for (let i = 1; i < t.points.length; i++) segs.push([t.points[i - 1], t.points[i]]);
  for (const g of Z.gates) segs.push([g.pos, sp]);
  const spots = [...Z.walls.map(b => [b.marker.x, b.marker.z]), ...(Z.extra ?? []).map(b => [b.marker.x, b.marker.z]), ...(id === 'crags' ? routeSet.faces.flatMap(f => f.routes.map(r => [r.marker.x, r.marker.z])) : [])];
  const rr = Z.z.rect, solid = [...Z.colliders, ...ALL.filter(c => c.x > rr[0] - 12 && c.x < rr[2] + 12 && c.z > rr[1] - 12 && c.z < rr[3] + 12)].filter(c => c.r > 0.35);
  const keep = t => !((D.treeClear ?? []).some(([x, z, r]) => Math.hypot(t.x - x, t.z - z) < r) || segs.some(([a, b]) => segDist(t.x, t.z, a, b) < TREES.trail) || spots.some(([x, z]) => Math.hypot(t.x - x, t.z - z) < TREES.spot + 2) || solid.some(c => Math.hypot(t.x - c.x, t.z - c.z) < c.r + 1.2) || (Z.z.water && Z.z.groundY <= 0 && t.y < 2));
  const nt = nearTrees(TR, Z.z.rect, keep, { budget: TREES.zone[id] ?? TREES.budget }); Z.group.add(nt.group); Z.colliders.push(...nt.colliders); Z.trees = nt; Z.treeBox = nt.box;
  nt.list.forEach(t => nearSet.add(t)); nt.dropped.forEach(t => dropSet.add(t));
}
// N1: the trees no zone draws near (the far shapes of the backdrop) have their trunks too; a tree a zone removed (trail, spot) is gone from the backdrop as well, so there is no ghost to bump into
const farList = TR.trees.filter(t => !dropSet.has(t) && !(nearWalkway(t.x, t.z, 1.2) && !nearSet.has(t)));   // O4: no far tree stands on a walkway's deck
for (const t of farList) if (!nearSet.has(t)) { const c = trunkOf(TR, t); if (c) ALL.push(c); }
// F2: the far trees you can walk up to (within TRUNK_RING m of a zone, outside every zone's near box) get a drawn trunk to go with their solid one (islandTrees.js farTrunks)
const TRUNK_RING = 20, ZB = [...zones.values()], gapTrees = farList.filter(t => !nearSet.has(t) && ZB.some(Z => { const r = Z.z.rect; return t.x > r[0] - TRUNK_RING && t.x < r[2] + TRUNK_RING && t.z > r[1] - TRUNK_RING && t.z < r[3] + TRUNK_RING; })
  && !ZB.some(Z => { const b = Z.treeBox; return t.x > b[0][0] && t.x < b[1][0] && t.z > b[0][2] && t.z < b[1][2]; }));
const backdrop = makeBackdrop(D, [farTrees(TR, farList), farTrunks(TR, gapTrees), farProps(PR)]); scene.add(backdrop);
{ const sb = scene.onBeforeRender; scene.onBeforeRender = (r, s, cam) => { sb(r, s, cam); backdrop.cull(cam); sky.cull(cam); }; }   // P3: only the backdrop tiles in view, without what the zones shown cut out (world/islandBackdrop.js), and only the clouds in view (world/sky.js)
for (const Z of zones.values()) ALL.push(...Z.colliders);
setColliders(ALL);
// B3: where the far rocks stand out of a slope they are solid too (world/boulderRocks.js rockLedges): made once the game has started. B5: it was queued here, at load, and the browser ran it
// in the idle gaps while the modules were still arriving: 0.55 s of the first load (the 0.14 s of the note was not true). Now start() queues it, after the first frame.
const lateLedges = () => { const big = colliders.filter(c => c.r > 1); colliders.push(...rockLedges(BKD, SEA, ground, (x, z) => big.some(c => Math.hypot(x - c.x, z - c.z) < c.r))); };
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
input.on('key', c => { if (c === 'KeyB' && near?.lead && modes.mode === 'walk' && !modes.uiOpen && live.has(CZ)) belayLine(near.id); });   // N5
input.on('key', c => { if (c === 'KeyE' && live.has(CZ) && !near && modes.mode === 'walk') npcs.key(c); });   // N5: talk to Nok
function nearestMarker() { let best = null, bd = C.world.markerRange; for (const b of spots) { const d = Math.hypot(hero.s.x - b.marker.x, hero.s.z - b.marker.z); if (d < bd) { bd = d; best = b; } } return best; }
input.on('key', c => { if (c === 'KeyE' && near && modes.mode === 'walk') modes.enterClimb(near.id); });
input.on('key', c => { if (c !== 'KeyL') return; if (modes.mode === 'inspect') inspect.exit(); else if (near && modes.mode === 'walk') { if (inspect.enter(near.id) && near.lead) recordLook(near.id); } });

// ---- N1 zones are streaming regions of one open island: a zone is built for real (ground, props, near trees, rocks and their problems) while the player is within C.open.show
// metres of its rectangle, and let go beyond C.open.hide; the backdrop is cut out for every zone that is shown. Nothing stops you at a zone's edge and nothing fades.
const NOMOVE = { x: 0, y: 0, mag: 0, run: false };
let here = null, T0 = 0;
const live = new Set(), pending = [];   // pending: problems on Blender's rocks waiting to be built (a few a frame)
cam.setSight(backdrop, () => [...live].map(Z => Z.trees?.group));   // B4: the far trees and rocks and the near crowns have no colliders: the walk camera looks before it steps aside
// P3: the holds of every wall start hidden unless its zone is shown. setLive acts only on a change, so the woods three and lead1 (their holds, bolts and
// top marks hang on climb.group, not on the zone) were drawn from every zone until you first went there: 8 calls and ~8k tris at Basecamp.
for (const Z of zones.values()) for (const b of Z.walls) { const w = climb.walls[b.id]; if (w) w.group.visible = false; }
const faceMonolith = (x, z) => Math.atan2(mono.center[0] - x, mono.center[1] - z);
function rockMesh(b) {   // the rock's own triangles in the face's frame (x = along the face, z = out of it, y from the foot): the wall raycasts this; it is not drawn (the rock itself is)
  const R = ROCKS.find(r => r.key === b.rock), n = R.pos.length / 3, pos = new Float32Array(n * 3), s = Math.sin(b.yaw), c = Math.cos(b.yaw), ix = new Uint32Array(n);
  for (let i = 0; i < n; i++) { const dx = R.pos[i * 3] - b.pos[0], dz = R.pos[i * 3 + 2] - b.pos[1]; pos[i * 3] = dx * c - dz * s; pos[i * 3 + 1] = R.pos[i * 3 + 1] - b.baseY; pos[i * 3 + 2] = dx * s + dz * c; ix[i] = i; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(R.col, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, toon('vc', { pal: 'rock' })); m.position.set(b.pos[0], b.baseY, b.pos[1]); m.rotation.y = b.yaw; m.visible = false; m.castShadow = m.receiveShadow = false; m.name = 'rock-' + b.id;
  return m;
}
function buildExtra(Z, list) {
  for (const b of list) { b.mesh = rockMesh(b); Z.group.add(b.mesh); }
  const made = climb.addWalls(list); Z.group.add(made.group);
  for (const b of list) { markUp(b); pillUp(b); Z.walls.push(b); allWalls.push(b); const w = climb.walls[b.id]; if (w) w.group.visible = false; b.ring.visible = b.arrow.visible = false; }
  if (live.has(Z)) { refresh(); nearRocks(hero.s.x, hero.s.z); }
}
function flushExtras(all = false) { let k = 0; while (pending.length && (all || k++ < 3)) { const { Z, list } = pending.shift(); buildExtra(Z, list); } }
function setLive(Z, on) {
  if (on === live.has(Z)) return;
  if (Z === CZ && !on) npcs?.hide();   // N5: Nok is drawn while the Crags are shown (the "Nok:" belay line follows the zone you are in: stream)
  if (on) { live.add(Z); if (Z.extra && !Z.queued) { Z.queued = true; for (let i = 0; i < Z.extra.length; i += 3) pending.push({ Z, list: Z.extra.slice(i, i + 3) }); } } else live.delete(Z);
  Z.group.visible = Z.ground.visible = on;
  for (const b of Z.walls) { const w = climb.walls[b.id]; if (w) w.group.visible = on && !b.onRock; if (b.onRock) { b.near = b.far = false; if (b.ring) b.ring.visible = b.arrow.visible = false; } }   // N2: a rock's holds are drawn only when you are close (see stream)
}
function nearRocks(x, q) {   // N2: the holds of a boulder show within C.open.wallShow (P2: 18 m, was 22), its ring and arrow within 28 m: the budget stays under 100 calls in the woods
  for (const Z of live) for (const b of Z.walls) {
    if (!b.onRock) continue; const w = climb.walls[b.id]; if (!w) continue; const d = Math.hypot(x - b.pos[0], q - b.pos[1]);
    const n = b.near ? d < OPEN.wallHide : d < OPEN.wallShow, f = b.far ? d < OPEN.markHide : d < OPEN.markShow;
    if (n !== !!b.near) { b.near = n; w.group.visible = n; }
    if (f !== !!b.far) { b.far = f; if (b.ring) b.ring.visible = b.arrow.visible = f; }
  }
}
function refresh() {   // what is shown changed: the backdrop's cut-outs, the climbing spots in reach
  backdrop.cutMany([...live].map(Z => ({ id: Z.z.id, trees: Z.treeBox })), SEA);
  for (const b of spots) b.pill?.show(false);
  spots.splice(0, spots.length, ...[...live].flatMap(Z => Z.walls)); shoes.reset(); near = null; routeSet.hideSign(); ropeLb.show(false);
}
function stream() {
  const x = hero.s.x, q = hero.s.z; let best = null, bd = 1e9, changed = false;
  for (const Z of zones.values()) {
    const d = rectGap(Z.z.rect, x, q); if (d < bd) { bd = d; best = Z; }
    if (!live.has(Z) ? d < OPEN.show : d > OPEN.hide) { setLive(Z, !live.has(Z)); changed = true; }
  }
  nearRocks(x, q);
  if (best !== here) { here = best; const s = load(); s.island = { zone: here.z.id }; save(s); if (modes.mode !== 'climb') setNokHere(here === CZ); }   // F1: Nok is named only in the Crags (not in a zone that just sees them)
  if (changed) refresh();
}
// debug and the rappel: stand somewhere (a zone's spawn unless given)
function goTo(id, arrive, first = false) {
  const Z = zones.get(id); if (!Z) return false;
  const t0 = performance.now();
  modes.lastProblem = null; npcs?.hide();   // N5: Nok is drawn while the Crags are shown (stream sets setNokHere)
  const [x, z] = arrive?.pos ?? Z.z.spawn.pos, yaw = arrive?.yaw ?? faceMonolith(x, z);
  hero.teleport(x, z, yaw); hero.s.speed = 0; cam.st.yaw = yaw; cam.st.pitch = 0;
  stream(); if (first) flushExtras(true);   // the rocks of the first zone are built behind the load card; later (debug, the rappel) a few a frame
  hero.update(0, NOMOVE, cam.st.yaw); cam.update(1, hero, T0);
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
  const [px, pz] = ropeLink.a.pos, d = Math.hypot(hero.s.x - px, hero.s.z - pz), on = live.has(AZ) && modes.mode === 'walk' && !modes.uiOpen && d < 14 && Math.abs(hero.s.y - ropeY) < 6;
  if (on) { bubV.set(px, ropeY + 2.9, pz); ropeLb.set(ropeText()); ropeLb.show(true); ropeLb.place(bubV, camera); } else ropeLb.show(false);
}
function startRappel(g) {
  rappel.start({ wall: azWall, top: azWall.topY, bottom: azWall.ledgeY + 0.95, onEnd: r => { rappelLog = r; shoes.reset(); } });
}
let rappelLog = null;
function gates(dt) {   // N1: the rappel link is the only gate left (the trail links are signposts, the boat is not built yet)
  walkways.update(hero.s.x, hero.s.z);   // O4: the walkways are drawn near them only
  const F = C.world.gateFade;
  if (trip.phase === 'idle') {
    const g = live.has(AZ) ? AZ.gates.find(q => q.rappel && Math.hypot(hero.s.x - q.pos[0], hero.s.z - q.pos[1]) < GATE_R && hero.s.y > q.minY) : null;
    if (!g) { trip.armed = true; return; }   // (also while the Crags are not shown: coming back to the link arms it again)
    if (modes.mode !== 'walk' || !trip.armed || modes.uiOpen || !unlocked(g.unlock)) return;
    Object.assign(trip, { to: g, t: 0, phase: 'out', armed: false }); modes.uiOpen = true; return;
  }
  trip.t += dt; const k = Math.min(1, trip.t / F);
  veil.style.opacity = trip.phase === 'out' ? k : 1 - k;
  if (k < 1) return;
  // the map's Go (O5) goes to the place; the rappel (O6) puts you on the rope at the rim you stand on (the veil over the step onto it, no warp)
  if (trip.phase === 'out') { if (trip.to.rappel) startRappel(trip.to); else goTo(trip.to.to, { pos: trip.to.arrive, yaw: trip.to.yaw ?? 0 }); trip.phase = 'in'; trip.t = 0; } else { trip.phase = 'idle'; if (modes.mode !== 'rappel') modes.uiOpen = false; }
}

// ui
const music = C.sound && load().music !== false; setAudio(music);
const touch = matchMedia('(pointer: coarse)').matches, pixels = () => Math.min(devicePixelRatio || 1, touch ? C.render.dprTouch : C.render.dpr);
// ---- N4: the journal on the island (Map, Routes, Climber): the pebble and J open and close it; the "Sent" card comes after a top-out. The map page draws from island.json; the hat is where the hero stands.
// The journal and the map are their own chunk (ui/journal.js, ui/map.js: JS at start <= 320 KB gzip): loaded on the first open (or a top-out), and fetched when the game is idle (at once with ?debug). This stands in for the journal until then.
let jReal = null, jLoad = null;
const loadJournal = () => (jLoad ||= import('./ui/lazy.js').then(m => { n9 = m.initN9(N9); return (jReal = m.createJournal({ onMusic: C.sound ? () => toggleMusic() : null, isMusic: () => audioInfo().on, here: () => ({ id: here.z.id, pos: [hero.s.x, hero.s.z] }), onFriend: netAvailable() ? () => void loadFriend().then(f => f.openPanel()) : null })); }));
const jDo = f => (jReal ? f(jReal) : void loadJournal().then(f));
const journal = { get open() { return !!jReal?.open; }, get sent() { return !!jReal?.sent; }, get el() { return jReal?.el; }, get sentEl() { return jReal?.sentEl; }, show: p => jDo(j => j.show(p)), hide: () => jReal?.hide(), toggle: p => jDo(j => j.toggle(p)), showSent: id => jDo(j => j.showSent(id)), hideSent: k => jReal?.hideSent(k), render: () => jReal?.render(), load: loadJournal };
(C.debug ? loadJournal : cb => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 2500)))(() => loadJournal());
// B2: cut() = a short scene that holds you (a rest's fade, a Look, a massage, a rope's next leg): no journal or camera over it, closing one would let you walk off mid-scene.
// act() = that, or sitting down (fire, bench, hammock) or a fist bump: no warp, or you arrived still sitting and could not move until a reload. Filled in below, once the chunks exist.
const held = { cut: () => false, act: () => false };
const openBook = (page = 'last') => { if (trip.phase === 'idle' && !held.cut()) journal.toggle(page); };   // N8: the journal pebble and J open the journal where you left it (the map the first time); the map pebble always opens the map
applyTheme();
const buttons = createButtons({ onJournal: () => openBook(), onMap: () => openBook(null), onMusic: C.sound ? () => toggleMusic() : null, music });
// N8: the place card, top left: where you are and how much of it you have climbed (a trail's progress goes under it: world/trails.js). Walking only; an open card hides it.
const placeCard = dock(Object.assign(document.createElement('div'), { id: 'placecard', className: 'inked hud' }), 'tl', 0); placeCard.setAttribute('role', 'status'); placeCard.innerHTML = '<b></b><small></small>';   // (O3: no G line: the guiding gust is gone)
const zoneOf = (() => { const m = {}; for (const p of D.problems) (m[p.zone] ||= new Set()).add(p.id); for (const r of D.routes) { const c = D.cliffs.find(q => q.id === r.cliff); if (c) (m[c.zone] ||= new Set()).add(r.id); } return m; })();
let pcKey = '', pcN = 0;
function updatePlaceCard() {
  const on = modes.mode === 'walk' && !dws.on && trip.phase === 'idle'; if ((placeCard.style.display !== 'none') !== on) placeCard.style.display = on ? '' : 'none';
  if (!on || !here || (pcN++ % 30 && pcKey)) return;
  for (const b of C.karstWalls) if (b.onRock && b.zone) (zoneOf[b.zone] ||= new Set()).add(b.id);
  const id = here.z.id, ids = zoneOf[id], tk = getTicks(), n = ids ? [...ids].filter(q => tk[q]).length : 0, name = D.zones.find(z => z.id === id)?.name[document.documentElement.lang === 'th' ? 'th' : 'en'] ?? id;
  const line = ids?.size ? tr('tally', n, ids.size) : '', key = name + '|' + line + '|' + (document.documentElement.dataset.kb || ''); if (key === pcKey) return; pcKey = key;
  placeCard.querySelector('b').textContent = name; placeCard.querySelector('small').textContent = line; inkEl(placeCard, { r: 12, seed: 133 });   // (the outline is the card's first child)
}
onLang(() => { pcKey = ''; });
C.karstWalls.splice(0, C.karstWalls.length, ...routeSet.faces.flatMap(f => f.routes), ...XDEF);   // (N2: and the problems on the Blender rocks, so findProblem finds woods-b3 for the journal, the Sent card and the chip)   // the Crags' routes (name, grade, holds) are found by findProblem: the journal, the Sent card and the climb chip read them there
// pause: a frame between the pieces while you play (B4's way, as the Monolith's walls); behind the loading card there is nothing to keep smooth
const nextFrame = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; setTimeout(r, 0); } }; requestAnimationFrame(go); setTimeout(go, 50); });
const loadAzure = (pause = nextFrame) => (azLoad ||= import('./world/azure.js').then(async m => {
  azure = await m.createAzure({ D, scene, group: AZ.group, camera, cam, hero, climb, isLive: () => live.has(AZ), pause, look: id => { if (!inspect.enter(id)) return false; recordLook(id); return true; } });
  AZ.colliders.push(...azure.colliders); colliders.push(...azure.colliders); C.karstWalls.push(...azure.routes);
  const real = azure.dws, draw = real.draw; Object.defineProperties(dws, Object.getOwnPropertyDescriptors(real)); dws.draw = (r, me) => { draw(r, me); boards?.draw(r); };
  return azure;
}));
// A lazy chunk imports from this one, so none is ever awaited at the top level (a built page would hang, each side waiting for the other). What the save needs before the
// first frame (the zone you wake in) goes into firstFrame, and the start at the end of this file waits for it behind the loading card.
const firstFrame = [heroLoad];   // HM2: the player's model is in before the first frame
if (C.debug || load().island?.zone === 'azure') firstFrame.push(loadAzure(() => Promise.resolve()));
else (window.requestIdleCallback ? cb => requestIdleCallback(cb, { timeout: 3000 }) : cb => setTimeout(cb, 1500))(() => loadAzure());
input.on('key', c => { if (c === 'KeyJ') openBook(); });
let sentId = null; addEventListener('climb:complete', e => { sentId = e.detail.id; }); modes.listeners.push(m => { if (m === 'walk' && sentId) { journal.showSent(sentId); sentId = null; } });
// ---- N9 gear, the inventory and the camp shop: ui/n9.js, in the same lazy chunk as the journal (see ui/lazy.js, loadJournal above): the Gear pebble and I, the shop at the camp, the numbers behind climb/gearHook.js.
const N9 = { D, zones, live, hero, camera, cam, input, OUTFITS, makeBubble, groundHeight, get buttons() { return buttons; }, can: () => modes.mode === 'walk' && !modes.uiOpen && !dws.on && trip.phase === 'idle' && !hero.s.busy };
// CC1: the character creator (ui/creator.js, its own lazy chunk): at the first start and from the gear panel's "Change look" button (n9.js gives it N9)
const openCreator = (opts = {}) => loadJournal().then(() => import('./ui/creator.js')).then(m => m.openCreator(N9, opts));
function toggleMusic() { const o = toggleAudio(); const s = load(); s.music = o; save(s); buttons.setMusic(o); return o; }
// ---- N6: My Camp, our own zone `home` south of Basecamp (world/myCamp.js): a tent to rest in, a fire to build, sit at and roast on, and things to decorate it with. Its fire, placer and buttons are a lazy chunk.
const myCamp = createMyCamp({ group: zones.get('home').group, hero, cam, camera, modes, input, veil, colliders, journal, renderer, live: () => live.has(zones.get('home')), debug: C.debug });
if (load().island?.zone === 'home') firstFrame.push(myCamp.ready());   // saved at My Camp: its fire and decorations are there before the first frame
climb.ui.bind(climb.debug, camera);
initInput(canvas);
// S1: sound starts from a click or a tap only. pointerup: a phone counts the finger lifting as the tap, not the touch. Not once: a refused start is tried again on the next one.
addEventListener('pointerup', () => { if (C.sound && audioInfo().ctx !== 'running' && load().music !== false) startAudio(); }, { capture: true });
function size() { const w = innerWidth, h = innerHeight; post.resize(w, h, pixels()); cam.setAspect(w / h); }
addEventListener('resize', size); size();

const stats = { calls: 0, tris: 0, fps: 0 }; const dbg = document.getElementById('dbg');
let fa = 0, fn = 0;
function logic(dt, t) {
  n9?.tick();   // N9
  net?.update(dt);   // M1: the other player: their messages, their body, both sides of the rope (before the belay and the climb)
  dws.update(dt, t);   // G-I3b2: the boat, the swim, Nok's laps; while it holds the hero (boat, sea) the walk update below does not run
  if (dws.on && modes.mode !== 'inspect') { if (modes.mode !== 'walk') climb.update(dt, t); } else if (modes.mode === 'walk') { hero.update(dt, modes.uiOpen ? NOMOVE : input.move(), cam.st.yaw); cam.update(dt, hero, t); } else if (modes.mode === 'inspect') inspect.update(dt); else if (modes.mode === 'rappel') rappel.update(dt); else if (belay.on) belay.update(dt, t); else climb.update(dt, t);   // N5: belay.update runs the climb itself
  myCamp.update(dt, t);   // N6
  stream(); if (modes.mode === 'walk') flushExtras(); gates(dt); ropeSign(); updatePlaceCard(); if (live.has(CZ)) routeSet.update(hero.s, modes.mode === 'walk' && !modes.uiOpen, t); if (live.has(AZ)) azure?.update(t);   // G-I3b2
  const nokHere = live.has(CZ); if (nokHere) { npcs.update(dt, t); if (!belay.on && !net?.mate) callNok(modes.mode !== 'walk' ? modes.lastProblem : null); }   // N5
  net?.post();   // M1: your body as it is after this frame, to the other player
  rig.begin(); shoes.update(); heroModel.hide(); if (belay.on || dws.npcOn) rig.draw(hero.pose, belay.outfit, belay.scale, belay.shoes); else if (modes.mode !== 'inspect') drawMe(hero.pose, climb.outfit); if (nokHere) npcs.draw(rig, drawMe); dws.draw(rig, drawMe); net?.draw(rig); rig.end();
  sky.position.set(camera.position.x, 0, camera.position.z); sea.update(camera.position, t);
  const c = new THREE.Vector3(Math.round(hero.s.x), hero.s.y, Math.round(hero.s.z)); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 55); sun.target.updateMatrixWorld();
  const lookAt = modes.mode === 'walk' ? null : modes.mode === 'inspect' ? inspect.S.id : modes.lastProblem;
  cliff.update(lookAt); azure?.cliff.update(lookAt);
  near = modes.mode === 'walk' && !modes.uiOpen ? nearestMarker() : null;
  for (const b of spots) {
    const isN = b === near;
    if (b.arrow) { b.arrow.position.set(b.marker.x, b.marker.y + 2.35 + Math.sin(t * 3 + b.pos[0]) * 0.12, b.marker.z); b.arrow.rotation.y = t * 1.5; b.ring.scale.setScalar(isN ? 1.15 + Math.sin(t * 6) * 0.05 : 1); b.arrow.visible = b.ring.visible = modes.mode === 'walk' && (!b.onRock || !!b.far); }   // (the Crags' routes get theirs from routeSet)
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
  if (on && !heroCam) { heroCam = { fog: scene.fog.density, k: lens.k }; for (const Z of live) Z.group.visible = false; backdrop.setHide(null); scene.fog.density = L.hazeDensity * 0.3; lens.k = 0; }
  else if (!on && heroCam) { scene.fog.density = heroCam.fog; lens.k = heroCam.k; heroCam = null; for (const Z of live) Z.group.visible = true; refresh(); size(); }
  return !!heroCam;
}
function draw(dt) {
  if (heroCam) {
    camera.position.set(-30, 150 + SEA, 610); camera.fov = 2 * Math.atan(Math.tan(Math.atan(18 / 30)) / camera.aspect) * 180 / Math.PI; camera.updateProjectionMatrix();
    camera.lookAt(-30 + 0.0815, 150 + SEA - 0.0815, 610 - 0.9933); sky.position.set(camera.position.x, 0, camera.position.z); sea.update(camera.position, T0);
  }
  cliff.cull(camera); azure?.cliff.cull(camera); azure?.lod(camera); renderer.info.reset(); post.render(scene, camera);
  stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
  fa += dt; fn++; if (fa > 0.5) { stats.fps = Math.round(fn / fa); fa = fn = 0; if (C.debug) dbg.textContent = `${stats.fps}fps ${stats.calls} calls ${(stats.tris / 1000).toFixed(1)}k tris · ${here.z.id}`; }
}
if (C.debug) {
  dbg.style.display = 'block';
  // P2: only the three.js classes the check scripts use. Handing out the whole `THREE` namespace kept all of three.js in the start bundle (+41 KB gzip). Add a class here if a check needs it.
  const DBG_THREE = { Vector2: THREE.Vector2, Vector3: THREE.Vector3, Raycaster: THREE.Raycaster, Box3: THREE.Box3, Matrix4: THREE.Matrix4, Quaternion: THREE.Quaternion, Color: THREE.Color, Mesh: THREE.Mesh, MeshBasicMaterial: THREE.MeshBasicMaterial, SphereGeometry: THREE.SphereGeometry };   // C7: the projection check draws a ball
  window.__game = { walkways: { runs: walkRuns, top: walkTop, bed: bedAt, mesh: walkways.mesh }, camp: myCamp, active: spots, crag: routeSet, leads: allWalls.filter(b => b.lead), journal, post, spots, crags, routeSet, rappel, azWall, unlocked, get rappelLog() { return rappelLog; }, shoes: shoes.S, climb: climb.debug, npcs, belay: belay.debug, get net() { return net?.debug; }, get netApi() { return net; }, loadFriend, dws, get az() { return azure?.az; }, get azSet() { return azure?.set; }, loadAzure, inspect, rig, state: hero.s, stats, renderer, scene, camera, cam, hero, colliders, lens, THREE: DBG_THREE, input, modes, groundHeight, screenToRay, worldToScreen, distort, undistort,
    audioInfo, detail: detailStats, sun, amb, sunDir, trip, island: null, zones, backdrop, loadMs, heroView, islandFiles: BIN, dataMs, get firstLoadMs() { return firstLoadMs; }, goto: id => goTo(id), get here() { return here.z.id; }, live, flushExtras, pending, XDEF, ROCKS, ground, rawGround, slopeAt, stream, teleport: (x, z, yaw) => hero.teleport(x, z, yaw), setMode: m => modes.setMode(m), nearMarker: () => near?.id ?? null, draw: () => draw(0),
    openCreator, outfit: OUTFITS.hero, get gear() { return n9?.gear; }, get n9() { return n9; }, step: (k = 1, dt = 1 / 60) => { for (let i = 0; i < k; i++) { T0 += dt; logic(dt, T0); } } };
}
// ---- N7 (night run): wind, life and the look. render/toon.js (ramp, rim, height fog, rock and ground noise), world/wind.js, world/life.js: grass and trees sway and part round the hero, leaves blow along the
// trails, birds lift off, butterflies, fireflies, the shore's foam, drifting clouds. (O3, owner 2026-12-11: the guiding gust, hold G, is gone; the wind only sways the grass and trees.)
FIELD.height = groundHeight; zones.forEach(Z => groundLook(Z.ground.children[0].material));   // the ground's slope and height tint its texture; its grain comes from the noise texture
const life = createLife({ scene, camera, hero, sky, sea, D, zones, islandHeight, SEA, here: () => here?.z.id });
const logic0 = logic; logic = (dt, t) => { logic0(dt, t); life.update(dt, t); };   // after the hero has moved
if (window.__game) window.__game.life = life;
// ---- N18: nature that reacts to you (world/nature.js, a lazy chunk loaded when the game is idle; it draws into N7's life mesh, no draw call of its own): bushes bend round the hero and
// the grass keeps a wake, rings and drops in the water, birds go when you run near, butterflies drift off, crabs scuttle, leaves fall, gust fronts, evening fireflies; low power: ?low=1
let nature = null, natLoad = null; const loadNature = () => (natLoad ||= import('./world/nature.js').then(m => (nature = m.createNature({ life, hero, zones, dws, camera, modes, here: () => here?.z.id, SEA }))));
(window.requestIdleCallback ? requestIdleCallback(() => loadNature(), { timeout: 5000 }) : setTimeout(loadNature, 3000));   // (debug too: the checks call loadNature themselves, and the first load stays as it was)
if (window.__game) Object.defineProperties(window.__game, { nature: { get: () => nature }, loadNature: { value: loadNature } });
// ---- F2 (P4 L7): the first frame of a zone painted its ground texture and filled its grass then (world/islandGround.js): woods ~0.9 s, crags ~0.7, Basecamp ~0.45 at the zone change.
// When the browser is idle the zones not shown yet do it ahead, a slice of at most 10 ms at a time (Z.ground.prep), nearest first; a zone shown before it is done finishes on its first draw.
const prepQ = () => [...zones.values()].filter(Z => !live.has(Z) && !Z.ground.ready?.()).sort((a, b) => rectGap(a.z.rect, hero.s.x, hero.s.z) - rectGap(b.z.rect, hero.s.x, hero.s.z));
const idleSlice = cb => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(() => cb({ timeRemaining: () => 8 }), 200));
function prepIdle(dl) {
  const Z = prepQ()[0]; if (!Z?.ground.prep) return;
  Z.ground.prep(Math.max(2, Math.min(10, (dl?.timeRemaining?.() ?? 8) - 1))); idleSlice(prepIdle);
}
setTimeout(() => idleSlice(prepIdle), 2500);
if (!(C.debug && /[?&]notex\b/.test(location.search))) setTimeout(() => loadDetail(), C.debug ? 1500 : 2500);   // (?debug&notex: not at all, for the before shots)   // A4: the free surface textures (render/detailTex.js, public/island/tex_*.webp), after the first load has settled   // (after the first load has settled)
if (window.__game) Object.defineProperty(window.__game, 'prepped', { get: () => [...zones.values()].filter(Z => Z.ground.ready?.()).map(Z => Z.z.id) });
// ---- G-I3b3: the Monolith (world/islandPitch.js, a lazy chunk loaded when the wall base is first shown): three pitches on granite slabs in front of the backdrop's tiers, their tops the
// belay ledges and the summit (the walk's ground and the walk rule ask the wall first), bringing Nok up (climb/belay.js bringUp), the summit's view and stamp, the rappels down with a photo
// on the rope (climb/rappel.js), the group at the foot (Nok and Pim: join them, or watch them climb), two warm-up boulders. The rope of a pitch ends in the group's Nok; a pitch's anchor is no Sent card.
const WB = zones.get('wallbase'); let pitch = null, pitchLoad = null;
setGround((x, q) => pitch?.terrace(x, q) ?? ground(x, q));
const walkOk = (x, q, px, pq) => { if (ground(x, q) < SEA - OPEN.deep && ground(x, q) < ground(px, pq)) return false; if (walkBlocked(x, q, ground(px, pq))) return false;   // B3: the sides of the plank floors
  const s = slopeAt(x, q); return s <= TANS || s <= slopeAt(px, pq) + 0.01; };
setWalkable((x, q, px, pq) => pitch?.walk(x, q, px, pq) ?? walkOk(x, q, px, pq));
{ const ro = npcs.ropeEnd; npcs.ropeEnd = out => pitch?.ropeEnd(out) ?? ro(out); const ss = journal.showSent; journal.showSent = id => (pitch?.isPitch(id) ? undefined : ss(id)); const cu = cliff.cull; cliff.cull = c => { cu(c); pitch?.cull(c); }; }
async function addPitchBoulders(defs, pause) {   // the wall foot's two granite problems, as the zones' own (markers, pills, holds, colliders, the journal's findProblem)
  const list = makeBoulders(groundHeight, defs); await pause(); const made = await climb.addWallsEased(list, pause);   // B4: over several frames
  list.forEach(b => WB.group.add(b.mesh)); WB.group.add(made.group);
  for (const b of list) { markUp(b); pillUp(b); WB.walls.push(b); allWalls.push(b); coarseShadow(b.mesh); const w = climb.walls[b.id]; if (w) w.group.visible = live.has(WB); }
  colliders.push(...boulderColliders(list)); C.karstWalls.push(...list); if (live.has(WB)) refresh();
  return list;
}
const shot = document.createElement('canvas');
function snapPhoto() {   // what the camera sees now, 480 px wide (a PNG for the journal's photo list)
  draw(0); const w = 480, h = Math.round(w * canvas.height / canvas.width); shot.width = w; shot.height = h; shot.getContext('2d').drawImage(canvas, 0, 0, w, h);
  try { return shot.toDataURL('image/png'); } catch { return null; }
}
const loadPitch = () => (pitchLoad ||= import('./world/islandPitch.js').then(async m => {
  const made = m.createPitch({ D, scene, camera, cam, hero, climb, belay, rappel, modes, input, rig, ringMat, arrowMat, veil, groundHeight, snap: snapPhoto, addBoulders: addPitchBoulders, drawMe });
  await made.ready; pitch = made;   // B3: only a finished wall is in the game
  // the backdrop's Monolith feet (the big circles of N1) stand where the slabs are now: the slabs and their ledges are walked by pitch.walk, so those circles go
  const W = D.pitchWall, z0 = D.pitchRoutes.at(-1).back - 1, z1 = D.pitchRoutes[0].front, gone = colliders.filter(c => c.h >= 99 && c.x > W.x0 - 4 && c.x < W.x1 + 4 && c.z > z0 && c.z < z1);
  for (const c of gone) colliders.splice(colliders.indexOf(c), 1);
  return pitch;
}));
const logic1 = logic; logic = (dt, t) => { if (!pitchLoad && live.has(WB)) loadPitch(); logic1(dt, t); pitch?.update(dt, t); };
if (window.__game) Object.defineProperties(window.__game, { pitch: { get: () => pitch }, loadPitch: { value: loadPitch } });
// ---- N10: hiking (world/trails.js with poi.js and wildCamp.js: a lazy chunk, loaded when the game is idle, or before the first frame when you wake up at a wild camp). Three named
// trails with cairns and a stamp each, ten places to see (Look: a wide camera moment and a journal entry), three wild camps (pitch a tent, rest, wake up there after a reload).
// The journal's map and its Trails page (ui/map.js, ui/journal.js) draw them from island.json and save.js. No fast travel: you walk. Ambient life on the trails is N7's.
let hike = null, hikeLoad = null;
const loadHike = () => (hikeLoad ||= import('./world/trails.js').then(m => (hike = m.createHike({ D, scene, camera, cam, hero, modes, input, veil, colliders, groundHeight, SEA, journal, myCamp, occl: () => [...[...live].map(Z => Z.group), backdrop] }))));
const wakeAt = load().hike?.respawn;
if (wakeAt && D.wildCamps.some(c => c.id === wakeAt)) firstFrame.push(loadHike()); else (C.debug ? f => f() : cb => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 2500)))(() => loadHike());
const logic2 = logic; logic = (dt, t) => { logic2(dt, t); hike?.update(dt, t); };   // last: a Look moves the camera after everything else has
if (window.__game) Object.defineProperties(window.__game, { hike: { get: () => hike }, loadHike: { value: loadHike } });
// ---- N16: the training corner and the massage hut at Basecamp (world/training.js with massage.js and ui/trainHud.js: a lazy chunk, loaded when Basecamp is first shown). A hangboard
// and a campus board (their games make you a little stronger once a day: climb/trainHook.js, read by climb/progress.js and climb/dyno.js), the system wall's three circuits (timed;
// the boulder generator, placed here as the zone's own problems), the massage hut (coins; the day's pump goes, -10% pump on the next climb) and the stretching mat (free, -5%).
const BC = zones.get('camp'); let train = null, trainLoad = null;
function addCampBoulders(defs) {   // as addPitchBoulders, for Basecamp
  const list = makeBoulders(groundHeight, defs); for (const b of list) if (b.geo) { b.mesh.geometry.dispose(); b.mesh.geometry = b.geo; b.mesh.material = b.mat; }   // the system wall: plywood boards, not rock
  list.forEach(b => BC.group.add(b.mesh)); BC.group.add(climb.addWalls(list).group);
  for (const b of list) { markUp(b); pillUp(b); BC.walls.push(b); allWalls.push(b); if (!b.geo) coarseShadow(b.mesh); const w = climb.walls[b.id]; if (w) w.group.visible = live.has(BC); }
  colliders.push(...boulderColliders(list)); C.karstWalls.push(...list); if (live.has(BC)) refresh();
  return list;
}
const loadTrain = () => (trainLoad ||= import('./world/training.js').then(m => (train = m.createTraining({ D, group: BC.group, camera, cam, hero, input, colliders, groundHeight, addBoulders: addCampBoulders, isLive: () => live.has(BC), climbWalls: climb.walls }))));
const logicN16 = logic; logic = (dt, t) => { if (!trainLoad && live.has(BC)) loadTrain(); logicN16(dt, t); train?.update(dt, t); };
if (window.__game) Object.defineProperties(window.__game, { train: { get: () => train }, loadTrain: { value: loadTrain } });
// ---- N15 + N13: the camp boards and the week's event (world/board.js with ui/boardPanel.js and data/events.js: a lazy chunk, loaded when the game is idle). A board at Basecamp, My Camp and
// each wild camp: pill "Read board" (E) opens today's plans (Join the Monolith group from there), the open groups, the event's progress and reward, your pinned plan (Fah comes along) and tips.
let boards = null, boardLoad = null;
const boardKind = id => { if (pitch?.isPitch(id)) return 'pitch'; const r = D.routes.find(q => q.id === id); if (r) return r.kind === 'dws' ? 'dws' : 'lead'; const b = allWalls.find(q => q.id === id); return b ? (b.lead ? 'lead' : 'boulder') : null; };
const boardWalls = () => [...new Set([...allWalls, ...(azure?.routes ?? []), ...[...zones.values()].flatMap(Z => Z.walls)])];
async function boardJoin() {   // Join from a board: you walk over with the group (a fade), then the multi-pitch starts at the wall foot as the pill there would start it
  const p = await loadPitch(); veil.style.transition = 'opacity .25s'; veil.style.opacity = '1'; await new Promise(r => setTimeout(r, 280));
  goTo('wallbase'); if (p.debug.gs.step !== 'base') p.debug.groupBase(); const ok = p.debug.join(); veil.style.opacity = '0'; return ok;
}
const loadBoards = () => (boardLoad ||= import('./world/board.js').then(m => (boards = m.createBoards({ D, zones, live, hero, camera, input, modes, colliders, groundHeight, walls: boardWalls, kindOf: boardKind, watched: () => dws.st.watched, join: boardJoin, createFriend,
  can: () => !dws.on && trip.phase === 'idle' }))));
(C.debug ? f => f() : cb => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 5000 }) : setTimeout(cb, 3000)))(() => loadBoards());
const logic15 = logic; logic = (dt, t) => { logic15(dt, t); boards?.update(dt, t); };
// (Fah is drawn with the others, between the rig's begin and end: dws.draw, see loadAzure)
if (window.__game) Object.defineProperties(window.__game, { boards: { get: () => boards }, loadBoards: { value: loadBoards }, boardKind: { value: boardKind } });
// ---- O5: fast travel from the map (ui/warp.js, ui/map.js). A place counts as reached once you have stood in it (within 8 m of its box; passing by in the kayak
// does not count). A "Go" on the map fades you to its spawn (the trip of the rappel link: the same veil). The kayak is climb/dws.js -> world/paddle.js.
{
  const saved = load().warp?.seen, seen = new Set((Array.isArray(saved) ? saved : []).filter(id => WARP_ZONES.includes(id))), log = [];
  warp.seen = id => seen.has(id); warp.here = () => here?.z.id;
  warp.can = () => modes.mode === 'walk' && !dws.on && trip.phase === 'idle' && !hero.s.busy && !held.act();
  warp.go = id => {
    const Z = zones.get(id); if (!Z || !seen.has(id) || !warp.can()) return false;
    journal.hide(); if (pitch?.debug?.st.joined) pitch.debug.unjoin(); const [x, z] = Z.z.spawn.pos;   // B2: a warp off a multi-pitch leaves the group, as walking away does (or it could not be joined again)
    Object.assign(trip, { to: { to: id, arrive: [x, z], yaw: faceMonolith(x, z) }, t: 0, phase: 'out', armed: false }); modes.uiOpen = true; log.push(id); return true;
  };
  const logicO5 = logic; logic = (dt, t) => {
    logicO5(dt, t); const id = here?.z.id;
    if (id && !seen.has(id) && WARP_ZONES.includes(id) && !dws.on && rectGap(here.z.rect, hero.s.x, hero.s.z) < 8) { seen.add(id); const s = load(); s.warp = { seen: [...seen] }; save(s); }
  };
  if (window.__game) Object.defineProperties(window.__game, { warp: { value: Object.assign(warp, { log, seenSet: seen }) }, paddle: { get: () => dws.paddle } });
}
// ---- N12: fist bump, cheer and the plaza (world/social.js + world/plaza.js, one lazy chunk). A small village plaza on the green between Basecamp's west tents (island.json plaza):
// benches round an old tree, a plaza boulder, four climbers who sit, chat, walk out to the routes and back, and lap the boulder. F / "Fist bump" by someone (the plaza's four, Nok at the
// Crags): the fists meet, a spark, a line back, and the first bump makes a friend (journal, Climber page). H / "Cheer" when someone climbs within 25 m (Nok on belay, the Monolith group,
// Nok's deep water laps, the plaza boulder): arms up, a sparkle, and they hold on longer on that try.
let social = null, socialLoad = null;
const loadSocial = () => (socialLoad ||= import('./world/social.js').then(m => (social = m.createSocial({ D, scene, camera, hero, rig, modes, input, groundHeight, colliders, npcs, belay, climb, dws, pitch: () => pitch, crags: () => live.has(CZ), hike: () => hike }))));
if (C.debug) loadSocial(); else (window.requestIdleCallback ? cb => requestIdleCallback(cb, { timeout: 5000 }) : cb => setTimeout(cb, 3000))(() => loadSocial());
{ const hu = hero.update; hero.update = (dt, mv, yaw) => { hu(dt, social?.busy ? NOMOVE : mv, yaw); social?.heroPose(dt); }; }   // a bump holds you still; the bump and cheer poses lie over the walk
{ const nu = npcs.update; npcs.update = (dt, t) => { nu(dt, t); social?.afterNpcs(dt, t); }; }   // Nok's half of a bump
held.cut = () => myCamp.restT >= 0 || !!hike?.camps?.S?.rest || !!hike?.poi?.S?.look || !!train?.rub?.S || /^(out|in)$/.test(pitch?.debug?.st.down?.phase);
held.act = () => held.cut() || myCamp.own.size > 0 || !!social?.busy;
const logic3 = logic; logic = (dt, t) => { logic3(dt, t); social?.update(dt, t); };   // the plaza's people are drawn after the rest (rig.end again, as the Monolith group)
if (window.__game) Object.defineProperties(window.__game, { social: { get: () => social }, loadSocial: { value: loadSocial } });
// O3: speech bubbles (ui/bubble.js) only for a speaker in your zone (its rect, 3 m of slack for a cliff's foot), on screen, within 25 m; a new zone clears them
setSpeechGate({ here: () => here?.z.id, inZone: (x, z) => !here || rectGap(here.z.rect, x, z) <= 3, from: () => hero.s });
// ---- N14: photo mode (src/photo/*, a lazy chunk loaded on the first P or tap of the camera pebble, top right): Auto (a phone: turn, zoom, tap, three filters, selfie and poses) or Pro
// (a free orbit, focal length, exposure, depth of field, grid, hide HUD), in walk, climb, belay, the boat and the rappel. The game pauses while it is open (its logic gives way to the
// photo's frame: life and the sea keep moving); the shots go to the journal's Photos page (photo/store.js, IndexedDB). On a Monolith rappel P keeps the rope photo it had (G-I3b3).
let photo = null, photoLoad = null;
const photoEnv = { scene, camera, cam, hero, post, canvas, modes, input, life, sea, sky, here: () => here?.z.id ?? '', boat: () => dws.on, mode: () => (dws.on ? 'boat' : belay.on ? 'belay' : modes.mode),
  draw: () => draw(0),
  drawFigures: pose => { rig.begin(); shoes.update(); heroModel.hide(); drawMe(pose, climb.outfit); if (live.has(CZ)) npcs.draw(rig, drawMe); dws.draw(rig, drawMe); rig.end(); },   // a selfie pose (walking only)
  can: () => !journal.open && !journal.sent && !panels.open && trip.phase === 'idle' && !heroCam && !myCamp.placer?.on && !held.cut() };
const loadPhoto = () => (photoLoad ||= import('./photo/index.js').then(m => (photo = m.createPhoto(photoEnv))));
const openPhoto = mode => (photoEnv.can() ? loadPhoto().then(p => p.open(mode)) : Promise.resolve(false));
const ropePhoto = () => modes.mode === 'rappel' && [...document.querySelectorAll('.photopeb')].some(b => b.style.display === 'block');
const camPeb = dock(pebble(document.getElementById('ui'), 'wpeb campeb', 37, () => tr('photoBtn'), () => openPhoto(), 'P'), 'tr', 5);
camPeb.insertAdjacentHTML('beforeend', icon('<path d="M3.5 8.5h4l1.6-2.5h5.8l1.6 2.5h4v10h-17z"/><circle cx="12" cy="13.2" r="3.4"/>'));
addEventListener('keydown', e => { if (e.code !== 'KeyP' || e.repeat || photo?.on || ropePhoto() || e.target?.closest?.('input,textarea')) return; if (!photoEnv.can()) return; e.stopImmediatePropagation(); openPhoto(); }, true);
// a phone while climbing: the route chip and the hint fill the top row, so the camera pebble steps down below them (looked at 4 times a second)
let camDy = 0, camT = 0;
const camClear = () => { let dy = 0; if (innerWidth < 700 && camPeb.style.display !== 'none') { const p = camPeb.getBoundingClientRect(), top = p.top - camDy, bot = p.bottom - camDy;
  for (const id of ['climbchip', 'climbhint', 'fallchip']) { const e = document.getElementById(id); if (!e || !e.offsetParent || getComputedStyle(e).visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (r.width && r.left < p.right && r.right > p.left && r.top < bot + dy && r.bottom > top + dy) dy = r.bottom + 8 - top; } }
  if (camDy > dy && innerWidth < 700 && (modes.mode === 'climb' || modes.mode === 'fall') && document.getElementById('climbchip')?.offsetParent) dy = camDy;   // F1: stay down for the whole climb (it went back up every other look, over the chip)
  if (dy !== camDy) { camDy = dy; camPeb.style.translate = dy ? `0 ${dy}px` : ''; } };
const logic4 = logic; logic = (dt, t) => { if (photo?.on) { photo.frame(dt, t); return; } logic4(dt, t); const d = modes.mode === 'inspect' || !photoEnv.can() ? 'none' : ''; if (camPeb.style.display !== d) camPeb.style.display = d; if ((camT += dt) > 0.25 || !camT || (innerWidth < 700 && modes.mode === 'climb')) { camT = 0; camClear(); } };   // (belay.js hides the pebbles when a belay starts: this one stays)
if (window.__game) Object.defineProperties(window.__game, { photo: { get: () => photo }, loadPhoto: { value: loadPhoto }, openPhoto: { value: openPhoto }, camPeb: { value: camPeb } });
// ---- N17: the surface scan (hold Q or tap the grid pebble: tiles over the ground and rock within 12 m say flat / steep / too steep or water / hold) and crash pads put down anywhere at a
// boulder (they soften a fall there and are saved per boulder). world/scan.js with ui/scanHud.js: a lazy chunk, loaded when the game is idle (with ?debug the checks call loadScan()).
let scanRun = null, scanLoad = null;
const SCAN_THREE = { Vector3: THREE.Vector3, Color: THREE.Color, BufferGeometry: THREE.BufferGeometry, BufferAttribute: THREE.BufferAttribute, Float32BufferAttribute: THREE.Float32BufferAttribute, ShaderMaterial: THREE.ShaderMaterial, Mesh: THREE.Mesh, MeshBasicMaterial: THREE.MeshBasicMaterial, BoxGeometry: THREE.BoxGeometry, DoubleSide: THREE.DoubleSide };
const scanRocks = ROCKS.filter(r => !oldAt.some(([x, z]) => Math.hypot(x - r.cx, z - r.cz) < r.r + 3));   // (the Blender rocks an old procedural boulder replaced are not drawn)
const loadScan = () => (scanLoad ||= import('./world/scanLazy.js').then(m => (scanRun = m.initScan({ kit: { THREE: SCAN_THREE, mergeGeometries, toon, screenToRay, load, save, C, padHook, inkEl, dock, pebble, icon, t: tr, onLang, S }, scene, hero, camera, modes, input, colliders, groundHeight, rocks: scanRocks, boulders: () => allWalls, climbWalls: climb.walls,
  gear: () => n9?.gear, placerOn: () => !!myCamp.placer?.on, blocked: () => journal.open || journal.sent || !!panels.open || !!photo?.on,
  can: () => modes.mode === 'walk' && !modes.uiOpen && !dws.on && trip.phase === 'idle' && !hero.s.busy && !journal.open && !journal.sent && !panels.open && !photo?.on && !hike?.poi?.S?.look && !social?.busy && !heroCam }))));
if (!C.debug) (window.requestIdleCallback ? cb => requestIdleCallback(cb, { timeout: 5000 }) : cb => setTimeout(cb, 3000))(() => loadScan());
const logicN17 = logic; logic = (dt, t) => { logicN17(dt, t); if (!photo?.on) scanRun?.frame(dt); };
// ---- F4: a change of camera eases instead of cutting (render/glide.js). Outermost: it lays the picture over whichever camera the game has just run.
const camWho = () => (cam.st.show ? 'creator' : photo?.on ? 'photo ' + photo.S.mode : hike?.poi?.S?.look ? 'look' : pitch?.debug?.st.view ? 'view' : rappel.active ? 'rappel' : dws.paddle?.on ? 'kayak' : dws.on ? 'rowboat' : belay.on ? 'belay' : modes.mode);
const glide = createGlide(camera, camWho, new Set(['walk', 'creator', 'look', 'view', 'rappel', 'kayak', 'rowboat', 'inspect', 'photo auto', 'photo pro']));   // (a climb, its fall and a belay swing from where the camera is by themselves)
const logicF4 = logic; logic = (dt, t) => { glide.before(); logicF4(dt, t); glide.after(dt); };
if (window.__game) Object.defineProperties(window.__game, { scan: { get: () => scanRun?.scan }, scanHud: { get: () => scanRun?.hud }, loadScan: { value: loadScan } });
let firstLoadMs = 0;
const game = window.__game;   // the checks' hook shows only when the game is ready, Azure's lines included
function start() {
  performance.mark('boot:start');
  const saved = load().island?.zone, wake = hike?.camps.spawnOf(wakeAt);   // N10: rested at a wild camp -> you wake up there
  goTo(wake ? wake.zone : zones.has(saved) ? saved : D.start, wake ? { pos: wake.pos, yaw: wake.yaw } : undefined, true);
  performance.mark('boot:goto');
  { logic(0.001, 0); performance.mark('boot:logic'); const was = []; scene.traverse(o => { if (o.isMesh) { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } }); draw(0); performance.mark('boot:draw'); for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } }   // every shader on the GPU before the card goes
  document.getElementById('load')?.remove();
  firstLoadMs = Math.round(performance.now());   // G-I4: from navigation start to the first frame ready, island files included
  startLoop((dt, t) => { T0 = t; logic(dt, t); draw(dt); });
  (window.requestIdleCallback ? requestIdleCallback : f => setTimeout(f, 300))(lateLedges, { timeout: 2000 });   // B5
  if (game) window.__game = game;
  // CC1: nobody has made a figure yet: the creator opens as the game starts (with ?debug only when the page also has &creator, so the check suites start as they always did)
  if (C.creator) void openCreator({ first: true, auto: true });   // HM2: only while C.creator is on (off now); creator.js decides whether this start needs it
  if (import.meta.env.DEV && C.debug) import(/* @vite-ignore */ '/src/world/islandDebug.js').then(m => m.initIslandDebug(window.__game));
}
if (!firstFrame.length) start();
else { delete window.__game; Promise.allSettled(firstFrame).then(all => { for (const r of all) if (r.status === 'rejected') console.error(r.reason); start(); }); }   // (a chunk that fails still leaves you a game)
