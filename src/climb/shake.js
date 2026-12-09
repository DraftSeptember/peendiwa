// G12b shake out: one hand grips, the other hangs. The Shake pebble (ui/stamina.js) or S asks for it; the pump then drops by the gripping hold's rate and core comes back.
// Without a press the older rules still hold: one hand on a jug shakes by itself (G12), and Micro-Shake lets any non-crimp hold shake gently by itself (G15a).
// Writes S.shake (the shaking hand or null) and S.shakeRate (pump /s). Numbers: K.shake.
import { C } from '../config.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';

const K = C.climb.shake, P = C.climb.pump, TR = C.climb.train, FX = C.climb.fx;

export function createShake(S) {
  let want = false, whyN = 0;
  // the one gripping hand and the one hanging free, or null (both on, both off, free hand dragged / chalking / clipping)
  function pair() {
    const { L, R } = S.hands; if (!L || !R) return null;
    for (const [hold, free] of [[L, R], [R, L]]) if (hold.state === 'grip' && free.state === 'dangle' && free.chalking < 0) return { hold, free, type: hold.hold.type };
    return null;
  }
  const canOn = type => K.rate[type] > 0;
  // pump drop for a shake the player asked for: the hold's rate + endurance + Micro-Shake
  const asked = type => K.rate[type] + (S.mod.shake - P.shake) + (S.mod.perks.microShake ? TR.microShake : 0);
  // called from the climber's gauges every climbing frame
  function pick() {
    const q = pair(); if (!q || !canOn(q.type)) want = false;
    S.shake = null; S.shakeRate = 0; if (!q || !canOn(q.type)) return;
    const byItself = q.free.dangT >= K.delay && (q.type === 'jug' || S.mod.perks.microShake);
    if (!want && !byItself) return;
    S.shake = q.free.k; S.shakeRate = want || q.type === 'jug' ? asked(q.type) : TR.microShake;
  }
  const live = () => S.phase === 'climb' && modes.mode === 'climb';
  // pebble or S: start / stop; on a crimp it only says why not
  function press() {
    const q = live() && pair(); if (!q) return false;
    if (!canOn(q.type)) { whyN++; return false; }
    want = !want; return true;
  }
  input.on('key', c => { if (c === 'KeyS') press(); });
  return {
    pick, press,
    // N3: the drawn free hand gets a big figure-of-eight swing (FX.amp across the wall, FX.lift up and down), a little out from the rock at the ends: p = its position, n = the wall normal
    swing: (p, info) => { const ph = S.clock * FX.hz * 2 * Math.PI; p.addScaledVector(S.wall.right, FX.amp * Math.sin(ph)); p.y += FX.lift * Math.sin(2 * ph); p.addScaledVector(info.n, 0.05 * Math.abs(Math.sin(ph))); return p; },
    // for the HUD: show the pebble, can this hold be shaken on, is it pressed in (asked for, or a jug shaking by itself), refused presses so far
    get info() { const q = live() ? pair() : null; return { show: !!q, can: !!q && canOn(q.type), on: !!q && canOn(q.type) && (want || (q.type === 'jug' && S.shake === q.free.k)), asked: want, whyN, rate: S.shake ? S.shakeRate : 0 }; },
  };
}
