// M1 part 2: a friend on another device as the belay's "climber source" (climb/belay.js; the other source is climb/nokSource.js). Their machine climbs: it sends their body and what they
// ask for. Yours holds the rope: this puts their body on your wall, turns what they do into the belay's steps (a reach for a clip, a fall, the anchor, Take, Lower, the ground), and
// hands their machine your rope (`state()`). Nothing here runs Nok's climbing or the climber's physics.
// What you see of them is `lag` s old (net/snapshots.js), so a fall of theirs runs on that same clock here: the ring and the catch go with the body on your screen.
// session: {lag(), pose() 45 numbers in metres or null, climb(id) their climber state while they are on route `id`, else null, name()}.
import { C } from '../config.js';
import { JOINTS } from '../char/rig.js';
import { input } from '../core/input.js';

const K = C.belay;
export const FRIEND_LOOK = { skin: '#c99572', top: '#7a5cc7', pants: '#2f6f6a', hat: '#e2763a', bag: '#f4ecd8', hair: '#3a2a22' };
const NOLOOK = { ...FRIEND_LOOK, climb: true };   // (until their look arrives)
export const putPose = (flat, pose) => { for (let i = 0; i < JOINTS.length; i++) pose[JOINTS[i]].set(flat[i * 3], flat[i * 3 + 1], flat[i * 3 + 2]); };

export function createFriendSource({ climb, rig, session, now }) {
  const nok = climb.nok, S = nok.S, pose = nok.pose, lead = climb.lead;
  let B = null, id = '', F = null, seen = null, soft = 0, run = 0, lw = false, tk = false, sent = false, had = false, landed = false, left = false;

  const on = () => session.climb(id);
  function clips(c, dt) {
    const reaching = c.wc >= 0 && !c.cl.includes(c.wc);
    if (reaching && !B.clip) { B.clip = { phase: 'wait', k: c.ck || 'L', i: c.wc, t: 0, short: false }; B.sHeld = 0; rig.say('clip'); }
    else if (reaching) {
      B.clip.t += dt;
      if (!B.clip.short && B.clip.t >= K.shortT && B.slack < K.clipOk) { B.clip.short = true; B.count.short++; B.shortRow++; rig.say('slack', 99); }
    } else if (B.clip) { if (!B.clip.short && c.cl.includes(B.clip.i)) { B.count.good++; B.shortRow = 0; } B.clip = null; rig.quiet('slack'); }
  }
  // what happens to them at any step: a fall, the anchor, what they ask
  function news(c, dt) {
    if (c.sn && !sent && B.step !== 'lower') { sent = true; B.anchored(); }
    if (c.ta !== seen.ta) { seen.ta = c.ta; if (B.step === 'climb' || B.step === 'hang') rig.say('take'); }
    if (c.la !== seen.la) { seen.la = c.la; if (B.step === 'climb' || B.step === 'hang') { B.step = 'top'; B.clip = null; rig.say('lower', 99); } }
    if (c.fn > seen.fn && c.ph === 'catch' && c.f && (B.step === 'climb' || B.step === 'hang' || B.step === 'top')) {
      seen.fn = c.fn; F = { n: c.fn, t0: session.local(c.f.t0) + session.lag() * 1000, y0: c.f.y0, rest: c.f.rest, t: 0, nok: { ground: false }, low: 9 };
      rig.fall();
    }
  }

  return {
    kind: 'friend', record: false, pose, get outfit() { return session.outfit?.() ?? NOLOOK; }, scale: 1, shape: null, get S() { return S; },
    start(route, b) {
      B = b; id = route; const c = on();
      seen = { fn: c?.fn ?? 0, ta: c?.ta ?? 0, la: c?.la ?? 0 }; soft = run = 0; lw = tk = sent = had = landed = left = false; F = null;
      return nok.start(route, b);
    },
    stop: () => nok.stop(),
    get left() { return left; },   // the belay ended because they stopped climbing, not because you did
    frame(dt, t) {
      const p = session.pose(), c = on(), L = lead.L;
      if (S.phase === 'exit') { climb.update(dt, t); if (p) putPose(p, pose); return; }   // (the belay is over: the climber's own way off the wall, but the body stays theirs, not this machine's last stance)
      if (F) { F.t = Math.max(0, (now() - F.t0) / 1000); const tc = Math.sqrt(2 * Math.max(0.05, F.y0 - F.rest) / 9.8); if (F.caughtAt === undefined && F.t >= tc) F.caughtAt = tc; }
      if (!p || !L) return;
      putPose(p, pose); if (F) F.low = Math.min(F.low, pose.hips.y - L.wall.floor(pose.hips.x, pose.hips.z));
      if (S.phase !== 'climb') { S.phase = 'climb'; S.t = 0; }
      if (c) { had = true; L.clipped.length = 0; L.clipped.push(...c.cl.filter(i => L.bolts[i])); news(c, Math.min(dt, 0.05)); L.clip = B.clip && L.bolts[B.clip.i] ? { k: B.clip.k, i: B.clip.i, t: 0 } : null; }   // (the rope goes by their hand while they pull it up)
      else if (had) {   // they are off the route: down, after you lowered them; else they stopped
        if (B.step === 'lower') landed = true; else if (B.step !== 'untie' && B.step !== 'done') { had = false; left = true; rig.stop(); return; }
      }
      lead.draw(dt);
    },
    tied: () => !!on() || had,
    gone: () => S.phase === 'idle',
    holds: () => [],
    climbing(dt) { const c = on(); if (c) clips(c, dt); },
    canFall: () => !!F && !!lead.L?.clipped.length,
    fall() {},
    fallInfo: () => F,
    tightIn: () => (F ? Math.max(0, Math.sqrt(2 * Math.max(0.05, F.y0 - F.rest) / 9.8) - (now() - F.t0) / 1000) : null),   // (the fall on your screen may not have begun: that wait counts)
    tightNow: f => f.caughtAt !== undefined,
    dropM: f => f.y0 - f.rest,
    softCatch() { if (!F) return false; soft = F.n; return true; },
    runOut(m) { if (!F) return false; run = F.n; F.rest -= m; return true; },
    hangInfo() {
      const c = on(); if (!F || F.caughtAt === undefined || F.t < F.caughtAt + 0.3) return null;
      if (c && c.ph === 'catch' && F.t < 4) return null;
      return { ground: false, minHips: F.low, drop: F.y0 - F.rest };
    },
    take(v) { tk = v; },
    pumped: () => 0,
    resumed: () => { const c = on(); return !!c && !c.hg && c.ph === 'climb'; },
    resume: () => false,
    lower() { lw = true; return true; },
    landed: () => landed || on()?.ph === 'end',
    untie() {},
    untying() {},
    // your rope, for their machine
    state: () => ({ st: B.step, sl: +Math.max(-20, Math.min(20, (B.out ?? lead.ropeUsed() + K.target) - lead.ropeUsed())).toFixed(2), sp: +Math.min(10, B.speed).toFixed(2), br: input.keys.has('Space'), tk: tk && B.step === 'hang', lw: lw && B.step === 'lower', sf: soft, rn: run }),
  };
}
