// G8: node scripts/g8Grid.mjs dump out.json | compare a.json b.json  -- whole climbing-face surface (wall.surf on a 5 cm grid) of every boulder, not just the holds.
import fs from 'node:fs';
import * as THREE from 'three';
import { C } from '../src/config.js';
import { genSector, SECTOR_IDS } from '../src/world/gen/sector.js';
import { makeBoulders } from '../src/world/boulders.js';
import { makeWall } from '../src/climb/wall.js';
const [cmd, a, b] = process.argv.slice(2);
if (cmd === 'dump') {
  const gh = () => 0, out = {}, o = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
  const run = defs => { for (const bd of makeBoulders(gh, defs)) { const w = makeWall(bd, gh), A = []; for (let y = w.y0; y <= w.y1; y += 0.05) for (let u = -w.hw; u <= w.hw; u += 0.05) { w.surf(u, y, o); A.push(u, y, ...o.p.toArray(), ...o.n.toArray()); } out[bd.id] = A; } };
  run(C.boulders);
  for (const id of SECTOR_IDS) { const S = genSector(id); run(S.boulders.map(g => ({ ...g, holds: S.problems[g.id].holds }))); }
  fs.writeFileSync(a, JSON.stringify(out));
} else {
  const A = JSON.parse(fs.readFileSync(a)), B = JSON.parse(fs.readFileSync(b));
  const H = { easy: 3.8, mid: 4.35, hard: 4.5 }; for (const id of Object.keys(A)) { if (!H[id]) H[id] = 3.2; let dp = 0, dn = 0, at = null; for (let k = 0; k < A[id].length; k += 8) { if (+A[id][k + 1] < 0.5 || +A[id][k + 1] > H[id] - 0.5) continue; const d = Math.hypot(A[id][k + 2] - B[id][k + 2], A[id][k + 3] - B[id][k + 3], A[id][k + 4] - B[id][k + 4]), n = Math.acos(Math.min(1, A[id][k + 5] * B[id][k + 5] + A[id][k + 6] * B[id][k + 6] + A[id][k + 7] * B[id][k + 7])) * 180 / Math.PI; if (d > dp) { dp = d; at = [A[id][k].toFixed(2), A[id][k + 1].toFixed(2)]; } dn = Math.max(dn, n); }
    console.log(id.padEnd(9), 'worst surface shift', (dp * 100).toFixed(2), 'cm at (u,y)', at, 'worst normal', dn.toFixed(2), 'deg'); }
}
