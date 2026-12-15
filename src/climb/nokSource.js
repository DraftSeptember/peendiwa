// M1: Nok as a "climber source" of the belay (climb/belay.js). A source is whoever climbs on your rope: this one is Nok (the AI, with the climber's own body and the check driver's beta),
// net/friendSource.js is a friend on another device. The rig owns the rope, the catch, the take, the lower, the rating, the camera and the HUD; a source only climbs, and answers these:
//   start(id, B) stop() frame(dt, t) tied() gone() climbing(dt)            on the wall
//   canFall() fall() fallInfo() tightIn() tightNow(F) dropM(F) softCatch() runOut(m) hangInfo()   the fall and the catch
//   take(on) resumed() resume(dt, held) lower() landed() untie() untying(dt)                      sitting on the rope, the way down
// `rig`: {B (the belay's state), say, quiet, learn, startSlip, fall, pullsItself, belayer() (where you stand)}.
import * as THREE from 'three';
import { C } from '../config.js';
import { newPose, JOINTS } from '../char/rig.js';
import { walkPose } from '../char/walk.js';

const K = C.belay, SIDES = ['L', 'R'], UP = new THREE.Vector3(0, 1, 0);
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const isOn = h => h.state === 'grip' || h.state === 'snap';
const UP_SLACK = 1.6, UP_PACE = { wait: 0.12, speed: 3.2, feel: 0.08 };   // G-I3b3 bring-up: past UP_SLACK of loose rope she waits; and she seconds faster than she leads

