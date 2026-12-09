// N2: the problems on the rocks of the Blender island. node scripts/n2Gen.mjs [--write]
// Reads public/island/*.bin and src/data/island.json, finds the faces of every boulder-sized rock (src/world/boulderRocks.js), lays a problem on each with the old
// generator (world/gen/problem.js genProblem, seeded: the same files give the same ids, holds and names) and writes src/data/islandBoulders.json.
// Prints every rock that got a problem and every rock or face that was rejected, with the reason.
import fs from 'node:fs';
import { C } from '../src/config.js';
import { readBackdrop, readProps, readHeight, islandModel } from '../src/world/island.js';
import { listRocks, footprint, bestFaces } from '../src/world/boulderRocks.js';
import { propCollider } from '../src/world/islandProps.js';
import { genProblem, GRADES } from '../src/world/gen/problem.js';
import { stream } from '../src/world/gen/rng.js';
import { ADJ, NOUN } from '../src/world/gen/names.js';
import { formatBoulders } from '../src/world/islandBoulders.js';

const ROOT = new URL('..', import.meta.url), ab = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), rd = f => ab(fs.readFileSync(new URL(`public/island/${f}.bin`, ROOT)));
const D = JSON.parse(fs.readFileSync(new URL('src/data/island.json', ROOT), 'utf8')), M = islandModel(D), SEA = C.world.seaLevel;
const HF = readHeight(rd('height')), PR = readProps(rd('props')), BK = readBackdrop(rd('backdrop'));
const islandH = (x, z) => { const { nx, nz, x0, z0, cell, h } = HF, fx = Math.min(nx - 1.0001, Math.max(0, (x - x0) / cell)), fz = Math.min(nz - 1.0001, Math.max(0, (z - z0) / cell)), i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = j * nx + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - w) + (h[k + nx] * (1 - u) + h[k + nx + 1] * u) * w; };
const gh = (x, z) => islandH(x, z) + SEA;
const seed = C.world.seed + '|n2';
const rocks = listRocks(PR, BK, SEA);
const zoneOf = r => D.zones.map(z => M.zone(z.id)).find(z => z.rect && !z.water ? r.cx > z.rect[0] - 10 && r.cx < z.rect[2] + 10 && r.cz > z.rect[1] - 10 && r.cz < z.rect[3] + 10 : r.cx > z.rect[0] - 4 && r.cx < z.rect[2] + 4 && r.cz > z.rect[1] - 4 && r.cz < z.rect[3] + 4)?.id ?? null;
// the three old woods problems stand on their own procedural rock, next to a moss boulder that is left out; those rocks are not planned again
const old = D.problems.filter(p => p.zone === 'woods').map(p => p.pos);
const taken = r => old.some(([x, z]) => Math.hypot(x - r.cx, z - r.cz) < r.r + 3);
// what stands in the way: props, the feet of the big rocks, every rock's own footprint (a face must not look into another rock)
const solid = []; for (const p of PR) { const c = propCollider(p); if (c && !/^MossBoulder/.test(p.name)) solid.push(c); }
const small = new Set(rocks.filter(r => r.src === 'foot').map(r => r.key));
BK.feet.forEach(([x, z, r, top], i) => { if (!small.has('foot' + i) && top > 14) solid.push({ x, z, r: r * 0.8 }); });
const prints = new Map(rocks.map(r => [r.key, footprint(r, gh)]));
const GOOD = { woods: [0, 3], coast: [0, 2], azure: [0, 2] };
const names = new Set(), out = [], rejected = [], per = {};
const nameOf = rng => { for (let t = 0; t < 60; t++) { const a = ADJ[rng.int(0, ADJ.length - 1)], n = NOUN[rng.int(0, NOUN.length - 1)], en = a[0] + ' ' + n[0]; if (!names.has(en)) { names.add(en); return [en, n[1] + a[1]]; } } return ['Boulder', 'บูลเดอร์']; };
const kindOf = a => a < -3 ? 'slab' : a < 6 ? 'vertical' : a < 22 ? 'overhang' : 'roof';
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const T = ['jug', 'pocket', 'tufa', 'pinch', 'sloper', 'crimp'];
const byZone = {};
for (const r of rocks.sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }))) {
  const z = zoneOf(r);
  if (!z) { rejected.push([r.key, 'outside every walkable zone']); continue; }
  if (taken(r)) { rejected.push([r.key, 'an old problem (easy / mid / hard) stands on it']); continue; }
  const own = prints.get(r.key), others = [...solid, ...[...prints].filter(([k]) => k !== r.key).flatMap(([, v]) => v)];
  const hard = (x, q, rad) => gh(x, q) < SEA + 0.3 || others.some(c => Math.hypot(x - c.x, q - c.z) < c.r + rad) || own.some(c => Math.hypot(x - c.x, q - c.z) < c.r - 0.9);
  const { faces, why } = bestFaces(r, gh, hard);
  if (!faces.length) { rejected.push([r.key, 'no face: ' + Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} x${v}`).slice(0, 3).join(', ')]); continue; }
  const pick = [faces[0]]; if (r.r >= 4.5) { const f2 = faces.find(f => angDiff(f.yaw, pick[0].yaw) >= Math.PI / 2 && Math.hypot(f.marker[0] - pick[0].marker[0], f.marker[1] - pick[0].marker[1]) > 4); if (f2) pick.push(f2); }
  for (const f of pick) (byZone[z] ||= []).push({ rock: r, f });
}
for (const [z, list] of Object.entries(byZone)) {
  const [lo, hi] = GOOD[z] ?? [0, 2], ng = hi - lo + 1, shuf = stream(seed, z, 'grades'), order = list.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = shuf.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  list.forEach(({ rock: r, f }, n) => {
    const id = `${z}-b${n + 1}`, want = lo + order[n] % ng, nm = stream(seed, id, 'names'), kind = kindOf(f.angle); let prob = null, g = want, why = '';
    for (const gg of [want, want + 1, want - 1, want + 2, want - 2]) {
      if (gg < 0 || gg > 5) continue;
      try { prob = genProblem(stream(seed, id, 'holds'), kind, f.angle, f.h, GRADES[gg]); g = gg; break; } catch (e) { why = e.message; }
    }
    if (!prob) { rejected.push([id + ' on ' + r.key, 'genProblem: ' + why]); return; }
    const [en, th] = nameOf(nm), q = v => Math.round(v * 100) / 100;
    out.push({ id, zone: z, rock: r.key, src: r.src, yaw: q(f.yaw), base: f.base.map(q), w: 3, h: f.h, angle: f.angle, kind, grade: prob.grade, end: prob.end, marker: f.marker.map(q), name: en, nameTh: th,
      holds: prob.holds.map(h => [T.indexOf(h.type), h.u, h.y, (h.rest ? 1 : 0) | (h.wide ? 2 : 0)]) });
    per[z] = (per[z] || 0) + 1;
  });
}
const data = { version: 1, seed, boulders: out };
console.log(`${rocks.length} rocks: ${out.length} problems on ${new Set(out.map(b => b.rock)).size} rocks (${Object.entries(per).map(([k, v]) => k + ' ' + v).join(', ')}); ${rejected.length} rejected`);
for (const b of out) console.log(`  ${b.id.padEnd(10)} ${b.rock.padEnd(14)} ${b.grade} ${b.kind.padEnd(8)} lean ${String(b.angle).padStart(5)} h ${b.h} yaw ${b.yaw} ${b.name}`);
for (const [k, w] of rejected) console.log(`  REJECTED ${k}: ${w}`);
if (process.argv.includes('--write')) { fs.writeFileSync(new URL('src/data/islandBoulders.json', ROOT), formatBoulders(data)); console.log('src/data/islandBoulders.json written'); }
else { const cur = fs.existsSync(new URL('src/data/islandBoulders.json', ROOT)) ? fs.readFileSync(new URL('src/data/islandBoulders.json', ROOT), 'utf8') : ''; console.log(cur === formatBoulders(data) ? 'islandBoulders.json is up to date' : 'islandBoulders.json differs: run with --write'); }
