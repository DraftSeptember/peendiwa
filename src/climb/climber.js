// Climb logic: enter/exit, relative hand drag (pointer ids), grip/snap, body solve, pump + core (G12), fall, top-out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { makeWall, wallSteps, setGrease } from './wall.js';
import { bodyJoints, limbs, footTarget, hipRoot, JK, SD, TOE } from './ik.js';
import { createClimbCam } from './climbCam.js';
import { createRagdoll } from './ragdoll.js';
import { createClimbUI } from '../ui/stamina.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { load, save, recordAttempt, recordTick, recordMastery, holdTiers, getTickMarks, getMastery, tierAt, getBeta, recordTop, recordHelp } from '../core/save.js';
import { routeLine, lineDist } from './topo.js';
import { createTry, startSpots } from './project.js';
import { createLeadMode } from './lead.js';
import { createShake } from './shake.js';
import { createTired } from './tired.js';   // F3: the body shakes before a pump fall
import { wallF, handF, gripK, feelOf } from '../world/conditions.js';
import { createDyno } from './dyno.js';
import { createLimbs } from './limbs.js';
import { modifiers, nokModifiers, gripEvent, pumpPopEvent, fallEvent, dialEvent, highFootEvent, wallTime, techTime } from './progress.js';
import { screenToRay, worldToScreen } from '../render/lens.js';
import { JOINTS, newPose, OUTFITS, ik2 } from '../char/rig.js';
import { walkPose } from '../char/walk.js';
import { B as BD, setBody, HERO, OLD } from '../char/body.js';   // HM2: the player climbs with the model's own limbs (HERO), Nok with the old numbers
import { toon } from '../render/toon.js';
import { breathe, rub } from '../audio.js';
import { gearFx, hook, NOFX, padHook } from './gearHook.js';   // N17 padHook: the crash pads you placed (a softer landing, less pump carried into the next try)
import { trainHook } from './trainHook.js';   // N16: the massage / stretching buff (S.loose: pump cost of this climb)   // N9: what you wear changes a few of the numbers below (S.gx)
import { damp } from '../core/ease.js';

const K = C.climb, P = K.pump, CO = K.core, M = K.mastery, FT = K.feet, TR = K.train, BR = K.bare, MT = K.match, FX = K.fx, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const SLICE = 8;   // B4: ms of wall building a frame (addWallsEased)
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const NOTRY = { attempt() {}, grip() {}, broke() {}, top() {}, end() {} };   // B1: Nok's climb is not your project
const SIDES = ['L', 'R'], isG = h => h.state === 'grip' || h.state === 'snap';
const reachSet = new Set(), A = { p: V(), n: V(), t: V() }, tmp = V(), tmp2 = V(), plane = new THREE.Plane(), hit = V();

