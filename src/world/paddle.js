// O5 (owner 2026-12-11, item 5): a kayak you paddle yourself, round the whole island. Two kayaks, one at the beach pier (Basecamp) and one at the Azure dock;
// a pill "Paddle" by either boards it, the stick or WASD paddles it (the way you push, as walking: the camera follows behind), a pill "Get out" at any dock
// (the pier, the Azure dock, the Sunlit Coast anchor) lands you there. The world's edge is open sea: past EDGE.soft the kayak turns back by itself.
// The kayak never goes into the island: the ground under it must be deeper than DRAFT, and the rocks in the water (sea stacks, the arch, the Azure pillars,
// the pier's posts and deck, the boats) are boxes from public/island/markers.json, with the live colliders that stand in water. It slides along what it
// meets, backs off when you pull away, and is pushed back to open water if it ever ends up inside something (never stuck).
// Climb/dws.js makes it and runs it every frame (its `on` covers the kayak, so the island's walk update does not run while you paddle).
import * as THREE from 'three';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { ik2, newPose, JOINTS } from '../char/rig.js';
import { createStep } from '../climb/boardStep.js';   // B5: on and off the kayak on foot
import { groundHeight } from './terrain.js';
import { colliders } from './colliders.js';
import { toon } from '../render/toon.js';
import { makeBubble, kb } from '../ui/bubble.js';
import { S as STR } from '../data/strings.js';
import { t as tr, onLang } from '../data/lang.js';
import { C } from '../config.js';
import { kayakGeo, paddleGeo, KAYAK } from './islandBoat.js';
import { bedAt, walkPosts } from './walkways.js';   // O6: the sea bed under the boardwalk (it passes under the deck) and the deck's posts
import { damp } from '../core/ease.js';

Object.assign(STR.en, { kayak: 'Paddle', kayakOut: 'Get out', kayakHint: 'Steer with the stick or WASD', kayakEdge: 'Open sea: turning back' });
Object.assign(STR.th, { kayak: 'พายเรือ', kayakOut: 'ขึ้นฝั่ง', kayakHint: 'บังคับด้วยจอยหรือ WASD', kayakEdge: 'ทะเลเปิด เรือหันกลับเอง' });

