// G-I2 checks (node, no browser): node scripts/gi2Check.mjs   (browser part: sh scripts/gi2Shots.sh)
// the island backdrop: triangle budget, one mesh, ground height at every land spawn, the Monolith's top, a hide box for every scene that holds its spawn
// G-I4: the backdrop is Blender's (public/island/backdrop.bin, <= 10000 triangles: design BLENDER_ISLAND.md 3), the ground height is height.bin
import fs from 'fs';
import { execFileSync } from 'child_process';
import { islandModel } from '../src/world/island.js';
import { buildBackdropGeometry, islandHeight, hideBoxFor, hiddenAt, makeBackdrop, setIslandData } from '../src/world/islandBackdrop.js';

const D = JSON.parse(fs.readFileSync(new URL('../src/data/island.json', import.meta.url), 'utf8')), M = islandModel(D);
const bin = f => { const b = fs.readFileSync(new URL(`../public/island/${f}.bin`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
setIslandData({ height: bin('height'), backdrop: bin('backdrop') });
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

const t0 = performance.now(), { geometry, stats } = buildBackdropGeometry(D), ms = Math.round(performance.now() - t0);
ok(stats.backdrop <= 10000, `backdrop ${stats.backdrop} triangles (terrain ${stats.terrain}, monolith ${stats.monolith}, rocks ${stats.rocks}) <= 10000 · built in ${ms} ms (far trees and props join it in the game)`);
const mesh = makeBackdrop(D); let meshes = 0; mesh.traverse(o => { if (o.isMesh) meshes++; });
ok(meshes === 1 && mesh.geometry.groups.length === 0 && !Array.isArray(mesh.material), `one mesh, one material (${meshes})`);

for (const z of D.zones) {
  if (z.water && z.groundY <= 0 || z.id === 'summit') continue;
  const h = islandHeight(D, ...z.spawn.pos);
  ok(Math.abs(h - z.groundY) <= 1.5, `ground at ${z.id} spawn ${h.toFixed(2)} vs groundY ${z.groundY}`);
}
const mono = D.landforms.find(f => f.kind === 'monolith'), p = geometry.attributes.position; let top = -Infinity;
for (let i = 0; i < p.count; i++) if (((p.getX(i) - mono.center[0]) / mono.rx) ** 2 + ((p.getZ(i) - mono.center[1]) / mono.rz) ** 2 < 1.2) top = Math.max(top, p.getY(i));
ok(Math.abs(top - mono.topY) <= 4.5, `monolith top ${top.toFixed(1)} vs topY ${mono.topY} (dome +4)`);

let boxes = 0;
for (const id of M.zones.keys()) {
  const z = M.zone(id), h = hideBoxFor(M, id), part = z.pitch || id === 'summit' ? 'mono' : 'ground';
  const at = z.pitch ? [z.center[0], z.pitch.base + z.pitch.length / 2, z.center[1]] : [z.spawn.pos[0], z.groundY + 1, z.spawn.pos[1]];
  if (hiddenAt(h, at, part)) boxes++; else ok(false, `hide box for ${id} holds its spawn`);
}
ok(boxes === M.zones.size, `hide boxes of all ${M.zones.size} scenes hold their spawn`);
// no ground strips: a land zone cuts its ground as a full column (high and low points at the zone's centre are both cut)
const strips = D.zones.filter(z => z.id !== 'summit').filter(z => { const h = hideBoxFor(M, z.id); return !hiddenAt(h, [z.center[0], 500, z.center[1]], 'ground') || !hiddenAt(h, [z.center[0], -20, z.center[1]], 'ground'); });
ok(strips.length === 0, `land zones cut their ground top to bottom${strips.length ? ': not ' + strips.map(z => z.id) : ''}`);
// pitches leave the ground of the wall's foot alone
{ const wb = M.zone('wallbase'); ok(!hiddenAt(hideBoxFor(M, 'pitch1'), [wb.spawn.pos[0], wb.groundY + 1, wb.spawn.pos[1]], 'ground'), 'pitch scenes do not cut the ground at the wall foot'); }
// G-I4: no land scene cuts the Monolith (no zone builds its own part of it yet), so it stands whole behind every one
ok(D.zones.filter(z => z.id !== 'summit').every(z => !hideBoxFor(M, z.id).mono), 'land scenes leave the Monolith whole');

try { execFileSync(process.execPath, [new URL('./gi1Check.mjs', import.meta.url).pathname.replace(/^\/(\w:)/, '$1')], { stdio: 'pipe' }); ok(true, 'G-I1 checks still pass'); }
catch (e) { ok(false, 'G-I1 checks: ' + e.stdout); }
console.log(fail ? `${fail} FAILED` : 'ALL OK'); process.exit(fail ? 1 : 0);