export function createClimb({ boulders, groundHeight, hero, cam, say, belayer = () => 0, onEnd = null, onTop = null }) {   // G-I3b2: onEnd(info) -> true = the caller places the hero (swim, boat); onTop(wall) = a deep water solo route was topped (the jump waits for you)
  const group = new THREE.Group(), walls = {}, camera = cam.camera, ccam = createClimbCam(camera);
  // walls come and go with the location: addWalls(list) -> {group, dispose()}
  function addWalls(list) { return raise(list, list.map(b => makeWall(b, groundHeight))); }
  // B4: the same walls built a slice a frame (pause() resolves on a later frame), for walls that rise during play: a wall was one frame of about 100 ms
  async function addWallsEased(list, pause) {
    const made = []; let t = performance.now();
    for (const b of list) {
      const it = wallSteps(b, groundHeight); let q;
      while (!(q = it.next()).done) if (performance.now() - t > SLICE) { await pause(); t = performance.now(); }
      made.push(q.value);
    }
    return raise(list, made);
  }
  function raise(list, made) {
    const g = new THREE.Group(); for (const w of made) walls[w.id] = w;
    made.forEach(w => g.add(w.group));
    if (list[0]?.sector) { // one mesh for all the pads of a sector
      const geos = made.map(w => { const m = w.pad.mesh; m.updateMatrix(); m.geometry.applyMatrix4(m.matrix); m.removeFromParent(); return m.geometry; });
      const pads = new THREE.Mesh(mergeGeometries(geos), toon('vc')); pads.castShadow = true; geos.forEach(q => q.dispose()); g.add(pads);
    }
    group.add(g); made.forEach(w => lead?.add(w));
    function dispose() {
      g.removeFromParent(); g.traverse(o => o.geometry?.dispose()); for (const w of made) { lead.drop(w.id); w.dispose(); delete walls[w.id]; }
      if (made.includes(S.wall)) { S.nok = null; if (S.phase !== 'idle') { S.phase = 'idle'; modes.setMode('walk'); ui.show(false); ui.fade(false); ring.visible = false; } S.wall = null; S.id = null; S.rd = null; for (const k of SIDES) { S.hands[k].hold = S.hands[k].cand = null; S.feet[k].hold = S.feet[k].cur = null; resetFoot(S.feet[k]); } }
    }
    return { group: g, dispose };
  }
  let lead = null;
  const first = addWalls(boulders);
  const ui = createClimbUI({ onBack: () => back(), onChalk: () => chalkUp(), onShake: () => shake.press(), onClip: () => lead.startClip(), onTake: () => lead.askTake(), onLower: () => lead.askLower() });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.18, 24), new THREE.MeshBasicMaterial({ color: C.pal.marigold, depthTest: false, transparent: true })); ring.renderOrder = 9; ring.visible = false; group.add(ring);
  const pose = hero.pose, prevPose = newPose(), walkSnap = newPose(), scratch = newPose(), info = {};
  const S = { gx: NOFX, phase: 'idle', wall: null, id: null, t: 0, pump: 0, core: CO.max, lowCore: false, peak: 0, coreMin: CO.max, pops: 0, shake: null, clock: 0, vibT: 0, offT: 0, topT: 0, hu: 0, hy: 0, fu: 0, fy: 0, lean: { u: 0, y: 0 }, hands: {}, feet: {}, moves: 0, falls: 0, lastDt: 1 / 60, rd: null, fallT: 0, rest: false, completed: 0, last: {}, tier: [], gripped: new Set(), bonus: new Set(), slides: 0, slideRun: 0, helped: false, line: [], feels: 0, lastGrip: null, marks: [], cut: false, cuts: 0, grounded: false, cog: { hips: false, flag: false, f: { L: 1, R: 1 } }, mod: modifiers(), f: 1, wallT: 0, techT: 0, high: new Set(), nok: null, matched: null, drain: 0, drainKind: null, matchTag: false, shakeAt: V() };   // nok (B1): climb/belay.js's controller while Nok is the climber (no XP, nothing learned or counted by this file)
  const shake = createShake(S);   // G12b: who shakes out, and how fast the pump drops (climb/shake.js)
  const tired = createTired(S, pose);   // F3
  // G15a: attributes, the day's wear and perks, re-read after every event that can change them (a level-1 profile = the base numbers)
  const refresh = () => { S.mod = S.nok ? nokModifiers() : modifiers(); };
  const report = (fn, ...a) => { if (S.nok) return; fn(...a); refresh(); };
  // time on the wall and in a technique, handed over in whole XP and flushed when the climb ends
  function clockXp(dt, ground) {
    if (ground) return;
    S.wallT += dt; if (S.wallT >= TR.wallSec - 1e-6) { report(wallTime, TR.wallSec); S.wallT -= TR.wallSec; }
    if (S.cog.hips || S.cog.flag || SIDES.some(k => S.feet[k].state === 'set' && S.feet[k].tech === 'hook')) { S.techT += dt; if (S.techT >= TR.techSec - 1e-6) { report(techTime, TR.techSec); S.techT -= TR.techSec; } }
  }
  function flushXp() { if (S.wallT > 0) report(wallTime, S.wallT); if (S.techT > 0) report(techTime, S.techT); S.wallT = S.techT = 0; }
  const mkHand = k => ({ k, pos: V(), aim: V(), state: 'dangle', hold: null, slot: 0, from: V(), snapT: 0, src: null, grip: V(), slideT: 0, slideTo: V(), lastHold: -1, cand: null, hover: -1, hoverT: 0, felt: -1, risk: 0, crimpT: 0, slipT: 0, dangT: 0, chalking: -1, chalked: 0, chalkMoves: 0, tint: 0, dipped: false });
  const resetHand = h => { h.crimpT = h.slipT = h.dangT = h.chalked = h.risk = h.slideT = h.chalkMoves = h.tint = 0; h.chalking = -1; h.dipped = false; resetFeel(h); };
  const resetFeel = h => { h.hover = h.felt = -1; h.hoverT = 0; };
  // G13 mastery: tiers (G13c stages 0..3) are read once when the climb starts; a grip counts (once per attempt) towards the next climb
  const tierOf = hold => S.tier[hold.i] ?? 0;
  function note(i) { if (!S.attempted || S.gripped.has(i)) return; S.gripped.add(i); learn(i); }
  // G15a: reaching the Dialed-in count by climbing (a tick mark teaches nothing) is route-reading XP
  function learn(i) { recordMastery(S.id, [i]); if (getMastery(S.id)[i] === tierAt(M.dialed, S.mod.cut) && !S.marks.some(m => m.h === i)) report(dialEvent); }
  // G13b: coming off a hold teaches it too (pop, slip, or falling while on it): one more, once per hold per attempt
  function slipped(i) { if (!S.gripped.has(i) || S.bonus.has(i)) return; S.bonus.add(i); learn(i); }
  const fullReach = () => K.reach * BD.ka + S.mod.reachAdd;   // (ka, kl: this body's arm and leg against the old 0.78 and 0.92 m the numbers of this file were made for)
  const reach = () => (S.lowCore ? CO.lowReach * BD.ka + S.mod.reachAdd : fullReach());
  const LH = () => BD.legU + BD.legL + BD.gap + BD.hipDown, handUp = () => BD.hc + BD.shUp + 0.33 * BD.ka;   // the legs' straight length from the hip joint to the foot point; where the hands are over the hips (0.68 for the old body)
  const leanMax = () => (SIDES.some(k => S.hands[k].state === 'drag') && SIDES.some(k => isG(S.hands[k]) && S.hands[k].hold.type === 'pinch') ? P.pinchLean : K.lean);   // pinch: side-pull stability
  // foot states: auto (G2 auto-feet) | drag | set (player placed: tech edge / hook / smear / ground) | flag (free leg held out, follows the hips) | loose (off the rock, swinging)
  const mkFoot = k => ({ k, pos: V(), from: V(), to: V(), t: 1, hold: null, cool: 0, cur: null, state: 'auto', tech: null, slot: 0, aim: V(), src: null, cand: null, slipT: 0, looseT: 0, off: { u: 0, y: 0 }, moved: 0 });
  const resetFoot = F => { F.state = 'auto'; F.tech = null; F.src = null; F.cand = null; F.slipT = F.looseT = 0; };
  S.hands.L = mkHand('L'); S.hands.R = mkHand('R'); S.feet.L = mkFoot('L'); S.feet.R = mkFoot('R');
  const shoulder = k => pose[JK[k] + 'Sh'];
  // L1 lead walls (climb/lead.js); on a boulder every hook falls straight through
  lead = createLeadMode({ S, pose, shoulder, camera, group, belayer, resetFoot, reach: () => reach(), slipped: i => slipped(i), fallXp: () => report(fallEvent), puff: p => ui.puff(p), vibrate: ms => vibrate(ms) });
  S.prevPose = prevPose; for (const w of Object.values(walls)) lead.add(w);

  // G16a dyno (climb/dyno.js): both thumbs held (or Space) charge a jump; the flight is phase 'dyno'
  const dyno = createDyno({ S, pose, camera, dragBy: (...a) => dragBy(...a), tierOf: h => tierOf(h), loosen: F => loosen(F), toAuto: F => toAuto(F, pose.hips), cutLoose: () => cutLoose(), bake: () => grab.bake(),
    attempt: () => attempt(), caught: (h, hold) => took(h, hold), fall: () => fall(), vibrate: ms => vibrate(ms), puff: p => ui.puff(p) });

  // ---------- enter / exit
  // P1: from = the hold a section try starts at (inspect "Start here"), else a try from the ground
  // B1: nok = the climber is Nok (climb/belay.js drives the hands; no climb HUD, no climb camera, mode 'belay')
  function enter(id, from = null, nok = null) {
    setBody(nok ? OLD : HERO);
    if (modes.mode !== 'walk' || S.phase !== 'idle') return;
    const w = walls[id]; if (!w) return;
    S.nok = nok;
    let spot = null; if (from !== null) { w.setTicks(getTickMarks(id)); spot = startSpots(w, lead.walls.get(id)?.bolts).find(q => q.i === from); if (!spot) return false; }
    dyno.reset();
    S.wall = w; S.id = id; S.gx = S.nok ? NOFX : gearFx(hook.rock(w.b)); hook.pad(w, 1 + S.gx.pad); S.f = wallF(w) * (1 + S.gx.fric); setGrease(feelOf(S.f) === 'greasy'); S.phase = 'approach'; S.t = 0; S.headInit = false; refresh(); S.loose = S.nok ? 1 : trainHook.pump(); S.wallT = S.techT = 0; S.high = new Set(); S.pump = S.peak = 0; S.matchTag = false; S.matched = null; S.drain = 0; S.drainKind = null; S.core = S.coreMin = S.mod.coreMax; S.lowCore = false; S.pops = 0; S.shake = null; delete S.last.pop; S.offT = 0; S.topT = 0; S.moves = 0; S.rest = false; S.lean.u = S.lean.y = 0;
    S.pump = S.nok ? 0 : padHook.start(id); S.land = null;   // N17: a hard landing on this boulder a moment ago is still in the arms
    S.attempted = false; S.topHint = false; S.jumped = false; S.tier = nok ? w.holds.map(() => 3) : holdTiers(id, w.holds.length); S.gripped = new Set(); S.bonus = new Set(); S.slides = S.slideRun = S.feels = 0; S.helped = false; S.line = routeLine(id, w.holds); delete S.last.slideOff; delete S.last.help; S.lastGrip = null; S.marks = getTickMarks(id); w.setTicks(S.marks); S.cut = false; S.cuts = 0; delete S.last.cut; delete S.last.slip; for (const k of SIDES) resetFoot(S.feet[k]); S.cog = { hips: false, flag: false, f: { L: 1, R: 1 } }; modes.lastProblem = id; modes.setMode(nok ? 'belay' : 'climb');
    // start stance: hands on the two start holds
    const pair = spot && spot.bolt === null ? w.holds.slice(from - 1, from + 1) : w.holds.slice(0, 2), st = pair.sort((a, b) => a.u - b.u);   // left hand on the left start hold (generated pairs come in either order)
    S.from = spot ? from : null; S.starts = !spot ? st : spot.bolt === null ? st : []; S.proj = nok ? NOTRY : createTry(w, S.from);
    SIDES.forEach((k, i) => { const h = S.hands[k]; h.state = 'grip'; h.hold = st[i]; h.slot = spot && i && st[i].slots.length > 1 ? 1 : 0; h.src = null; h.lastHold = st[i].i; w.gripPos(st[i], h.slot, h.grip); h.pos.copy(h.grip); h.aim.copy(h.grip); resetHand(h); });
    S.fu = (st[0].u + st[1].u) / 2; S.fy = (st[0].y + st[1].y) / 2 - 0.85; S.hu = S.fu; S.hy = S.fy;
    bodyJoints(w, S.hu, S.hy, scratch, info);
    for (const k of SIDES) { const F = S.feet[k]; footTarget(w, k, S.hu, S.hy, scratch.hips, () => false, F); F.from.copy(F.pos); F.t = 1; F.cur = F.hold; F.cool = 0; }
    solveStance(0, true); bodyJoints(w, S.hu, S.hy, scratch, info);
    cam.st.yaw = Math.atan2(-w.front.x, -w.front.z);
    lead.begin(w, id);
    if (nok) {   // she is already at the foot: from standing there straight onto the start holds
      if (lead.L) lead.L.nok = nok; w.surf((st[0].u + st[1].u) / 2, 0.3, A); const x = A.p.x + w.front.x * 0.62, z = A.p.z + w.front.z * 0.62;
      walkPose({ x, y: w.b.sea ?? w.floor(x, z), z, yaw: Math.atan2(-w.front.x, -w.front.z), phase: 0, speed: 0, t: 0 },walkSnap, BD); for (const j of JOINTS) { pose[j].copy(walkSnap[j]); prevPose[j].copy(walkSnap[j]); }
      S.phase = 'blend'; S.t = 0; S.clock = 0; ui.fade(false); return true;
    }
    if (spot && spot.bolt !== null) hangStart(spot);
    else if (spot) { S.phase = 'blend'; S.t = 1; for (const j of JOINTS) walkSnap[j].copy(scratch[j]); }   // already on the holds: no walking up to them
    else if (w.b.dws) { S.phase = 'blend'; S.t = 0; for (const j of JOINTS) { walkSnap[j].copy(pose[j]); prevPose[j].copy(pose[j]); } }   // D1: from the water: no walking up
    ccam.begin(w, spot && spot.bolt !== null ? pose.hips : scratch.hips, lead); ui.show(true); ui.hint('Left / right half of the screen = left / right hand. Drag a hand onto a hold and let go.', 6); ui.fade(false); return true;
  }
  // P1 lead section try: on the rope under the bolt, hands free (climb/lead.js places the hips and feet)
  function hangStart(spot) {
    lead.startAt(spot.bolt, S.wall.holds[spot.i]); bodyJoints(S.wall, S.hu, S.hy, pose, info); for (const j of JOINTS) prevPose[j].copy(pose[j]);
    for (const k of SIDES) { const h = S.hands[k]; h.state = 'dangle'; h.hold = null; h.lastHold = -1; h.pos.copy(shoulder(k)); h.aim.copy(h.pos); }
    S.phase = 'climb'; S.t = 0; S.headInit = false;
  }
  function endClimb() {
    const was = S.phase, w = S.wall, b = w, yaw = Math.atan2(-w.front.x, -w.front.z); w.reach(null, 1); flushXp();
    const added = S.proj?.end(); S.proj = null; if (added) dispatchEvent(new CustomEvent('proj:stamp', { detail: added }));
    lead.end(); dyno.reset(); S.phase = 'idle'; for (const k of SIDES) { S.hands[k].src = null; S.hands[k].state = 'dangle'; S.hands[k].hold = null; resetFoot(S.feet[k]); }
    const keep = onEnd?.({ wall: w, fell: was === 'fallend', nok: !!S.nok, jumped: S.jumped, quiet: !!S.nok?.quiet }); S.jumped = false;   // G-I3b2
    if (!keep) { hero.teleport(b.b.marker.x, b.b.marker.z, yaw); hero.s.speed = 0; cam.st.yaw = yaw; cam.st.pitch = 0; }
    S.nok = null; modes.setMode('walk'); ui.show(false); ui.fade(false); ring.visible = false; S.rd = null;
  }
  // B1: the hands of the AI climber. reach: pick a hand up (its aim is then moved by the caller); grip: onto a slot of a hold; stop: the belay is over
  function nokGrip(k, hold, slot) { const h = S.hands[k]; h.src = null; h.cand = null; h.rope = false; h.state = 'snap'; h.hold = hold; h.slot = slot; h.from.copy(h.pos); h.snapT = 0; h.slideT = 0; S.wall.gripPos(hold, slot, h.grip); took(h, hold); }
  function nokStop() { if (!S.nok || S.phase === 'idle') return; S.rd = null; S.phase = 'exit'; S.t = 0; if (!S.nok.quiet) ui.fade(true, 200); }
  // G-I3b2: topping out a deep water solo route: you stay on the top holds until you jump (the Let go button, Space or Esc), and the fall is the sea's
  function jump() {
    if (S.phase !== 'top' || !S.wall?.b.dws || S.nok) return;
    for (const j of JOINTS) prevPose[j].copy(pose[j]);   // (the top phase does not keep the last frame: the fall starts from rest)
    S.rd = createRagdoll(pose, prevPose, S.lastDt, { wall: S.wall }); for (const x of S.rd.pts) x.q.addScaledVector(S.wall.front, -2.2 / 60); S.rd.update(0, pose);
    S.phase = 'fall'; S.fallT = 0; S.jumped = true; modes.setMode('fall'); ring.visible = false; ui.hint('', 0);
  }
  // (a deep water fall: the camera stays above the surface, the body goes in alone)
  const seaCam = () => { const lim = C.world.seaLevel + 0.7; if (camera.position.y < lim) { camera.position.y = lim; camera.updateMatrixWorld(); } };
  function back() {
    if (S.phase === 'top') { jump(); return; }
    if (S.phase !== 'climb' || S.nok) return;
    dyno.cancel();
    if (lead.on && (lead.L.hang || lead.L.stand) && !SIDES.some(k => isG(S.hands[k]))) { lead.askLower(); return; }
    if (onGround()) { S.phase = 'exit'; S.t = 0; ui.fade(true, 200); } else for (const k of SIDES) { const h = S.hands[k]; if (isG(h)) slipped(h.hold.i); release(h, true); }
  }
  input.on('key', c => { if (c === 'Escape' || (c === 'Space' && S.phase === 'top')) back(); });   // L1: K clip, T take, X lower are read in climb/lead.js
  const onGround = () => SIDES.every(k => S.feet[k].pos.y < S.wall.floor(S.feet[k].pos.x, S.feet[k].pos.z) + 0.14);

  // ---------- hands
  const stanceHipsPos = () => { bodyJoints(S.wall, S.fu, S.fy, scratch, info); return scratch; };
  function begin(h, src) { // pick the hand up
    if (h.src !== null || (S.phase !== 'climb') || lead.air) return false;
    h.was = isG(h) ? { hold: h.hold, slot: h.slot, crimp: h.crimpT } : null; h.pickT = S.clock;
    lead.cancel(h); h.src = src; h.state = 'drag'; h.hold = null; h.chalking = -1; h.slideT = 0; resetFeel(h); h.aim.copy(h.pos); h.moved = 0; return true;
  }
  // what the player points at: the view ray through the finger (the hand's aim on screen) meets each hold's own depth plane; the distance from there to the grip point
  // is measured in that plane (so a jug 0.15 proud and a pocket 0.07 deep are picked by where they APPEAR, also at wide angles)
  const cp = new THREE.Plane(), ch = V(), c0 = new THREE.Vector2();
  function candidate(h) {
    const w = S.wall; let best = null, bd = 9, cap = Infinity;
    if (lead.ropeTight) { cap = -1; for (const k of SIDES) if (isG(S.hands[k]) && S.hands[k].hold) cap = Math.max(cap, S.hands[k].hold.y); cap = cap < 0 ? Infinity : cap + 0.08; }   // B5: a tight rope holds the hands down
    worldToScreen(h.aim, camera, c0); const ray = screenToRay(c0.x, c0.y, camera);
    for (const hold of w.holds) for (let s = 0; s < hold.slots.length; s++) {
      if (hold.y > cap) continue;
      const use = taken(h, hold, s) && hold.slots.length > 1 ? 1 - s : s;   // N3 match: the other hand is on this half: this hand drops onto the free half of the same hold
      if (!free(h, hold, use)) continue;
      w.gripPos(hold, s, tmp); cp.setFromNormalAndCoplanarPoint(hold.n, tmp); const d = ray.intersectPlane(cp, ch) ? ch.distanceTo(tmp) : 9;
      if (d < bd && d <= (M.radius[tierOf(hold)] + S.mod.gripAdd) * gripK(hold.type, handF(S, h))) { bd = d; best = { hold, slot: use, d }; }   // G13: the radius grows as the hold is learned
    }
    if (best && tierOf(best.hold) === 3) best.slot = bestSlot(h, best.hold, best.slot);
    return best;
  }
  // N3: the other hand grips this slot. A hold with two slots takes the second hand on the free one; a small hold (one slot) takes both hands on it, side by side
  const taken = (h, hold, s) => { const o = S.hands[h.k === 'L' ? 'R' : 'L']; return isG(o) && o.hold === hold && o.slot === s; };
  // a slot this hand can take: within reach of the shoulder (and, on a hold with two slots, not under the other hand)
  function free(h, hold, s) { if (hold.slots.length > 1 && taken(h, hold, s)) return false; return S.wall.gripPos(hold, s, tmp).distanceTo(shoulder(h.k)) <= reach(); }
  // a dialed-in hold is taken the right way: side-by-side slots by hand, stacked slots by the shorter pull
  function bestSlot(h, hold, s) {
    if (hold.slots.length < 2) return s;
    if (hold.slots[0][0] !== hold.slots[1][0]) { const own = h.k === 'L' ? 0 : 1; return free(h, hold, own) ? own : s; }
    let b = s, bd = 9; for (let i = 0; i < hold.slots.length; i++) if (free(h, hold, i)) { const d = S.wall.gripPos(hold, i, tmp).distanceTo(shoulder(h.k)); if (d < bd) { bd = d; b = i; } } return b;
  }
  // G13 feel: a dragged hand that stays within the radius of one hold for feelT feels it
  function feel(h, dt) {
    const i = h.cand ? h.cand.hold.i : -1;
    if (i !== h.hover) { h.hover = i; h.hoverT = 0; h.felt = -1; }
    if (i < 0) return;
    h.hoverT += dt;
    if (h.felt < 0 && h.hoverT >= M.feelT - 1e-6) { const hd = h.cand.hold, pat = M.vib[hd.type]; h.felt = i; S.feels++; S.last.feel = { k: h.k, i, t: S.clock, after: h.hoverT, type: hd.type, vib: pat }; vibrate(pat); rub(hd.shade, hd.type); }   // G13b: touch tells the type before the eye does
  }
  // G13 wheel: turn the wrist to the next free slot of the gripped hold (the hand that gripped last, else the other)
  function turn(dir) {
    const order = S.lastGrip === 'R' ? ['R', 'L'] : ['L', 'R'];
    for (const k of order) {
      const h = S.hands[k]; if (h.state !== 'grip' || h.hold.slots.length < 2) continue;
      const n = h.hold.slots.length;
      for (let j = 1; j < n; j++) { const s = ((h.slot + dir * j) % n + n) % n; if (!free(h, h.hold, s)) continue; h.slot = s; h.state = 'snap'; h.from.copy(h.pos); h.snapT = 0; S.wall.gripPos(h.hold, s, h.grip); return true; }
    }
    return false;
  }
  let wheelT = 0;
  addEventListener('wheel', e => { if (modes.mode !== 'climb' || S.phase !== 'climb' || !e.deltaY || e.timeStamp - wheelT < 120) return; if (turn(Math.sign(e.deltaY))) wheelT = e.timeStamp; }, { passive: true });
  function release(h, force) {
    if (h.state !== 'drag' && !force) return;
    const dragged = h.state === 'drag' && !force, found = dragged ? candidate(h) : null, c = found && h.felt === found.hold.i ? found : null; h.src = null;   // G13c: a hand only takes what it has felt
    h.dangT = h.slipT = 0;
    resetFeel(h);
    if (dragged && lead.release(h)) { h.cand = null; return; }
    if (force) lead.cancel(h); h.rope = false;
    if (c) { h.state = 'snap'; h.hold = c.hold; h.slot = c.slot; h.from.copy(h.pos); h.snapT = 0; S.wall.gripPos(c.hold, c.slot, h.grip); if (c.hold.i !== h.lastHold) S.core = Math.max(0, S.core - CO.cost * angleF()); took(h, c.hold); }
    else { h.state = 'dangle'; h.hold = null; if (dragged) slide(h); }
    h.cand = null;
  }
  function attempt() { if (S.nok) return; if (!S.attempted) { S.attempted = true; if (S.from === null) { recordAttempt(S.id); S.proj.attempt(); } for (const hd of S.starts) note(hd.i); } }   // P1: a section try is no attempt
  // a hand has taken a hold (released onto it, or a dyno catch): moves, the attempt, XP and learning
  // (N3: chalk wears off over FX.moves grips)
  function took(h, hold) { if (hold.i !== h.lastHold) grab.handMove(); S.slideRun = 0; S.helped = false; S.lastGrip = h.k; for (const k of SIDES) S.hands[k].crimpT = 0; if (hold.i !== h.lastHold) { S.moves++; h.lastHold = hold.i; attempt(); report(gripEvent, hold.type); for (const q of SIDES) { const o = S.hands[q]; if (o.chalked > 0 && --o.chalkMoves <= 0) { o.chalked = 0; o.chalkMoves = 0; } } }
    note(hold.i); if (hold.type === 'sloper' && feelOf(S.f) === 'greasy') vibrate(C.cond.greaseVib); S.proj.grip(hold); }
  // G13c: let go on bare rock, or on a hold not yet felt: the hand slides down a little, dust, and dangles
  function slide(h) {
    const q = S.wall.uy(h.pos); S.wall.surf(q.u, q.y, A); h.slideT = BR.slideT; h.slideTo.copy(h.pos).addScaledVector(A.t, -BR.slide); S.slides++; S.last.slideOff = { k: h.k, t: S.clock, from: h.pos.clone() }; ui.puff(h.pos); vibrate(8);
    stuck(h);
  }
  // G13c stuck help: helpN slides in a row near the topo line = the next hold nobody has found yet gives off a faint puff of chalk, once, and the line darkens there
  function stuck(h) {
    const w = S.wall, q = w.uy(h.aim);
    if (lineDist(S.line, q.u, q.y) > BR.helpDist) { S.slideRun = 0; return; }
    if (++S.slideRun < BR.helpN || S.helped) return;
    const unfound = w.holds.filter(o => !tierOf(o) && !S.gripped.has(o.i) && !SIDES.some(k => isG(S.hands[k]) && S.hands[k].hold === o)), at = Math.max(-1, ...SIDES.map(k => (isG(S.hands[k]) ? S.hands[k].hold.i : -1)), ...S.gripped);
    const next = unfound.find(o => o.i > at) ?? unfound[0]; if (!next) return;   // the next one up the line, else any still unfound
    S.helped = true; S.slideRun = 0; recordHelp(S.id, next.i); ui.puff(w.gripPos(next, 0, tmp2), true); S.last.help = { i: next.i, t: S.clock, count: (S.last.help?.count ?? 0) + 1 };
  }
  // pointer delta -> world delta on the wall plane at the hand, 1:1 on screen through the lens
  // near the rounded top the skin normal tilts to the sky: the drag plane/slide would graze the view ray and the aim jumped 0.4 m. Keep the normal wall-like.
  const HOVER = 0.13;   // the dragged hand hovers where the holds stand (0.07-0.15 proud): a view ray to a hold front then meets the hand plane at the hold, not 0.1-0.4 m beside it at wide angles
  const flatN = n => { if (n.y > 0.3) { n.y = 0.3; n.normalize(); } return n; };
  const s0 = new THREE.Vector2(), s1 = new THREE.Vector2();
  function dragBy(h, dx, dy, root = shoulder(h.k), mx = reach() + leanMax() + 0.05) {
    const w = S.wall, q = w.uy(h.aim); w.surf(q.u, q.y, A); flatN(A.n);
    worldToScreen(h.aim, camera, s0); s1.set(s0.x + dx, s0.y + dy);
    plane.setFromNormalAndCoplanarPoint(A.n, h.aim);
    const r = screenToRay(s1.x, s1.y, camera); if (!r.intersectPlane(plane, hit)) return;
    tmp.subVectors(hit, root); const l = tmp.length(); if (l > mx) hit.copy(root).addScaledVector(tmp, mx / l);
    for (let it = 0; it < 2; it++) {   // slide along the view ray onto the wall skin (keeps the on-screen position exact)
      const q2 = w.uy(hit); w.surf(q2.u, q2.y, A); flatN(A.n); const off = tmp.subVectors(hit, A.p).dot(A.n), dn = r.direction.dot(A.n);
      if (Math.abs(dn) > 0.25) hit.addScaledVector(r.direction, (HOVER - off) / dn); else hit.addScaledVector(A.n, HOVER - off);
    }
    h.aim.copy(hit); h.moved += Math.hypot(dx, dy);
  }
  const angleF = () => { const a = S.wall.b.angle; return a < 0 ? P.slab : 1 + a / P.angleDiv; };
  // ---------- G14 feet (G14c: a foot is dragged like a hand; climb/limbs.js picks it)
  const hipOf = (k, out) => hipRoot(pose, S.wall, k, out);
  const hr = V(), fp = V();
  // where a foot stands on a hold (the same stand-off the auto-feet use)
  function footPt(hold, slot, out) { const q = hold.slots[slot] ?? hold.slots[0]; return out.copy(hold.pos).addScaledVector(hold.side, q[0]).addScaledVector(hold.t, q[1]).addScaledVector(hold.n, hold.depth + TOE * 0.7); }
  const ticked = hold => S.marks.some(m => (m.h === undefined ? Math.hypot(m.u - hold.u, m.y - hold.y) <= FT.tickNear : m.h === hold.i));
  const footRadius = hold => (tierOf(hold) === 0 && !ticked(hold) ? FT.snapUnknown : FT.snap) + S.mod.snapAdd;
  // the hold the foot would take: same on-screen metric as the hands (view ray through the aim against each foot point's depth plane)
  function footCand(F) {
    const w = S.wall, o = S.feet[F.k === 'L' ? 'R' : 'L']; let best = null, bd = 9; worldToScreen(F.aim, camera, c0); const ray = screenToRay(c0.x, c0.y, camera); hipOf(F.k, hr);
    for (const hold of w.holds) for (let s = 0; s < hold.slots.length; s++) {
      if (SIDES.some(q => isG(S.hands[q]) && S.hands[q].hold === hold && S.hands[q].slot === s) || (o.state !== 'drag' && o.hold === hold && o.slot === s)) continue;
      footPt(hold, s, fp); if (fp.distanceTo(hr) > FT.release * BD.kl - 0.01) continue; cp.setFromNormalAndCoplanarPoint(hold.n, fp); const d = ray.intersectPlane(cp, ch) ? ch.distanceTo(fp) : 9;
      if (d < bd && d <= footRadius(hold)) { bd = d; best = { hold, slot: s, d }; }
    }
    return best;
  }
    // L6: "height" against the hips: up the face (a developed wall's roof has the feet and the hips at one world height)
  const upY = p => (S.wall.dev ? S.wall.base.y + S.wall.uy(p).y : p.y);
  const isHook = p => upY(p) >= upY(pose.hips) - FT.hookTol;
  // blank rock under the aim: ground under it, a free leg held out to its own side, or a smear
  function blank(F) {
    const w = S.wall, q = w.uy(F.aim); for (let it = 0; it < 3; it++) { w.surf(q.u, q.y, A); const off = tmp.subVectors(F.aim, A.p).dot(A.n); w.uy(tmp.copy(F.aim).addScaledVector(A.n, -off), q); }   // the spot on the rock under the foot (along the normal, not straight back: overhangs)
    w.surf(q.u, q.y, A); const pos = V().copy(A.p).addScaledVector(A.n, TOE); hipOf(F.k, hr); if (pos.distanceTo(hr) > FT.reach * BD.kl) pos.sub(hr).setLength(FT.reach * BD.kl).add(hr); const fl = w.floor(pos.x, pos.z) + 0.07;
    if (pos.y <= fl + 0.03) { pos.y = fl; return { pos, tech: 'ground' }; }
    const du = q.u - S.hu; return { pos, tech: du * SD[F.k] >= FT.flagOut ? 'flag' : 'smear', du, dy: q.y - S.hy };
  }
  function beginFoot(F, src) { if (F.src !== null || S.phase !== 'climb' || lead.air) return false; F.src = src; F.state = 'drag'; F.tech = null; F.hold = F.cur = null; F.t = 1; F.slipT = F.looseT = 0; F.cand = null; F.aim.copy(F.pos); F.moved = 0; return true; }
  function releaseFoot(F) {
    F.src = null; if (F.state !== 'drag') return;
    const c = footCand(F); F.cand = null; F.from.copy(F.pos); F.t = 0; F.slipT = 0; F.cool = 0.4; F.keep = C.climb.limbs.keep;
    if (c) { F.state = 'set'; F.hold = c.hold; F.slot = c.slot; footPt(c.hold, c.slot, F.to); F.tech = isHook(F.to) ? 'hook' : 'edge'; vibrate(10); rub(c.hold.shade, c.hold.type); if (upY(F.to) >= upY(pose.hips) - TR.highTol && !S.high.has(c.hold.i)) { S.high.add(c.hold.i); report(highFootEvent); } }
    else { const b = blank(F); F.hold = null; F.to.copy(b.pos); F.tech = b.tech; if (b.tech === 'flag') { F.state = 'flag'; F.off.u = b.du; F.off.y = b.dy; } else F.state = 'set'; }
    S.last.foot = { k: F.k, tech: F.tech, i: F.hold?.i ?? null };
  }
  // G14c pointers: which limb a touch or a mouse button takes, the hips drag, how long a placed foot is kept (climb/limbs.js)
  const grab = createLimbs({ S, pose, camera, begin, beginFoot, release, releaseFoot, dragBy, hipOf, resetFoot, toAuto: (F, p) => toAuto(F, p), eats: e => dyno.eats(e) });

  // ---------- body solve
  const handFace = h => S.wall.uy(h.state === 'grip' || h.state === 'snap' ? h.grip : h.pos);
  function solveStance(dt, snap) {
    grab.update(); const w = S.wall, gr = SIDES.filter(k => isG(S.hands[k])), kk = snap ? 1 : damp(8, dt);
    const footDrag = SIDES.some(k => S.feet[k].state === 'drag');
    if (gr.length && !footDrag) {
      let au = 0, ay = 0; for (const k of gr) { const q = handFace(S.hands[k]); au += q.u - (gr.length === 1 ? SD[k] * 0.2 : 0); ay += q.y; } au /= gr.length; ay /= gr.length;
      const wf = SIDES.map(k => S.feet[k]).filter(F => F.state === 'auto' || (F.state === 'set' && F.tech !== 'hook'));
      const fl = wf.length ? wf.reduce((s, F) => s + upY(F.pos), 0) / wf.length - w.base.y : ay - handUp() - 0.815 * LH(), fu = wf.length ? wf.reduce((s, F) => s + w.uy(F.pos).u, 0) / wf.length : au;
      S.wantUp = ay - handUp() > fl + LH() + 0.03; const hy = Math.min(fl + LH(), Math.max(fl + 0.543 * LH(), ay - handUp())), hu = Math.min(fu + 0.35, Math.max(fu - 0.35, au));
      S.fu += (hu - S.fu) * kk; S.fy += (hy - S.fy) * kk;
      // lean towards a dragged hand while the other hand is anchored
      let lu = 0, ly = 0; const lx = leanMax();
      bodyJoints(w, S.fu, S.fy, scratch, info);
      for (const k of SIDES) { const h = S.hands[k]; if (h.state !== 'drag') continue; tmp.subVectors(h.pos, scratch[JK[k] + 'Sh']).multiplyScalar(0.5); if (tmp.length() > lx) tmp.setLength(lx); lu += tmp.dot(w.right); ly += w.along(tmp, S.fy); }
      const lm = Math.hypot(lu, ly); if (lm > lx) { lu *= lx / lm; ly *= lx / lm; }
      S.lean.u += (lu - S.lean.u) * (dt ? damp(10, dt) : 1); S.lean.y += (ly - S.lean.y) * (dt ? damp(10, dt) : 1);
    }
    S.hu = S.fu + S.lean.u + S.shift.u; S.hy = S.fy + S.lean.y + S.shift.y - dyno.sink();
    const hu0 = S.hu, hy0 = S.hy;
    for (let it = 0; it < 5; it++) {          // arms never over-stretch: pull the hips towards any gripped hold that is too far
      bodyJoints(w, S.hu, S.hy, scratch, info); let moved = false;
      for (const k of gr) { const sh = scratch[JK[k] + 'Sh'], g = S.hands[k].grip, d = sh.distanceTo(g); if (d > K.solveReach * BD.ka) { tmp.subVectors(g, sh).multiplyScalar(1 - K.solveReach * BD.ka / d); S.hu += tmp.dot(w.right); S.hy += w.along(tmp, S.hy); moved = true; } }
      if (!moved) break;
    }
    // F4: the arms' pull on the hips is eased in and out (14 /s, 3.5 m/s at most): a hand letting go or taking a far hold moved them 0.3 m in one frame.
    // Right away after a snap or a catch (S.headInit false), where the body is put somewhere anyway.
    const pull = S.pull ||= { u: 0, y: 0 }; let du = S.hu - hu0 - pull.u, dy = S.hy - hy0 - pull.y;
    if (!snap && S.headInit) { const l = Math.hypot(du, dy), k = l ? Math.min(damp(14, dt), 3.5 * dt / l) : 0; du *= k; dy *= k; }
    pull.u += du; pull.y += dy; S.hu = hu0 + pull.u; S.hy = hy0 + pull.y;
    grab.after(dyno.sink());
  }
  function updateHands(dt) {
    const w = S.wall;
    for (const k of SIDES) {
      const h = S.hands[k], sh = shoulder(k);
      if (h.state === 'grip') h.pos.copy(h.grip);
      else if (h.state === 'fly') continue;   // G16a: placed by the flight
      else if (h.state === 'snap') { h.snapT += dt; const e = sstep(h.snapT / K.snapT); h.pos.lerpVectors(h.from, h.grip, e).addScaledVector(info.n, Math.min(0.06, h.from.distanceTo(h.grip) * 0.25) * Math.sin(Math.PI * e));   if (h.snapT >= K.snapT) { h.state = 'grip'; h.pos.copy(h.grip); } }   // F4: on a curve, off the rock and onto the hold
      else {
        let tgt;
        const sliding = h.state === 'dangle' && h.slideT > 0; if (sliding) h.slideT -= dt;
        const roped = h.state !== 'drag' && lead.handTarget(h);
        if (h.state === 'drag') tgt = h.aim;
        else if (roped) tgt = roped;
        else if (sliding) tgt = h.slideTo;
        else if (h.chalking >= 0) {   // N3: the hand goes down to the chalk bag at the hip and back in chalkT s: a dip, not a wave
          const e = Math.sin(Math.PI * Math.min(1, h.chalking / P.chalkT)); tgt = tmp2.copy(sh).addScaledVector(w.b.angle > 0 ? UP : info.t, -0.68 * BD.ka).addScaledVector(info.n, 0.12).addScaledVector(w.right, SD[k] * 0.1);
          bag.copy(pose.tail).addScaledVector(info.n, 0.1).addScaledVector(w.right, SD[k] * 0.05); tgt.lerp(bag, e);
          if (!h.dipped && h.chalking >= P.chalkT / 2) { h.dipped = true; ui.puff(bag, 'bag'); }   // into the bag: a small cloud at the hip
        }
        else { tgt = tmp2.copy(sh).addScaledVector(w.b.angle > 0 ? UP : info.t, -0.68 * BD.ka).addScaledVector(info.n, 0.12).addScaledVector(w.right, SD[k] * 0.1); }   // loose arm hangs nearly straight, by gravity under an overhang (elbow stays out of the rock)
        tmp.subVectors(tgt, h.pos); const l = tmp.length(), own = h.state !== 'drag' && !sliding;
        // F4: a free arm picks up speed and brakes (it went at full speed from its first frame); a dragged hand follows your finger, a slide runs at its own speed
        const v0 = h.v || 0; h.v = own ? Math.min(h.chalking >= 0 ? 9 : 2.5, (h.v || 0) + (h.chalking >= 0 ? 60 : 14) * dt, Math.sqrt(60 * l)) : 0;
        const mx = (own ? (v0 + h.v) / 2 : h.state === 'drag' ? K.handSpeed : BR.slide / BR.slideT) * dt; h.pos.addScaledVector(tmp, l > mx ? mx / l : 1);
        const q = w.uy(h.pos); w.surf(q.u, q.y, A); const off = tmp.subVectors(h.pos, A.p).dot(A.n); if (off < 0.05) h.pos.addScaledVector(A.n, 0.05 - off);   // skim the wall, never inside
        h.cand = h.state === 'drag' && !S.nok ? candidate(h) : null; if (h.state === 'drag' && !S.nok && S.phase === 'climb') feel(h, dt);
      }
    }
  }
  const clampHands = () => { for (const k of SIDES) { if (S.hands[k].state === 'fly') continue; const sh = shoulder(k), h = S.hands[k], d = h.pos.distanceTo(sh), mx = (h.state === 'drag' ? reach() : fullReach()) - 0.005; if (d > mx) { tmp.subVectors(h.pos, sh).multiplyScalar(mx / d); h.pos.copy(sh).add(tmp); } } };
  // hands as drawn: shake-out swing and crimp tremor are offsets on top of the hand position (the grip logic never sees them).
  // G13c: on a hold that is still (half) flush the hand and foot are drawn that much closer to the rock; the grip points themselves do not move
  const drawn = { L: V(), R: V() }, feetDrawn = { L: V(), R: V() }, bag = V();
  function footPoses() {
    for (const k of SIDES) { const F = S.feet[k], p = feetDrawn[k].copy(F.pos); if ((F.state === 'auto' || F.state === 'set') && F.hold) p.addScaledVector(F.hold.n, -(1 - F.hold.rv) * F.hold.depth * Math.min(1, F.t)); }
    return feetDrawn;
  }
  function handPoses() {
    for (const k of SIDES) {
      const h = S.hands[k], p = drawn[k].copy(h.pos), on = h.state === 'grip' ? 1 : h.state === 'snap' ? Math.min(1, h.snapT / K.snapT) : 0;
      if (on && h.hold) p.addScaledVector(h.hold.n, -(1 - h.hold.rv) * (h.hold.sd[h.slot] ?? 0) * on);
      if (on && h.hold && taken(h, h.hold, h.slot) && h.hold.slots.length === 1) p.addScaledVector(h.hold.side, SD[k] * MT.gap * (h.hold.side.dot(S.wall.right) < 0 ? -1 : 1));   // N3 match on a small hold: side by side, not one inside the other (F3: left hand on the left, so never crossed)
      if (S.shake === k) { shake.swing(p, info); S.shakeAt.copy(p); }
      else if (isG(h) && h.crimpT >= tremorAt(h)) p.addScaledVector(S.wall.right, P.jitter * 0.7 * Math.sin(S.clock * 95)).addScaledVector(info.t, P.jitter * 0.7 * Math.cos(S.clock * 73));
    }
    return drawn;
  }

  // ---------- feet
  function toAuto(F, hipsP) {   // hand the foot back to the auto-feet: it steps to a target at once
    const o = S.feet[F.k === 'L' ? 'R' : 'L'], T = { pos: V(), hold: null }; resetFoot(F);
    footTarget(S.wall, F.k, S.hu, S.hy, hipsP, h => SIDES.some(q => S.hands[q].hold === h && isG(S.hands[q])) || o.hold === h, T);
    F.from.copy(F.pos); F.to.copy(T.pos); F.hold = T.hold; F.slot = 0; F.t = 0;
  }
  function loosen(F) { F.state = 'loose'; F.tech = null; F.hold = F.cur = null; F.t = 1; F.slipT = F.looseT = 0; }
  function updateFeet(dt, hipsP) {
    const w = S.wall, busy = SIDES.some(k => S.feet[k].state === 'auto' && S.feet[k].t < 1);
    for (const k of SIDES) {
      const F = S.feet[k]; F.cool -= dt;
      if (F.state === 'drag') {
        tmp.subVectors(F.aim, F.pos); const l = tmp.length(), mx = K.handSpeed * dt; F.pos.addScaledVector(tmp, l > mx ? mx / l : 1);
        const q = w.uy(F.pos); w.surf(q.u, q.y, A); const off = tmp.subVectors(F.pos, A.p).dot(A.n); if (off < 0.1) F.pos.addScaledVector(A.n, 0.1 - off);
        F.cand = footCand(F);
      } else if (F.state === 'loose') {   // swings under the hips, dying out
        F.looseT += dt; hipRoot({ hips: hipsP }, w, k, tmp); tmp.y -= 0.8 * BD.kl; tmp.addScaledVector(w.right, FT.swing * Math.exp(-F.looseT) * Math.sin(F.looseT * FT.swingHz * 2 * Math.PI + (k === 'L' ? 0 : 0.7)));
        const q = w.uy(tmp); w.surf(q.u, q.y, A); const off = tmp2.subVectors(tmp, A.p).dot(A.n); if (off < 0.14) tmp.addScaledVector(A.n, 0.14 - off); tmp.y = Math.max(tmp.y, w.floor(tmp.x, tmp.z) + 0.07);
        F.pos.lerp(tmp, damp(10, dt)); if (F.looseT >= FT.looseT) toAuto(F, hipsP);
      } else if (F.state === 'flag') {
        w.surf(S.hu + F.off.u, S.hy + F.off.y, A); F.to.copy(A.p).addScaledVector(A.n, TOE); F.to.y = Math.max(F.to.y, w.floor(F.to.x, F.to.z) + 0.07);
        if (F.t < 1) { F.t = Math.min(1, F.t + dt / FT.snapT); F.pos.lerpVectors(F.from, F.to, sstep(F.t)); } else F.pos.lerp(F.to, damp(10, dt));
      } else if (F.t < 1) { F.t = Math.min(1, F.t + dt / (F.state === 'set' ? FT.snapT : 0.28)); const e = sstep(F.t); F.pos.lerpVectors(F.from, F.to, e); if (F.state === 'auto') F.pos.addScaledVector(info.n, 0.12 * Math.sin(Math.PI * F.t)); F.cur = F.hold; }
    }
    const auto = SIDES.filter(k => S.feet[k].state === 'auto');
    if (!busy) {
      let bk = null, bn = 0;
      if (S.wantUp && auto.length) { const lo = auto.length < 2 || S.feet.L.pos.y <= S.feet.R.pos.y ? auto[0] : 'R'; if (S.feet[lo].cool <= 0) { bk = lo; bn = 0.01; } }   // hips are held back by straight legs: bring a foot up
      if (!bk) for (const k of auto) { const F = S.feet[k]; if (F.cool > 0) continue; hipRoot({ hips: hipsP }, w, k, tmp); const d = F.pos.distanceTo(tmp), need = Math.max(d - 0.84, upY(F.pos) - (upY(hipsP) - 0.35)); if (need > bn) { bn = need; bk = k; } }
      if (bk) {
        const F = S.feet[bk], o = S.feet[bk === 'L' ? 'R' : 'L'], T = { pos: V(), hold: null };
        footTarget(w, bk, S.hu, S.hy, hipsP, h => SIDES.some(q => S.hands[q].hold === h && isG(S.hands[q])) || o.hold === h, T);
        if (T.pos.distanceTo(F.pos) > 0.12) { F.from.copy(F.pos); F.to.copy(T.pos); F.hold = T.hold; F.slot = 0; F.t = 0; } else F.cool = 0.4;
      }
    }
    for (const k of SIDES) {
      const F = S.feet[k]; hipRoot({ hips: hipsP }, w, k, tmp); const d = F.pos.distanceTo(tmp);
      if (F.state === 'set') { if (F.tech === 'hook' && upY(hipsP) - upY(F.pos) > FT.hookDrop) F.tech = 'edge'; if (F.t >= 1 && d > FT.release * BD.kl) toAuto(F, hipsP); else continue; }   // a placed foot stays where it was put until the leg cannot reach it
      if (d > 0.9) { tmp2.subVectors(F.pos, tmp).multiplyScalar(0.9 / d); F.pos.copy(tmp).add(tmp2); }
    }
  }
  // ---------- G14: smears, cut loose, centre of gravity
  const contact = F => F.state === 'auto' || F.state === 'set';
  const faceN = V(), kneeP = V();
  const offNormal = pos => { const w = S.wall, a = w.b.angle * Math.PI / 180, q = w.uy(pos); w.surf(q.u, q.y, A); faceN.copy(w.front).multiplyScalar(Math.cos(a)); faceN.y = -Math.sin(a); return A.n.angleTo(faceN) * 180 / Math.PI; };
  function feetRules(dt) {
    const w = S.wall;
    for (const k of SIDES) {
      const F = S.feet[k]; if (!(F.state === 'set' && F.tech === 'smear')) { F.slipT = 0; continue; }
      F.slipT = w.b.angle > FT.smearDeg * S.f * (1 + S.gx.smear) || offNormal(F.pos) > FT.smearOff ? F.slipT + dt : 0;
      if (F.slipT >= FT.slipT - 1e-6) { S.last.slip = { k, t: S.clock }; ui.puff(F.pos); vibrate(25); loosen(F); }
    }
    const any = SIDES.some(k => contact(S.feet[k])), holding = SIDES.some(k => contact(S.feet[k]) && !S.feet[k].slipT), high = pose.hips.y - w.floor(pose.hips.x, pose.hips.z) > FT.cutHigh;
    if (holding) S.cut = false;   // a smear that is already sliding off does not arm the next cut loose
    else if (any) { /* still touching */ }
    else if (!S.cut && high && w.b.angle > FT.cutDeg) cutLoose();
    cogNow();
  }
  function cutLoose() {
    S.cut = true; S.cuts++; S.pump += FT.cutPump; S.core = Math.max(0, S.core - FT.cutCore); S.last.cut = { t: S.clock, pump: S.pump, core: S.core }; vibrate(60);
    for (const k of SIDES) { const F = S.feet[k]; if (F.state !== 'drag') loosen(F); }
  }
  const movingHand = () => SIDES.find(k => S.hands[k].state === 'drag') ?? S.lastGrip;
  // hips-in and flag need at least one foot the player placed (auto-feet count as set feet, but alone they give nothing)
  function cogNow() {
    const w = S.wall, L = S.feet.L, R = S.feet.R, c = S.cog, a = w.uy(L.pos).u, b = w.uy(R.pos).u;
    c.hips = contact(L) && contact(R) && (L.state === 'set' || R.state === 'set') && S.hu >= Math.min(a, b) - FT.hipsIn - S.mod.hipsAdd && S.hu <= Math.max(a, b) + FT.hipsIn + S.mod.hipsAdd;
    const m = movingHand(), free = m && S.feet[m === 'L' ? 'R' : 'L'];
    c.flag = !!free && free.state === 'flag' && contact(S.feet[m]) && (w.uy(free.pos).u - S.hu) * SD[free.k] > FT.flagOut / 2;
    for (const k of SIDES) { const F = S.feet[k]; c.f[k] = Math.min(1, c.hips ? FT.hipsPump : 1, c.flag ? FT.flagPump : 1, F.state === 'set' && F.tech === 'hook' ? FT.hookPump : 1); }
  }
  // the one or two words by the gauges
  function techWords() {
    if (!S.wall || S.phase !== 'climb' || (lead.on && lead.L.stand)) return [];
    const d = SIDES.map(k => S.feet[k]).find(F => F.state === 'drag');
    if (d) { if (d.cand) return [isHook(footPt(d.cand.hold, d.cand.slot, fp)) ? 'hook' : 'edge']; const t = blank(d).tech; return t === 'ground' ? [] : [t]; }
    const out = [], set = SIDES.map(k => S.feet[k]).filter(F => F.state === 'set' && F.tech !== 'ground');
    if (S.cog.hips) out.push('hips'); if (S.cog.flag) out.push('flag'); if (set.some(F => F.tech === 'hook')) out.push('hook');
    if (!out.length && set.length) out.push(set.some(F => F.tech === 'smear') ? 'smear' : 'edge');
    return out.slice(0, 2);
  }
  // heel / toe hook leg: the knee turns up and out, the leg pulls
  function hookLegs() {
    for (const k of SIDES) { const F = S.feet[k]; if (!(F.state === 'set' && F.tech === 'hook')) continue; const j = JK[k]; kneeP.copy(info.t).multiplyScalar(0.9).addScaledVector(S.wall.right, SD[k] * 0.7).addScaledVector(info.n, 0.35); hipOf(k, hr); ik2(hr, pose[j + 'Foot'], K.leg, K.leg, kneeP, pose[j + 'Knee']); }
  }

  // ---------- pose
  function buildPose(dt) {
    solveStance(dt, false);
    const hx = pose.head.clone(), nx = pose.neck.clone(), first = S.headInit; bodyJoints(S.wall, S.hu, S.hy, pose, info);
    if (first) { pose.head.lerp(hx, dt ? Math.pow(0.6, dt * 60) : 0.6); pose.neck.lerp(nx, dt ? Math.pow(0.5, dt * 60) : 0.5); } S.headInit = true;   // head/neck ride the bumpy surface samples: low-pass them (no bone constraint)
    updateHands(dt); updateFeet(dt, pose.hips); clampHands();
    info.dt = dt; limbs(S.wall, pose, handPoses(), footPoses(), info); hookLegs(); lead.sit(info); S.nok?.shape(info, S.wall);
    Object.assign(OUT, OUTFITS.hero);   // N9: the clothes you wear; CC1: and the figure you made (skin, hair, body, styles)
    for (const k of SIDES) { const h = S.hands[k], j = JK[k]; OUT.fingers[j] = h.state === 'drag' && h.felt >= 0 ? info.t : null; OUT.chalkCol[j] = h.tint > 0.03 ? tintC[j].set(OUTFITS.hero.skin).lerp(WHITE, 0.3 + 0.7 * h.tint) : null; }   // feel pose: fingers spread; N3: a chalked hand is white
  }
  // face direction while climbing: up and into the wall, turned towards the hand being dragged (smoothed)
  const OUT = { ...OUTFITS.hero, climb: true, look: V(0, 0, 1), fingers: { l: null, r: null }, chalkCol: { l: null, r: null } }, lookD = V(), WHITE = new THREE.Color('#fffdf2'), tintC = { l: new THREE.Color(), r: new THREE.Color() };
  function updateLook(dt) {
    lookD.copy(info.n).multiplyScalar(-0.55).addScaledVector(info.t, 0.45);
    const dh = SIDES.map(k => S.hands[k]).find(h => h.state === 'drag');
    if (dh) { tmp.subVectors(dh.aim, pose.head); if (tmp.lengthSq() > 1e-4) lookD.multiplyScalar(0.35).addScaledVector(tmp.normalize(), 0.9); }
    lookD.normalize(); OUT.look.lerp(lookD, damp(8, dt)).normalize();
  }
  const grips = () => SIDES.filter(k => isG(S.hands[k]));
  // ---------- G12: pump (forearms) + core
  const vibrate = ms => { if (!S.nok && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); };
  function open(h, cause) {   // a hand comes off its hold (it dangles; only both hands off is a fall)
    S.pops++; S.last.pop = { k: h.k, cause, t: S.clock, i: h.hold?.i }; if (cause === 'pump') report(pumpPopEvent); if (h.hold) slipped(h.hold.i); ui.puff(h.pos); vibrate(40);
    h.state = 'dangle'; h.hold = null; h.src = null; h.cand = null; h.dangT = h.crimpT = h.slipT = 0;
  }
  const chalkable = () => (S.phase === 'climb' && !SIDES.some(k => S.hands[k].chalking >= 0) && grips().length ? SIDES.find(k => S.hands[k].state === 'dangle') ?? null : null);
  function chalkUp() { const k = chalkable(); if (k) S.hands[k].chalking = 0; }
  input.on('key', c => { if (c === 'KeyC' && !S.nok) chalkUp(); });
  const down = V(), pull = V();
  // G15a: finger strength buys crimp / pinch pump and a longer hang on an Unknown crimp
  const popAt = h => (P.popAt + (h.hold && tierOf(h.hold) === 0 ? S.mod.popAdd : 0)) * handF(S, h);   // W1: friction sets how long fingers last
  const tremorAt = h => P.tremorAt * handF(S, h);
  const fingerF = type => (type === 'crimp' || type === 'pinch' ? S.mod.fingerPump * (1 + S.gx.crimp) : 1);
  function gauges(dt) {
    const w = S.wall, ground = onGround(); S.clock += dt; feetRules(dt);
    for (const k of SIDES) {
      const h = S.hands[k]; h.chalked = Math.max(0, h.chalked - dt); h.dangT = h.state === 'dangle' ? h.dangT + dt : 0;
      if (!isG(h)) { h.crimpT = h.slipT = 0; continue; }
      if (h.hold.type === 'crimp' && !ground && !S.nok) { h.crimpT += dt; if (h.crimpT >= popAt(h) - 1e-6) { open(h, 'crimp'); continue; } } else h.crimpT = 0;   // feet on the ground: nothing hangs on the fingers
      if (h.hold.type === 'sloper' && h.state === 'grip' && !S.nok) {   // friction hold: hips high above it, or a pull far off its downward load axis, peels the hand
        pull.subVectors(shoulder(h.k), h.grip); down.copy(h.hold.t).negate();
        const lim = S.mod.sloperDeg * handF(S, h), bad = pose.hips.y - h.grip.y > P.sloperHips || pull.angleTo(down) > lim * Math.PI / 180;
        h.slipT = bad ? h.slipT + dt : 0; if (h.slipT >= P.sloperDelay - 1e-6) { open(h, 'sloper'); continue; }
        h.edge = Math.max(bad ? 1 : 0, (pull.angleTo(down) * 180 / Math.PI - M.ringSloper) / (lim - M.ringSloper), (pose.hips.y - h.grip.y) / P.sloperHips);
      } else { h.slipT = 0; h.edge = 0; }
    }
    S.vibT -= dt; if (SIDES.some(k => S.hands[k].crimpT >= tremorAt(S.hands[k])) && S.vibT <= 0) { vibrate(P.vibMs); S.vibT = P.vibEvery; }
    let gr = grips();
    S.rest = gr.length === 2 && gr.every(k => S.hands[k].state === 'grip' && S.hands[k].hold.type === 'jug');
    if (S.matched && !S.matchTag) { S.matchTag = true; if (!S.nok) { const sv = load(), n = sv.matchTags | 0; if (n < MT.tagClimbs) { sv.matchTags = n + 1; save(sv); ui.tag(MT.tagSec); S.last.matchTag = { t: S.clock, n: n + 1 }; } } }
    shake.pick();
    for (const k of SIDES) { const h = S.hands[k]; if (h.chalking < 0) continue; h.chalking += dt; if (h.chalking >= P.chalkT - 1e-6) { h.chalking = -1; h.dipped = false; h.chalked = P.chalkDur * (1 + S.gx.last); h.chalkMoves = FX.moves; S.pump = Math.max(0, S.pump - P.chalk); ui.puff(h.pos, 'chalk'); S.last.chalk = { k, t: S.clock, moves: FX.moves }; } }
    // N3 match: both hands on one hold. A big hold (two slots) rests like a shake-out (jug: MT.rest.jug /s); a small one (one slot, any crimp or sloper) costs MT.smallMul more
    const mh = gr.length === 2 && S.hands.L.state === 'grip' && S.hands.R.state === 'grip' && S.hands.L.hold === S.hands.R.hold ? S.hands.L.hold : null, mrest = mh && mh.slots.length > 1 ? MT.rest[mh.type] ?? 0 : 0;
    S.matched = mh ? { i: mh.i, type: mh.type, big: mh.slots.length > 1, rest: mrest } : null; if (mrest) S.rest = true;
    let drain = 0, kind = null;
    for (const q of SIDES) { const o = S.hands[q]; o.tint += ((o.chalked > 0 ? o.chalkMoves / FX.moves : 0) - o.tint) * damp(6, dt); }
    if (mrest) { S.pump -= mrest * dt; drain = mrest; kind = 'match'; }
    else if (S.rest) { S.pump -= P.rest * dt; drain = P.rest; kind = 'rest'; }
    else if (S.shake) { S.pump -= S.shakeRate * dt; drain = S.shakeRate; kind = 'shake'; }
    else if (gr.length) {
      let r = gr.reduce((s, k) => s + P.rate[S.hands[k].hold.type] * (S.hands[k].chalked > 0 ? P.chalkMul : 1) * M.pump[tierOf(S.hands[k].hold)] * S.cog.f[k] * fingerF(S.hands[k].hold.type), 0) / gr.length * angleF() * (gr.length === 1 ? P.oneHand : 1);
      if (mh && !mrest) r *= MT.smallMul;
      if (ground) r *= P.ground; else if (w.b.angle > P.smearDeg && SIDES.every(k => !S.feet[k].hold)) r *= P.smear;
      if (S.mod.perks.dropKnee && w.b.angle > 0 && SIDES.some(k => S.feet[k].state === 'set' && S.feet[k].tech === 'hook')) r *= TR.dropKnee;
      S.pump += r * (S.loose ?? 1) * dt;
    }
    S.drain = drain > 0 && S.pump > 0 ? drain : 0; S.drainKind = S.drain ? kind : null;
    S.pump = Math.max(0, S.pump); S.peak = Math.max(S.peak, Math.min(P.max, S.pump));
    if (S.pump >= P.max && gr.length && !S.nok) { const k = gr.reduce((a, b) => (P.rate[S.hands[b].hold.type] > P.rate[S.hands[a].hold.type] ? b : a)); open(S.hands[k], 'pump'); S.pump = P.drop; gr = grips(); }
    S.pump = Math.min(P.max, S.pump);
    for (const k of SIDES) { const h = S.hands[k]; h.risk = isG(h) ? Math.min(1, Math.max(0, S.pump / P.max, h.crimpT / popAt(h), h.edge || 0)) : 0; }   // slip risk, shown by the ring on the hand (G13)
    lead.gauges(dt, gr); gr = grips(); if (S.phase !== 'climb') return;
    if (S.rest || S.shake) S.core = Math.min(S.mod.coreMax, S.core + CO.rest * dt);
    if (S.nok) S.core = S.mod.coreMax;   // B1: Nok's only way off is the one fall climb/belay.js gives her
    S.coreMin = Math.min(S.coreMin, S.core);
    if (S.core < CO.low) S.lowCore = true; else if (S.core > CO.back) S.lowCore = false;
    S.offT = gr.length ? 0 : S.offT + dt;
    clockXp(dt, ground || (lead.on && !gr.length));
    if (!S.nok) breathe(S.pump, dt);
  }
  function fall() {
    if (S.phase !== 'climb') return;
    dyno.reset(); S.proj.broke(); if (lead.catchFall()) return;
    for (const k of SIDES) if (isG(S.hands[k])) slipped(S.hands[k].hold.i);
    for (const k of SIDES) { S.hands[k].src = null; if (S.hands[k].state === 'drag') S.hands[k].state = 'dangle'; S.hands[k].hold = S.hands[k].state === 'dangle' ? null : S.hands[k].hold; }
    for (const k of SIDES) S.feet[k].src = null; S.rd = createRagdoll(pose, prevPose, S.lastDt, { wall: S.wall }); S.rd.update(0, pose); S.phase = 'fall'; S.fallT = 0; S.falls++; S.land = S.nok ? null : padHook.land(S.wall, pose.hips); modes.setMode('fall'); ring.visible = false;   // N17: what the body will land on
    S.shake = null; S.slideRun = 0; S.last.fall = { pump: S.pump, core: S.core, off: S.offT }; if (S.attempted) report(fallEvent);
  }
  function complete() {
    S.phase = 'top'; S.t = 0; S.proj.top();
    if (S.from !== null) S.last.section = { id: S.id, from: S.from };   // P1: topping out of a section try is no send: no tick, no beta line, no card
    else {
      S.completed++; recordTick(S.id); recordTop(S.id, [...S.gripped]);   // G13c: the first top-out saves your beta (holds in the order first used), later ones darken it
      window.dispatchEvent(new CustomEvent('climb:complete', { detail: { id: S.id, pump: S.pump, core: S.core, moves: S.moves, nok: !!S.nok } }));
      S.last.complete = { id: S.id, pump: S.pump, peak: S.peak, pops: S.pops, core: S.core, coreMin: S.coreMin, moves: S.moves };
    }
    S.shake = null; if (!S.wall.b.dws) ui.fade(true, 800); ring.visible = false; for (const k of SIDES) S.feet[k].src = null;
  }

  // ---------- per frame (called only while mode != walk)
  const view = (...a) => { if (!S.nok) ccam.update(...a); };   // B1: while Nok climbs the belay camera looks instead
  function update(dt, t) {
    setBody(S.nok ? OLD : HERO); dt = Math.min(dt, 0.05); S.lastDt = dt; S.t += dt; tired.undo(); const w = S.wall; if (!w) return;
    if (S.phase !== 'approach' && S.phase !== 'blend') w.morph(dt);   // G13b: learned holds grow their new look once the climb has begun
    // in-reach cue (G11): the chalk of holds a hand could take brightens a little; it fades back when the climb ends
    if (S.phase === 'climb' && !S.nok) { reachSet.clear(); for (const hold of w.holds) { if (!tierOf(hold)) continue; w.gripPos(hold, 0, tmp); for (const k of SIDES) { const hd = S.hands[k]; if (!(isG(hd) && hd.hold === hold) && shoulder(k).distanceTo(tmp) <= reach()) reachSet.add(hold.i); } } w.reach(reachSet, dt); }
    else if (S.phase !== 'approach' && S.phase !== 'blend') w.reach(null, dt);
    if (S.phase === 'approach') {
      const st = w.holds[0], tg = w.surf((w.holds[0].u + w.holds[1].u) / 2, 0.3, A).p, fx = tg.x + w.front.x * 0.62 - hero.s.x, fz = tg.z + w.front.z * 0.62 - hero.s.z, l = Math.hypot(fx, fz);
      hero.update(dt, { x: -fx / (l || 1), y: fz / (l || 1), mag: l > 0.1 ? 1 : 0, run: false }, 0);
      view(dt, stanceHipsPos().hips);
      if (l < 0.12 || S.t > 1.1) { S.phase = 'blend'; S.t = 0; for (const j of JOINTS) walkSnap[j].copy(pose[j]); }
      return;
    }
    if (S.phase === 'blend') {
      solveStance(dt, true); bodyJoints(w, S.hu, S.hy, scratch, info);
      const e = sstep(S.t / 0.7);
      for (const k of SIDES) { S.hands[k].pos.copy(S.hands[k].grip); }
      info.dt = dt; limbs(w, scratch, handPoses(), footPoses(), info);
      for (const j of ['hips', 'tail', 'chest', 'neck', 'head', 'lSh', 'rSh', 'lHand', 'rHand', 'lFoot', 'rFoot']) pose[j].lerpVectors(walkSnap[j], scratch[j], e);
      limbs(w, pose, { L: pose.rHand, R: pose.lHand }, { L: pose.rFoot, R: pose.lFoot }, info, e);
      view(dt, scratch.hips);
      if (S.t >= 0.7) { S.phase = "climb"; S.t = 0; }
      return;
    }
    if (S.phase === 'climb') {
      for (const j of JOINTS) prevPose[j].copy(pose[j]);
      dyno.update(dt); if (S.phase !== 'climb') return;   // G16a: it jumped this frame
      buildPose(dt); updateLook(dt); gauges(dt); if (S.phase !== 'climb') return; lead.draw(dt);
      const footDrag = SIDES.some(k => S.feet[k].state === 'drag'), dragging = footDrag || grab.hipsHeld || SIDES.some(k => S.hands[k].state === 'drag');
      view(dt, dragging || dyno.charging ? ccam.st.focus : lead.focus() ?? stanceHipsPos().hips, false, footDrag, !dragging && lead.on && (lead.L.hang || !!lead.L.stand) && !grips().length);   // camera holds still while a hand is dragged: 1:1 on screen
      // highlight the hold that would grip
      const dh = SIDES.map(k => S.hands[k]).find(h => h.cand && h.felt < 0 && tierOf(h.cand.hold) > 0); ring.visible = !!dh;   // once felt, the spread fingers take over from the ring; a hold never found has no marker
      const df = SIDES.map(k => S.feet[k]).find(F => F.state === 'drag' && F.cand && (tierOf(F.cand.hold) > 0 || ticked(F.cand.hold))); if (df) { ring.visible = true; footPt(df.cand.hold, df.cand.slot, ring.position).addScaledVector(df.cand.hold.n, -0.1); ring.quaternion.setFromUnitVectors(V(0, 0, 1), df.cand.hold.n); ring.scale.setScalar(0.8); }
      if (dh) { w.gripPos(dh.cand.hold, dh.cand.slot, ring.position); ring.position.addScaledVector(dh.cand.hold.n, 0.04); ring.quaternion.setFromUnitVectors(V(0, 0, 1), dh.cand.hold.n); ring.scale.setScalar(1 + 0.12 * Math.sin(t * 10)); }
      // finish
      const top = lead.on || S.nok ? -1 : w.holds.length - 1, onTop   // a lead route ends at its anchor, not on a hold (G-I3b2: and Nok's laps end where she decides: climb/dws.js)
         = grips().filter(k => S.hands[k].state === 'grip' && S.hands[k].hold.i === top);
      S.topT = onTop.length ? S.topT + dt : 0; if (onTop.length === 2 || S.topT >= 1) { complete(); return; }
      if (S.offT > K.offT && !S.nok && !(lead.on && (lead.L.hang || lead.stand()))) fall();   // L4: over a rest ledge, letting go is standing on it
      if (!S.nok) ui.set(onGround() ? 'Back' : lead.on && lead.onLedge() ? 'Rest' : 'Drop');
      if (S.phase === 'climb') tired.apply();   // F3: on the drawn pose only, undone before the next frame
      return;
    }
    if (S.phase === 'dyno') { for (const j of JOINTS) prevPose[j].copy(pose[j]); dyno.flight(dt); buildPose(dt); updateLook(dt); lead.draw(dt); view(dt, pose.hips); dyno.settle(); return; }
    if (S.phase === 'catch') { for (const j of JOINTS) prevPose[j].copy(pose[j]); lead.fallUpdate(dt); lead.draw(dt); view(dt, pose.hips, false, false, true); return; }
    if (S.phase === 'lower') { const more = lead.lowerStep(dt); buildPose(dt); updateLook(dt); lead.draw(dt); view(dt, lead.focus() ?? stanceHipsPos().hips, false, false, true); if (!more) { if (S.nok) S.phase = 'landed'; else { S.phase = 'exit'; S.t = 0; ui.fade(true, 200); } } return; }
    if (S.phase === 'landed') { lead.draw(dt); return; }   // B1: Nok on the ground, untying (climb/belay.js moves the pose, then nokStop)
    if (S.phase === 'fall') {
      S.fallT += dt; S.rd.update(dt, pose); S.wall.b.show?.(pose, dt, S.jumped);
      tmp.set(0, 0, 0); for (const j of ['hips', 'chest', 'head']) tmp.add(pose[j]); tmp.multiplyScalar(1 / 3); if (!S.nok) ccam.update(dt, tmp, false, false, false, true);   // (Nok's fall is not framed by the climb camera: it was never begun on a fresh page)
      if (S.land && S.rd.touched && !S.nok) { const L = S.land; if (L.t === undefined) { L.t = 0; padHook.landed(L, pose.hips); } L.t += dt; camera.position.y -= L.bump * Math.exp(-L.t * 6) * Math.sin(Math.min(L.t * 24, Math.PI * 3)); camera.updateMatrixWorld(); }   // N17: the camera bumps as the body lands (hard on the ground, soft on pads)
      if (S.wall.b.dws) seaCam();
      if (S.fallT > 2.5 || (S.rd.settled && S.fallT > 0.7)) { if (S.fallT < 2.5) S.fallT = 2.5; }
      // G-I3b2: a deep water fall lasts until the splash and the sink are over
      if (S.fallT >= (S.wall.b.dws ? 3.4 : 2.5) && S.phase === 'fall') { S.phase = 'fallend'; S.t = 0; if (!S.nok?.quiet) ui.fade(true, 220); S.last.fallDuration = S.rd.age; }
      return;
    }
    if (S.phase === 'fallend') { S.rd.update(dt, pose); S.wall.b.show?.(pose, dt, S.jumped); if (S.wall.b.dws) seaCam(); if (S.t >= 0.25) { endClimb(); S.last.fallBack = S.fallT + S.t; } return; }
    if (S.phase === 'top') {
      buildPose(dt); updateLook(dt); ccam.update(dt, stanceHipsPos().hips);
      if (w.b.dws && !S.nok) { if (S.t >= 0.9 && !S.topHint) { S.topHint = true; onTop?.(w); } return; }   // G-I3b2: wait on the top holds for the jump
      if (S.t >= 0.9) endClimb(); return;
    }
    if (S.phase === 'exit') { buildPose(dt); lead.draw(dt); if (S.t >= 0.2) endClimb(); }
  }

  const debug = {
    get lead() { return lead.info; }, leadMode: lead, get dyno() { return dyno.info; },
    get phase() { return S.phase; }, get section() { return S.from; }, get proj() { return S.proj; }, get id() { return S.id; }, get pump() { return S.pump; }, get core() { return S.core; }, get coreMax() { return S.mod.coreMax; }, get mod() { return S.mod; }, get loose() { return S.loose ?? 1; }, refresh, get peak() { return S.peak; }, get coreMin() { return S.coreMin; }, get friction() { return S.f; }, get pops() { return S.pops; }, get shake() { return S.shake; }, get tired() { return S.tired; }, get handRings() { return ui.handRings; }, get matched() { return S.matched; }, get drain() { return S.drain; }, get drainKind() { return S.drainKind; }, get shakeAt() { return S.shakeAt; }, get chalkMoves() { return Math.max(S.hands.L.chalkMoves, S.hands.R.chalkMoves); }, get matchTag() { return S.matchTag; }, get shakeInfo() { return shake.info; }, shakePress: shake.press, get lowCore() { return S.lowCore; }, get chalkable() { return chalkable(); }, chalkUp, get moves() { return S.moves; }, get falls() { return S.falls; }, get slides() { return S.slides; }, get slideRun() { return S.slideRun; }, get line() { return S.line; }, ticked, get feels() { return S.feels; }, get tiers() { return S.tier; }, turn,
    tierOf: i => S.tier[i] ?? 0, get rest() { return S.rest; }, get last() { return S.last; },
    grab, get cog() { return S.cog; }, get cuts() { return S.cuts; }, get tech() { return techWords(); }, footRadius, footPt, offNormal,
    footScreen: (k, out = new THREE.Vector2()) => worldToScreen(S.feet[k].pos, camera, out),
    get jumped() { return !!S.jumped; }, jump, get holds() { return S.wall?.holds ?? []; }, get hands() { return S.hands; }, get feet() { return S.feet; }, get reach() { return reach(); }, walls, S, pose,
    get restPoseRd() { return S.rd; },
    handScreen: (k, out = new THREE.Vector2()) => worldToScreen(S.hands[k].pos, camera, out),
    holdScreen: (i, slot = 0, out = new THREE.Vector2()) => { S.wall.gripPos(S.wall.holds[i], slot, tmp); return worldToScreen(tmp, camera, out); },
    shoulder: k => shoulder(k), get outfit() { return OUT; }, get chalkDur() { return P.chalkDur * (1 + S.gx.last); }, fingerF,
  };
  modes.handlers.climb = enter;
  const nok = { start: (id, ctl) => !!enter(id, null, ctl), reach: k => begin(S.hands[k], 'ai'), grip: nokGrip, fall, stop: nokStop, S, pose, gear: OUT };
  return { nok, group, walls, lead, firstWalls: first, addWalls, addWallsEased, update, enter, spots: id => startSpots(walls[id], lead.walls.get(id)?.bolts), debug, ui, get outfit() { return S.phase === 'climb' || S.phase === 'dyno' || S.phase === 'top' || S.phase === 'exit' || S.phase === 'catch' || S.phase === 'lower' ? OUT : undefined; } };
}