const SEA = C.world.seaLevel, DRAFT = SEA - 0.45, UP = new THREE.Vector3(0, 1, 0), NOMOVE = { x: 0, y: 0, mag: 0, run: false };
export const PADDLE = { speed: 5.2, run: 7.6, back: 1.6, turn: 1.6, accel: 2.2, brake: 3.4, boardRange: 11, landRange: 10, landSpeed: 3, homeAfter: 200 };
// the sea's edge: a circle round the island's middle. Past soft the kayak turns for home; it never gets past hard.
export const EDGE = { c: [2, -20], soft: 380, hard: 420 };
// the docks: berths [x, z, yaw] (yaw: the bow, x = sin, z = cos; bow out to sea), where you stand once you land [x, z, yaw], the zone. home: the kayak kept there.
export const DOCKS = [
  { id: 'pier', zone: 'camp', berth: [[66.2, 235, 0], [60, 240.3, Math.PI / 2]], land: [61.5, 235, -Math.PI / 2], home: 0 },   // O6: at the T end of the pier (its deck is walked: world/walkways.js DECKS)
  { id: 'azure', zone: 'azure', berth: [[247.5, 154, 0], [243.8, 154.6, -0.2]], land: [248, 146.6, Math.PI], home: 1 },
  { id: 'coast', zone: 'coast', berth: [[-135, 206, -Math.PI / 4], [-139.5, 207.5, -Math.PI / 4]], land: [-128.5, 200, Math.PI * 0.75] },
];
// what stands in the water (markers.json objects): boxes, grown by the kayak's half width
const SOLID = /^(SeaStack|SeaArch_Leg|SeaCave|Cliff_Column|Pier_Post|Pier_Deck|Pier_T|FishingBoat|Canoe_Pier|BeachBoulder)/;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createPaddle({ scene, camera, cam, hero, isFree = () => true, rival = () => Infinity, extra = () => null }) {
  const hullGeo = kayakGeo(), mat = toon('vc');
  const boats = [0, 1].map(i => { const m = new THREE.Mesh(hullGeo, mat); m.castShadow = m.receiveShadow = true; m.name = 'kayak'; scene.add(m); const [x, z, yaw] = DOCKS.find(d => d.home === i).berth[0]; return { i, m, x, z, yaw, dock: DOCKS.find(d => d.home === i).id, slot: 0, glide: null }; });
  const oar = new THREE.Mesh(paddleGeo(), mat); oar.castShadow = true; oar.visible = false; oar.name = 'kayak-paddle'; scene.add(oar);
  const step = createStep(), seatedP = newPose(), seatTo = { x: 0, y: 0, z: 0 }, sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  const st = { on: false, k: -1, v: 0, ph: 0, bob: 0, turning: false, edgeTurns: 0, bumps: 0, unstuck: 0, boards: 0, lands: 0, dist: 0, near: null, dock: null, hintT: 0, maxEdge: 0, inLand: 0 };

  // ---------- the water: deep enough, and nothing standing in it
  let boxes = [];
  let boxLoad = null;   // fetched when the game is idle after its first load (or on the first boarding), never inside the timed first load
  const loadBoxes = () => (boxLoad ||= fetch(`${import.meta.env.BASE_URL}island/markers.json`).then(r => r.json()).then(mk => { boxes = Object.entries(mk.objects || {}).filter(([n]) => SOLID.test(n)).map(([n, b]) => ({ n, a: b.min[0], b: b.min[2], c: b.max[0], d: b.max[2] })); st.boxes = boxes.length; }).catch(() => { boxLoad = null; }));
  (window.requestIdleCallback ? cb => requestIdleCallback(cb, { timeout: 6000 }) : cb => setTimeout(cb, 3000))(loadBoxes);
  const grid = new Map(); let gridOf = null, gridN = -1;   // the live colliders that stand in water, by 8 m cell (rebuilt when the set changes)
  function wetColliders() {
    if (gridOf === colliders[0] && gridN === colliders.length + walkPosts().length) return; gridOf = colliders[0]; gridN = colliders.length + walkPosts().length; grid.clear();
    for (const q of [...colliders, ...walkPosts()]) { if (!q || bedAt(q.x, q.z) > SEA + 0.3) continue; const k = `${Math.floor(q.x / 8)},${Math.floor(q.z / 8)}`; (grid.get(k) || grid.set(k, []).get(k)).push(q); }
  }
  const PAD = KAYAK.wid / 2 + 0.15;
  function solid(x, z) {
    if (bedAt(x, z) > DRAFT) return true;   // the island's own ground: the boardwalk's deck is over the water, not in it
    for (const q of boxes) if (x > q.a - PAD && x < q.c + PAD && z > q.b - PAD && z < q.d + PAD) return true;
    const cell = grid.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`); if (cell) for (const q of cell) if (Math.hypot(x - q.x, z - q.z) < q.r + PAD) return true;
    const e = extra(); if (e && Math.hypot(x - e.x, z - e.z) < e.r) return true;   // the rowboat at Azure
    for (const b of boats) if (b.i !== st.k && Math.hypot(x - b.x, z - b.z) < 1.2 && st.on) return true;
    return false;
  }
  // the hull: bow, stern, middle and the two sides of the middle
  function blocked(x, z, yaw) {
    const f = Math.sin(yaw), g = Math.cos(yaw), h = KAYAK.len / 2 - 0.1;
    return solid(x + f * h, z + g * h) || solid(x - f * h, z - g * h) || solid(x, z) || solid(x - g * 0.3, z + f * 0.3) || solid(x + g * 0.3, z - f * 0.3);
  }
  // inside something (a warp, a teleport, a rock that streamed in): the nearest open water round about, then a glide there
  function escape(b) {
    for (let r = 1.5; r <= 24; r += 1.5) for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + r, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r; if (!blocked(x, z, b.yaw)) return [x, z]; }
    return null;
  }

  // ---------- the pills: board (by a kayak at rest), get out (at a dock)
  const pill = makeBubble('', { fill: '#f2b441', onClick: () => (st.on ? land() : board()), seed: 131 }); pill.el.classList.add('kayakpill');
  const tip = makeBubble('', { seed: 133 });
  let pillKey = '';
  const setPill = k => { const h = `<div class="t1">${tr(k)}${kb.on || document.documentElement.dataset.kb ? '<span class="key" data-key="E"></span>' : ''}</div>`; if (h !== pillKey) { pillKey = h; pill.set(h); } };
  onLang(() => { pillKey = ''; });
  function say(key, sec) { st.hint = key; st.hintT = sec; tip.set(`<div style="font-size:16px;font-weight:700;line-height:1.35">${tr(key)}</div>`); }
  const nearBoat = () => { let best = null, bd = PADDLE.boardRange; for (const b of boats) { if (b.glide) continue; const d = Math.hypot(hero.s.x - b.x, hero.s.z - b.z); if (d < bd) { bd = d; best = b; } } return best && { b: best, d: bd }; };
  const canBoard = () => !st.on && isFree() && modes.mode === 'walk' && !modes.uiOpen && !hero.s.busy && !!nearBoat() && groundHeight(hero.s.x, hero.s.z) > SEA - 0.3;
  function nearDock(x, z) { let best = null, bd = PADDLE.landRange; for (const d of DOCKS) { const e = Math.hypot(x - d.berth[0][0], z - d.berth[0][1]); if (e < bd) { bd = e; best = d; } } return best; }
  const canLand = () => st.on && !st.leave && !modes.uiOpen && !!st.dock && Math.abs(st.v) < PADDLE.landSpeed && !st.boarding;

  function board(k) {
    if (!canBoard()) return false; loadBoxes(); const n = nearBoat(), b = k !== undefined ? boats[k] : n.b;
    st.on = true; st.k = b.i; st.v = 0; st.ph = 0; st.turning = false; st.boards++; b.dock = null; oar.visible = true;
    if (blocked(b.x, b.z, b.yaw)) { const e = escape(b); if (e) [b.x, b.z] = e; }
    const from = { x: hero.s.x, y: hero.s.y, z: hero.s.z }; hero.s.vx = hero.s.vz = 0; hero.s.speed = 0; place(0); seatTo.x = b.x; seatTo.z = b.z; seatTo.y = SEA - 0.25;
    st.boarding = step.start(from, seatTo, hero.s.yaw); if (st.boarding) { hero.s.x = from.x; hero.s.z = from.z; hero.s.y = from.y; step.pose(hero.pose); }   // B5: you walk to the seat (up to 11 m), then you paddle
    cam.st.yaw = b.yaw; cam.st.pitch = 0.08; cam.update(1, hero, st.t || 0);
    say('kayakHint', 5); return true;
  }
  function land() {
    if (!canLand()) return false; const d = st.dock, b = boats[st.k];
    const taken = boats.some(o => o !== b && o.dock === d.id && o.slot === 0), slot = taken ? 1 : 0, [bx, bz, by] = d.berth[slot];
    b.glide = { from: [b.x, b.z, b.yaw], to: [bx, bz, by], t: 0 }; b.dock = d.id; b.slot = slot;
    st.v = 0; st.lands++; st.lastLand = d.id; oar.visible = false; tip.show(false); st.hintT = 0;
    const [x0, z0, yaw] = d.land, s = hero.s, keep = { x: s.x, y: s.y, z: s.z, yaw: s.yaw }; hero.teleport(x0, z0, yaw); const x = s.x, z = s.z; Object.assign(s, keep);   // (where the world puts you at the dock: the walk ends on that spot)
    st.leave = { x, z, yaw, k: st.k }; seatTo.x = x; seatTo.z = z; seatTo.y = groundHeight(x, z); seatFrom(b);
    if (!step.start({ x: hero.s.x, y: hero.s.y, z: hero.s.z }, seatTo, b.yaw)) finishLand();   // B5: on foot to the dock (up to 10 m), not a jump
    return true;
  }
  const seatFrom = b => { hero.s.x = b.x; hero.s.z = b.z; };
  function finishLand() {
    const q = st.leave; st.leave = null; st.on = false; st.k = -1; st.v = 0;
    hero.teleport(q.x, q.z, q.yaw); hero.s.y = groundHeight(hero.s.x, hero.s.z); hero.s.speed = 0; hero.update?.(0, NOMOVE, cam.st.yaw);
  }
  // B5: the walk to the seat or off it: the walking pose, easing into (or out of) the seated one over the last (first) part of the way
  function stepFrame(dt, t) {
    const out = !!st.leave, going = step.advance(dt, seatTo, t), k = Math.min(1, step.S.t / step.S.T);
    place(dt); for (const j of JOINTS) seatedP[j].copy(hero.pose[j]);   // (place wrote the seated pose into the hero's: keep it, then lay the walking pose over it)
    step.pose(hero.pose); const w = out ? 1 - sstep(k / 0.3) : sstep((k - 0.6) / 0.4);   // w: the share of the seated pose
    for (const j of JOINTS) hero.pose[j].lerp(seatedP[j], w);
    hero.s.x = step.sim.x; hero.s.z = step.sim.z; hero.s.y = step.sim.y; hero.s.yaw = step.sim.yaw; hero.s.speed = step.sim.speed; hero.s.vx = hero.s.vz = 0;
    if (out) { cam.st.yaw += wrap(st.leave.yaw - cam.st.yaw) * damp(3, dt); cam.st.pitch += (0 - cam.st.pitch) * damp(3, dt); }
    cam.update(dt, hero, t); if (!going) { if (out) finishLand(); else st.boarding = false; }
  }
  input.on('key', c => {
    if (c !== 'KeyE') return;
    if (st.on) { if (pill.visible) land(); return; }
    if (pill.visible && canBoard() && nearBoat().d <= rival()) board();
  });

  // ---------- one frame of paddling
  const F = new THREE.Vector3(), R = new THREE.Vector3(), Pc = new THREE.Vector3(), dir = new THREE.Vector3(), V = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  const hp = new THREE.Vector3(), pole = new THREE.Vector3();
  function steer(dt) {
    const b = boats[st.k], mv = modes.uiOpen ? NOMOVE : input.move();
    let want = b.yaw, target = 0;
    if (mv.mag > 0) {
      const cy = cam.st.yaw, fx = Math.sin(cy), fz = Math.cos(cy), rx = -fz, rz = fx;
      want = Math.atan2(fx * mv.y + rx * mv.x, fz * mv.y + rz * mv.x); const diff = wrap(want - b.yaw);
      // pulled back (towards the camera, behind the stern): back-paddle, the stern steered the way you pull; else forward, faster the more the bow points that way
      if (Math.abs(diff) > 2.3) { want = wrap(want + Math.PI); target = -PADDLE.back * mv.mag; }
      else target = (mv.run ? PADDLE.run : PADDLE.speed) * mv.mag * Math.max(0, Math.cos(diff)) ** 0.7;
    }
    // the edge of the world: turn back for the island by itself, at paddling pace, until the bow points home
    const ex = b.x - EDGE.c[0], ez = b.z - EDGE.c[1], ed = Math.hypot(ex, ez), home = Math.atan2(-ex, -ez); st.edge = ed; st.maxEdge = Math.max(st.maxEdge, ed);
    if (!st.turning && ed > EDGE.soft && Math.cos(wrap(b.yaw - home)) < 0.35) { st.turning = true; st.edgeTurns++; say('kayakEdge', 3); }
    if (st.turning) { want = home; target = Math.max(Math.abs(wrap(b.yaw - home)) < 0.6 ? 3 : 1.2, target); if (ed < EDGE.soft - 20) st.turning = false; }   // (it paddles itself 20 m back in: holding the stick out to sea does not fight it)
    // turning: not into a rock (unless it is turning out of one)
    const d = wrap(want - b.yaw), rate = PADDLE.turn * (st.turning ? 0.8 : 1) * (0.55 + 0.45 * Math.min(1, Math.abs(st.v) / 3 + (mv.mag > 0 ? 0.6 : 0)));
    if (mv.mag > 0 || st.turning) { const ny = b.yaw + Math.sign(d) * Math.min(Math.abs(d), rate * dt); if (!blocked(b.x, b.z, ny) || blocked(b.x, b.z, b.yaw)) b.yaw = wrap(ny); }
    st.v += Math.max(-PADDLE.brake * dt, Math.min(PADDLE.accel * dt, target - st.v));
    return mv.mag > 0 || st.turning;
  }
  function move(dt) {
    const b = boats[st.k]; wetColliders();
    if (blocked(b.x, b.z, b.yaw)) {   // never stuck: out to the nearest open water
      const e = escape(b); st.inLand++; if (e) { b.x += (e[0] - b.x) * damp(4, dt); b.z += (e[1] - b.z) * damp(4, dt); if (Math.hypot(e[0] - b.x, e[1] - b.z) < 0.05) { b.x = e[0]; b.z = e[1]; } st.unstuck++; } st.v *= 0.5; return;
    }
    const step = st.v * dt; if (Math.abs(step) < 1e-5) return;
    // straight on; else glance off what it meets: slide along it (the hull kept, or eased round towards the slide), else a sideways nudge off it
    const go = (a, k, hy) => { const nx = b.x + Math.sin(a) * step * k, nz = b.z + Math.cos(a) * step * k; if (blocked(nx, nz, hy)) return false; st.dist += Math.hypot(nx - b.x, nz - b.z); b.x = nx; b.z = nz; b.yaw = wrap(hy); return true; };
    let ok = go(b.yaw, 1, b.yaw);
    for (const a of [0.25, 0.5, 0.8, 1.1, 1.4]) { if (ok) break; for (const sg of [1, -1]) { const turn = sg * Math.min(a, 1.2) * dt * 2; if (go(b.yaw + sg * a, Math.cos(a), b.yaw) || go(b.yaw + sg * a, Math.cos(a), b.yaw + turn)) { ok = true; st.slides = (st.slides | 0) + 1; break; } } }
    if (!ok) for (const sg of [1, -1]) { const a = b.yaw + sg * Math.PI / 2, nx = b.x + Math.sin(a) * 0.04, nz = b.z + Math.cos(a) * 0.04; if (!blocked(nx, nz, b.yaw)) { b.x = nx; b.z = nz; break; } }
    if (!ok) { st.v *= 0.3; st.bumps++; }
    // never past the hard edge
    const ex = b.x - EDGE.c[0], ez = b.z - EDGE.c[1], ed = Math.hypot(ex, ez); if (ed > EDGE.hard) { b.x = EDGE.c[0] + ex / ed * EDGE.hard; b.z = EDGE.c[1] + ez / ed * EDGE.hard; }
  }
  // the paddler: seated, legs out, both hands on the paddle; strokes left and right while it moves
  function place(dt) {
    const b = boats[st.k], f = Math.sin(b.yaw), g = Math.cos(b.yaw); F.set(f, 0, g); R.set(-g, 0, f);
    const y = SEA + st.bob, P = hero.pose, sy = y + 0.24;
    P.hips.set(b.x + f * KAYAK.seat, sy + 0.14, b.z + g * KAYAK.seat);
    P.tail.copy(P.hips).addScaledVector(F, -0.18).addScaledVector(UP, 0.06);
    const lean = Math.min(0.08, Math.abs(st.v) * 0.012);
    P.chest.copy(P.hips).addScaledVector(UP, 0.42).addScaledVector(F, 0.05 + lean);
    P.neck.copy(P.chest).addScaledVector(UP, 0.17).addScaledVector(F, 0.02);
    P.head.copy(P.neck).addScaledVector(UP, 0.17).addScaledVector(F, 0.04);
    for (const k of ['l', 'r']) {
      const sd = k === 'l' ? 1 : -1;
      hp.copy(P.hips).addScaledVector(R, sd * 0.1); P[k + 'Foot'].copy(P.hips).addScaledVector(F, 0.86).addScaledVector(R, sd * 0.15); P[k + 'Foot'].y = sy + 0.04;
      pole.copy(UP).addScaledVector(R, sd * 0.4); ik2(hp, P[k + 'Foot'], 0.46, 0.46, pole, P[k + 'Knee']);
      P[k + 'Sh'].copy(P.chest).addScaledVector(R, sd * 0.2).addScaledVector(UP, -0.07);
    }
    // the paddle: across the body, the shaft tipped to the side whose blade is in the water, pulled back along the hull
    const ph = st.ph, s = Math.sin(ph), c = Math.cos(ph), a = st.stroke;
    dir.copy(R).addScaledVector(UP, 0.5 * s * a).addScaledVector(F, 0.28 * c * a).normalize();
    Pc.copy(P.chest).addScaledVector(F, 0.36 + 0.1 * c * a).addScaledVector(UP, -0.16).addScaledVector(R, -0.12 * s * a);
    for (const k of ['l', 'r']) {
      const sd = k === 'l' ? 1 : -1; P[k + 'Hand'].copy(Pc).addScaledVector(dir, sd * 0.34);
      pole.copy(F).multiplyScalar(-0.5).addScaledVector(R, sd * 0.6).addScaledVector(UP, -0.3); ik2(P[k + 'Sh'], P[k + 'Hand'], 0.39, 0.39, pole, P[k + 'El']);
    }
    oar.position.copy(Pc); oar.quaternion.setFromUnitVectors(X, dir);
    // the island follows the paddler: zones stream, the camera follows behind (hero.s is the seat)
    hero.s.x = b.x; hero.s.z = b.z; hero.s.y = SEA - 0.25; hero.s.yaw = b.yaw; hero.s.speed = Math.abs(st.v) > 0.3 ? Math.max(0.7, Math.abs(st.v)) : 0; hero.s.vx = f * st.v; hero.s.vz = g * st.v;
  }
  function drawBoat(b, t) {
    const roll = Math.sin(t * 1.3 + b.i) * 0.03 + (st.k === b.i ? Math.sin(st.ph) * 0.03 * st.stroke : 0);
    b.m.position.set(b.x, SEA + 0.02 + Math.sin(t * 1.7 + b.i * 2) * 0.03, b.z); b.m.rotation.set(Math.sin(t * 1.1 + b.i) * 0.015, b.yaw, roll, 'YXZ');
  }

  function update(dt, t) {
    st.t = t;
    for (const b of boats) {
      if (b.glide) { const G = b.glide; G.t = Math.min(1, G.t + dt / 0.9); const k = G.t * G.t * (3 - 2 * G.t); b.x = G.from[0] + (G.to[0] - G.from[0]) * k; b.z = G.from[1] + (G.to[1] - G.from[1]) * k; b.yaw = G.from[2] + wrap(G.to[2] - G.from[2]) * k; if (G.t >= 1) b.glide = null; }
      // a kayak left at someone else's dock goes home once you are far from it (so each dock has its own when you get there)
      if (!st.on || b.i !== st.k) { const H = DOCKS.find(d => d.home === b.i); if (b.dock !== H.id && Math.hypot(hero.s.x - b.x, hero.s.z - b.z) > PADDLE.homeAfter) { const busy = boats.some(o => o !== b && o.dock === H.id && o.slot === 0); b.slot = busy ? 1 : 0; [b.x, b.z, b.yaw] = H.berth[b.slot]; b.dock = H.id; b.glide = null; st.homed = (st.homed | 0) + 1; } }
    }
    if (st.on && step.S.on) { stepFrame(dt, t); st.stroke = 0; }
    else if (st.on) {
      const b = boats[st.k], driving = steer(dt); move(dt);
      st.stroke += ((driving || Math.abs(st.v) > 0.4 ? 1 : 0) - st.stroke) * damp(4, dt);
      st.ph += dt * (2.4 + Math.abs(st.v) * 0.35) * (driving ? 1 : 0.25) * Math.sign(st.v || 1);
      st.bob = Math.sin(t * 1.7) * 0.03; place(dt); cam.update(dt, hero, t);
      st.dock = nearDock(b.x, b.z);
    } else st.stroke = 0;
    for (const b of boats) drawBoat(b, t);
    // the pill: board, or get out at a dock
    const show = st.on ? canLand() && !step.S.on : canBoard() && nearBoat().d <= rival() + 0.01;
    if (show) { setPill(st.on ? 'kayakOut' : 'kayak'); pill.show(true); const b = st.on ? boats[st.k] : nearBoat().b; V.set(b.x, SEA + (st.on ? 2.3 : 1.6), b.z); pill.place(V, camera); } else pill.show(false);
    if (st.hintT > 0) { st.hintT -= dt; if (!st.on) st.hintT = 0; if (!tip.visible && st.hintT > 0) tip.show(true); if (tip.visible) { V.set(hero.s.x, SEA + 2.9, hero.s.z); tip.place(V, camera); } if (st.hintT <= 0) tip.show(false); } else if (tip.visible) tip.show(false);
  }
  st.stroke = 0;
  function reset() {   // (debug, tests) off the water, every kayak at its home berth
    step.S.on = false; st.leave = null; st.boarding = false;
    if (st.on) { st.on = false; st.k = -1; st.v = 0; oar.visible = false; tip.show(false); }
    for (const b of boats) { const H = DOCKS.find(d => d.home === b.i); [b.x, b.z, b.yaw] = H.berth[0]; b.dock = H.id; b.slot = 0; b.glide = null; }
  }
  return { reset, st, boats, oar, update, board, land, canBoard, canLand, blocked, solid, nearBoat, pill, tip, DOCKS, EDGE, get on() { return st.on; }, get boat() { return st.on ? boats[st.k] : null; } };
}
