import * as THREE from 'three';
import { C } from './config.js';
import { createPost } from './render/post.js';
import { toon } from './render/toon.js';
import { lens, screenToRay, worldToScreen, distort, undistort } from './render/lens.js';
import { createCam } from './render/cam.js';
import { makeBoulders, boulderColliders } from './world/boulders.js';
import { setPads, groundHeight, makeTerrain } from './world/terrain.js';
import { colliders, addCollider } from './world/colliders.js';
import { makeKarst } from './world/karst.js';
import { makeProps } from './world/props.js';
import { makeSky, makeSea } from './world/sky.js';
import { createRig } from './char/rig.js';
import { createShoes } from './char/shoes.js';
import { createHero } from './char/hero.js';
import { startLoop } from './core/loop.js';
import { input, initInput } from './core/input.js';
import { modes } from './core/modes.js';
import { load, save } from './core/save.js';
import { updateJoystick } from './ui/joystick.js';
import { makeLabel } from './ui/bubble.js';
import { createButtons } from './ui/buttons.js';
import { startAudio, toggleAudio, setAudio, audioInfo } from './audio.js';
import { createNpcs } from './world/npcs.js';
import { createJournal } from './ui/journal.js';
import { createClimb } from './climb/climber.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap; renderer.info.autoReset = false;
const post = createPost(renderer);
const scene = new THREE.Scene(); scene.background = new THREE.Color(C.pal.skyHor);
scene.fog = new THREE.Fog(C.pal.skyHor, 70, 520);

// ---- world
setPads(C.boulders);
const boulders = makeBoulders(groundHeight);
const trails = boulders.map((b, i) => { const c = C.world.camp, m = [(c[0] + b.marker.x) / 2 + (i - 1) * 2.5, (c[1] + b.marker.z) / 2 + (i === 1 ? -3 : 2)]; return [c, m, [b.marker.x, b.marker.z], [b.marker.x + b.front.x * 0.8, b.marker.z + b.front.z * 0.8]]; });
const terrain = makeTerrain(trails); scene.add(terrain);
boulders.forEach(b => scene.add(b.mesh)); boulderColliders(boulders).forEach(c => addCollider(c.x, c.z, c.r, c.h));
const [walls, islets] = makeKarst(groundHeight, addCollider); scene.add(walls, islets);
makeProps(groundHeight, trails, boulders, addCollider).forEach(o => scene.add(o));
const sky = makeSky(); scene.add(sky); const sea = makeSea(); scene.add(sea);

// light
scene.add(new THREE.AmbientLight('#e4f3ec', 1.5));
const sun = new THREE.DirectionalLight('#fff0d0', 2.0), sunDir = new THREE.Vector3(-30, 26, 18).normalize();
sun.castShadow = true; sun.shadow.mapSize.set(C.shadow.size, C.shadow.size); const sc = sun.shadow.camera, H = C.shadow.half;
Object.assign(sc, { left: -H, right: H, top: H, bottom: -H, near: 1, far: 110 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);

// hero + rig
const rig = createRig(8); scene.add(rig.mesh);
const hero = createHero();
const cam = createCam(), camera = cam.camera;

// markers: ring + arrow
const ringMat = new THREE.MeshBasicMaterial({ color: C.pal.marigold, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
const arrowMat = toon(C.pal.marigold);
for (const b of boulders) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.78, 28).rotateX(-Math.PI / 2), ringMat); ring.position.set(b.marker.x, b.marker.y + 0.04, b.marker.z); ring.renderOrder = 2;
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 4).rotateX(Math.PI), arrowMat); arrow.castShadow = true;
  scene.add(ring, arrow); b.ring = ring; b.arrow = arrow;
  b.pill = makeLabel(b, () => modes.enterClimb(b.id), 11 + boulders.indexOf(b));
}
const shoes = createShoes(hero, boulders);
const climb = createClimb({ boulders, groundHeight, hero, cam }); scene.add(climb.group);
let near = null;
function nearestMarker() { let best = null, bd = C.world.markerRange; for (const b of boulders) { const d = Math.hypot(hero.s.x - b.marker.x, hero.s.z - b.marker.z); if (d < bd) { bd = d; best = b; } } return best; }
input.on('key', c => { if (c === 'KeyE' && near && modes.mode === 'walk') modes.enterClimb(near.id); });

