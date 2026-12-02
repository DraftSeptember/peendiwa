// genSector(id): boulders + problems + names for one seeded sector. Pure data, same output for the same C.world.seed / genVersion.
import { C } from '../../config.js';
import { stream, hashStr } from './rng.js';
import { genBoulder } from './boulder.js';
import { genProblem, GRADES } from './problem.js';
import { ADJ, NOUN, SECTORS } from './names.js';

// per sector: first and last grade, and the boulder kinds that suit each grade
export const TABLE = {
  garden: { lo: 0, hi: 3, kinds: [['vertical'], ['vertical', 'tufaWall'], ['tufaWall', 'overhang'], ['overhang']] },
  shell:  { lo: 0, hi: 2, kinds: [['slab'], ['slab', 'prow'], ['prow']] },
  drip:   { lo: 2, hi: 5, kinds: [['overhang'], ['overhang', 'caveLip'], ['caveLip', 'roof'], ['roof']] },
};
export const SECTOR_IDS = Object.keys(TABLE);
const CLEAR = 56, GATE = [0, 26];

function spots(rng, n) { // Poisson-disc by dart throwing: boulders >= 9 m apart, front markers >= 4 m apart
  const out = [];
  for (let t = 0; out.length < n && t < 600; t++) {
    const x = rng.range(-22, 22), z = rng.range(-22, 14), yaw = Math.atan2(GATE[0] - x, GATE[1] - z) + rng.range(-0.5, 0.5);
    const m = [x + Math.sin(yaw) * 4, z + Math.cos(yaw) * 4];
    if (out.every(o => Math.hypot(o.x - x, o.z - z) >= 9 && Math.hypot(o.m[0] - m[0], o.m[1] - m[1]) >= 4)) out.push({ x, z, yaw, m });
  }
  return out;
}

export function genSector(id) {
  const T = TABLE[id], W = C.world, seed = W.seed + '|v' + W.genVersion, q = v => Math.round(v * 100) / 100;
  const lay = stream(seed, id, 'layout'), shape = stream(seed, id, 'shape'), nm = stream(seed, id, 'names');
  const pts = spots(lay, lay.int(5, 7)), ng = T.hi - T.lo + 1, grades = pts.map((_, i) => T.lo + (i % ng));
  for (let i = grades.length - 1; i > 0; i--) { const j = lay.int(0, i); [grades[i], grades[j]] = [grades[j], grades[i]]; }
  const boulders = [], problems = {}, used = new Set();
  pts.forEach((p, i) => {
    const pid = id + '-' + (i + 1), g = grades[i], kind = lay.pick(T.kinds[g - T.lo]), b = genBoulder(shape, kind);
    const prob = genProblem(stream(seed, id, 'holds', i + 1), kind, b.angle, b.h, GRADES[g]);
    let en, th, tries = 0; do { const a = ADJ[nm.int(0, ADJ.length - 1)], n = NOUN[nm.int(0, NOUN.length - 1)]; en = a[0] + ' ' + n[0]; th = n[1] + a[1]; } while (used.has(en) && ++tries < 50);
    used.add(en);
    boulders.push({ id: pid, sector: id, kind, pos: [q(p.x), q(p.z)], yaw: q(p.yaw), ...b, grade: prob.grade, name: en, nameTh: th, geoSeed: hashStr(seed + id + i) % 1000 / 10 });
    problems[pid] = { id: pid, start: prob.start, holds: prob.holds, grade: prob.grade, end: prob.end, tries: prob.tries };
  });
  return { id, genVersion: W.genVersion, name: SECTORS[id][0], nameTh: SECTORS[id][1], size: CLEAR, gate: GATE, boulders, problems };
}
