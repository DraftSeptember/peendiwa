// L1b: seeded lead route as plain data in face coords (same format as climb/problems.js): holds (route order, 0/1 = start, last = top), bolts [u, y] bottom to top, anchor [u, y].
// y is metres above the wall base (ground = base + 0.15). Any height: the number of bolts sets it, so longer routes (L4, 25-30 m) only pass more bolts.

// [French (YDS), others'-chalk band (config climb.bare.old), type weights jug tufa pocket pinch sloper crimp]
export const LEAD_GRADES = [
  ['5c (5.9)', 'V2', [4, 4, 3, 0.5, 0, 0.3]], ['6a (5.10a)', 'V2', [2.5, 3, 3, 1, 0.4, 0.7]], ['6a+ (5.10b)', 'V2', [2, 3, 3, 1.2, 0.6, 1]], ['6b (5.10c)', 'V3', [1.6, 2.5, 3, 1.5, 0.9, 1.4]],
  ['6b+ (5.10d)', 'V3', [1.8, 2.6, 3, 1.5, 0.9, 1.3]], ['6c (5.11a)', 'V3', [1.6, 2.4, 3, 1.6, 1, 1.5]], ['6c+ (5.11b)', 'V4', [1.4, 2.2, 3, 1.8, 1.1, 1.7]], ['7a (5.11d)', 'V4', [1.2, 2, 2.8, 2, 1.3, 2]],
];
const TYPES = ['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp'];
export const BOLT = { first: [2.75, 2.97], gap: [1.6, 1.75] };   // first bolt above the base; spacing
const q = v => Math.round(v * 100) / 100;

// R: stream (world/gen/rng.js); grade: index into LEAD_GRADES; bolts: draws under the anchor; restEvery: a no-hands-easy wide jug just under every n-th clip
export function genLeadRoute(R, grade, bolts, { restEvery = grade < 4 ? 2 : 1 } = {}) {
  const y1 = R.range(...BOLT.first), gap = R.range(...BOLT.gap), side = R() < 0.5 ? -1 : 1, anchorY = q(y1 + gap * bolts);
  const clips = Array.from({ length: bolts }, (_, k) => [q(side * (k % 2 ? R.range(0.2, 0.3) : R.range(-0.05, 0.05))), q(y1 + gap * k)]), anchor = [q(R.range(-0.04, 0.04)), anchorY];
  const w = LEAD_GRADES[grade][2], sum = w.reduce((a, b) => a + b, 0), type = () => { let x = R() * sum; for (let k = 0; k < 6; k++) if ((x -= w[k]) < 0) return TYPES[k]; return 'jug'; };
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
  // never two of the worst holds in a row below the middle grades
  if (grade < 4) for (let i = 3; i < holds.length; i++) if ('crimp sloper pinch'.includes(holds[i].type) && 'crimp sloper pinch'.includes(holds[i - 1].type)) holds[i].type = 'pocket';
  return { start: [0, 1], holds, bolts: clips, anchor, gap: q(gap) };
}
