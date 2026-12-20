// G-I3b2: deep water solo at the Azure Cliffs (owner 2026-12-09 "DWS, where you can ride a boat out to watch, or climb yourself"). Nobody gets hurt.
//  - the sea is the floor: a fall (or the jump from the top) ends in a splash, a short sink, and a swim to the nearest rope ladder, where you climb out (swim mode);
//  - D1 (owner 2026-12-14): the walls rise from deep water (world/dwsCliffs.js): you swim to a buoy and climb on from the water; the climbing camera stands back and looks down
//    past you to the sea; a fall is the show (arms and legs going, then feet first; a splash by the height, the height on a label, the highest kept in the save);
//  - the boat (world/islandBoat.js): pill "Take the boat" at the mooring rows you out to a spot off the cliffs; there: Watch (the free orbit camera of the belay, climb/belayCam.js),
//    Swim to the wall (climb it yourself), Row back. One NPC climber (Nok) does laps on the routes while you watch, and a Cheer (pill or H) calls to her;
//  - always open: there is no captain until G-I3c.
// The climbing itself is the existing boulder mode on the cliff's holds (world/dwsCliffs.js, island.json routes of kind 'dws'); this file owns what happens around it.
// Loaded with the cliffs as the lazy Azure chunk (world/azure.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { lens, screenToRay } from '../render/lens.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { ik2, newPose, JOINTS } from '../char/rig.js';
import { walkPose } from '../char/walk.js';
import { groundHeight } from '../world/terrain.js';
import { toon } from '../render/toon.js';
import { makeBubble, makeLabel } from '../ui/bubble.js';
import { inkEl } from '../ui/ink.js';
import { t as tr, onLang } from '../data/lang.js';
import { load, save } from '../core/save.js';
import { createBelayCam } from './belayCam.js';
import { slipAt } from './nokPlan.js';
import { damp } from '../core/ease.js';
import { createStep } from './boardStep.js';   // B5: on and off the boat on foot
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

