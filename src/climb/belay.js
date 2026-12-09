// B1 play as the belayer, B1b belay by watching. Nok climbs the lead route with the climber's own body (climb/climber.js, S.nok) and the check driver's beta; you belay her.
// The belayer keeps the belly in the rope by itself. You watch her: she reaches to her tie-in and pulls rope up before a clip (hold the left button to give it), a foot slips and her
// body swings out before a fall (click when she comes off), and at the anchor you hold the button to lower her. S and Space do the same from the keyboard, Esc stops.
// There is no way to fail: the rope always holds.
import * as THREE from 'three';
import { C } from '../config.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { recordSeen, recordBelay, getBelay } from '../core/save.js';
import { cruxOf, frenchN } from './project.js';
import { createBelayCam } from './climbCam.js';
import { createBelayHud } from '../ui/belayHud.js';
import { rng } from '../world/noise.js';
import { hashStr } from '../world/gen/rng.js';
import { newPose, JOINTS } from '../char/rig.js';
import { walkPose } from '../char/walk.js';
import { clientLine } from '../data/dialogue.js';

const K = C.belay, SIDES = ['L', 'R'], UP = new THREE.Vector3(0, 1, 0);
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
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
  let B = null, last = null, button = null;   // button: the pointer holding the left button down
  const held = () => button !== null || input.keys.has('KeyS');   // your hand is giving rope (or lowering)

  const say = (key, secs = 2.8) => { B.line = key; B.lineT = secs; B.said.push([+B.time.toFixed(2), key]); };
  const quiet = key => { if (B.line === key) B.lineT = 0; };
  function learn(hold) { if (B.seen.has(hold.i)) return; B.seen.add(hold.i); if (recordSeen(B.id, hold.i)) B.w.learn(); }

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
    if (B || modes.mode !== 'walk' || modes.uiOpen) return false;
    const w = climb.walls[id], q = lead.walls.get(id); if (!w || !q) return false;
    npcs.belayAt(w.b.belay || null); npcs.hurry(0); const at = npcs.nokSpot;
    const R = rng(hashStr(`${C.world.seed}|belay|${id}|${getBelay(id).n}`));
    const b = {
      id, w, at, step: 'tie', time: 0, t: 0, out: null, need: 0, slack: K.target, free: 9, work: 0, speed: 0, wait: K.pace.wait,
      footU: (w.holds[0].u + w.holds[1].u) / 2, willFall: R() < fallChance(w.b.grade), crux: cruxOf(w.holds), fell: false,
      move: null, clip: null, second: null, slip: null, rest: -1, topT: 0, line: null, lineT: 0, said: [], seen: new Set(), self: 0, easy: 0,
      count: { good: 0, short: 0, soft: 0, hard: 0 }, shape,
      anchored() { b.step = 'top'; b.t = 0; b.armed = false; b.clip = b.move = b.second = null; say('lower', 99); },
      bump() { say(lead.L.fall?.nok?.ground ? 'scared' : 'hard'); },
    };
    B = b; button = null;   // (npcs.js ropeEnd is the stand-in from here on)
    const bolt = q.bolts[0].pos, yaw = Math.atan2(bolt.x - at.x, bolt.z - at.z);
    if (!nok.start(id, b)) { B = null; return false; }
    npcs.standIn({ x: at.x, z: at.z, yaw }); hero.teleport(at.x, at.z, yaw); hero.s.speed = 0;
    for (const k of SIDES) learn(S.hands[k].hold);
    document.querySelectorAll('.wpeb').forEach(e => { e.style.display = 'none'; });
    input.orbit.dx = input.orbit.dy = 0; view.begin(); hud.begin();
    return true;
  }
  function finish() { last = B; B = null; button = null; npcs.standIn(null); hud.end(); }
  const stop = () => { if (B && B.step !== 'done') { B.step = 'done'; B.slip = null; nok.stop(); } };

  // ---------- the rope: `out` is what the belayer has paid out, `need` what the line to her takes (the rope she pulls up for a clip is clipPull more)
  // between clips the belayer keeps the belly by itself: gives as she climbs, takes spare rope back. Your hand gives rope.
  function rope(dt) {
    const L = lead.L; if (!L) return;
    const c = B.clip; B.need = lead.ropeUsed() + (c && (c.phase === 'wait' || (c.phase === 'going' && L.clip)) ? K.clipPull : 0);   // (once clipped, the pulled loop is in the line itself)
    if (B.out === null || B.step === 'tie') B.out = B.need + K.target;
    B.work = 0;
    if (B.step === 'climb') {
      if (held()) { B.out = Math.max(B.out, Math.min(B.need + K.max, B.out + K.rate * dt)); B.free = 0; B.work = 1; }
      else {
        B.free += dt;
        if (!B.clip && !B.slip) {
          const s = B.out - B.need;
          if (s < K.target) { const d = Math.min(K.rate * dt, K.target - s); B.out += d; if (d > 0.2 * dt) B.work = 1; }
          else if (s > K.target + 0.01 && B.free > K.auto.after) { B.out -= Math.min(K.auto.take * dt, s - K.target); B.work = -1; }
        }
      }
    }
    B.slack = B.out - B.need;
  }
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
    h.rope = true; h.aim.copy(h.pos); B.clip = { q: { ...q, was }, k: q.k, phase: 'reach', t: 0, short: false }; say('clip');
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
    if (B.slack >= K.clipOk) {
      if (lead.startClip(c.q)) { h.src = null; c.phase = 'going'; if (!c.short) B.count.good++; quiet('slack'); } else { drop(h); B.clip = null; }
      return;
    }
    if (!c.short && c.t >= K.shortT) { c.short = true; B.count.short++; say('slack', 99); S.pump = Math.min(C.climb.pump.max, S.pump + K.shortPump); }
    if (c.t >= K.selfT) { c.t = K.shortT; pullsItself(); }
  }
  function climbing(dt) {
    if (S.phase !== 'climb') return;
    const L = lead.L;
    if (B.slip) { B.slip.t += dt; if (B.slip.t >= K.slipT) fall(); return; }
    if (B.clip) { clipping(dt); return; }
    const settled = SIDES.every(k => S.hands[k].state !== 'snap');
    const q = !B.move && settled && lead.clippable(); if (q) { reachFor(q); return; }
    if (!B.move) {
      if (B.rest >= 0) { B.rest += dt; if (S.pump > K.rest.pump && B.rest < K.rest.max) return; B.rest = -1; }
      B.wait -= dt; if (B.wait > 0 || !settled) return;
      B.move = plan();
      if (!B.move) { B.topT += dt; if (B.topT > 2) lead.forceClip(L.bolts.length - 1); return; }   // on the last hold: the anchor, from wherever she can reach it
    }
    const m = B.move, hold = B.w.holds[m.i], h = S.hands[m.k];
    if (!m.going) { if (!nok.reach(m.k)) return; m.going = true; }
    if (h.state !== 'drag') { B.move = null; return; }
    B.w.gripPos(hold, slotOf(hold, m.k), tgt);
    const d = h.aim.distanceTo(tgt), step = K.pace.speed * dt; h.aim.lerp(tgt, d > step ? step / d : 1);
    m.t += dt;
    if (B.willFall && !B.fell && L.clipped.length && m.i > B.crux[0] && m.t >= 0.3) { B.fell = true; B.slip = { t: 0, k: m.k, early: false }; return; }
    if (h.pos.distanceTo(tgt) < 0.1 || m.t > 1.4) m.on += dt;
    if (m.on < K.pace.feel) return;
    nok.grip(m.k, hold, slotOf(hold, m.k)); learn(hold); B.move = null; B.wait = K.pace.wait;
    const o = m.k === 'L' ? 'R' : 'L', joined = S.hands[o].hold === hold;
    if (!joined && hold.slots.length > 1 && (hold.rest || m.i === B.w.holds.length - 1)) B.second = { k: o, i: m.i };
    else if (hold.rest) B.rest = 0;
  }

  // ---------- the fall and the catch
  function fall() {
    if (S.phase !== 'climb' || !lead.L.clipped.length) return false;
    B.early = held() || input.keys.has('Space') || !!B.slip?.early;   // already holding, or clicked while she was still on: too early
    B.fell = true; B.fallAt = B.move?.i ?? null; B.move = B.clip = B.second = B.slip = null; B.rest = -1; B.step = 'catch'; B.t = 0; B.soft = false;
    for (const k of SIDES) drop(S.hands[k]);
    say('fall'); nok.fall(); return true;
  }
  // a click (or Space): the catch, if she has just come off
  function press() {
    if (!B) return;
    if (B.step === 'climb' && B.slip) B.slip.early = true;
    else if (B.step === 'catch' && !B.early && !B.soft && B.t <= K.catchT && lead.softCatch()) { B.soft = true; npcs.hop(); }
  }
  function caught() {
    const h = S.last.hang; B.count[B.soft ? 'soft' : 'hard']++;
    const line = h.ground ? 'scared' : B.soft ? 'nice' : 'hard'; if (B.line !== line) say(line);
    B.step = 'hang'; B.t = 0; B.taken = -1; B.asked = false; B.out = lead.ropeUsed() + 0.4;
  }
  // sitting on the rope: "Take!", the belayer takes in until it is tight, she rests and goes on from the highest pair of holds in reach
  function hanging(dt) {
    const L = lead.L;
    if (B.taken < 0) {
      if (!B.asked) { if (B.t > 1.2) { B.asked = true; say('take'); } return; }
      B.out = Math.max(B.need, B.out - K.rate * dt); B.slack = B.out - B.need; B.work = -1;
      if (B.slack <= 0.02) { lead.take(); B.taken = 0; }
      return;
    }
    B.taken += dt; if (B.taken < K.takeT || L.pull || (S.pump > 20 && B.taken < 12)) return;
    if (L.air || !regrab(dt)) return;
    say('again'); B.step = 'climb'; B.wait = K.pace.wait * 2; B.out = lead.ropeUsed() + K.target;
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

  // ---------- the anchor and the way down: hold to lower, the longer the faster; let go and she stops. Left alone she comes down by herself in the end
  function descend() { if (!lead.lower()) return false; B.step = 'lower'; B.t = 0; B.held = 0; B.idle = 0; B.touched = B.armed && held(); B.auto = !B.touched; B.cool = 0; B.top = 0; return true; }
  function lowering(dt) {
    const w = B.w, W = K.lower; if (!held()) B.armed = true; const on = B.armed && held();
    if (on) { B.held += dt; B.idle = 0; B.touched = true; B.auto = false; quiet('lower'); }
    else { B.held = 0; B.idle += dt; if (B.idle >= (B.touched ? W.idle : K.selfT)) B.auto = true; }
    B.speed = on ? W.v0 + (W.v1 - W.v0) * Math.min(1, Math.max(0, (B.held - W.after) / W.ramp)) : B.auto ? W.v0 : 0;
    B.work = B.speed > 0 ? 1 : 0;
    B.cool -= dt; B.top = Math.max(B.top, B.speed); if (B.speed > W.easy && B.cool <= 0) { B.cool = 4; B.easy++; say('easy'); }
    if (S.phase !== 'landed') return;
    B.step = 'untie'; B.t = 0; B.speed = 0; for (const j of JOINTS) from[j].copy(pose[j]);
    const x = pose.hips.x, z = pose.hips.z; walkPose({ x, y: w.floor(x, z), z, yaw: Math.atan2(B.at.x - x, B.at.z - z), phase: 0, speed: 0, t: 0 }, standing);
    nok.gear.look.set(B.at.x - x, 0, B.at.z - z).normalize();
    recordBelay(B.id, B.count); say(!B.count.short && !B.count.hard ? 'thanks' : 'down');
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
      const F = lead.L?.fall; if (B.soft && B.line === 'fall' && F && !F.nok?.ground && (F.air ? B.t > 1 : F.caughtAt !== undefined && F.t > F.caughtAt + 0.35)) say('nice');   // she says so as soon as the rope has her
      if (S.phase === 'climb') caught();
    }
    else if (B.step === 'hang') hanging(dt);
    else if (B.step === 'top') { if (!held() && B.t > 0.3) B.armed = true; if (S.phase === 'climb' && (B.armed && held() || B.t >= K.selfT)) descend(); }   // (a hand still holding from the last clip does not lower her: press again)
    else if (B.step === 'lower') lowering(dt);
    else if (B.step === 'untie') { const e = sstep(B.t / 0.8); for (const j of JOINTS) pose[j].lerpVectors(from[j], standing[j], e); if (B.t >= K.untieT) stop(); }
    npcs.work(B.work);
    const L = lead.L; if (!L) return;
    const clip = L.clipped.length ? L.bolts[L.clipped.at(-1)].pos : L.bolts[0].pos, sag = lead.rope.sag;
    view.update(dt, { wall: B.w, belayer: npcs.byId.nok, hips: pose.hips, head: pose.head, feet: [pose.lFoot, pose.rFoot], clip, loop: sag.on ? sag.low : null, drag: [...input.pointers.values()].some(p => p.role === 'orbit' || p.dragging) });
    hud.update(dt, B.lineT > 0 && B.line ? clientLine(B.line) : '', pose.head, pose.lHand, pose.rHand);
  }

  input.on('key', code => { if (!B || modes.mode !== 'belay') return; if (code === 'Space') press(); else if (code === 'Escape') stop(); });
  const take = id => { button = id; press(); };
  input.on('down', p => { if (B && modes.mode === 'belay' && p.button === 0) take(p.id); });
  // a second button of one mouse (left while the right one looks round) arrives as a move, not a down: read the left button's own bit
  input.on('move', (p, e) => { if (!B || modes.mode !== 'belay' || p.type !== 'mouse') return; if (e.buttons & 1) { if (button === null) take(p.id); } else if (button === p.id) button = null; });
  input.on('up', p => { if (button === p.id) button = null; });
  addEventListener('blur', () => { button = null; });

  const debug = {
    get on() { return !!B; }, get B() { return B; }, get last() { return last; }, start, stop, forceFall: () => (B ? fall() : false), view: view.st, hud, get held() { return held(); },
    get zone() { return B ? (B.slack < K.good[0] ? 'tight' : B.slack > K.good[1] ? 'much' : 'good') : null; }, fallChance,
  };
  return { start, stop, update, debug, outfit, shoes: SHOES, scale: K.scale, get on() { return !!B; } };
}
