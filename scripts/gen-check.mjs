// node scripts/gen-check.mjs  — checks the seeded generator (G6a). Prints reject rate, and the fixed-seed sector listing.
import { stream } from '../src/world/gen/rng.js';
import { genBoulder } from '../src/world/gen/boulder.js';
import { genProblem, gradeOf, simulate, reachOk, GRADES } from '../src/world/gen/problem.js';
import { genSector, SECTOR_IDS, TABLE } from '../src/world/gen/sector.js';
import { C } from '../src/config.js';

let fails = 0; const bad = m => { if (fails++ < 20) console.log('FAIL', m); };
for (const id of SECTOR_IDS) {
  const { lo, hi, kinds } = TABLE[id]; let n = 0, tries = 0, rej = 0, gradeCount = {};
  for (let s = 0; s < 300; s++) {
    const r = stream('check-seed-' + s, id), gi = s % (hi - lo + 1), kind = kinds[gi][Math.floor(s / (hi - lo + 1)) % kinds[gi].length], b = genBoulder(r, kind), g = GRADES[lo + gi];
    let p; try { p = genProblem(stream('check-holds', s, id), kind, b.angle, b.h, g); } catch (e) { bad(id + ' seed ' + s + ' ' + kind + ' ' + g + ': ' + e.message); continue; }
    n++; tries += p.tries; rej += p.tries - 1; gradeCount[p.grade] = (gradeCount[p.grade] || 0) + 1;
    const H = p.holds, tag = id + ' seed ' + s;
    if (H.length < 9 || H.length > 13) bad(tag + ' holds ' + H.length);
    if (H[0].y < 1.55 || H[0].y > 1.75 || H[1].y < 1.55 || H[1].y > 1.75) bad(tag + ' start y');
    const top = H[H.length - 1].y; if (top > b.h - 0.0 || top < b.h - 0.5) bad(tag + ' top ' + top + ' h ' + b.h);
    if (!reachOk(H)) bad(tag + ' reach');
    const gg = gradeOf(simulate(H, b.angle)); if (gg !== g) bad(tag + ' band ' + gg + ' vs ' + g);
    if (GRADES.indexOf(p.grade) < lo || GRADES.indexOf(p.grade) > hi) bad(tag + ' sector range');
  }
  console.log(`${id}: ${n}/300 ok, tries/problem ${(tries / n).toFixed(2)}, reject rate ${(100 * rej / tries).toFixed(1)}% of attempts, grades`, JSON.stringify(gradeCount));
}
console.log('\n== seed ' + C.world.seed + ' ==');
for (const id of SECTOR_IDS) {
  const S = genSector(id); console.log(`${S.name} / ${S.nameTh}: ${S.boulders.length} problems, grades ${[...new Set(S.boulders.map(b => b.grade))].sort().join(' ')}`);
  for (const b of S.boulders) console.log(`  ${b.id}  ${b.grade}  ${b.kind.padEnd(8)} ${b.name} / ${b.nameTh}  (${S.problems[b.id].holds.length} holds, end ${S.problems[b.id].end}, tries ${S.problems[b.id].tries})`);
}
console.log(fails ? `\n${fails} FAILURES` : '\nALL OK'); process.exit(fails ? 1 : 0);
