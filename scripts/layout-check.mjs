// node scripts/layout-check.mjs — G6b layout rules: trails from the gate to every marker, marker spacing, no tree or palm on a trail or marker.
import { sectorLayout, SECTOR_IDS, distPath } from '../src/world/gen/layout.js';

let ok = true;
for (const id of SECTOR_IDS) {
  const L = sectorLayout(id), paths = L.trails.concat(L.spurs), count = {};
  let bad = 0;
  for (const p of L.props) {
    count[p.type] = (count[p.type] || 0) + 1;
    const marker = Math.min(...L.boulders.map(b => Math.hypot(p.x - b.marker2[0], p.z - b.marker2[1])));
    if ((p.type === 'tree' || p.type === 'palm') && (distPath(p.x, p.z, paths) < 5.5 || marker < 3.5)) bad++;
  }
  const gap = Math.min(...L.boulders.flatMap((a, i) => L.boulders.slice(i + 1).map(b => Math.hypot(a.marker2[0] - b.marker2[0], a.marker2[1] - b.marker2[1]))));
  const reached = new Set(L.edges.map(e => e.to)).size === L.boulders.length;
  const pass = !bad && gap >= 4 && reached && L.boulders.length >= 5 && L.boulders.length <= 7;
  ok &&= pass;
  console.log(`${pass ? 'PASS' : 'FAIL'} ${id}: ${L.boulders.length} boulders, ${L.trails.length} trail edges, min marker gap ${gap.toFixed(1)} m, tree/palm violations ${bad}, props ${JSON.stringify(count)}`);
}
process.exit(ok ? 0 : 1);
