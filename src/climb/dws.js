// G-I3b2: deep water solo at the Azure Cliffs (owner 2026-12-09 "DWS, where you can ride a boat out to watch, or climb yourself"). Nobody gets hurt.
//  - the sea is the floor: a fall (or the jump from the top) ends in a splash, a short sink, and a swim to the nearest rope ladder, where you climb out (swim mode);
//  - the boat (world/islandBoat.js): pill "Take the boat" at the mooring rows you out to a spot off the cliffs; there: Watch (the free orbit camera of the belay, climb/belayCam.js),
//    Swim to the wall (climb it yourself), Row back. One NPC climber (Nok) does laps on the routes while you watch, and a Cheer (pill or H) calls to her;
//  - always open: there is no captain until G-I3c.
// The climbing itself is the existing boulder mode on the cliff's holds (world/islandCliffs.js routes of kind 'dws'); this file only owns what happens around it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { ik2, newPose, JOINTS } from '../char/rig.js';
import { walkPose } from '../char/walk.js';
import { groundHeight } from '../world/terrain.js';
import { toon } from '../render/toon.js';
import { makeBubble } from '../ui/bubble.js';
import { inkEl } from '../ui/ink.js';
import { t as tr, onLang } from '../data/lang.js';
import { load, save } from '../core/save.js';
import { createBelayCam } from './belayCam.js';
import { createBoat } from '../world/islandBoat.js';
import { createPaddle } from '../world/paddle.js';   // O5: the kayak you paddle yourself
import { dock } from '../ui/theme.js';   // N8: the UI kit's corners

const D = C.dws, SEA = C.world.seaLevel, SIDES = ['L', 'R'], sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const NOMOVE = { x: 0, y: 0, mag: 0, run: false }, UP = new THREE.Vector3(0, 1, 0);
const ORDER = ['d3', 'd1', 'd4', 'd2', 'd5', 'd3', 'd6', 'd4', 'd7'];   // Nok's laps: mostly the middle grades, the long ones now and then

const paint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };

// a rope ladder off the ledge's seaward lip: two ropes, rungs, a marigold flag on a pole (so it is seen from the water and the boat)
function ladderGeo(x, z) {
  const parts = []; const top = 0.45, bot = SEA - 1.6;
  for (const s of [-0.28, 0.28]) parts.push(paint(new THREE.CylinderGeometry(0.025, 0.025, top - bot, 5).translate(x, (top + bot) / 2, z + s), '#e9d9a8'));
  for (let y = top - 0.35; y > bot + 0.2; y -= 0.38) parts.push(paint(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 5).rotateX(Math.PI / 2).translate(x, y, z), '#8a6f55'));
  parts.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5).translate(x - 0.4, 1.4, z), '#6b4f3a'), paint(new THREE.BoxGeometry(0.02, 0.42, 0.6).translate(x - 0.4, 2.25, z + 0.3), '#f2b441'));
  return mergeGeometries(parts);
}

