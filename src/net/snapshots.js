// M1 part 2: the other player's body from snapshots that come late and sometimes not at all. It shows them where they are now, not where they were: the last snapshot carried on with the
// hips' speed (a free fall with its own law), and what a new snapshot corrects is eased away, so nothing jumps. Poses are flat arrays of 45 numbers in metres (joint 3 = hips);
// times are ms on this machine's clock. (No imports: the node checks use it too.)
export const PREDICT = { max: 0.4, speed: 12, ease: 14, snap: 2.5 };   // s carried on at most; m/s at most; 1/s the correction fades; m: farther off than this = a jump (teleport)
const HX = 9, HY = 10, HZ = 11;
export const unpack = cm => cm.map(v => v / 100);

export function createTracker() {
  let a = null, b = null, fresh = false; const err = new Array(45).fill(0), out = new Array(45).fill(0);
  let shown = false;
  return {
    get has() { return !!b; },
    get at() { return b?.t ?? 0; },
    reset() { a = b = null; shown = false; err.fill(0); },
    // t: when it was so (ms, this clock); fall: {t0, y0, rest} while they fall
    push(t, p, fall = null) {
      if (b && t <= b.t) return false;   // late and out of order: the newer one stands
      a = b; b = { t, p, fall }; fresh = true; return true;
    },
    // the pose at `now`; dt = the frame (s)
    sample(now, dt) {
      if (!b) return null;
      const lead = Math.max(0, Math.min(PREDICT.max, (now - b.t) / 1000)), span = a ? (b.t - a.t) / 1000 : 0;
      let vx = 0, vy = 0, vz = 0;
      if (span > 0.001 && span < 0.5) { vx = (b.p[HX] - a.p[HX]) / span; vy = (b.p[HY] - a.p[HY]) / span; vz = (b.p[HZ] - a.p[HZ]) / span; const v = Math.hypot(vx, vy, vz); if (v > PREDICT.speed) vx = vy = vz = 0; }
      let dx = vx * lead, dy = vy * lead, dz = vz * lead;
      const F = b.fall;
      if (F && F.y0 > F.rest) {   // the free part of a fall is known exactly
        const tau = Math.max(0, (now - F.t0) / 1000), tc = Math.sqrt(2 * (F.y0 - F.rest) / 9.8);
        if (tau < tc) dy = F.y0 - 4.9 * tau * tau - b.p[HY]; else if ((b.t - F.t0) / 1000 < tc) dy = F.rest - b.p[HY];
      }
      const shift = [dx, dy, dz];
      if (fresh && shown) {   // what the new one changes: start from where you saw them
        let far = false; for (let i = 0; i < 45; i++) err[i] = out[i] - (b.p[i] + shift[i % 3]);
        if (Math.hypot(err[HX], err[HY], err[HZ]) > PREDICT.snap) far = true; if (far) err.fill(0);
      }
      fresh = false;
      const k = Math.exp(-PREDICT.ease * dt);
      for (let i = 0; i < 45; i++) { err[i] *= k; out[i] = b.p[i] + shift[i % 3] + err[i]; }
      shown = true; return out;
    },
  };
}
