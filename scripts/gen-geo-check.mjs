// node scripts/gen-geo-check.mjs — G6a criteria 1, 2, 5: hub vertices vs the pre-G6a boulderGeo, determinism, raycast hit rate on generated faces.
import { execSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import * as THREE from 'three';
import { C } from '../src/config.js';
import { genSector, SECTOR_IDS } from '../src/world/gen/sector.js';
import { boulderGeo, makeBoulders } from '../src/world/boulders.js';
import { makeWall } from '../src/climb/wall.js';
import { PROBLEMS } from '../src/climb/problems.js';
import { ADJ, NOUN } from '../src/world/gen/names.js';

const tmp = new URL('../src/world/_old_boulders.js', import.meta.url);
writeFileSync(tmp, execSync('git show 6341f4a:src/world/boulders.js', { encoding: 'utf8', cwd: new URL('..', import.meta.url) }));
let ok = true; const say = (name, pass, extra = '') => { ok &&= pass; console.log((pass ? 'PASS ' : 'FAIL ') + name + ' ' + extra); };
try {
  const old = await import('../src/world/_old_boulders.js');
  // 1. hub vertices
  let maxd = 0;
  C.boulders.forEach((b, i) => {
    const a = old.boulderGeo({ ...b, kind: undefined }, i * 13.7).attributes.position, c = boulderGeo(b, i * 13.7).attributes.position;
    if (a.count !== c.count) maxd = Infinity;
    for (let k = 0; k < a.array.length; k++) maxd = Math.max(maxd, Math.abs(a.array[k] - c.array[k]));
  });
  say('1 hub vertex diff', maxd < 0.001, `max ${(maxd * 1000).toFixed(6)} mm`);
  // 2. determinism + names independent of holds
  const a = SECTOR_IDS.map(genSector).map(s => JSON.stringify(s)), b2 = SECTOR_IDS.map(genSector).map(s => JSON.stringify(s));
  say('2 determinism', a.every((x, i) => x === b2[i]), `${a.map(x => x.length).join('/')} bytes x2`);
  const strip = s => JSON.stringify(s.boulders.map(b => [b.pos, b.kind, b.w, b.h, b.d, b.angle, b.geoSeed, s.problems[b.id].holds]));
  const names = SECTOR_IDS.map(id => genSector(id).boulders.map(b => b.name).join());
  ADJ.push(['Extra', 'x']); NOUN.unshift(['Extra', 'y']);   // change the word lists
  const nm = SECTOR_IDS.map((id, i) => genSector(id).boulders.map(b => b.name).join() !== names[i] && strip(genSector(id)) === strip(JSON.parse(a[i])));
  ADJ.pop(); NOUN.shift();
  say('2 changing the name lists changes names but no hold/shape', nm.every(Boolean));
  // 5. raycast every hold on every generated face
  let tot = 0, hit = 0; const gh = () => 0, rc = new THREE.Raycaster();
  for (const id of SECTOR_IDS) {
    const S = genSector(id);
    for (const g of S.boulders) {
      const prob = S.problems[g.id], bb = { ...g, holds: prob.holds };
      PROBLEMS[g.id] = prob;   // makeWall reads PROBLEMS[b.id] (G6b will pass holds directly)
      const mesh = new THREE.Mesh(boulderGeo(bb, g.geoSeed)); mesh.position.set(g.pos[0], 0, g.pos[1]); mesh.rotation.y = g.yaw; mesh.updateMatrixWorld();
      const front = new THREE.Vector3(Math.sin(g.yaw), 0, Math.cos(g.yaw)), wall = makeWall({ ...bb, mesh, front }, gh);
      const right = wall.right;
      for (const h of prob.holds) {
        tot++;
        const org = new THREE.Vector3(g.pos[0], h.y, g.pos[1]).addScaledVector(right, h.u).addScaledVector(front, 9);
        rc.set(org, front.clone().negate()); const r = rc.intersectObject(mesh, false)[0];
        const wh = wall.holds[h.i];
        if (r && r.face.normal.dot(front) > -1 && r.point.distanceTo(wh.pos) < 0.2 && wh.n.dot(front) > 0.2) hit++;
        else console.log('  miss', g.id, h.i, r ? r.point.toArray().map(v => v.toFixed(2)) : 'no hit');
      }
    }
  }
  say('5 raycast', hit === tot, `${hit}/${tot} holds on the mesh (${(100 * hit / tot).toFixed(1)}%)`);
} finally { unlinkSync(tmp); }
process.exit(ok ? 0 : 1);