export function createDws({ scene, group, camera, cam, hero, climb, routes, gear, isLive, ladders = D.ladders.map(z => [D.ladderX, z]), onSwim = null }) {
  const nok = climb.nok, S = nok.S, ps = nok.pose, dbg = climb.debug;
  const boat = createBoat(); group.add(boat.group);
  const lad = new THREE.Mesh(mergeGeometries(ladders.map(([x, z]) => ladderGeo(x, z))), toon('vc')); lad.castShadow = true; group.add(lad);
  const st = { mode: 'none', splashed: false, sinkT: -1, depth: 0, out: 0, cheer: 0, reply: 0, fade: 0, lap: 0, hint: '', hintT: 0, near: false, swims: 0, outs: 0, lastLadder: -1, rows: 0, watched: 0 };
  const boatPose = newPose(), seat = new THREE.Vector3(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), sim = { x: 0, y: 0, z: 0, yaw: 0, phase: 0, speed: 0, t: 0 };
  const view = createBelayCam(camera);
  // O5: the kayaks (pier, Azure dock). Its pill and the rowboat's share E: the nearer one takes it. The rowboat is a rock to the kayak.
  const paddle = createPaddle({ scene, camera, cam, hero, isFree: () => st.mode === 'none' && !mine() && dbg.phase === 'idle',
    rival: () => (boatPill.visible ? Math.hypot(hero.s.x - D.boat.moor[0], hero.s.z - D.boat.moor[1]) : Infinity), extra: () => ({ x: boat.S.x, z: boat.S.z, r: 2.6 }) });

  // ---------- the splash: two rings and a spray of droplets (one instanced mesh), pooled
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }), ringGeo = new THREE.RingGeometry(0.4, 0.55, 28).rotateX(-Math.PI / 2);
  const rings = [0, 1].map(() => { const m = new THREE.Mesh(ringGeo, ringMat.clone()); m.visible = false; m.renderOrder = 3; scene.add(m); return m; });
  const NDROP = 18, drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), NDROP); drops.frustumCulled = false; drops.visible = false; scene.add(drops);
  const fx = { t: 99, x: 0, z: 0, big: 1, v: Array.from({ length: NDROP }, () => ({ vx: 0, vy: 0, vz: 0 })) }, M4 = new THREE.Matrix4();
  function splash(x, z, big = 1) {
    Object.assign(fx, { t: 0, x, z, big }); for (const d of fx.v) { const a = Math.random() * 6.283, r = 0.6 + Math.random() * 1.6 * big; d.vx = Math.cos(a) * r; d.vz = Math.sin(a) * r; d.vy = 3 + Math.random() * 3.2 * big; }
    st.splashes = (st.splashes | 0) + 1; st.lastSplash = { x, z };
  }
  function fxUpdate(dt) {
    if (fx.t > 1.6) { if (drops.visible) { drops.visible = false; rings.forEach(r => { r.visible = false; }); } return; }
    fx.t += dt; drops.visible = true;
    rings.forEach((r, i) => { const k = (fx.t - i * 0.18) / 1.1; r.visible = k > 0 && k < 1; if (!r.visible) return; r.position.set(fx.x, SEA + 0.03, fx.z); r.scale.setScalar((0.5 + 5.5 * Math.sqrt(k)) * fx.big); r.material.opacity = 0.8 * (1 - k); });
    fx.v.forEach((d, i) => { const y = d.vy * fx.t - 4.9 * fx.t * fx.t, on = y > -0.05; M4.makeScale(on ? 1 : 0, on ? 1 : 0, on ? 1 : 0).setPosition(fx.x + d.vx * fx.t, SEA + Math.max(0, y), fx.z + d.vz * fx.t); drops.setMatrixAt(i, M4); });
    drops.instanceMatrix.needsUpdate = true;
  }

  // ---------- the floor of a route's fall is the sea (the sand ledge in front of the cliffs does not catch you), and it sinks a little after the splash
  const falling = () => { const p = dbg.phase; return p === 'fall' || p === 'fallend'; };
  const sink = () => (st.sinkT < 0 ? 0 : D.sinkDepth * sstep(st.sinkT / D.sink));
  const dwsWalls = routes.map(r => climb.walls[r.id]).filter(Boolean);
  for (const w of dwsWalls) w.floor = (x, z) => (falling() ? SEA - sink() : groundHeight(x, z));
  const mine = () => !!S.wall?.b.dws;

  // ---------- Nok's laps (the climber body is hers: climb.nok, drawn with the hero's pose, the figure in the boat is the player)
  const npc = { state: 'off', t: 0, B: null, route: null, laps: 0, falls: 0, tops: 0, ctl: { quiet: true, shape() {} }, log: [] };
  const holdsOf = () => npc.B.w.holds, slotOf = (hold, k) => { const sl = hold.slots; if (sl.length < 2) return 0; if (sl[0][0] !== sl[1][0]) return k === 'L' ? 0 : 1; const o = S.hands[k === 'L' ? 'R' : 'L']; return o.hold === hold && o.slot === 0 ? 1 : 0; };
  const isOn = h => h.state === 'grip' || h.state === 'snap', KB = C.belay.pace, tgt = new THREE.Vector3();
  function npcStart() {
    if (modes.mode !== 'walk' || dbg.phase !== 'idle') return false;
    const id = ORDER[npc.laps % ORDER.length], w = climb.walls[id], r = routes.find(q => q.id === id); if (!w || !r) return false;
    const n = w.holds.length, gi = Math.max(0, r.gi ?? 0);
    npc.B = { w, id, move: null, wait: KB.wait, second: null, topT: 0, willFall: Math.random() < D.npc.fall * (1 + gi / 4), fallAt: 3 + Math.floor(Math.random() * Math.max(1, n - 8)), fell: false, atTop: false };
    npc.route = id; if (!nok.start(id, npc.ctl)) { npc.B = null; return false; }
    npc.state = 'climb'; npc.laps++; npc.log.push(id); return true;
  }
  function npcPlan() {
    const hs = holdsOf(), top = Math.max(...SIDES.map(k => (isOn(S.hands[k]) ? S.hands[k].hold.i : -1))), i = top + 1; if (npc.B.second) { const m = npc.B.second; npc.B.second = null; return { ...m, t: 0, on: 0, going: false }; }
    if (i >= hs.length) return null;
    const y = k => (isOn(S.hands[k]) ? S.hands[k].hold.y : -1), u = k => (isOn(S.hands[k]) ? S.hands[k].hold.u : hs[i].u);
    const k = y('L') < y('R') - 0.01 ? 'L' : y('R') < y('L') - 0.01 ? 'R' : hs[i].u < (u('L') + u('R')) / 2 ? 'L' : 'R';
    return { k, i, t: 0, on: 0, going: false };
  }
  function npcClimb(dt) {
    const B = npc.B; if (!B || S.phase !== 'climb') return;
    const settled = SIDES.every(k => S.hands[k].state !== 'snap');
    if (!B.move) {
      B.wait -= dt; if (B.wait > 0 || !settled) return;
      B.move = npcPlan();
      if (!B.move) { B.atTop = true; B.topT += dt; if (B.topT > D.npc.top) npcDive('top'); return; }   // on the last hold: a moment to look at the view, then the jump
    }
    const m = B.move, hold = B.w.holds[m.i], h = S.hands[m.k];
    if (!m.going) { if (!nok.reach(m.k)) return; m.going = true; }
    if (h.state !== 'drag') { B.move = null; return; }
    B.w.gripPos(hold, slotOf(hold, m.k), tgt);
    const d = h.aim.distanceTo(tgt), step = KB.speed * dt; h.aim.lerp(tgt, d > step ? step / d : 1); m.t += dt;
    if (B.willFall && !B.fell && m.i >= B.fallAt && m.t >= 0.3) { B.fell = true; npcDive('slip'); return; }
    if (h.pos.distanceTo(tgt) < 0.1 || m.t > 1.4) m.on += dt;
    if (m.on < KB.feel) return;
    nok.grip(m.k, hold, slotOf(hold, m.k)); B.move = null; B.wait = KB.wait;
    const o = m.k === 'L' ? 'R' : 'L', joined = S.hands[o].hold === hold;
    if (!joined && hold.slots.length > 1 && (hold.rest || m.i === B.w.holds.length - 1)) B.second = { k: o, i: m.i };
  }
  function npcDive(how) {
    nok.fall(); const rd = dbg.restPoseRd; if (rd) for (const x of rd.pts) x.q.addScaledVector(npc.B.w.front, -(how === 'top' ? 2.4 : 0.6) / 60);   // the jump from the top has a push off the rock
    if (how === 'top') npc.tops++; else npc.falls++; npc.state = 'dive'; npc.last = how;
  }
  function npcStop() { if (npc.state === 'climb' || npc.state === 'dive') { if (S.nok && dbg.phase !== 'idle' && dbg.phase !== 'exit') nok.stop(); } npc.state = 'off'; npc.B = null; }
  const npcOn = () => (npc.state === 'climb' || npc.state === 'dive') && !!S.nok;

  // ---------- where the player is: the figure in the boat, the swimmer, the beacon of the nearest ladder
  const heroOn = () => st.mode !== 'none';
  function placeHero(p, yaw) { hero.s.x = p.x; hero.s.y = p.y - B_DECK(); hero.s.z = p.z; hero.s.yaw = yaw; hero.s.vx = hero.s.vz = 0; hero.s.speed = 0; }
  const B_DECK = () => D.boat.deck + 0.04;
  function boatFigure(dt, t) {   // the player stands at the aft seat; a cheer raises an arm
    boat.seat(seat); sim.x = seat.x; sim.y = seat.y; sim.z = seat.z; sim.yaw = boat.yaw; sim.phase = 0; sim.speed = 0; sim.t = t;
    placeHero(seat, boat.yaw); walkPose(sim, boatPose);
    // standing on the deck: the feet are where the deck is, not where the sea floor is
    for (const k of ['l', 'r']) { const sd = k === 'l' ? 1 : -1, fx = Math.sin(sim.yaw), fz = Math.cos(sim.yaw); const f = boatPose[k + 'Foot'].set(sim.x + (-fz) * sd * 0.14 + fx * 0.05, sim.y + 0.07, sim.z + fx * sd * 0.14 + fz * 0.05); V.copy(boatPose.hips).addScaledVector(V2.set(-fz, 0, fx), sd * 0.1); ik2(V, f, 0.46, 0.46, V2.set(fx, 0.15, fz), boatPose[k + 'Knee']); }
    if (st.cheer > 0) { const k = Math.sin(Math.min(1, (D_cheer() - st.cheer) / 0.25) * Math.PI / 2), w = Math.sin(t * 14) * 0.08; const sh = boatPose.rSh; boatPose.rHand.copy(sh).addScaledVector(UP, 0.5 * k).add(V.set(Math.cos(sim.yaw) * (0.1 + w) * k, 0, -Math.sin(sim.yaw) * (0.1 + w) * k)); boatPose.rEl.copy(sh).lerp(boatPose.rHand, 0.5).addScaledVector(V2.set(Math.cos(sim.yaw), 0, -Math.sin(sim.yaw)), -0.12 * k); }
  }
  const D_cheer = () => D.cheer.sec;
  function copyPose(from, to) { for (const j of JOINTS) to[j].copy(from[j]); }

  function ladderAt(x, z) { let best = -1, bd = 1e9; ladders.forEach(([lx, lz], i) => { const d = Math.hypot(x - lx, z - lz); if (d < bd) { bd = d; best = i; } }); return { i: best, d: bd }; }
  const swimBlocked = (x, z) => groundHeight(x, z) > SEA - 0.9 || x < D.swimBox[0] || x > D.swimBox[2] || z < D.swimBox[1] || z > D.swimBox[3];
  function startSwim(x, z, yaw, from = 'fall') {
    x = Math.max(x, D.ladderX + 0.3);   // (never start inside the land)
    st.mode = 'swim'; st.depth = D.sinkDepth; st.out = 0; st.fromSwim = from; st.swims++; st.swimT = 0;
    hero.s.x = x; hero.s.z = z; hero.s.yaw = yaw; hero.s.vx = hero.s.vz = 0; hero.s.speed = 0; hero.s.y = SEA - 1.1 - st.depth; hero.s.phase = 0;
    cam.st.yaw = yaw; cam.st.pitch = 0; setBar(); say(tr('dwsSwimHint'), 6); onSwim?.(from);
  }
  function swimUpdate(dt, t) {
    const s = hero.s, mv = modes.uiOpen ? NOMOVE : input.move(), fx = Math.sin(cam.st.yaw), fz = Math.cos(cam.st.yaw), rx = -fz, rz = fx;
    const sp = mv.mag > 0 ? D.swim * Math.min(1, mv.mag > 0.85 ? 1 : mv.mag / 0.85) : 0, tx = (fx * mv.y + rx * mv.x) * sp, tz = (fz * mv.y + rz * mv.x) * sp;
    let ddx = tx - s.vx, ddz = tz - s.vz; const dl = Math.hypot(ddx, ddz), mx = 2.2 * dt; if (dl > mx) { ddx *= mx / dl; ddz *= mx / dl; } s.vx += ddx; s.vz += ddz;
    let nx = s.x + s.vx * dt, nz = s.z + s.vz * dt;
    if (swimBlocked(nx, nz)) { if (!swimBlocked(nx, s.z)) nz = s.z; else if (!swimBlocked(s.x, nz)) nx = s.x; else { nx = s.x; nz = s.z; } }
    const moved = Math.hypot(nx - s.x, nz - s.z); s.x = nx; s.z = nz;   // (no collider push-out in the water: the land is swimBlocked, and the footprint circles of the pillars would throw the swimmer about)
    s.speed = Math.min(Math.hypot(s.vx, s.vz), moved / Math.max(dt, 1e-4) + 0.1);
    if (s.speed > 0.2) { const want = Math.atan2(s.vx, s.vz); let d = want - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); s.yaw += Math.sign(d) * Math.min(Math.abs(d), C.walk.turn * dt); }
    st.depth = Math.max(0, st.depth - dt * 1.6); st.swimT += dt;
    s.y = SEA - 1.1 - st.depth + Math.sin(t * 2.1) * 0.03; s.t += dt; s.phase += moved / 1.1 * Math.PI * 2;
    sim.x = s.x; sim.y = s.y; sim.z = s.z; sim.yaw = s.yaw; sim.phase = s.phase * 0.5; sim.speed = Math.min(s.speed * 1.6, 2.2); sim.t = s.t; walkPose(sim, hero.pose);
    { const p = hero.pose, f = Math.sin(s.yaw), g = Math.cos(s.yaw); for (const k of ['l', 'r']) { const sd = k === 'l' ? 1 : -1, kick = Math.max(0, Math.sin(s.t * 6 + (sd > 0 ? 0 : Math.PI))) * 0.18; const ft = p[k + 'Foot'].set(s.x - g * sd * 0.11 - f * 0.1, s.y + 0.07 + kick, s.z + f * sd * 0.11 - g * 0.1); V.copy(p.hips).addScaledVector(V2.set(-g, 0, f), sd * 0.1); ik2(V, ft, 0.46, 0.46, V2.set(f, 0.15, g), p[k + 'Knee']); } }
    cam.update(dt, hero, t);
    // the nearest ladder: climbing out is automatic once you are at it for a moment
    const L = ladderAt(s.x, s.z); st.ladder = L; if (L.d < D.outRange) { st.out += dt; if (st.out > 0.55) climbOut(L.i); } else st.out = Math.max(0, st.out - dt);
  }
  function climbOut(i) {
    const [lx, lz] = ladders[i]; st.mode = 'none'; st.outs++; st.lastLadder = i; splash(lx + 0.8, lz, 0.45);
    const x = lx - 1.4, y = groundHeight(x, lz); hero.teleport(x, lz, -Math.PI / 2); hero.s.y = y; hero.s.speed = 0; cam.st.yaw = -Math.PI / 2; cam.st.pitch = 0; setBar(); say(tr('dwsOut'), 2.4);
  }

  // ---------- the player's own climb ends here when it was a fall or the jump (climb/climber.js onEnd): the swim begins where the splash was
  function onEnd(i) {
    if (!i.wall.b.dws) return false;
    if (i.nok) { restoreHero(); npc.state = npc.state === 'off' ? 'off' : 'wait'; npc.t = D.npc.wait; npc.B = null; return true; }
    if (i.fell) { const h = hero.pose.hips; startSwim(h.x, h.z, Math.atan2(-i.wall.front.x * 0 + (h.x - i.wall.b.marker.x), h.z - i.wall.b.marker.z) || Math.PI / 2, i.jumped ? 'jump' : 'fall'); return true; }
    return false;
  }
  function restoreHero() { if (st.mode === 'none') return; boat.seat(seat); placeHero(seat, boat.yaw); }

  // ---------- the boat and its pills
  const bar = document.createElement('div'); bar.id = 'dwsbar'; bar.style.cssText = 'position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translateX(-50%);display:none;gap:12px;z-index:30;pointer-events:none;flex-wrap:wrap;justify-content:center;max-width:calc(100vw - 32px)';
  (document.getElementById('ui') || document.body).appendChild(bar); dock(bar, 'bc', 1);   // N8: the bottom pill row
  const pill = (key, fn, hotkey, seed) => { const b = document.createElement('button'); b.className = 'inked dwspill';   // N8: its own class (n3's belay pill is the page's first .belaypill)
    b.style.cssText = 'position:relative;pointer-events:auto;display:none'; b.dataset.k = key; b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', fn); bar.appendChild(b); b.seed = seed; b.hot = hotkey; return b; };
  const P = {
    watch: pill('dwsWatch', () => watchStart(), 'W', 71), swim: pill('dwsSwim', () => swimToWall(), 'S', 73), back: pill('dwsBack', () => rowBack(), 'B', 75),
    cheer: pill('dwsCheer', () => cheer(), 'H', 77), jump: pill('dwsJumpBtn', () => dbg.jump(), 'Space', 97), stop: pill('dwsStop', () => watchStop(), 'Esc', 79),
  };
  const label = b => { b.innerHTML = `${tr(b.dataset.k)}${document.documentElement.dataset.kb ? `<span class="key" data-key="${b.hot}"></span>` : ''}`;   // N8: its key cap for a keyboard player
    b.setAttribute('aria-label', tr(b.dataset.k)); b.drawn = ''; };
  function paintPills() { for (const b of Object.values(P)) { if (b.style.display === 'none') continue; const k = `${b.offsetWidth}x${b.offsetHeight}|${b.innerHTML}`; if (b.offsetWidth && k !== b.drawn) { b.drawn = k; inkEl(b, { r: 16, fill: '#e9e2cf', seed: b.seed }); } } }
  function setBar() {
    const show = st.topped ? ['jump'] : ({ out: ['watch', 'swim', 'back'], watch: ['cheer', 'swim', 'stop'] }[st.mode] ?? []);
    for (const [k, b] of Object.entries(P)) { const on = show.includes(k); b.style.display = on ? 'inline-flex' : 'none'; if (on) label(b); }
    bar.style.display = show.length ? 'flex' : 'none'; st.bar = show.slice();
  }
  onLang(() => { setBar(); setBoatPill(); });
  const boatPill = makeBubble('', { fill: '#f2b441', onClick: () => board(), seed: 83 }); boatPill.el.classList.add('boatpill');
  const setBoatPill = () => boatPill.set(`<div class="t1">${tr('dwsBoat')}${document.documentElement.dataset.kb ? '<span class="key" data-key="E"></span>' : ''}</div>`);   // N8: the cap is drawn by CSS, so the pill's text stays its name
  setBoatPill();
  const emote = makeBubble('', { seed: 91 }), thanks = makeBubble('', { seed: 93 }), tip = makeBubble('', { seed: 95 });
  function say(text, sec = 3, tag = '') { st.hint = text; st.hintT = sec; st.hintTag = tag; tip.set(`<div style="font-size:16px;font-weight:700;line-height:1.35">${text}</div>`); }
  const canBoard = () => st.mode === 'none' && !paddle.on && isLive() && modes.mode === 'walk' && !modes.uiOpen && boat.moored && Math.hypot(hero.s.x - D.boat.moor[0], hero.s.z - D.boat.moor[1] + 8) < D.boatRange + 6 && hero.s.x > 232;
  function board() { if (!canBoard()) return false; st.mode = 'row'; st.rows++; boat.row('spot'); boatFigure(0, 0); cam.st.yaw = Math.atan2(D.boat.spot[0] - hero.s.x, D.boat.spot[1] - hero.s.z); cam.st.pitch = 0.05; setBar(); return true; }
  function watchStart() { if (st.mode !== 'out') return; st.mode = 'watch'; st.zoomed = false; st.watched++; view.begin(); npc.state = 'wait'; npc.t = D.npc.start; setBar(); }
  function watchStop() { if (st.mode !== 'watch') return; npcStop(); view.end(); st.mode = 'out'; restoreHero(); copyPose(boatPose, hero.pose); setBar(); }
  function swimToWall() {
    if (st.mode === 'watch') { npcStop(); view.end(); } else if (st.mode !== 'out') return;
    const finish = () => { boat.seat(seat); const a = boat.yaw, x = seat.x + Math.sin(a) * 1.8, z = seat.z + Math.cos(a) * 1.8; startSwim(x, z, Math.PI * 1.5, 'boat'); splash(x, z, 0.8); boat.row('moor'); };
    if (npcOn()) { npcStop(); st.after = finish; } else finish();   // her climb ends first (a frame or two), then you go in
  }
  function rowBack() { if (st.mode === 'watch') watchStop(); if (st.mode !== 'out') return; st.mode = 'back'; boat.row('moor'); setBar(); }
  function cheer() {
    if (st.mode !== 'watch' || st.cheer > 0) return; st.cheer = D.cheer.sec; st.reply = 0; const s = load(); s.cheers = (s.cheers | 0) + 1; save(s); st.cheers = s.cheers;
    emote.set(`<div class="t1">${tr('dwsGo')}</div>`); st.replyAt = D.cheer.reply;
  }
  input.on('key', c => {
    if (c === 'KeyE' && st.mode === 'none' && canBoard() && !hero.s.busy && boatPill.visible && !(paddle.pill.visible && paddle.nearBoat() && paddle.nearBoat().d <= Math.hypot(hero.s.x - D.boat.moor[0], hero.s.z - D.boat.moor[1]))) board();
    else if (st.mode === 'out') { if (c === 'KeyW') watchStart(); else if (c === 'KeyS') swimToWall(); else if (c === 'KeyB') rowBack(); }
    else if (st.mode === 'watch') { if (c === 'KeyH') cheer(); else if (c === 'Escape') watchStop(); else if (c === 'KeyS') swimToWall(); }
  });

  // ---------- one frame (the island's logic calls this before the mode switch; `on` says the hero is mine and the walk update must not run)
  const orbitO = { wall: null, belayer: new THREE.Vector3(), hips: new THREE.Vector3(), head: new THREE.Vector3(), feet: [new THREE.Vector3(), new THREE.Vector3()], clip: new THREE.Vector3(), fall: false, drag: false };
  function update(dt, t) {
    paddle.update(dt, t);   // O5: the kayaks, wherever they are
    if (!isLive() && st.mode === 'none') { boatPill.show(false); return; }
    boat.update(dt, t); fxUpdate(dt);
    // a body that comes off a route is thrown clear of the ledge (the lip is 0.4 m above the sea: it must be over the water by the time it is down there): an outward speed from the hips' height
    if (falling() && mine()) { if (!st.launched && dbg.restPoseRd) { st.launched = true; const h = hero.pose.hips, wf = S.wall.front, rd = dbg.restPoseRd, t = Math.sqrt(2 * Math.max(0.35, h.y - SEA - 0.55) / 9.8) + 0.12, dx = D.edgeX + 0.5 - h.x, v = Math.min(D.launchMax, Math.max(D.launchMin, dx / t)); for (const x of rd.pts) x.q.addScaledVector(wf, -(v * wf.x > 0 ? v : 0) / 60); st.launchV = v; } } else st.launched = false;
    // the sea is the floor of a fall: the splash, the sink
    if (falling() && mine()) { const h = hero.pose.hips; if (!st.splashed && h.y < SEA + 0.6) { st.splashed = true; st.sinkT = 0; splash(h.x, h.z, npcOn() ? 1 : 1.15); } if (st.splashed) st.sinkT += dt; } else { st.splashed = false; st.sinkT = -1; }
    if (st.after && !npcOn() && dbg.phase === 'idle') { const f = st.after; st.after = null; f(); }
    if (st.mode === 'swim') swimUpdate(dt, t);
    else if (st.mode === 'row' || st.mode === 'back' || st.mode === 'out' || st.mode === 'watch') {
      boatFigure(dt, t); if (!npcOn()) copyPose(boatPose, hero.pose);
      if (st.mode === 'row' && boat.out) { st.mode = 'out'; cam.st.yaw = -Math.PI / 2; cam.st.pitch = 0.12; setBar(); say(tr('dwsOutHint'), 5); }   // (the camera looks at the cliffs)
      if (st.mode === 'back' && boat.moored) { st.mode = 'none'; const x = D.boat.moor[0] - 0.4, z = D.boat.moor[1] - 7.4; hero.teleport(x, z, Math.PI); hero.s.y = groundHeight(hero.s.x, hero.s.z); cam.st.yaw = Math.PI; cam.st.pitch = 0; setBar(); }
      if (st.mode === 'watch') watchUpdate(dt, t); else if (st.mode !== 'none') cam.update(dt, hero, t);
    }
    // the NPC climber
    if (st.mode === 'watch') {
      if (npc.state === 'wait') { npc.t -= dt; if (npc.t <= 0 && !npcStart()) npc.t = 1; }
      else if (npc.state === 'climb') npcClimb(dt);
      else if (npc.state === 'dive' && !npcOn()) { npc.state = 'wait'; npc.t = D.npc.wait; }
    }
    if (st.cheer > 0) { st.cheer -= dt; st.reply += dt; if (st.replyAt && st.reply >= st.replyAt) { st.replyAt = 0; thanks.set(`<div class="t1">${tr('dwsThanks')}</div>`); st.thanksT = 2; } if (st.cheer <= 0) emote.show(false); }
    // hints, pills, the beacon
    boatPill.show(canBoard() && !(st.hintT > 0 && false)); if (boatPill.visible) { setBoatPill(); V.set(D.boat.moor[0], SEA + 2.1, D.boat.moor[1] - 0.5); boatPill.place(V, camera); }
    if (st.cheer > 0) { emote.show(true); V.copy(boatPose.head).add(V2.set(0, 0.4, 0)); emote.place(V, camera); }
    if (st.thanksT > 0) { st.thanksT -= dt; if (!thanks.visible) thanks.show(true); V.copy(ps.head).add(V2.set(0, 0.45, 0)); thanks.place(V, camera); if (st.thanksT <= 0) thanks.show(false); }
    if (st.hintT > 0) { st.hintT -= dt; if (!tip.visible) tip.show(true); if (mine() && dbg.phase !== 'idle' && !npcOn()) V.copy(hero.pose.head).add(V2.set(0, 0.7, 0)); else V.set(hero.s.x, hero.s.y + (st.mode === 'swim' ? 1.9 : 2.4), hero.s.z); tip.place(V, camera); if (st.hintT <= 0) tip.show(false); } else if (tip.visible) tip.show(false);
    if (st.topped && (dbg.phase !== 'top' || !mine())) { st.topped = false; setBar(); if (st.hintTag === 'top') st.hintT = Math.min(st.hintT, 0.01); }
    paintPills();
  }
  function watchUpdate(dt, t) {
    const o = orbitO, w = (npc.B && npc.B.w) || climb.walls[ORDER[npc.laps % ORDER.length]] || dwsWalls[0], on = npcOn(); o.wall = w;
    o.belayer.copy(seat).lerp(on ? ps.hips : V.set(w.b.marker.x, SEA + 2, w.b.marker.z), 0.45); o.belayer.y = Math.max(o.belayer.y, SEA + 1); o.fall = on && (dbg.phase === 'fall' || dbg.phase === 'fallend'); o.drag = false;
    if (on) { o.hips.copy(ps.hips); o.head.copy(ps.head); o.feet[0].copy(ps.lFoot); o.feet[1].copy(ps.rFoot); o.clip.copy(ps.hips); }
    else { const m = w.b.marker; o.hips.set(m.x, m.y + 4, m.z); o.head.copy(o.hips); o.feet[0].copy(o.hips); o.feet[1].copy(o.hips); o.clip.copy(o.hips); }
    view.update(dt, o); if (!st.zoomed && !view.st.first) { st.zoomed = true; view.st.dist = Math.min(view.st.dist, D.watchDist); }   // (the first frame frames the span from the boat to the climber: it is wide, so she is closer by default)
    if (camera.position.y < SEA + 0.7) { camera.position.y = SEA + 0.7; camera.updateMatrixWorld(); }
  }

  const api = {
    get on() { return st.mode !== 'none' || paddle.on; }, paddle, get mode() { return st.mode; }, get npcOn() { return npcOn(); }, st, npc, boat, view, ladders, update, onEnd, board, canBoard, watchStart, watchStop, swimToWall, rowBack, cheer, splash, startSwim, climbOut, bar, P, boatPill, emote, thanks, tip,
    npcStart, npcStop, boatPose, ladderAt, sink, get falling() { return falling(); }, swimBlocked,
    draw(rig, shoes) { if (heroOn() && st.mode !== 'swim' && npcOn()) rig.draw(boatPose, undefined, 1, shoes); },   // the player's figure in the boat while the body in `hero.pose` is Nok's
    onTop() { st.topped = true; setBar(); say(tr('dwsJump'), 12, 'top'); }, get hero() { return hero.s; },
  };
  return api;
}