export function createNokSource({ climb, rig, gear, shortPump }) {
  const nok = climb.nok, S = nok.S, pose = nok.pose, lead = climb.lead, standing = newPose(), from = newPose(), tgt = new THREE.Vector3(), v = new THREE.Vector3();
  let B = null;

  // the tell before her fall: the foot on the side she is reaching to comes off and kicks out, her body swings out from the rock, the hand still on shakes
  function slipShape(info, w, s) {
    const u = sstep(s.t / 0.22), side = s.k === 'L' ? -1 : 1, loose = s.k === 'L' ? 'l' : 'r', grip = s.k === 'L' ? 'r' : 'l';
    v.copy(info.n).multiplyScalar(0.2 * u).addScaledVector(w.right, 0.1 * u * side);
    for (const j of ['hips', 'chest', 'tail', 'lSh', 'rSh']) pose[j].add(v);
    pose.head.addScaledVector(v, 0.4); pose.neck.addScaledVector(v, 0.5);   // (climber.js low-passes these two with the last frame, which has the swing in it)
    pose[loose + 'El'].addScaledVector(v, 0.7); pose[loose + 'Hand'].addScaledVector(v, 0.7); pose[grip + 'El'].addScaledVector(v, 0.5);
    v.copy(info.n).multiplyScalar(0.42 * u); v.y -= 0.3 * u; pose[loose + 'Foot'].add(v); pose[loose + 'Knee'].addScaledVector(v, 0.55);
    v.copy(w.right).multiplyScalar(0.05 * u * Math.sin(s.t * Math.PI * 2 * 13)); pose[grip + 'Hand'].add(v); pose[grip + 'El'].addScaledVector(v, 0.6);
  }
  // M1: the signal before a clip: she looks down to you and sinks a little as she reaches to her tie-in, so you see the rope is wanted before she pulls it
  function signalShape(u) {
    const at = rig.belayer(); v.set(at.x - pose.hips.x, 0, at.z - pose.hips.z).normalize();
    for (const j of ['hips', 'tail', 'chest', 'lSh', 'rSh', 'lEl', 'rEl']) pose[j].y -= K.signal.sink * u;
    // (climber.js low-passes head and neck with the last frame, this shape included: the head gets 0.4 of what it should move, the neck 0.5)
    const look = K.signal.look; pose.head.addScaledVector(v, look * 0.4 * u); pose.head.y -= (K.signal.sink + look) * 0.4 * u; pose.neck.addScaledVector(v, look * 0.2 * u); pose.neck.y -= (K.signal.sink + look * 0.4) * 0.5 * u;
  }
  const shape = (info, w) => { if (!B || S.phase !== 'climb') return; if (B.sig > 0.01) signalShape(B.sig); if (B.slip) slipShape(info, w, B.slip); };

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
    h.rope = true; h.aim.copy(h.pos); B.clip = { q: { ...q, was }, k: q.k, phase: 'reach', t: 0, short: false }; B.sHeld = 0; rig.say('clip');
  }
  // the hand lets the reach go (nok.reach took it: it is nobody's again)
  const drop = h => { h.rope = false; h.src = null; };
  function clipping(dt) {
    const c = B.clip, h = S.hands[c.k], L = lead.L;
    if (c.phase === 'going') { if (!L.clip) { B.clip = null; B.wait = K.pace.wait; } return; }
    if (h.state !== 'drag') { drop(h); B.clip = null; return; }
    c.t += dt;
    h.aim.copy(pose.hips).lerp(pose.chest, 0.12).addScaledVector(B.w.front, -0.06);   // the tie-in (as lead.js)
    if (c.phase === 'reach' && c.t <= K.reachT * 0.35) h.aim.y -= K.signal.dip;   // M1: the hand goes under the knot first: taking the rope
    if (c.phase === 'wait' || c.t > K.reachT * 0.5) h.aim.addScaledVector(UP, 0.46 + (c.phase === 'wait' ? 0.12 * Math.sin(c.t * 9) : 0)).addScaledVector(B.w.front, 0.1);   // up with it; short of rope she tugs
    if (c.phase === 'reach') { if (c.t >= K.reachT) { c.phase = 'wait'; c.t = 0; } return; }
    if (B.slack >= K.clipOk - rig.gearTol() / 2) {
      if (lead.startClip(c.q)) { h.src = null; c.phase = 'going'; if (!c.short) { B.count.good++; B.shortRow = 0; } rig.quiet('slack'); } else { drop(h); B.clip = null; }
      return;
    }
    if (!c.short && c.t >= K.shortT) {
      c.short = true; B.count.short++; B.shortRow++; rig.say('slack', 99); S.pump = Math.min(C.climb.pump.max, S.pump + shortPump());
      if (B.shortRow >= 2 && L.clipped.length && B.rand() < K.shortFall) { drop(h); B.clip = null; B.fell = true; rig.startSlip(c.k); return; }   // the second one in a row, pumped: she may come off
    }
    if (c.t >= K.selfT) { c.t = K.shortT; rig.pullsItself(); }
  }
  function climbing(dt) {
    if (S.phase !== 'climb') return;
    const L = lead.L, c = B.clip;
    B.sig += ((c && (c.phase === 'reach' || (c.phase === 'wait' && c.t < 0.25)) ? 1 : 0) - B.sig) * Math.min(1, dt * 12);
    if (B.slip) { B.slip.t += dt; if (B.slip.t >= K.slipT) rig.fall(); return; }
    if (B.clip) { clipping(dt); return; }
    const settled = SIDES.every(k => S.hands[k].state !== 'snap');
    const q = !B.up && !B.move && settled && lead.clippable(); if (q) { reachFor(q); return; }
    if (B.up) { if (B.slack > UP_SLACK && !B.move) { B.waitT += dt; if (B.line !== 'take') rig.say('take', 99); return; } if (B.line === 'take') rig.quiet('take'); }   // G-I3b3: too much rope out under her: she waits for you to take in
    // the rope is tight and nothing is given: she cannot go up it. (Left alone she pulls a little through herself in the end)
    if (B.slack < -0.05) { B.tightT += dt; if (B.tightT > K.shortT && B.line !== 'slack') rig.say('slack', 99); if (B.tightT > K.selfT) { rig.pullsItself(); B.tightT = 0; } return; }
    if (B.tightT) { B.tightT = 0; rig.quiet('slack'); }
    if (!B.move) {
      if (B.rest >= 0) { B.rest += dt; if (S.pump > K.rest.pump && B.rest < K.rest.max) return; B.rest = -1; }
      B.wait -= dt; if (B.wait > 0 || !settled) return;
      B.move = plan();
      if (!B.move) { B.topT += dt; if (B.topT > 2) lead.forceClip(L.bolts.length - 1); return; }   // on the last hold: the anchor, from wherever she can reach it
    }
    const m = B.move, hold = B.w.holds[m.i], h = S.hands[m.k];
    if (!m.going) { if (!nok.reach(m.k)) return; m.going = true; if (m.i === B.crux[0] && !B.warned) { B.warned = true; rig.say('watch'); } }
    if (h.state !== 'drag') { B.move = null; return; }
    B.w.gripPos(hold, slotOf(hold, m.k), tgt);
    const P = B.up ? UP_PACE : K.pace, d = h.aim.distanceTo(tgt), step = P.speed * dt; h.aim.lerp(tgt, d > step ? step / d : 1);
    m.t += dt;
    if (B.willFall && !B.fell && L.clipped.length && m.i > B.crux[0] && m.t >= 0.3 && pose.hips.y - B.w.floor(pose.hips.x, pose.hips.z) >= K.deck + K.fallHigh) { B.fell = true; rig.startSlip(m.k); return; }   // (her seeded fall comes high enough that a fall is not near the ground by itself)
    if (h.pos.distanceTo(tgt) < 0.1 || m.t > 1.4) m.on += dt;
    if (m.on < P.feel) return;
    nok.grip(m.k, hold, slotOf(hold, m.k)); rig.learn(hold); B.move = null; B.wait = P.wait;
    const o = m.k === 'L' ? 'R' : 'L', joined = S.hands[o].hold === hold;
    if (!joined && hold.slots.length > 1 && (hold.rest || m.i === B.w.holds.length - 1)) B.second = { k: o, i: m.i };
    else if (hold.rest) B.rest = 0;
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

  return {
    kind: 'nok', record: true, pose, outfit: gear, look: nok.gear.look, get S() { return S; }, shape,
    start(id, b) { B = b; B.sig = 0; return nok.start(id, b); },
    stop: () => nok.stop(),
    frame: (dt, t) => climb.update(dt, t),
    tied: () => S.phase === 'climb',
    gone: () => S.phase === 'idle',
    holds: () => SIDES.map(k => S.hands[k].hold).filter(Boolean),
    climbing,
    canFall: () => S.phase === 'climb' && !!lead.L.clipped.length,
    fall() { for (const k of SIDES) drop(S.hands[k]); nok.fall(); },
    fallInfo: () => lead.L?.fall ?? null,
    tightIn: () => lead.tightIn(),
    tightNow(F) { if (F.air) { const a = lead.L.air, b = lead.L.bolts[F.clip]; return !!a && !!b && a.p.distanceTo(b.pos) >= a.len - 0.02; } return F.caughtAt !== undefined; },
    dropM: F => (F.air ? F.y0 - pose.hips.y : F.y0 - F.rest),
    softCatch: () => lead.softCatch(),
    runOut: m => lead.runOut(m),
    hangInfo: () => (S.phase === 'climb' ? S.last.hang : null),
    take: () => lead.take(),
    pumped: () => S.pump,
    resumed: () => false,
    // she has rested long enough: back on the rock (true once her hands are on)
    resume(dt, held) { const L = lead.L; if (held < K.takeT || L.pull || (S.pump > 20 && held < 12)) return false; return !L.air && regrab(dt); },
    lower: () => lead.lower(),
    landed: () => S.phase === 'landed',
    untie(w, at) {
      for (const j of JOINTS) from[j].copy(pose[j]);
      const x = pose.hips.x, z = pose.hips.z; walkPose({ x, y: w.floor(x, z), z, yaw: Math.atan2(at.x - x, at.z - z), phase: 0, speed: 0, t: 0 }, standing);
      nok.gear.look.set(at.x - x, 0, at.z - z).normalize();
    },
    untying(t) { const e = sstep(t / 0.8); for (const j of JOINTS) pose[j].lerpVectors(from[j], standing[j], e); },
  };
}