// ui
const npcs = createNpcs(camera, hero); scene.add(npcs.group); input.on('key', c => npcs.key(c));
const music = load().music !== false; setAudio(music);   // saved music setting is applied before the first tap
const journal = createJournal({ onMusic: () => toggleMusic(), isMusic: () => audioInfo().on }); input.on('key', c => { if (c === 'KeyJ') journal.toggle(); });
const buttons = createButtons({ onJournal: () => journal.toggle(), onMusic: () => toggleMusic(), music });
function toggleMusic() { const o = toggleAudio(); const s = load(); s.music = o; save(s); buttons.setMusic(o); return o; }
climb.ui.bind(climb.debug, camera);
// "Sent" card: shown once the climb has ended and the player is back at the boulder
let sentId = null; addEventListener('climb:complete', e => { sentId = e.detail.id; });
modes.listeners.push(m => { if (m === 'walk' && sentId) { journal.showSent(sentId); sentId = null; } });
initInput(canvas);
addEventListener('pointerdown', () => { if (load().music !== false) startAudio(); }, { once: true });
addEventListener('keydown', () => { if (load().music !== false) startAudio(); }, { once: true });

function size() { const w = innerWidth, h = innerHeight; post.resize(w, h, Math.min(devicePixelRatio || 1, 2)); cam.setAspect(w / h); }
addEventListener('resize', size); size();

// debug
const stats = { calls: 0, tris: 0, fps: 0 }; const dbg = document.getElementById('dbg');
if (C.debug) {
  dbg.style.display = 'block';
  window.__game = { shoes: shoes.S, climb: climb.debug, trails, rig, state: hero.s, stats, renderer, scene, camera, cam, hero, boulders, colliders, lens, THREE, input, modes, groundHeight, screenToRay, worldToScreen, distort, undistort,
    npcs, journal, buttons, audioInfo, teleport: (x, z, yaw) => hero.teleport(x, z, yaw), setMode: m => modes.setMode(m), nearMarker: () => near?.id ?? null };
}

const NOMOVE = { x: 0, y: 0, mag: 0, run: false };
let fa = 0, fn = 0;
let T0 = 0;
function logic(dt, t) {
  if (modes.mode === 'walk') { hero.update(dt, modes.uiOpen ? NOMOVE : input.move(), cam.st.yaw); cam.update(dt, hero, t); } else climb.update(dt, t);
  npcs.update(dt, t);
  rig.begin(); shoes.update(); rig.draw(hero.pose, climb.outfit, 1, shoes.S); npcs.draw(rig); rig.end();
  sky.position.set(camera.position.x, 0, camera.position.z); sea.update(camera.position, t);
  // sun/shadow follows the hero
  const c = new THREE.Vector3(Math.round(hero.s.x), hero.s.y, Math.round(hero.s.z)); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(sunDir, 55); sun.target.updateMatrixWorld();
  // markers
  near = modes.mode === 'walk' && !modes.uiOpen ? nearestMarker() : null;
  for (const b of boulders) {
    const p = Math.sin(t * 3 + b.pos[0]) * 0.12, isN = b === near;
    b.arrow.position.set(b.marker.x, b.marker.y + 2.35 + p, b.marker.z); b.arrow.rotation.y = t * 1.5; b.ring.scale.setScalar(isN ? 1.15 + Math.sin(t * 6) * 0.05 : 1);
    b.arrow.visible = b.ring.visible = modes.mode === "walk";
    const show = isN; if (show && !b.pill.visible) b.pill.refresh(); b.pill.show(show); if (show) b.pill.place(new THREE.Vector3(b.marker.x, b.marker.y + 2.75, b.marker.z), camera);
  }
  if (modes.mode !== 'walk') climb.ui.update(dt);
  updateJoystick();
}
function draw(dt) {
  renderer.info.reset(); post.render(scene, camera);
  stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
  fa += dt; fn++; if (fa > 0.5) { stats.fps = Math.round(fn / fa); fa = fn = 0; if (C.debug) dbg.textContent = `${stats.fps}fps ${stats.calls} calls ${(stats.tris / 1000).toFixed(1)}k tris`; }
}
startLoop((dt, t) => { T0 = t; logic(dt, t); draw(dt); });
if (C.debug) window.__game.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { T0 += dt; logic(dt, T0); } };
