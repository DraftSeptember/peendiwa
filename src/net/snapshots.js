// M1 part 2: the other player's body from snapshots that come late and sometimes not at all. Two ways to show it, by one number, `lag` (s):
//   lag > 0 (they climb): their body as it was `lag` ago, between the two snapshots round that moment. What you see is where they really were, so the catch is judged on the true thing.
//   lag 0 (walking, standing): where they are now: the newest snapshot carried on with the hips' speed (a free fall with its own law), what a new one corrects eased away.
// A jump of theirs (they are put somewhere else) is never slid through: the sender sends the frame before it and the frame of it, and the reader steps from one to the other.
// Poses are flat arrays of 45 numbers (joint 3 = hips; metres at the reader, centimetres at the sender); times are ms on one clock. (No imports: the node checks use it too.)
export const PREDICT = { max: 0.4, speed: 12, ease: 14, snap: 2.5 };   // s carried on at most; m/s at most; 1/s the correction fades; m: farther off than this = no easing
export const VIEW = { min: 0.08, max: 0.28, margin: 0.12, slew: 0.25, keep: 40 };   // s: how far behind a climber is shown (line time + margin, kept in min..max), how fast that may change (s per s); snapshots kept
export const JUMP = { dist: 0.35, speed: 15 };   // m in one step and m/s: more than both is a jump, not a move (a lead fall stays under 10 m/s)
const HX = 9, HY = 10, HZ = 11;
export const unpack = cm => cm.map(v => v / 100);
const isJump = (a, b, unit) => { const d = Math.hypot(b.p[HX] - a.p[HX], b.p[HY] - a.p[HY], b.p[HZ] - a.p[HZ]) * unit; return d > JUMP.dist && d > JUMP.speed * (b.t - a.t) / 1000; };

// how far behind to show a climber, moved gently towards what the line needs. line: how long their snapshots take to get here (s); lag: what it is now
export const viewLag = (lag, line, climbing, dt) => {
  const want = climbing ? Math.max(VIEW.min, Math.min(VIEW.max, line + VIEW.margin)) : 0;
  return lag + Math.max(-VIEW.slew * dt, Math.min(VIEW.slew * dt, want - lag));
};

// what to send, once a frame: `hz` times a second, and at once around a jump (the frame before, then the jump's frame twice: one lost packet must not turn it into a slide)
export function createSender(hz) {
  let prev = null, at = -1e18;
  return {
    reset() { prev = null; at = -1e18; },
    feed(t, p) {   // p: cm
      const now = { t, p }, out = [];
      if (prev && isJump(prev, now, 0.01)) { if (prev.t > at) out.push(prev); out.push(now, now); }
      else if (t - at >= 1000 / hz - 4) out.push(now);
      if (out.length) at = t;
      prev = now; return out;
    },
  };
}

export function createTracker() {
  const list = [], err = new Array(45).fill(0), out = new Array(45).fill(0), target = new Array(45).fill(0);
  let shown = false, fresh = false, ahead = true;
  const newest = () => list[list.length - 1];
  // between the snapshots round T (a jump is stepped over, not slid through)
  function between(T) {
    let i = list.length - 2; while (i > 0 && list[i].t > T) i--;
    const a = list[Math.max(0, i)], b = list[Math.max(0, i) + 1] ?? a;
    const k = b.t > a.t && !isJump(a, b, 1) ? Math.max(0, Math.min(1, (T - a.t) / (b.t - a.t))) : T >= b.t ? 1 : 0;
    for (let j = 0; j < 45; j++) target[j] = a.p[j] + (b.p[j] - a.p[j]) * k;
  }
  // past the newest one: carried on with the hips' speed
  function carried(T) {
    const b = newest(), a = list[list.length - 2];
    const lead = Math.max(0, Math.min(PREDICT.max, (T - b.t) / 1000)), span = a ? (b.t - a.t) / 1000 : 0;
    let vx = 0, vy = 0, vz = 0;
    if (span > 0.001 && span < 0.5 && !isJump(a, b, 1)) { vx = (b.p[HX] - a.p[HX]) / span; vy = (b.p[HY] - a.p[HY]) / span; vz = (b.p[HZ] - a.p[HZ]) / span; const v = Math.hypot(vx, vy, vz); if (v > PREDICT.speed) vx = vy = vz = 0; }
    let dx = vx * lead, dy = vy * lead, dz = vz * lead;
    const F = b.fall;
    if (F && F.y0 > F.rest) {   // the free part of a fall is known exactly
      const tau = Math.max(0, (T - F.t0) / 1000), tc = Math.sqrt(2 * (F.y0 - F.rest) / 9.8);
      if (tau < tc) dy = F.y0 - 4.9 * tau * tau - b.p[HY]; else if ((b.t - F.t0) / 1000 < tc) dy = F.rest - b.p[HY];
    }
    const shift = [dx, dy, dz];
    for (let i = 0; i < 45; i++) target[i] = b.p[i] + shift[i % 3];
  }
  return {
    get has() { return !!list.length; },
    get at() { return newest()?.t ?? 0; },
    reset() { list.length = 0; shown = fresh = false; ahead = true; err.fill(0); },
    // t: when it was so (ms, this clock); fall: {t0, y0, rest} while they fall
    push(t, p, fall = null) {
      if (list.length && t <= newest().t) return false;   // late and out of order: the newer one stands
      list.push({ t, p, fall }); if (list.length > VIEW.keep) list.shift(); fresh = true; return true;
    },
    // the pose at `now - lag`; dt = the frame (s)
    sample(now, dt, lag = 0) {
      if (!list.length) return null;
      const T = now - lag * 1000, past = T < newest().t;
      if (past) between(T); else carried(T);
      if (fresh && shown && ahead) {   // what the new one changes in a guess: start from where you saw them
        for (let i = 0; i < 45; i++) err[i] = out[i] - target[i];
        if (Math.hypot(err[HX], err[HY], err[HZ]) > PREDICT.snap) err.fill(0);
      }
      fresh = false; ahead = !past;
      const k = Math.exp(-PREDICT.ease * dt);
      for (let i = 0; i < 45; i++) { err[i] *= k; out[i] = target[i] + err[i]; }
      shown = true; return out;
    },
  };
}
