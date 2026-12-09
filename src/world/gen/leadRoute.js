// L1b: seeded lead route as plain data in face coords (same format as climb/problems.js): holds (route order, 0/1 = start, last = top), bolts [u, y] bottom to top, anchor [u, y].
// y is metres above the wall base (ground = base + 0.15). Any height: the number of bolts sets it, so longer routes (L4, 25-30 m) only pass more bolts.

// French (YDS), easiest first; hold type weights run evenly from the easiest to the hardest grade
export const LEAD_GRADES = ['5c (5.9)', '6a (5.10a)', '6a+ (5.10b)', '6b (5.10c)', '6b+ (5.10d)', '6c (5.11a)', '6c+ (5.11b)', '7a (5.11d)'];
const TYPES = ['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp'], EASY = [4, 4, 3, 0.5, 0, 0.3], HARD = [1.4, 2.2, 3, 1.8, 1.1, 1.7];
export const BOLT = { first: [2.75, 2.97], gap: [1.6, 1.75] };   // first bolt above the base; spacing
const q = v => Math.round(v * 100) / 100;

// R: stream (world/gen/rng.js); grade: index into LEAD_GRADES; bolts: draws under the anchor; restEvery: a no-hands-easy wide jug just under every n-th clip
// L4 ledge: a no-hands rest ledge whose standing climber reaches bolt `ledge` (0-based)
// C6: crux (m above the base) puts the hardest run of holds there (the window climb/project.js cuts as the crux section); feat 'tufa' = a ladder of tufas under it, 'crack' = a straight seam of pinches through it
export function genLeadRoute(R, grade, bolts, { restEvery = grade < 4 ? 2 : 1, ledge, crux, feat } = {}) {
  const y1 = R.range(...BOLT.first), gap = R.range(...BOLT.gap), side = R() < 0.5 ? -1 : 1, anchorY = q(y1 + gap * bolts);
  const clips = Array.from({ length: bolts }, (_, k) => [q(side * (k % 2 ? R.range(0.2, 0.3) : R.range(-0.05, 0.05))), q(y1 + gap * k)]), anchor = [q(R.range(-0.04, 0.04)), anchorY];
  const w = EASY.map((e, k) => e + (HARD[k] - e) * Math.min(1, grade / 6)), sum = w.reduce((a, b) => a + b, 0), type = () => { let x = R() * sum; for (let k = 0; k < 6; k++) if ((x -= w[k]) < 0) return TYPES[k]; return 'jug'; };
  const holds = [], add = (t, u, y, f) => holds.push({ i: holds.length, type: t, u: q(u), y: q(y), rest: f === 'rest', wide: f === 'rest' });
  add('jug', -0.25, 1.6); add('jug', 0.25, 1.65);
  const end = anchorY - 0.66, n = Math.round((end - 1.65) / 0.27), dy = (end - 1.65) / n;
  let s = -1;   // sides alternate to the very top (no crossed hands)
  for (let k = 1; k < n; k++, s = -s) add(type(), s * R.range(0.18, 0.31), 1.65 + dy * k + R.range(-0.012, 0.012));
  add('jug', s * R.range(0.18, 0.24), end); add('jug', -s * 0.27, anchorY - 0.42); add('jug', s * 0.27, anchorY - 0.2); add('jug', -s * 0.27, anchorY);   // the anchor sits between the last holds: in reach of a shoulder
  // a good hold at or just under every clip; a wide rest jug under every restEvery-th one
  clips.forEach(([, by], k) => {
    if (!k) return; let h = null; for (const c of holds) if (c.i > 1 && c.y <= by + 0.02) h = c;
    if (!h) return;
    if (k % restEvery === restEvery - 1 || restEvery === 1) Object.assign(h, { type: 'jug', u: q(R.range(-0.06, 0.06)), rest: true, wide: true });
    else if (h.type !== 'jug' && h.type !== 'tufa' && h.type !== 'pocket') h.type = R.pick(['jug', 'tufa', 'pocket']);
  });
  if (crux !== undefined) character(holds, grade, crux, feat);
  // never two of the worst holds in a row below the middle grades
  if (grade < 4) for (let i = 3; i < holds.length; i++) if ('crimp sloper pinch'.includes(holds[i].type) && 'crimp sloper pinch'.includes(holds[i - 1].type)) holds[i].type = 'pocket';
  let shelf = null;
  if (ledge !== undefined) {
    shelf = { u: 0, y: q(clips[ledge][1] - 1.5) };
    for (const h of holds) if (h.y > shelf.y - 0.16 && h.y < shelf.y + 0.2) h.y = q(h.y < shelf.y ? shelf.y - 0.16 : shelf.y + 0.2);   // no hold on the lip itself
    const near = holds.reduce((a, b) => (Math.abs(b.y - shelf.y - 1.5) < Math.abs(a.y - shelf.y - 1.5) ? b : a)); Object.assign(near, { type: 'jug', u: 0, rest: true, wide: true });   // the first thing to take from the ledge
  }
  return { start: [0, 1], holds, bolts: clips, anchor, gap: q(gap), ledge: shelf };
}

const BAD = 'crimp sloper pinch';
function character(holds, grade, crux, feat) {
  const n = holds.length, len = Math.min(8, Math.max(3, Math.round(n / 6)));
  let at = holds.findIndex(h => h.y >= crux - len * 0.13); at = Math.min(n - len - 4, Math.max(3, at < 0 ? n : at));
  // away from the crux no two bad holds follow each other and no crimp, so the crux is the crux
  for (let i = 2; i < n; i++) if ((i < at - 1 || i >= at + len) && holds[i].type === 'crimp' && grade < 6) holds[i].type = 'pocket';
  for (let i = 3; i < n; i++) if ((i < at - 1 || i >= at + len) && BAD.includes(holds[i].type) && BAD.includes(holds[i - 1].type)) holds[i].type = 'pocket';
  if (feat === 'tufa') for (let i = Math.max(2, at - 12); i < at; i++) if (!holds[i].rest) holds[i].type = 'tufa';
  // a bad hold every other move (every move or two at the top grades): a climber new to the route can still get through
  const hard = feat === 'crack' ? (grade < 3 ? ['pinch', 'pocket'] : ['crimp', 'pinch', 'pocket']) : grade < 2 ? ['sloper', 'pocket'] : grade < 6 ? ['crimp', 'pocket'] : ['crimp', 'pinch', 'pocket'];
  let k = 0; for (let i = at; i < at + len; i++) if (!holds[i].rest) holds[i].type = hard[k++ % hard.length];
  if (feat === 'crack') for (let i = Math.max(2, at - 6); i < Math.min(n - 4, at + len + 4); i++) { const h = holds[i]; if (h.rest) continue; h.u = Math.sign(h.u || 1) * 0.15; if (i < at || i >= at + len) h.type = i % 2 ? 'pinch' : 'tufa'; }
}
