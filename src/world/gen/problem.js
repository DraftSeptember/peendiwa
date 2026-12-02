// genProblem: a route as holds in face coords (same format as climb/problems.js). The grade is measured by simulating a climb.
import { C } from '../../config.js';

export const GRADES = ['V0', 'V1', 'V2', 'V3', 'V4', 'V5'];
const BANDS = [[75, 101], [60, 75], [45, 60], [30, 45], [15, 30], [5, 15]]; // end stamina [lo, hi) per grade
export const SEC_PER_MOVE = 1.6;
const ORDER = ['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp']; // by drain, easy to hard
const TYPES = ['jug', 'pocket', 'tufa', 'pinch', 'sloper', 'crimp'];
const W_EASY = [4, 2.5, 2, 1, 0.5, 0.3], W_HARD = [0.3, 1.5, 0.8, 2, 3, 3.5];

export function gradeOf(end) { for (let g = 0; g < BANDS.length; g++) if (end >= BANDS[g][0] && end < BANDS[g][1]) return GRADES[g]; return null; }

// Average-pace climb with the climb drain rules: both hands on the previous two holds for 1.6 s per move.
// Two hands on jugs recover (K.rest/s); a rest hold (wide jug) gives one extra 1.6 s rest. Returns end stamina, or 0 if it hits 0.
export function simulate(holds, angle) {
  const K = C.climb, af = angle < 0 ? 0.6 : 1 + angle / 35;
  let s = K.stamina;
  for (let i = 2; i < holds.length; i++) {
    const a = holds[i - 1], b = holds[i - 2];
    if (a.type === 'jug' && b.type === 'jug') s = Math.min(K.stamina, s + K.rest * SEC_PER_MOVE);
    else s -= (K.drain[a.type] + K.drain[b.type]) / 2 * af * SEC_PER_MOVE;
    if (s <= 0) return 0;
    if (holds[i].rest) s = Math.min(K.stamina, s + K.rest * SEC_PER_MOVE);
  }
  return s;
}

// reach rule: next hold within 0.85 x reach of the other hand's hold, and within 1.2 x reach of the hold the moving hand leaves
export function reachOk(holds) {
  const R = C.climb.reach, d = (a, b) => Math.hypot(a.u - b.u, a.y - b.y);
  for (let i = 2; i < holds.length; i++) if (d(holds[i], holds[i - 1]) > 0.85 * R || d(holds[i], holds[i - 2]) > 1.2 * R) return false;
  return true;
}

function layout(rng, h, n, t) {
  const w = TYPES.map((_, k) => W_EASY[k] + (W_HARD[k] - W_EASY[k]) * t), sum = w.reduce((a, b) => a + b, 0), q = v => Math.round(v * 100) / 100;
  const type = () => { let x = rng() * sum; for (let k = 0; k < w.length; k++) if ((x -= w[k]) < 0) return TYPES[k]; return 'jug'; };
  const ys = rng.range(1.55, 1.75), top = h - 0.2 - rng() * 0.25, holds = [], su = rng() < 0.5 ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const side = (i % 2 ? 1 : -1) * su, last = i === n - 1;
    const y = i < 2 ? ys + (i ? rng.range(0, 0.05) : 0) : last ? top : ys + (top - ys) * (i - 1) / (n - 1) + rng.range(-0.04, 0.04);
    holds.push({ i, type: type(), u: q(last ? rng.range(-0.1, 0.1) : side * rng.range(0.1, 0.3)), y: q(Math.min(y, i < 2 ? 1.75 : top)), rest: false, wide: last });
  }
  return holds;
}

// returns { start, holds, grade, end, tries }; throws if 30 tries all fail (never seen in gen-check)
export function genProblem(rng, kind, angle, h, targetGrade) {
  const tg = GRADES.indexOf(targetGrade);
  for (let tries = 1; tries <= 30; tries++) {
    const n = rng.int(9, 13), t = tg / 5;
    const holds = layout(rng, h, n, t);
    if (tg >= 3) { const k = 3 + rng.int(0, n - 7); holds[k].type = 'jug'; holds[k].rest = holds[k].wide = true; holds[k].u = 0; }
    holds[n - 1].type = holds[n - 1].type === 'crimp' || holds[n - 1].type === 'sloper' ? 'jug' : holds[n - 1].type; // a top you can hold
    if (!reachOk(holds)) continue;
    // repair: nudge single hold types one step along the drain order until the measured grade lands in the band
    let end = simulate(holds, angle);
    for (let it = 0; it < 40 && gradeOf(end) !== targetGrade; it++) {
      const up = end >= BANDS[tg][1], k = rng.int(2, n - 2), h = holds[k];   // too much stamina left -> harder
      if (h.rest) continue;
      const o = ORDER.indexOf(h.type), nx = ORDER[Math.min(5, Math.max(0, o + (up ? 1 : -1)))];
      h.type = nx; end = simulate(holds, angle);
    }
    const g = gradeOf(end);
    if (g === targetGrade) return { start: [0, 1], holds, grade: g, end: Math.round(end * 10) / 10, tries };
  }
  throw new Error('genProblem: no route after 30 tries for ' + kind + ' ' + targetGrade);
}
