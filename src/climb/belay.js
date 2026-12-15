// B1 play as the belayer, B1b belay by watching, B1c with action keys. Nok climbs the lead route with the climber's own body (climb/climber.js, S.nok) and the check driver's beta; you belay her.
// Keys: S hold pays rope out, W hold takes it in, Space hold is the brake, Shift taps a hop for a soft catch, Esc stops. Nothing is automatic. You watch her: she reaches to her tie-in and pulls
// rope up before a clip (pay out in time), a foot slips and her body swings out before a fall (brake on, hop just before the rope comes tight), "Take!" (take in, then brake), "Lower me!" (Space + S).
// Mistakes cost: a short-rope (pump, and a second one in a row may drop her), no brake (she drops 1.5 m more), near the ground, a fast lower. At the end she rates the belay: Great, OK or Scary.
// There is no injury and never a ground fall: the rope always holds.
// B1d: with the prompts setting on, small key caps and a ring by Nok say when (S at a clip, Space as she comes off, Shift when the ring meets her = "Perfect!" and a soft catch). Off = B1c exactly.
import * as THREE from 'three';
import { C } from '../config.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { recordSeen, recordBelay, getBelay, setBelayTired, isBelayTired, getPrompts } from '../core/save.js';
import { cruxOf, frenchN } from './project.js';
import { createBelayCam } from './belayCam.js';   // N5: the free orbit camera (the old one in climbCam.js stays, unused)
import { createBelayHud } from '../ui/belayHud.js';
import { gearFx } from './gearHook.js';   // N9
import { rng } from '../world/noise.js';
import { hashStr } from '../world/gen/rng.js';
import { newPose, JOINTS } from '../char/rig.js';
import { walkPose } from '../char/walk.js';
import { clientLine } from '../data/dialogue.js';
import { damp } from '../core/ease.js';

const K = C.belay, SIDES = ['L', 'R'], UP = new THREE.Vector3(0, 1, 0);
// G-I3b3 bring-up: on a multi-pitch you belay Nok up from the anchor above her (top rope: she clips nothing). Past UP_SLACK of loose rope she waits and calls "Take!"; left alone you take in by yourself.
const UP_SLACK = 1.6, UP_PACE = { wait: 0.12, speed: 3.2, feel: 0.08 };   // and she seconds faster than she leads (a pitch is 35-45 m)
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
// N9: a softer rope forgives more: the good band of slack is wider by gear tol (up by tol, down by half of it) and a clip is still made a little tighter
const band = () => { const x = gearFx().tol; return [K.good[0] - x / 2, K.good[1] + x]; };
const shortPump = () => K.shortPump * (1 + gearFx().short);   // the pump a short clip costs (an easier device: less)
const isOn = h => h.state === 'grip' || h.state === 'snap';

