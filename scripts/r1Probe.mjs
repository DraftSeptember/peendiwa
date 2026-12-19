import { cragFace } from '../src/world/cragRock.js';
import fs from 'fs';
import { islandHeight, setIslandData } from '../src/world/islandBackdrop.js';
import { planCliffs } from '../src/world/islandCliffs.js';
import { C } from '../src/config.js';
const D = JSON.parse(fs.readFileSync(new URL('../src/data/island.json', import.meta.url), 'utf8'));
const bin = f => { const b = fs.readFileSync(new URL(`../public/island/${f}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
setIslandData({ height: bin('height'), backdrop: bin('backdrop') });
const ground = (x, z) => islandHeight(D, x, z) + C.world.seaLevel;
const t0 = performance.now(), P = planCliffs(D, 'crags', ground, cragFace), ms = performance.now() - t0;
console.log('plan ms', ms.toFixed(0), 'colliders', P.colliders.length);
for (const p of P.rock) console.log(p.deg, 'tris', p.g.index.count / 3, 'top', p.top.toFixed(1));
for (const r of P.routes) console.log(r.id, 'h', r.h, 'angle', r.angle, 'base', r.base.toFixed(2), 'marker', r.marker.x.toFixed(2), r.marker.y.toFixed(2), r.marker.z.toFixed(2), 'flat', r.flat, 'holds', r.holds.length, 'bolts', r.bolts.length, 'grade', r.grade);
for (const p of P.rock) console.log(p.deg, JSON.stringify(p.g.userData), 'cores', p.cores.length);
// dump all rock as a PLY with colours (for a look in Blender)
{
  const out = process.argv[2]; if (out) {
    let V = [], F = []; let off = 0;
    for (const p of P.rock) { const a = p.g.attributes.position, c = p.g.attributes.color; for (let i = 0; i < a.count; i++) V.push([a.getX(i), -a.getZ(i), a.getY(i), Math.round(c.getX(i) * 255), Math.round(c.getY(i) * 255), Math.round(c.getZ(i) * 255)]); for (let i = 0; i < p.g.index.count; i += 3) F.push([off + p.g.index.getX(i), off + p.g.index.getX(i + 1), off + p.g.index.getX(i + 2)]); off += a.count; }
    fs.writeFileSync(out, `ply\nformat ascii 1.0\nelement vertex ${V.length}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face ${F.length}\nproperty list uchar int vertex_indices\nend_header\n` + V.map(v => v.join(' ')).join('\n') + '\n' + F.map(f => '3 ' + f.join(' ')).join('\n') + '\n');
  }
}
