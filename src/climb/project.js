// P1 projects: the project rule, the sections of a route (cut at its rests and its crux, from the force sim of world/gen/problem.js), what one try adds (high point, dialed and linked sections)
// and where a section try may start. Pure data over core/save.js `proj`; climb/climber.js and climb/lead.js call the try hooks, ui/projUI.js shows the stamp.
import { C } from '../config.js';
import { getProj, updateProj, getAttempts, getTicks, today } from '../core/save.js';

const K = C.climb.proj;
export function hardGrade(grade) {
  const v = /^V(\d+)/.exec(grade); if (v) return +v[1] >= K.vGrade;
  return frenchN(grade) >= K.french;
}
export const triesOf = id => Math.max(getProj(id).tries, Math.floor(Number(getAttempts()[id]) || 0));
export const isProject = b => hardGrade(b.grade) || (!getTicks()[b.id] && triesOf(b.id) >= K.tries);
// a hand-grip height (face y) as metres up from the foot of the wall
export const metres = y => Math.max(0, y - 0.15);

// a French grade as a number: 6a = 60, 6c+ = 65, 7b = 72 (0 = not French)
export const frenchN = grade => { const f = /^(\d)([abc])(\+?)/.exec(grade); return f ? f[1] * 10 + 'abc'.indexOf(f[2]) * 2 + (f[3] ? 1 : 0) : 0; };
// the crux: the run of holds that drains most in the force sim -> [a, b] = the hold you leave, the last hold of it
export function cruxOf(holds) {
  const N = holds.length, drain = i => C.climb.drain[holds[i].type], jugs = i => holds[i].type === 'jug' && holds[i - 1].type === 'jug';
  const move = i => (jugs(i - 1) ? 0 : (drain(i - 1) + drain(i - 2)) / 2);   // the sim: cost of the move to hold i, with the hands on the two holds under it
  const len = Math.min(K.cruxLen[1], Math.max(K.cruxLen[0], Math.round(N / K.cruxShare)));
  let at = 2, worst = -1; for (let s = 2; s + len <= N; s++) { let sum = 0; for (let i = s; i < s + len; i++) sum += move(i); if (sum > worst + 1e-9) { worst = sum; at = s; } }
  return [at - 1, at - 1 + len];
}

// -> the first hold of each section, in route order ([1, ...]; 1 = the upper start hold). A section ends on the next one's first hold, the last one at the top (or the anchor).
export function sections(holds, ledge) {
  const N = holds.length, jugs = i => holds[i].type === 'jug' && holds[i - 1].type === 'jug';
  const min = Math.max(K.minLen, Math.floor(N / 10)), fits = c => c - 1 >= min && N - 1 - c >= min;
  const [a, b] = cruxOf(holds), cuts = [a, b].filter(fits);   // the crux is its own section: from the hold you leave to the last hold of it
  // rests = where the sim lets pump drop (a rest jug, or two jugs in hand); take the ones farthest from the cuts there are, a rest ledge first
  const rests = holds.map((h, i) => i).filter(i => i > 1 && (holds[i].rest || jugs(i)) && fits(i) && !(i > a && i < b));
  const first = ledge && rests.find(i => holds[i].rest && holds[i].y > ledge.y && holds[i].y < ledge.y + 1.8);
  const room = i => Math.min(i - 1, N - 1 - i, ...cuts.map(c => Math.abs(c - i)));
  while (cuts.length < K.maxSecs - 1) {
    let best = null, score = 0; for (const i of rests) { if (cuts.includes(i) || room(i) < min) continue; const s = room(i) * (holds[i].rest ? 1.25 : 1) + (i === first ? N : 0); if (s > score) { score = s; best = i; } }
    if (best === null) break; cuts.push(best);
  }
  if (cuts.length < K.minSecs - 1) cuts.push(Math.round(N / 2));
  return [1, ...cuts.sort((x, y) => x - y)];
}

// where a section try may start: found holds (stage >= 1) above the start pair; boulder: not the top hold; lead: a bolt below the hold to hang from. -> [{i, bolt}]
export function startSpots(wall, bolts) {
  const out = [], N = wall.holds.length;
  for (const h of wall.holds) {
    if (h.i < 2 || !h.stage || (!bolts && h.i === N - 1)) continue;
    const bolt = bolts ? bolts.filter(b => !b.anchor && b.y < h.y - 0.05).at(-1)?.i : null;
    if (bolt !== undefined) out.push({ i: h.i, bolt });
  }
  return out;
}

// one try on a wall; from = the hold a section try starts at, null = a try from the ground
export function createTry(wall, from = null) {
  const id = wall.id, cuts = sections(wall.prob.holds, wall.b.ledge), section = from !== null, lead = !!wall.prob.bolts;
  const was = getProj(id), news = { dialed: [], linked: [], hp: 0 };
  // a run = climbing without a fall. s0: the highest of the first two holds taken (where it began), hi: the highest taken since
  let run = section ? (lead ? null : { s0: from, n: 2, hi: from, ok: [] }) : { s0: 1, n: 2, hi: 1, ok: [] }, tried = false, done = false;
  if (section) updateProj(id, r => { r.worked = Math.min(999, r.worked + 1); });
  function credit(top) {
    if (!run) return;
    cuts.forEach((c, k) => {
      if (run.ok.includes(k) || run.s0 > c || !(k === cuts.length - 1 ? top : run.hi >= cuts[k + 1])) return;
      run.ok.push(k);
      const link = [k - 1, k].filter(q => run.ok.includes(q) && run.ok.includes(q + 1));
      updateProj(id, r => {
        if (!r.secs.done.includes(k)) { r.secs.done.push(k); news.dialed.push(k); }
        for (const q of link) if (!r.secs.link.includes(q)) { r.secs.link.push(q); news.linked.push(q); }
      });
    });
  }
  return {
    cuts, news, from,
    // the first hold taken that counts: a try from the ground is one more try
    attempt() { if (tried || section) return; tried = true; updateProj(id, r => { r.tries = Math.min(999, Math.max(r.tries + 1, Math.floor(Number(getAttempts()[id]) || 0))); }); },
    grip(h) {
      if (!run) run = { s0: h.i, n: 1, hi: h.i, ok: [] };
      else { if (run.n < 2) { run.n++; run.s0 = Math.max(run.s0, h.i); } run.hi = Math.max(run.hi, h.i); }
      credit(false);
      if (section || h.i < 2) return;
      updateProj(id, r => {
        const d = today(), day = r.days.at(-1);
        if (day?.[0] === d) day[1] = Math.max(day[1], +h.y.toFixed(2)); else r.days = [...r.days, [d, +h.y.toFixed(2)]].slice(-K.days);
        if (h.y > r.hp + (r.date ? K.newBest : 0)) { r.hp = +h.y.toFixed(2); r.date = d; r.fresh = true; news.hp = r.hp; }
      });
    },
    broke() { run = null; },
    top() { done = true; credit(true); },
    // the try is over: tell the stamp what it added (projects only; a send has its own card)
    end() {
      const sent = done && !section;
      if (sent) updateProj(id, r => { r.fresh = false; });
      if (!isProject(wall.b)) return null;
      const hp = !sent && news.hp > was.hp + K.newBest ? news.hp : 0;
      if (!hp && !news.dialed.length && !news.linked.length && !(section && done)) return null;
      return { id, hp, dialed: news.dialed.length, linked: news.linked.length, workedTop: section && done };
    },
  };
}