export function createDws({ scene, group, camera, cam, hero, climb, routes, gear, isLive, ladders = D.ladders.map(z => [D.ladderX, z]), onSwim = null, blocked = () => false, onLook = () => false }) {
  const nok = climb.nok, S = nok.S, ps = nok.pose, dbg = climb.debug;
  const boat = createBoat(); group.add(boat.group);
  const lad = new THREE.Mesh(mergeGeometries(ladders.map(([x, z]) => ladderGeo(x, z))), toon('vc')); lad.castShadow = true; group.add(lad);
  const st = { mode: 'none', splashed: false, sinkT: -1, depth: 0, out: 0, cheer: 0, reply: 0, fade: 0, lap: 0, hint: '', hintT: 0, near: false, swims: 0, outs: 0, lastLadder: -1, rows: 0, watched: 0, climbs: 0, route: null };
  const step = createStep(), landTo = { x: 0, y: 0, z: 0 };   // B5: the walk to the seat and from it to the shore
  const boatPose = newPose(), seat = new THREE.Vector3(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), sim = { x: 0, y: 0, z: 0, yaw: 0, phase: 0, speed: 0, t: 0 };
  const view = createBelayCam(camera);
  // O5: the kayaks (pier, Azure dock). Its pill and the rowboat's share E: the nearer one takes it. The rowboat is a rock to the kayak.
  const paddle = createPaddle({ scene, camera, cam, hero, isFree: () => st.mode === 'none' && !mine() && dbg.phase === 'idle',
    rival: () => (boatPill.visible ? Math.hypot(hero.s.x - D.boat.moor[0], hero.s.z - D.boat.moor[1]) : Infinity), extra: () => ({ x: boat.S.x, z: boat.S.z, r: 2.6 }) });

  // ---------- the splash: two rings and a spray of droplets (one instanced mesh), pooled
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }), ringGeo = new THREE.RingGeometry(0.4, 0.55, 28).rotateX(-Math.PI / 2);
  const rings = [0, 1].map(() => { const m = new THREE.Mesh(ringGeo, ringMat.clone()); m.visible = false; m.renderOrder = 3; scene.add(m); return m; });
  const NDROP = 40, drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), NDROP); drops.frustumCulled = false; drops.visible = false; scene.add(drops);
  const fx = { t: 99, x: 0, z: 0, big: 1, v: Array.from({ length: NDROP }, () => ({ vx: 0, vy: 0, vz: 0 })) }, M4 = new THREE.Matrix4();
  function splash(x, z, big = 1) {
    Object.assign(fx, { t: 0, x, z, big, n: Math.min(NDROP, Math.round(8 + 14 * big)) }); for (const d of fx.v) { const a = Math.random() * 6.283, r = 0.6 + Math.random() * 1.6 * big; d.vx = Math.cos(a) * r; d.vz = Math.sin(a) * r; d.vy = 3 + Math.random() * 3.2 * big; }
    st.splashes = (st.splashes | 0) + 1; st.lastSplash = { x, z };
  }
  function fxUpdate(dt) {
    if (fx.t > 1.6) { if (drops.visible) { drops.visible = false; rings.forEach(r => { r.visible = false; }); } return; }
    fx.t += dt; drops.visible = true;
    rings.forEach((r, i) => { const k = (fx.t - i * 0.18) / 1.1; r.visible = k > 0 && k < 1; if (!r.visible) return; r.position.set(fx.x, SEA + 0.03, fx.z); r.scale.setScalar((0.5 + 5.5 * Math.sqrt(k)) * fx.big); r.material.opacity = 0.8 * (1 - k); });
    fx.v.forEach((d, i) => { const y = d.vy * fx.t - 4.9 * fx.t * fx.t, on = y > -0.05 && i < fx.n, k = on ? 0.65 + 0.5 * fx.big : 0; M4.makeScale(k, k * 1.3, k).setPosition(fx.x + d.vx * fx.t, SEA + Math.max(0, y), fx.z + d.vz * fx.t); drops.setMatrixAt(i, M4); });
    drops.instanceMatrix.needsUpdate = true;
  }

  // ---------- the floor of a route's fall is the sea (the sand ledge in front of the cliffs does not catch you), and it sinks a little after the splash
  const falling = () => { const p = dbg.phase; return p === 'fall' || p === 'fallend'; };
  const sink = () => (st.sinkT < 0 ? 0 : D.sinkDepth * sstep(st.sinkT / D.sink));
  const dwsWalls = routes.map(r => climb.walls[r.id]).filter(Boolean);
  for (const w of dwsWalls) w.floor = (x, z) => (falling() ? SEA - sink() : groundHeight(x, z));
  const mine = () => !!S.wall?.b.dws;

  // ---------- D1: bubbles over a splash, and the drops a wet head flings off (one instanced mesh: each at p + v t - g t^2, growing and popping in its own window)
  const NB = 26, bubs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial({ color: '#dffaf6', transparent: true, opacity: 0.85, depthWrite: false }), NB); bubs.frustumCulled = false; bubs.visible = false; bubs.renderOrder = 4; scene.add(bubs);
  const bfx = { t: 99, v: Array.from({ length: NB }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, at: 0, life: 0, r: 0 })) };
  function bubbles(x, z, big) { bfx.t = 0; for (const b of bfx.v) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * 0.8 * big; Object.assign(b, { x: x + Math.cos(a) * d, y: SEA + 0.05, z: z + Math.sin(a) * d, vx: 0, vy: 0, vz: 0, g: 0, at: 0.2 + Math.random() * 1.6, life: 0.45, r: 0.5 + Math.random() * big }); } }
  function fling(p) { bfx.t = 0; bfx.v.forEach((b, i) => { const a = i / NB * 6.283 + Math.random(), sp = 0.7 + Math.random() * 1.1; Object.assign(b, { x: p.x, y: p.y + 0.08, z: p.z, vx: Math.cos(a) * sp, vy: 0.6 + Math.random(), vz: Math.sin(a) * sp, g: 4.9, at: Math.random() * 0.7, life: 0.45, r: 0.35 }); }); }
  function bubUpdate(dt) {
    if (bfx.t > 2.4) { bubs.visible = false; return; }
    bfx.t += dt; bubs.visible = true;
    bfx.v.forEach((b, i) => { const t = bfx.t - b.at, on = t > 0 && t < b.life, k = on ? b.r * Math.sin(t / b.life * Math.PI) : 0; M4.makeScale(k, k, k).setPosition(b.x + b.vx * t, b.y + b.vy * t - b.g * t * t, b.z + b.vz * t); bubs.setMatrixAt(i, M4); });
    bubs.instanceMatrix.needsUpdate = true;
  }

  // ---------- D1: the climbing camera (climb/climbCam.js asks the wall for it: r.eye) stands back over the water and looks down past you; in a fall it goes down with the body
  const Kc = D.cam, aimAt = new THREE.Vector3(), mtx = new THREE.Matrix4(), fall = { on: false, t: 0, y: 0, T: 0.45, from: new THREE.Vector3(), fromAt: new THREE.Vector3(), at: new THREE.Vector3(), anchor: new THREE.Vector3() };
  function eye(c, pos, quat) {
    const w = c.wall, tall = camera.aspect < 1;
    if (fall.on) {
      const h = hero.pose.hips, k = sstep(fall.t / fall.T);
      V.copy(fall.anchor).addScaledVector(w.front, fall.dist).addScaledVector(w.right, fall.side); V.y = Math.max(SEA + Kc.low, h.y + fall.up);
      pos.copy(fall.from).lerp(V, k); aimAt.copy(fall.fromAt).lerp(h, k); aimAt.y = Math.max(SEA + 0.1, aimAt.y);
    } else {
      const p = climbSpot(w, tall); pos.copy(c.focus).addScaledVector(w.front, p.dist).addScaledVector(w.right, p.side); pos.y = Math.max(SEA + Kc.low, c.focus.y + p.up);
      aimAt.copy(c.focus); aimAt.y += Kc.aim; fall.at.copy(aimAt);
    }
    mtx.lookAt(pos, aimAt, UP); quat.setFromRotationMatrix(mtx);
  }
  // where a camera stands off a wall: the sea stacks rise a few metres out from some lines, so try the usual place first and then nearer and to the other side, and keep the
  // one with a clear line to you (and to the water below) and no stack filling a side of the picture. Picked once: per wall for climbing, per fall for falling.
  // The rays go through our own list of the triangles round the lines (the stacks in the island's far mesh, the cliffs), made once with the chunk: against the whole
  // island mesh the first press of a climb took an 85 ms frame.
  const ray = new THREE.Ray(), eyeAt = new THREE.Vector3(), seeAt = new THREE.Vector3(), look = new THREE.Vector3(), hitAt = new THREE.Vector3(), AREA = new THREE.Box3(new THREE.Vector3(222, SEA - 0.5, 15), new THREE.Vector3(295, 60, 160));
  let soup = null;
  function triangles() {
    if (soup) return soup;
    // B5: the far mesh is drawn tile by tile (an index of the tiles in view, world/islandBackdrop.js cull): the list is of all of it (its own raycast does the same), not of the tiles in view when it is first made
    soup = []; const meshes = new Set(), add = o => { if (o.isMesh && /^(islandBackdrop|cliffs-azure|rock-dws)$/.test(o.name)) meshes.add(o); }; scene.traverse(add); group.traverse(add);
    for (const o of meshes) {
      o.updateWorldMatrix(true, false);
      const pos = o.geometry.attributes.position, ix = o.name === 'islandBackdrop' ? null : o.geometry.index, n = ix ? ix.count : pos.count, T = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], box = new THREE.Box3();
      for (let i = 0; i + 2 < n; i += 3) {
        for (let k = 0; k < 3; k++) T[k].fromBufferAttribute(pos, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld);
        box.setFromPoints(T); if (box.intersectsBox(AREA)) soup.push({ a: T[0].clone(), b: T[1].clone(), c: T[2].clone(), box: box.clone(), steep: Math.abs(look.subVectors(T[1], T[0]).cross(hitAt.subVectors(T[2], T[0])).normalize().y) < 0.7 });
      }
    }
    return soup;
  }
  // the nearest triangle of the list a ray meets before far (null: none). Only those whose box meets the ray's own box are tried.
  const seg = new THREE.Box3(), endAt = new THREE.Vector3(), probe = new THREE.PerspectiveCamera(), aimP = new THREE.Vector3();
  let local = [];   // what any ray of this pick could reach (set by place)
  const hit = (from, dir, near, far) => {
    ray.set(from, dir); seg.makeEmpty().expandByPoint(from).expandByPoint(endAt.copy(from).addScaledVector(dir, far));
    let best = null, at = far;
    for (const q of local) if (seg.intersectsBox(q.box) && ray.intersectTriangle(q.a, q.b, q.c, true, hitAt)) { const d = hitAt.distanceTo(from); if (d >= near && d < at) { at = d; best = q; } }
    return best;
  };
  // the share of the picture that steep rock in front of you takes, from eyeAt: a grid of rays through the lens (8 x 5)
  function cover() {
    probe.copy(camera, false); probe.position.copy(eyeAt); probe.lookAt(aimP); probe.updateMatrixWorld();
    const far = eyeAt.distanceTo(seeAt) - 1.5; let n = 0;
    for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) { const r = screenToRay((i + 0.5) / 8 * lens.size.w, (j + 0.5) / 5 * lens.size.h, probe); if (hit(r.origin, r.direction, 0.1, far)?.steep) n++; }
    return n / 40;
  }
  // pts: the heights to judge; aimUp: what the camera looks at, over each of them
  function place(w, pts, d0, sideAmt, up, aimUp) {
    // an eye stands within R of its point and a ray ends within R of the eye: nothing outside 2R of the points can be met
    const R = Math.hypot(d0, sideAmt * 1.6, up + 1.3) + 1, reach = new THREE.Box3().setFromPoints(pts).expandByScalar(2 * R); local = triangles().filter(q => q.box.intersectsBox(reach));
    let best = null;
    // the usual place first, then nearer, to the other side, further round, higher or lower: the first with a clean picture at every height wins, else the least bad
    for (const h of [up, up + 1.3, 0.6]) for (const k of [1, 0.8, 0.62]) for (const q of [1, -1, 0, 1.6, -1.6]) {
      const dist = d0 * k, side = -(w.b.side || 1) * sideAmt * q; let n = 0, clean = true;
      for (const a of pts) {
        eyeAt.copy(a).addScaledVector(w.front, dist).addScaledVector(w.right, side); eyeAt.y = Math.max(SEA + Kc.low, a.y + h); seeAt.copy(a); seeAt.y += 0.4; aimP.copy(a); aimP.y = Math.max(SEA + 0.1, a.y + aimUp);
        look.subVectors(eyeAt, seeAt); const L = look.length(), blocked = !!hit(seeAt, look.normalize(), 0.9, L), c = cover();
        if (blocked || c > 0.06) clean = false;
        n += (blocked ? 3 : 0) + Math.max(0, c - 0.06) * 20 + c;
        if (best && n >= best.n) break;
      }
      if (!best || n < best.n - 1e-6) best = { dist, side, up: h, n };
      if (clean) return best;
    }
    return best;
  }
  const spots = new Map();   // climbing: by wall and screen shape
  function climbSpot(w, tall) {
    const key = w.b.id + (tall ? 'p' : ''); let p = spots.get(key);
    if (!p) {   // tried low, half way and high on the line (the face comes a long way out on the steep ones)
      const b = w.b; b.mesh.updateWorldMatrix(true, false); const pts = [2.5, b.h * 0.5, b.h - 2].map(h => b.mesh.localToWorld(b.dev.point(0, h, new THREE.Vector3())).addScaledVector(w.front, 0.7));
      spots.set(key, p = place(w, pts, tall ? Kc.distPortrait : Kc.dist, Kc.side, Kc.up, Kc.aim));
    }
    return p;
  }
  {
    const todo = [() => triangles(), ...dwsWalls.flatMap(w => [false, true].map(tall => () => climbSpot(w, tall)))], next = () => { todo.shift()?.(); if (todo.length) setTimeout(next, 30); };
    setTimeout(next, 30);
  }
  // the body in the air (climb/climber.js, after the ragdoll has placed it: r.show): arms and legs going, then, near the water, feet first with the arms up; a jump from the top is a star first
  const want = newPose(), rt = new THREE.Vector3(), PARTS = ['chest', 'neck', 'head', 'tail', 'lSh', 'rSh', 'lHand', 'rHand', 'lFoot', 'rFoot'];
  function fallShow(pose, dt, jumped) {
    if (!fall.on || !(dt > 0)) return;
    st.jumped = jumped; const h = pose.hips, above = h.y - SEA, vy = (fall.y - h.y) / dt; fall.y = h.y; fall.t += dt;
    if (above < 0.15) return;   // in the water: the ragdoll's own
    const tw = (-vy + Math.sqrt(vy * vy + 19.6 * above)) / 9.8, tuck = sstep((0.55 - tw) / 0.25), star = jumped ? (1 - tuck) * sstep((fall.t - 0.1) / 0.2) : 0, a = sstep(fall.t / 0.18), ph = fall.t * 11, f = S.wall.front; rt.set(-f.z, 0, f.x);
    const set = (v, o, side, up, fwd) => v.copy(o).addScaledVector(rt, side).addScaledVector(UP, up).addScaledVector(f, fwd);
    set(want.chest, h, 0, 0.36, 0.02); set(want.neck, h, 0, 0.56, 0.03); set(want.head, h, 0, 0.73, 0.05); set(want.tail, h, 0, -0.1, -0.04);
    for (const [k, sd, off] of [['l', -1, 0], ['r', 1, Math.PI]]) {
      const sh = set(want[k + 'Sh'], h, sd * 0.2, 0.5, 0), hd = want[k + 'Hand'], ft = want[k + 'Foot'], c = Math.cos(ph + off), s = Math.sin(ph + off);
      const mix = (flail, open, feetFirst) => (flail * (1 - star) + open * star) * (1 - tuck) + feetFirst * tuck;
      set(hd, sh, sd * mix(0.34 + 0.18 * c, 0.5, -0.08), mix(0.48 * s, 0.5, 0.74), mix(0.42 * c, 0.02, 0.04));
      set(ft, h, sd * mix(0.17, 0.48, 0.07), mix(-0.74 + 0.2 * s, -0.74, -0.9), mix(0.34 * c, 0, 0.02));
    }
    for (const j of PARTS) pose[j].lerp(want[j], a);
    for (const [k, sd] of [['l', -1], ['r', 1]]) {
      ik2(pose[k + 'Sh'], pose[k + 'Hand'], 0.39, 0.39, V.copy(rt).multiplyScalar(sd).addScaledVector(UP, -0.3), pose[k + 'El']);
      ik2(pose.hips, pose[k + 'Foot'], 0.46, 0.46, V.copy(f).addScaledVector(rt, sd * 0.3), pose[k + 'Knee']);
    }
  }
  for (const r of routes) { r.eye = eye; r.show = fallShow; }

  // ---------- Nok's laps (the climber body is hers: climb.nok, drawn with the hero's pose, the figure in the boat is the player)
  const npc = { state: 'off', t: 0, B: null, route: null, laps: 0, falls: 0, tops: 0, ctl: { quiet: true, shape() {} }, log: [] };
  const holdsOf = () => npc.B.w.holds, slotOf = (hold, k) => { const sl = hold.slots; if (sl.length < 2) return 0; if (sl[0][0] !== sl[1][0]) return k === 'L' ? 0 : 1; const o = S.hands[k === 'L' ? 'R' : 'L']; return o.hold === hold && o.slot === 0 ? 1 : 0; };
  const isOn = h => h.state === 'grip' || h.state === 'snap', KB = C.belay.pace, tgt = new THREE.Vector3();
  function npcStart() {
    if (modes.mode !== 'walk' || dbg.phase !== 'idle') return false;
    const id = ORDER[npc.laps % ORDER.length], w = climb.walls[id], r = routes.find(q => q.id === id); if (!w || !r) return false;
    const n = w.holds.length, gi = Math.max(0, r.gi ?? 0);
    npc.B = { w, id, move: null, wait: KB.wait, second: null, topT: 0, willFall: Math.random() < D.npc.fall * (1 + gi / 4), fallAt: slipAt(n, Math.random()), fell: false, atTop: false };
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
    boat.seat(seat);
    if (step.S.on) {   // B5: stepping in (the seat is the goal, the boat waits) or out (the shore is): a walk with a hop, never a jump
      const land = st.mode === 'land'; step.advance(dt, land ? landTo : seat, t); const e = sstep(step.S.t / step.S.T);
      placeHero(step.sim, step.sim.yaw); hero.s.y = step.sim.y - B_DECK() * (land ? 1 - e : e); hero.s.speed = step.sim.speed; step.pose(boatPose); return;
    }
    sim.x = seat.x; sim.y = seat.y; sim.z = seat.z; sim.yaw = boat.yaw; sim.phase = 0; sim.speed = 0; sim.t = t;
    placeHero(seat, boat.yaw); walkPose(sim, boatPose);
    // standing on the deck: the feet are where the deck is, not where the sea floor is
    for (const k of ['l', 'r']) { const sd = k === 'l' ? 1 : -1, fx = Math.sin(sim.yaw), fz = Math.cos(sim.yaw); const f = boatPose[k + 'Foot'].set(sim.x + (-fz) * sd * 0.14 + fx * 0.05, sim.y + 0.07, sim.z + fx * sd * 0.14 + fz * 0.05); V.copy(boatPose.hips).addScaledVector(V2.set(-fz, 0, fx), sd * 0.1); ik2(V, f, 0.46, 0.46, V2.set(fx, 0.15, fz), boatPose[k + 'Knee']); }
    if (st.cheer > 0) { const k = Math.sin(Math.min(1, (D_cheer() - st.cheer) / 0.25) * Math.PI / 2), w = Math.sin(t * 14) * 0.08; const sh = boatPose.rSh; boatPose.rHand.copy(sh).addScaledVector(UP, 0.5 * k).add(V.set(Math.cos(sim.yaw) * (0.1 + w) * k, 0, -Math.sin(sim.yaw) * (0.1 + w) * k)); boatPose.rEl.copy(sh).lerp(boatPose.rHand, 0.5).addScaledVector(V2.set(Math.cos(sim.yaw), 0, -Math.sin(sim.yaw)), -0.12 * k); }
  }
  const D_cheer = () => D.cheer.sec;
  function copyPose(from, to) { for (const j of JOINTS) to[j].copy(from[j]); }

  function ladderAt(x, z) { let best = -1, bd = 1e9; ladders.forEach(([lx, lz], i) => { const d = Math.hypot(x - lx, z - lz); if (d < bd) { bd = d; best = i; } }); return { i: best, d: bd }; }
  const swimBlocked = (x, z) => groundHeight(x, z) > SEA - 0.9 || x < D.swimBox[0] || x > D.swimBox[2] || z < D.swimBox[1] || z > D.swimBox[3] || blocked(x, z);
  function startSwim(x, z, yaw, from = 'fall') {
    for (let k = 0; k < 60 && swimBlocked(x, z); k++) x += 0.4;   // (never start inside the rock or the land: out to sea)
    st.mode = 'swim'; st.depth = from === 'exit' ? 0 : D.sinkDepth; st.out = 0; st.fromSwim = from; st.swims++; st.swimT = 0; st.shake = from === 'fall' || from === 'jump' ? 1.2 : 0; st.flung = false;
    hero.s.x = x; hero.s.z = z; hero.s.yaw = yaw; hero.s.vx = hero.s.vz = 0; hero.s.speed = 0; hero.s.y = SEA - 1.1 - st.depth; hero.s.phase = 0;
    cam.st.yaw = yaw; cam.st.pitch = 0; setBar(); say(tr('dwsSwimHint'), 6); onSwim?.(from);
  }
  function swimUpdate(dt, t) {
    const s = hero.s, mv = modes.uiOpen ? NOMOVE : input.move(), fx = Math.sin(cam.st.yaw), fz = Math.cos(cam.st.yaw), rx = -fz, rz = fx;
    const sp = mv.mag > 0 ? D.swim * Math.min(1, mv.mag > 0.85 ? 1 : mv.mag / 0.85) : 0, tx = (fx * mv.y + rx * mv.x) * sp, tz = (fz * mv.y + rz * mv.x) * sp;
    let ddx = tx - s.vx, ddz = tz - s.vz; const dl = Math.hypot(ddx, ddz), mx = D.swimAcc * dt; if (dl > mx) { ddx *= mx / dl; ddz *= mx / dl; } s.vx += ddx; s.vz += ddz;
    let nx = s.x + s.vx * dt, nz = s.z + s.vz * dt;
    if (swimBlocked(nx, nz)) { if (!swimBlocked(nx, s.z)) nz = s.z; else if (!swimBlocked(s.x, nz)) nx = s.x; else { nx = s.x; nz = s.z; } }
    const moved = Math.hypot(nx - s.x, nz - s.z); s.x = nx; s.z = nz;   // (no collider push-out in the water: the land is swimBlocked, and the footprint circles of the pillars would throw the swimmer about)
    s.speed = Math.min(Math.hypot(s.vx, s.vz), moved / Math.max(dt, 1e-4) + 0.1);
    if (s.speed > 0.2) { const want = Math.atan2(s.vx, s.vz); let d = want - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); s.yaw += Math.sign(d) * Math.min(Math.abs(d), C.walk.turn * dt); }
    st.depth = Math.max(0, st.depth - dt * 1.6); st.swimT += dt;
    s.y = SEA - 1.1 - st.depth + Math.sin(t * 2.1) * 0.03; s.t += dt; s.phase += moved / 1.1 * Math.PI * 2;
    sim.x = s.x; sim.y = s.y; sim.z = s.z; sim.yaw = s.yaw; sim.phase = s.phase * 0.5; sim.speed = Math.min(s.speed * 1.6, 2.2); sim.t = s.t; walkPose(sim, hero.pose);
    { const p = hero.pose, f = Math.sin(s.yaw), g = Math.cos(s.yaw); for (const k of ['l', 'r']) { const sd = k === 'l' ? 1 : -1, kick = Math.max(0, Math.sin(s.t * 6 + (sd > 0 ? 0 : Math.PI))) * 0.18; const ft = p[k + 'Foot'].set(s.x - g * sd * 0.11 - f * 0.1, s.y + 0.07 + kick, s.z + f * sd * 0.11 - g * 0.1); V.copy(p.hips).addScaledVector(V2.set(-g, 0, f), sd * 0.1); ik2(V, ft, 0.46, 0.46, V2.set(f, 0.15, g), p[k + 'Knee']); } }
    if (st.shake > 0 && st.depth < 0.02) {   // D1: up, and a shake of the head
      if (!st.flung) { st.flung = true; fling(hero.pose.head); }
      st.shake -= dt; const k = Math.sin(st.shake * 27) * 0.075 * Math.min(1, st.shake * 2); hero.pose.head.x -= Math.cos(s.yaw) * k; hero.pose.head.z += Math.sin(s.yaw) * k;
    }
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
    const b = i.wall.b, yaw = Math.atan2(-b.front.x, -b.front.z), h = hero.pose.hips;   // (you face the cliff you came off)
    if (i.fell) startSwim(h.x, h.z, yaw, i.jumped ? 'jump' : 'fall'); else startSwim(b.marker.x, b.marker.z, yaw, 'exit');
    return true;
  }
  // D1: onto the holds from the water (the pill by a buoy, or E)
  function climbFrom(id) {
    if (st.mode !== 'swim' || modes.uiOpen) return false;
    st.mode = 'none'; setBar(); modes.enterClimb(id);
    if (dbg.phase === 'idle') { st.mode = 'swim'; return false; }
    st.climbs++; st.shake = 0; return true;
  }
  // B5: the Look button of a route (the camera on the face, tap a hold for a tick) is back, on the buoy's label: from the water, as the route's marker is
  const lookAt = id => st.mode === 'swim' && !modes.uiOpen && onLook(id);
  const tags = new Map(routes.map((r, i) => { const b = makeLabel(r, () => climbFrom(r.id), 61 + i, () => lookAt(r.id), null); b.el.classList.add('dwstag'); return [r.id, b]; }));
  function routeTags() {
    let best = null, bd = D.grab;
    if (st.mode === 'swim' && !modes.uiOpen && modes.mode === 'walk') for (const r of routes) { const d = Math.hypot(hero.s.x - r.marker.x, hero.s.z - r.marker.z); if (d < bd) { bd = d; best = r; } }
    st.route = best?.id ?? null;
    for (const [id, b] of tags) { const on = id === st.route; if (on && !b.visible) b.refresh(); b.show(on); if (on) b.place(V.set(best.marker.x, SEA + 1.6, best.marker.z), camera); }
  }
  // a buoy at the foot of every line: where to swim to
  const buoyGeo = mergeGeometries([paint(new THREE.SphereGeometry(0.26, 8, 6).scale(1, 0.8, 1), '#f2b441'), paint(new THREE.CylinderGeometry(0.27, 0.27, 0.09, 8).translate(0, 0.02, 0), '#e9e2cf'), paint(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 5).translate(0, 0.4, 0), '#6b4f3a'), paint(new THREE.BoxGeometry(0.02, 0.2, 0.3).translate(0, 0.62, 0.15), '#d9683c')]);
  const buoys = new THREE.InstancedMesh(buoyGeo, toon('vc'), routes.length); buoys.name = 'dws-buoys'; buoys.frustumCulled = false; group.add(buoys);
  function buoyUpdate(t) { routes.forEach((r, i) => buoys.setMatrixAt(i, M4.makeRotationY(i * 1.7 + Math.sin(t * 0.7 + i) * 0.3).setPosition(r.marker.x, SEA + 0.06 + Math.sin(t * 1.9 + i * 2.1) * 0.05, r.marker.z))); buoys.instanceMatrix.needsUpdate = true; }
  // the splash: its size by the height (a jump from the top: bigger), the height on a label, the highest kept
  const high = makeBubble('', { fill: '#f2b441', seed: 97 }), highAt = new THREE.Vector3(); high.el.classList.add('splashlb');
  function impact(x, z) {
    const h = st.h0 || 0, big = Math.min(2.3, Math.max(0.7, 0.55 + h / 11)) * (st.jumped ? 1.35 : 1);
    splash(x, z, big); bubbles(x, z, big); st.big = big; st.splashHeights = [...(st.splashHeights || []), h].slice(-8);
    if (npcOn()) return;   // hers: no label
    const m = Math.round(h); st.label = m; st.labelT = 2.8; highAt.set(x, SEA + 1.4, z); high.set(`<div class="t1">${tr('dwsSplash', m)}</div>`);
    const s = load(); if (!(s.highSplash >= m)) { s.highSplash = m; save(s); }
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
  function board() {
    if (!canBoard()) return false; st.mode = 'row'; st.rows++; boat.seat(seat);
    st.rowWait = step.start({ x: hero.s.x, y: hero.s.y, z: hero.s.z }, seat, hero.s.yaw);   // B5: you walk to the seat first; the boat leaves when you are in it
    if (!st.rowWait) boat.row('spot');
    boatFigure(0, 0); st.camTo = Math.atan2(D.boat.spot[0] - hero.s.x, D.boat.spot[1] - hero.s.z); cam.st.pitch = 0.05; if (!st.rowWait) cam.st.yaw = st.camTo; setBar(); return true;
  }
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
    if (c === 'KeyE' && st.mode === 'swim' && st.route) climbFrom(st.route);
    else if (c === 'KeyL' && st.mode === 'swim' && st.route && modes.mode === 'walk') lookAt(st.route);
    else if (c === 'KeyE' && st.mode === 'none' && canBoard() && !hero.s.busy && boatPill.visible && !(paddle.pill.visible && paddle.nearBoat() && paddle.nearBoat().d <= Math.hypot(hero.s.x - D.boat.moor[0], hero.s.z - D.boat.moor[1]))) board();
    else if (st.mode === 'out') { if (c === 'KeyW') watchStart(); else if (c === 'KeyS') swimToWall(); else if (c === 'KeyB') rowBack(); }
    else if (st.mode === 'watch') { if (c === 'KeyH') cheer(); else if (c === 'Escape') watchStop(); else if (c === 'KeyS') swimToWall(); }
  });

  // ---------- one frame (the island's logic calls this before the mode switch; `on` says the hero is mine and the walk update must not run)
  const orbitO = { wall: null, belayer: new THREE.Vector3(), hips: new THREE.Vector3(), head: new THREE.Vector3(), feet: [new THREE.Vector3(), new THREE.Vector3()], clip: new THREE.Vector3(), fall: false, drag: false };
  function update(dt, t) {
    paddle.update(dt, t);   // O5: the kayaks, wherever they are
    if (st.labelT > 0) { st.labelT -= dt; high.show(st.labelT > 0); if (high.visible) high.place(highAt, camera); }
    if (!isLive() && st.mode === 'none') { boatPill.show(false); routeTags(); return; }
    boat.update(dt, t); fxUpdate(dt); bubUpdate(dt); buoyUpdate(t);
    // a body that comes off a route: a little push out from the rock (it leans out over the water), and the show begins
    if (falling() && mine()) { if (!st.launched && dbg.restPoseRd) { st.launched = true; const h = hero.pose.hips, wf = S.wall.front; for (const x of dbg.restPoseRd.pts) x.q.addScaledVector(wf, -D.push / 60);
      Object.assign(fall, { on: true, t: 0, y: h.y }); fall.from.copy(camera.position); fall.fromAt.copy(fall.at); fall.anchor.copy(h); Object.assign(fall, place(S.wall, [1, 0.75, 0.5, 0.25, 0].map(k => SEA + 0.3 + (h.y - SEA - 0.3) * k).map(y => new THREE.Vector3(h.x, y, h.z).addScaledVector(wf, 0.6)), camera.aspect < 1 ? Kc.fallPortrait : Kc.fall, Kc.fallSide, Kc.fallUp, 0));
      fall.T = Math.min(0.9, Math.max(0.45, fall.from.distanceTo(V.copy(h).addScaledVector(wf, fall.dist).addScaledVector(S.wall.right, fall.side).setY(Math.max(SEA + Kc.low, h.y + fall.up))) / 5));   // F4: the way to the falling view takes longer when it is long (in 0.45 s it was 17 cm a frame from a standing start)
      st.h0 = Math.max(0, h.y - SEA); st.jumped = false; } } else st.launched = fall.on = false;
    // the sea is the floor of a fall: the splash, the sink
    if (falling() && mine()) { const h = hero.pose.hips; if (!st.splashed && h.y < SEA + 0.6) { st.splashed = true; st.sinkT = 0; impact(h.x, h.z); } if (st.splashed) st.sinkT += dt; } else { st.splashed = false; st.sinkT = -1; }
    if (st.after && !npcOn() && dbg.phase === 'idle') { const f = st.after; st.after = null; f(); }
    if (st.mode === 'swim' && modes.mode !== 'inspect') swimUpdate(dt, t);   // (B5: while you look at the face, the swimmer waits)
    routeTags();
    if (st.mode === 'row' || st.mode === 'back' || st.mode === 'land' || st.mode === 'out' || st.mode === 'watch') {
      boatFigure(dt, t); if (!npcOn()) copyPose(boatPose, hero.pose);
      if (st.mode === 'row' && st.rowWait) { cam.st.yaw += Math.atan2(Math.sin(st.camTo - cam.st.yaw), Math.cos(st.camTo - cam.st.yaw)) * damp(3.5, dt); if (!step.S.on) { st.rowWait = false; boat.row('spot'); } }
      if (st.mode === 'row' && boat.out) { st.mode = 'out'; cam.st.yaw = -Math.PI / 2; cam.st.pitch = 0.12; setBar(); say(tr('dwsOutHint'), 5); }   // (the camera looks at the cliffs)
      if (st.mode === 'back' && boat.moored) {   // B5: off the boat on foot (7 m to the shore), not a jump
        boat.seat(seat); { const s = hero.s, keep = { x: s.x, y: s.y, z: s.z, yaw: s.yaw }; hero.teleport(D.boat.moor[0] - 0.4, D.boat.moor[1] - 7.4, Math.PI); landTo.x = s.x; landTo.z = s.z; landTo.y = groundHeight(s.x, s.z); Object.assign(s, keep); }   // (where the world puts you there: the walk ends on that spot)
        st.mode = 'land';
        if (!step.start({ x: seat.x, y: seat.y, z: seat.z }, landTo, boat.yaw)) step.S.on = false; setBar();
      }
      if (st.mode === 'land') {
        cam.st.yaw += Math.atan2(Math.sin(Math.PI - cam.st.yaw), Math.cos(Math.PI - cam.st.yaw)) * damp(3, dt); cam.st.pitch += (0 - cam.st.pitch) * damp(3, dt);
        if (!step.S.on) { st.mode = 'none'; hero.teleport(landTo.x, landTo.z, Math.PI); hero.s.y = groundHeight(hero.s.x, hero.s.z); setBar(); }
      }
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
    npcStart, npcStop, boatPose, step, ladderAt, sink, climbFrom, tags, buoys, fallCam: fall, label: high, get falling() { return falling(); }, swimBlocked,
    draw(rig, mine) { if (heroOn() && st.mode !== 'swim' && npcOn()) mine(boatPose); },   // HM2: `mine` = the rigged model   // the player's figure in the boat while the body in `hero.pose` is Nok's
    onTop() { st.topped = true; setBar(); say(tr('dwsJump'), 12, 'top'); }, get hero() { return hero.s; },
  };
  return api;
}