// the chance of her one fall, by grade
export function fallChance(grade) {
  const g = frenchN(grade), p = K.fall; if (g <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (g <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (g - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
  return p.at(-1)[1];
}

export function createBelay({ climb, npcs, hero, camera }) {
  const nok = climb.nok, S = nok.S, pose = nok.pose, lead = climb.lead, view = createBelayCam(camera), hud = createBelayHud(camera);
  const outfit = { ...npcs.outfit, climb: true, look: nok.gear.look, fingers: nok.gear.fingers };
  const standing = newPose(), from = newPose(), tgt = new THREE.Vector3(), v = new THREE.Vector3(), SHOES = { mode: 'feet' };
  let B = null, last = null, lastCue = null;
  const ropeCol = new THREE.Color(K.rope.good), ropeTo = new THREE.Color();
  let upHeld = false; const key = c => input.keys.has(c), pay = () => key('KeyS'), takeIn = () => key('KeyW') || upHeld, brake = () => key('Space'), anyKey = () => pay() || takeIn() || brake() || key('ShiftLeft') || key('ShiftRight');

  const say = (key, secs = 2.8) => { B.line = key; B.lineT = secs; B.said.push([+B.time.toFixed(2), key]); };
  const quiet = key => { if (B.line === key) B.lineT = 0; };
  // the holds she used are noted; what you learn of them is decided by the rating at the end
  function learn(hold) { B.seen.add(hold.i); }

  // the tell before her fall: the foot on the side she is reaching to comes off and kicks out, her body swings out from the rock, the hand still on shakes
  function shape(info, w) {
    const s = B?.slip; if (!s || S.phase !== 'climb') return;
    const u = sstep(s.t / 0.22), side = s.k === 'L' ? -1 : 1, loose = s.k === 'L' ? 'l' : 'r', grip = s.k === 'L' ? 'r' : 'l';
    v.copy(info.n).multiplyScalar(0.2 * u).addScaledVector(w.right, 0.1 * u * side);
    for (const j of ['hips', 'chest', 'tail', 'lSh', 'rSh']) pose[j].add(v);
    pose.head.addScaledVector(v, 0.4); pose.neck.addScaledVector(v, 0.5);   // (climber.js low-passes these two with the last frame, which has the swing in it)
    pose[loose + 'El'].addScaledVector(v, 0.7); pose[loose + 'Hand'].addScaledVector(v, 0.7); pose[grip + 'El'].addScaledVector(v, 0.5);
    v.copy(info.n).multiplyScalar(0.42 * u); v.y -= 0.3 * u; pose[loose + 'Foot'].add(v); pose[loose + 'Knee'].addScaledVector(v, 0.55);
    v.copy(w.right).multiplyScalar(0.05 * u * Math.sin(s.t * Math.PI * 2 * 13)); pose[grip + 'Hand'].add(v); pose[grip + 'El'].addScaledVector(v, 0.6);
  }

  function start(id) {
    if (B || modes.mode !== 'walk' || modes.uiOpen || isBelayTired()) return false;
    const w = climb.walls[id], q = lead.walls.get(id); if (!w || !q) return false;
    npcs.belayAt(w.b.belay || null); npcs.hurry(0); const at = npcs.nokSpot;
    const R = rng(hashStr(`${C.world.seed}|belay|${id}|${getBelay(id).n}`));
    const b = {
      id, w, at, step: 'tie', time: 0, t: 0, out: null, need: 0, slack: K.target, free: 9, work: 0, speed: 0, wait: K.pace.wait,
      footU: (w.holds[0].u + w.holds[1].u) / 2, willFall: R() < fallChance(w.b.grade), rand: R, crux: cruxOf(w.holds), fell: false, warned: false, shortRow: 0, tightT: 0, idle: 0, alone: false, hopAt: null, hopEarly: false, prompts: getPrompts(), meet: null, tapAt: null, perfect: false, sHeld: 0, checked: false, tightAt: null, braked: null, run: 0, deck: 0, fast: 0, plain: 0, looseT: 0, rate: '',
      move: null, clip: null, second: null, slip: null, rest: -1, topT: 0, line: null, lineT: 0, said: [], seen: new Set(), self: 0, easy: 0,
      count: { good: 0, short: 0, soft: 0, hard: 0 }, shape,
      anchored() { b.step = 'top'; b.t = 0; b.idle = 0; b.clip = b.move = b.second = null; say('lower', 99); },
      bump() { say(lead.L.fall?.nok?.ground ? 'scared' : 'hard'); },
    };
    B = b;   // (npcs.js ropeEnd is the stand-in from here on)
    const bolt = q.bolts[0].pos, yaw = Math.atan2(bolt.x - at.x, bolt.z - at.z);
    if (!nok.start(id, b)) { B = null; return false; }
    npcs.standIn({ x: at.x, z: at.z, yaw }); hero.teleport(at.x, at.z, yaw); hero.s.speed = 0;
    for (const k of SIDES) learn(S.hands[k].hold);
    document.querySelectorAll('.wpeb').forEach(e => { e.style.display = 'none'; });
    input.orbit.dx = input.orbit.dy = 0; view.begin(); hud.begin();
    return true;
  }
  function finish() { const was = B; last = B; B = null; upHeld = false; if (!was?.up) npcs.standIn(null); hud.end(); view.end(); lead.rope.tint(null); if (was?.up) was.onDone?.(was); }
  // G-I3b3: bring Nok up pitch `id` from its anchor. o = { at: {x, y, z, yaw} where you stand at the top, work(k) your hands (+1 give, -1 take in), onDone(B) once she is up and untied }
  function bringUp(id, o) {
    if (B || modes.mode !== 'walk' || modes.uiOpen) return false;
    const w = climb.walls[id], q = lead.walls.get(id); if (!w || !q) return false;
    const b = {
      id, w, at: o.at, up: true, onDone: o.onDone, step: 'tie', time: 0, t: 0, out: null, need: 0, slack: K.target, free: 9, work0: 0, speed: 0, wait: K.pace.wait,
      footU: (w.holds[0].u + w.holds[1].u) / 2, willFall: false, rand: rng(hashStr(`${C.world.seed}|bringup|${id}`)), crux: cruxOf(w.holds), fell: false, warned: false, shortRow: 0, tightT: 0, idle: 0, alone: false, hopAt: null, hopEarly: false, prompts: false,
      meet: null, tapAt: null, perfect: false, sHeld: 0, checked: false, tightAt: null, braked: null, run: 0, deck: 0, fast: 0, plain: 0, looseT: 0, rate: '', waitT: 0, took: 0,
      move: null, clip: null, second: null, slip: null, rest: -1, topT: 0, line: null, lineT: 0, said: [], seen: new Set(), self: 0, easy: 0, count: { good: 0, short: 0, soft: 0, hard: 0 }, shape,
      anchored() { b.step = 'up'; b.t = 0; b.idle = 0; b.clip = b.move = b.second = null; say('thanks', 3); },
      bump() {},
    };
    B = b;
    if (!nok.start(id, b)) { B = null; return false; }
    input.orbit.dx = input.orbit.dy = 0; view.begin(); hud.begin();
    return true;
  }
  const stop = () => { if (B && B.step !== 'done') { B.step = 'done'; B.slip = null; nok.stop(); } };

  // ---------- the rope: `out` is what the belayer has paid out, `need` what the line to her takes (the rope she pulls up for a clip is clipPull more). B1c: only your keys move it:
  // S gives rope (not while the brake is on), W takes it in as far as it is tight. As she climbs she uses rope, so slack runs out unless you give.
  function rope(dt) {
    const L = lead.L; if (!L) return;
    const c = B.clip; B.need = lead.ropeUsed() + (c && (c.phase === 'wait' || (c.phase === 'going' && L.clip)) ? K.clipPull : 0);   // (once clipped, the pulled loop is in the line itself)
    if (B.out === null || B.step === 'tie') B.out = B.need + K.target;
    B.work = 0; if (anyKey()) B.idle = 0; else B.idle += dt;
    if (B.step === 'climb' || B.step === 'hang') {
      if (takeIn()) { const d = Math.min(K.rate * dt, Math.max(0, B.out - B.need - (B.up ? K.target : 0))); B.out -= d; if (d > 0) B.work = -1; }   // (bringing her up: W keeps the rope snug, never tight)
      else if (pay() && !brake()) { B.out = Math.min(B.need + K.max, B.out + K.rate * dt); B.work = 1; }
    }
    if (B.up && B.idle >= K.idleT && B.out > B.need + K.target) { B.out = Math.max(B.need + K.target, B.out - K.rate * dt); B.work = -1; B.alone = true; }   // G-I3b3: left alone you take in by yourself
    if (B.up && B.work < 0) B.took += dt;
    B.slack = B.out - B.need;
  }
  // she comes off: the tell starts. With prompts, the ring is timed now: it meets her `hopT`/2 s before the rope comes tight on a wall (the tap counts until the rope has her) and after it under a roof (as in B1c)
  const ringAt = () => { const t = lead.tightIn(); return t === null ? null : B.time + Math.max(0, K.slipT - (B.slip?.t ?? K.slipT)) + t + (lead.L.wall.dev ? K.hopT / 2 : -K.hopT / 2); };
  function startSlip(k) { B.slip = { t: 0, k, early: false }; if (B.prompts) { B.hopEarly = false; B.tapAt = null; B.meet = ringAt(); } }
  function pullsItself() { say('sigh'); B.out = B.need + K.selfSlack; B.slack = K.selfSlack; B.free = 0; B.self++; }

  // ---------- climbing: the driver's beta. The lower hand moves to the next hold; on a rest both hands, then shake; clip whenever a draw is in reach
  const slotOf = (hold, k) => { const sl = hold.slots; if (sl.length < 2) return 0; if (sl[0][0] !== sl[1][0]) return k === 'L' ? 0 : 1; const o = S.hands[k === 'L' ? 'R' : 'L']; return o.hold === hold && o.slot === 0 ? 1 : 0; };
  function plan() {
    const holds = B.w.holds;
    if (B.second) { const m = B.second; B.second = null; return { ...m, t: 0, on: 0, going: false }; }
    const top = Math.max(...SIDES.map(k => (isOn(S.hands[k]) ? S.hands[k].hold.i : -1))), i = top + 1; if (i >= holds.length) return null;
    const y = k => (isOn(S.hands[k]) ? S.hands[k].hold.y : -1), u = k => (isOn(S.hands[k]) ? S.hands[k].hold.u : holds[i].u);
    const k = y('L') < y('R') - 0.01 ? 'L' : y('R') < y('L') - 0.01 ? 'R' : holds[i].u < (u('L') + u('R')) / 2 ? 'L' : 'R';
    return { k, i, t: 0, on: 0, going: false };
  }
  // a clip, in what you see: the free hand goes down to the tie-in and takes the rope, pulls it up (reachT), then she needs clipPull more of it
  function reachFor(q) {
    const h = S.hands[q.k], was = isOn(h) ? { hold: h.hold, slot: h.slot } : null;
    if (!nok.reach(q.k)) return;
    h.rope = true; h.aim.copy(h.pos); B.clip = { q: { ...q, was }, k: q.k, phase: 'reach', t: 0, short: false }; B.sHeld = 0; say('clip');
  }
  // the hand lets the reach go (nok.reach took it: it is nobody's again)
  const drop = h => { h.rope = false; h.src = null; };
  function clipping(dt) {
    const c = B.clip, h = S.hands[c.k], L = lead.L;
    if (c.phase === 'going') { if (!L.clip) { B.clip = null; B.wait = K.pace.wait; } return; }
    if (h.state !== 'drag') { drop(h); B.clip = null; return; }
    c.t += dt;
    h.aim.copy(pose.hips).lerp(pose.chest, 0.12).addScaledVector(B.w.front, -0.06);   // the tie-in (as lead.js)
    if (c.phase === 'wait' || c.t > K.reachT * 0.5) h.aim.addScaledVector(UP, 0.46 + (c.phase === 'wait' ? 0.12 * Math.sin(c.t * 9) : 0)).addScaledVector(B.w.front, 0.1);   // up with it; short of rope she tugs
    if (c.phase === 'reach') { if (c.t >= K.reachT) { c.phase = 'wait'; c.t = 0; } return; }
    if (B.slack >= K.clipOk - gearFx().tol / 2) {
      if (lead.startClip(c.q)) { h.src = null; c.phase = 'going'; if (!c.short) { B.count.good++; B.shortRow = 0; } quiet('slack'); } else { drop(h); B.clip = null; }
      return;
    }
    if (!c.short && c.t >= K.shortT) {
      c.short = true; B.count.short++; B.shortRow++; say('slack', 99); S.pump = Math.min(C.climb.pump.max, S.pump + shortPump());
      if (B.shortRow >= 2 && L.clipped.length && B.rand() < K.shortFall) { drop(h); B.clip = null; B.fell = true; startSlip(c.k); return; }   // the second one in a row, pumped: she may come off
    }
    if (c.t >= K.selfT) { c.t = K.shortT; pullsItself(); }
  }
  function climbing(dt) {
    if (S.phase !== 'climb') return;
    const L = lead.L;
    if (B.slip) { B.slip.t += dt; if (B.slip.t >= K.slipT) fall(); return; }
    if (B.clip) { clipping(dt); return; }
    const settled = SIDES.every(k => S.hands[k].state !== 'snap');
    const q = !B.up && !B.move && settled && lead.clippable(); if (q) { reachFor(q); return; }
    if (B.up) { if (B.slack > UP_SLACK && !B.move) { B.waitT += dt; if (B.line !== 'take') say('take', 99); return; } if (B.line === 'take') quiet('take'); }   // G-I3b3: too much rope out under her: she waits for you to take in
    // the rope is tight and nothing is given: she cannot go up it. (Left alone she pulls a little through herself in the end)
    if (B.slack < -0.05) { B.tightT += dt; if (B.tightT > K.shortT && B.line !== 'slack') say('slack', 99); if (B.tightT > K.selfT) { pullsItself(); B.tightT = 0; } return; }
    if (B.tightT) { B.tightT = 0; quiet('slack'); }
    if (!B.move) {
      if (B.rest >= 0) { B.rest += dt; if (S.pump > K.rest.pump && B.rest < K.rest.max) return; B.rest = -1; }
      B.wait -= dt; if (B.wait > 0 || !settled) return;
      B.move = plan();
      if (!B.move) { B.topT += dt; if (B.topT > 2) lead.forceClip(L.bolts.length - 1); return; }   // on the last hold: the anchor, from wherever she can reach it
    }
    const m = B.move, hold = B.w.holds[m.i], h = S.hands[m.k];
    if (!m.going) { if (!nok.reach(m.k)) return; m.going = true; if (m.i === B.crux[0] && !B.warned) { B.warned = true; say('watch'); } }
    if (h.state !== 'drag') { B.move = null; return; }
    B.w.gripPos(hold, slotOf(hold, m.k), tgt);
    const P = B.up ? UP_PACE : K.pace, d = h.aim.distanceTo(tgt), step = P.speed * dt; h.aim.lerp(tgt, d > step ? step / d : 1);
    m.t += dt;
    if (B.willFall && !B.fell && L.clipped.length && m.i > B.crux[0] && m.t >= 0.3 && pose.hips.y - B.w.floor(pose.hips.x, pose.hips.z) >= K.deck + K.fallHigh) { B.fell = true; startSlip(m.k); return; }   // (her seeded fall comes high enough that a fall is not near the ground by itself)
    if (h.pos.distanceTo(tgt) < 0.1 || m.t > 1.4) m.on += dt;
    if (m.on < P.feel) return;
    nok.grip(m.k, hold, slotOf(hold, m.k)); learn(hold); B.move = null; B.wait = P.wait;
    const o = m.k === 'L' ? 'R' : 'L', joined = S.hands[o].hold === hold;
    if (!joined && hold.slots.length > 1 && (hold.rest || m.i === B.w.holds.length - 1)) B.second = { k: o, i: m.i };
    else if (hold.rest) B.rest = 0;
  }

  // ---------- the fall and the catch. Two things are decided when the rope comes tight (the time a free fall of her length takes): the brake (Space held?) and the hop (Shift tapped in the
  // `hopT` s before). No brake = the rope runs, she drops `run` m more. A hop with the brake on = a soft catch. A hop too early only makes you jump.
  function fall() {
    if (S.phase !== 'climb' || !lead.L.clipped.length) return false;
    B.fell = true; B.fallAt = B.move?.i ?? null; B.move = B.clip = B.second = B.slip = null; B.rest = -1; if (B.prompts && B.meet === null) { B.meet = ringAt(); B.tapAt = null; }
    B.step = 'catch'; B.t = 0; B.soft = false; B.perfect = false; B.checked = false; B.braked = null; B.hopAt = null; B.tightAt = null;
    for (const k of SIDES) drop(S.hands[k]);
    say('fall'); nok.fall(); return true;
  }
  // Shift: the belayer hops
  function hop() {
    if (!B) return; npcs.hop();
    if (B.prompts && B.meet !== null && (B.slip || B.step === 'catch')) {   // the ring: the first tap after it shows counts, one before it is a hop for nothing
      if (B.time < B.meet - K.ring) B.hopEarly = true; else if (B.tapAt === null) B.tapAt = B.time;
    }
    else if (B.step === 'climb' && B.slip) B.hopEarly = true;
    else if (B.step === 'catch' && B.hopAt === null) B.hopAt = lead.L?.fall?.t ?? 0;
  }
  // the rope comes tight: on a wall when the free fall ends (F.caughtAt), under a roof when the harness has run out the rope's length. The brake is read then; the hop counts if it was tapped in the `hopT` s
  // before (under a roof, where it comes tight at once, up to `hopT` s after too, while she still swings on it)
  function tightNow(F) { if (F.air) { const a = lead.L.air, b = lead.L.bolts[F.clip]; return !!a && !!b && a.p.distanceTo(b.pos) >= a.len - 0.02; } return F.caughtAt !== undefined; }
  function watchTight(F) {
    if (B.tightAt === null && tightNow(F)) { B.tightAt = F.air ? F.t : F.caughtAt; B.braked = brake(); if (!B.braked) { lead.runOut(K.run); B.run++; } }
    if (B.tightAt !== null && !B.checked && F.t >= B.tightAt + (F.air ? K.hopT : 0) - 1e-6) {
      B.checked = true;
      const hit = B.prompts && B.meet !== null ? B.tapAt !== null && Math.abs(B.tapAt - B.meet) <= K.hopT / 2 : B.hopAt !== null && B.hopAt >= B.tightAt - K.hopT;
      if (B.braked && hit && !B.hopEarly && lead.softCatch()) { B.soft = true; if (B.prompts && B.meet !== null) { B.perfect = true; say('perfect'); } }
    }
  }
  function caught() {
    const h = S.last.hang; B.count[B.soft ? 'soft' : 'hard']++;
    const deck = h.ground || h.minHips < K.deck; if (deck) B.deck++; if (!B.soft && B.braked) B.plain++;
    const line = deck ? 'scared' : B.perfect ? 'perfect' : B.soft ? 'nice' : 'hard'; if (B.line !== line) say(line);
    B.meet = null; B.step = 'hang'; B.t = 0; B.taken = -1; B.asked = false; B.looseT = 0; B.out = lead.ropeUsed() + 0.4;
  }
  // sitting on the rope: "Take!": W takes in until it is tight, then Space holds her and she rests. Let the brake go and she sinks a little and calls again. Left alone she sets herself on the rope in the end.
  function hanging(dt) {
    const L = lead.L, alone = B.idle >= K.idleT;
    if (B.taken < 0) {
      if (!B.asked) { if (B.t > 1.2) { B.asked = true; say('take'); } return; }
      if (alone) { B.out = B.need; B.slack = 0; B.alone = true; }
      if (B.slack <= 0.02) {
        if (brake() || alone) { lead.take(); B.taken = 0; B.looseT = 0; } else if ((B.looseT += dt) > 1.5) { B.out += 0.3; B.looseT = 0; say('take'); }
      }
      return;
    }
    if (!brake() && !B.alone) { lead.take(); B.out += 0.35; B.taken = -1; B.asked = true; say('take'); return; }
    B.taken += dt; if (B.taken < K.takeT || L.pull || (S.pump > 20 && B.taken < 12)) return;
    if (L.air || !regrab(dt)) return;
    say('again'); B.step = 'climb'; B.wait = K.pace.wait * 2; B.out = lead.ropeUsed() + K.target; B.looseT = 0;
  }
  // the highest pair of holds both arms reach; from too far below them she first hauls herself along to the nearest pair
  function regrab(dt) {
    const holds = B.w.holds, reach = C.climb.reach - 0.03, far = (k, hd) => B.w.gripPos(hd, 0, tgt).distanceTo(pose[k === 'L' ? 'lSh' : 'rSh']);
    let pair = null, near = null, nd = 99;
    for (let i = holds.length - 1; i > 0 && !pair; i--) {
      const p = [holds[i - 1], holds[i]].sort((a, b) => a.u - b.u), d = Math.max(far('L', p[0]), far('R', p[1]));
      if (d <= reach) pair = p; else if (d < nd) { nd = d; near = p; }
    }
    if (!pair) {
      const du = (near[0].u + near[1].u) / 2 - S.fu, dy = (near[0].y + near[1].y) / 2 - 0.7 - S.fy, l = Math.hypot(du, dy);
      if (l > 0.08) { const s = Math.min(1, 0.7 * dt / l); S.fu += du * s; S.fy += dy * s; S.hu = S.fu; S.hy = S.fy; return false; }
      pair = near;
    }
    nok.grip('L', pair[0], 0); nok.grip('R', pair[1], 0); return true;
  }

  // ---------- the anchor and the way down: Space + S lowers her slowly; S without the brake runs the rope fast ("Easy!"); let go of both and she stops. Left alone she sets herself down in the end (a Scary belay)
  function descend() { if (!lead.lower()) return false; B.step = 'lower'; B.t = 0; B.idle = 0; B.cool = 0; B.top = 0; return true; }
  const rating = () => {
    const P = K.rating, pen = B.count.short * P.short + B.run * P.run + B.deck * P.deck + B.fast * P.fast + B.plain * P.plain + (B.alone ? P.alone : 0);
    return B.alone || (B.run && B.deck) || pen > P.ok ? 'scary' : pen <= P.great ? 'great' : 'ok';
  };
  // the holds you learn: the share of the ones she used the rating gives, the lowest first
  function learnShare(rate) {
    const all = [...B.seen].sort((a, b) => a - b), n = Math.round(all.length * K.learn[rate]); let got = 0;
    for (const i of all.slice(0, n)) if (recordSeen(B.id, i)) { B.w.learn(); got++; }
    return { of: all.length, got };
  }
  function lowering(dt) {
    const w = B.w, W = K.lower, alone = B.idle >= K.idleT;
    if (alone) B.alone = true;
    const want = pay() && brake() ? W.slow : pay() ? W.fast : B.alone ? W.slow : 0;
    B.speed += (want - B.speed) * damp(want > B.speed ? 4 : 10, dt); if (want === 0 && B.speed < 0.02) B.speed = 0;
    if (B.speed > 0.05) quiet('lower');
    B.work = B.speed > 0 ? 1 : 0;
    B.cool -= dt; B.top = Math.max(B.top, B.speed); if (B.speed > W.easy && B.cool <= 0) { B.cool = 4; B.easy++; B.fast++; say('easy'); }
    if (S.phase !== 'landed') return;
    B.step = 'untie'; B.t = 0; B.speed = 0; for (const j of JOINTS) from[j].copy(pose[j]);
    const x = pose.hips.x, z = pose.hips.z; walkPose({ x, y: w.floor(x, z), z, yaw: Math.atan2(B.at.x - x, B.at.z - z), phase: 0, speed: 0, t: 0 }, standing);
    nok.gear.look.set(B.at.x - x, 0, B.at.z - z).normalize();
    const rate = B.rate = rating(); B.learned = learnShare(rate); recordBelay(B.id, B.count, rate, rate === 'great' && !B.prompts); setBelayTired(rate === 'scary'); say({ great: 'rateGreat', ok: 'rateOk', scary: 'rateScary' }[rate], 3.2);
  }

  // ---------- B1d: what the prompts show now. Three moments only: the reach for a clip, the telegraph and fall, and the closing ring. Nothing for taking in, "Take!" or lowering.
  function cue(dt) {
    if (!B.prompts || B.step === 'done') return null;
    let cap = null, ring = null; const c = B.clip, held = brake();
    if (c && (c.phase === 'reach' || c.phase === 'wait')) { if (pay() && !held) B.sHeld += dt; cap = { key: 'S', solid: pay() && !held, fill: Math.min(1, B.sHeld / (K.clipPull / K.rate)) }; }
    else if ((B.step === 'climb' && B.slip) || (B.step === 'catch' && !B.checked)) {
      cap = { key: 'Space', solid: held };
      if (B.meet !== null) { const r = B.meet - B.time; if (r <= K.ring && r >= -K.hopT / 2) ring = { p: 1 - Math.max(0, Math.min(1, r / K.ring)), hit: B.tapAt !== null && Math.abs(B.tapAt - B.meet) <= K.hopT / 2 && !B.hopEarly }; }
    }
    return (lastCue = { cap, ring });
  }

  // ---------- per frame (instead of climb.update while mode is 'belay')
  function update(dt, t) {
    if (!B) return;
    climb.update(dt, t);
    if (S.phase === 'idle') { finish(); return; }
    dt = Math.min(dt, 0.05); B.time += dt; B.t += dt; B.lineT -= dt;
    rope(dt);
    if (B.step === 'tie') { if (S.phase === 'climb') { B.step = 'climb'; say('ready'); } }
    else if (B.step === 'climb') climbing(dt);
    else if (B.step === 'catch') {
      const F = lead.L?.fall; if (F && !B.checked) watchTight(F);
      if (B.soft && !B.perfect && B.line === 'fall' && F && !F.nok?.ground && (F.air ? B.t > 1 : F.caughtAt !== undefined && F.t > F.caughtAt + 0.35)) say('nice');   // she says so as soon as the rope has her
      if (S.phase === 'climb') caught();
    }
    else if (B.step === 'hang') hanging(dt);
    else if (B.step === 'top') { if (S.phase === 'climb' && (pay() && brake() || B.idle >= K.idleT)) descend(); }
    else if (B.step === 'lower') lowering(dt);
    else if (B.step === 'up') { if (B.t > 1.2) stop(); }   // G-I3b3: she is at the anchor: off the rope, onto the ledge (islandPitch.js puts her there)
    else if (B.step === 'untie') { const e = sstep(B.t / 0.8); for (const j of JOINTS) pose[j].lerpVectors(from[j], standing[j], e); if (B.t >= K.untieT) stop(); }
    if (B.up) B.work0 = B.work, B.at.work?.(B.work); else npcs.work(B.work);
    // N5: the rope shows how much slack there is: red = too tight, green = good, gold = too much (only while she climbs on it)
    ropeTo.set(B.step === 'climb' ? (B.slack < band()[0] ? K.rope.tight : B.slack > band()[1] ? K.rope.loose : K.rope.good) : K.rope.good); ropeCol.lerp(ropeTo, damp(8, dt)); lead.rope.tint(B.step === 'climb' || B.step === 'catch' ? ropeCol : null);
    const L = lead.L; if (!L) return;
    const clip = L.clipped.length ? L.bolts[L.clipped.at(-1)].pos : L.bolts[0].pos, sag = lead.rope.sag;
    view.update(dt, { wall: B.w, belayer: B.up ? B.at : npcs.byId.nok, hips: pose.hips, head: pose.head, feet: [pose.lFoot, pose.rFoot], clip: B.up ? pose.hips : clip, fall: B.step === 'catch' || !!B.slip, drag: [...input.pointers.values()].some(p => p.role === 'orbit') });
    hud.update(dt, B.lineT > 0 && B.line ? clientLine(B.line) : '', pose.head, pose.lHand, pose.rHand, cue(dt), pose);
  }

  input.on('key', code => { if (!B || modes.mode !== 'belay') return; if (code === 'ShiftLeft' || code === 'ShiftRight') hop(); else if (code === 'Escape' && !B.up) stop(); });

  const debug = {
    get on() { return !!B; }, get B() { return B; }, get last() { return last; }, start, stop, forceFall: () => (B ? fall() : false), view: view.st, hud,
    get cue() { return lastCue; }, band, shortPump, get zone() { return B ? (B.slack < band()[0] ? 'tight' : B.slack > band()[1] ? 'much' : 'good') : null; }, fallChance,
  };
  return { start, stop, update, debug, outfit, shoes: SHOES, scale: K.scale, get on() { return !!B; }, bringUp, takeIn: on => { upHeld = !!on; }, get up() { return !!B?.up; } };
}
