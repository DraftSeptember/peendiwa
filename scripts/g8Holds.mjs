// G8 item 3: node scripts/g8Holds.mjs dump out.json | compare before.json after.json
// dump: world position + normal of every hold of hub easy/mid/hard and all 17 generated problems (makeWall on flat ground y=0).
// compare: worst position shift (m) and normal change (deg) per problem.
import fs from 'node:fs';
import * as THREE from 'three';
import { C } from '../src/config.js';
import { genSector, SECTOR_IDS } from '../src/world/gen/sector.js';
import { makeBoulders } from '../src/world/boulders.js';
import { makeWall } from '../src/climb/wall.js';
const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'dump') {
  const gh = () => 0, out = {};
  const run = defs => { for (const bd of makeBoulders(gh, defs)) { const w = makeWall(bd, gh); out[bd.id] = w.holds.map(h => ({ i: h.i, type: h.type, p: h.pos.toArray(), n: h.n.toArray() })); } };
  run(C.boulders);
  for (const id of SECTOR_IDS) { const S = genSector(id); run(S.boulders.map(g => ({ ...g, holds: S.problems[g.id].holds }))); }
  fs.writeFileSync(a, JSON.stringify(out)); console.log('wrote', Object.keys(out).length, 'problems,', Object.values(out).reduce((s, v) => s + v.length, 0), 'holds');
} else {
  const A = JSON.parse(fs.readFileSync(a)), B = JSON.parse(fs.readFileSync(b)); let W = [0, 0];
  for (const id of Object.keys(A)) {
    let dp = 0, dn = 0, wi = -1; A[id].forEach((h, k) => { const q = B[id][k], d = Math.hypot(h.p[0] - q.p[0], h.p[1] - q.p[1], h.p[2] - q.p[2]), n = Math.acos(Math.min(1, h.n[0] * q.n[0] + h.n[1] * q.n[1] + h.n[2] * q.n[2])) * 180 / Math.PI; if (d > dp) { dp = d; wi = k; } dn = Math.max(dn, n); });
    W = [Math.max(W[0], dp), Math.max(W[1], dn)];
    console.log(id.padEnd(10), 'holds', String(A[id].length).padStart(2), 'worst shift', (dp * 100).toFixed(2), 'cm (hold', wi, ') worst normal', dn.toFixed(2), 'deg');
  }
  console.log('WORST', (W[0] * 100).toFixed(2), 'cm', W[1].toFixed(2), 'deg', W[0] < 0.03 && W[1] < 10 ? 'PASS' : 'FAIL');
}
