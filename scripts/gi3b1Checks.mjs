// G-I3b1 checks (Canopy Crags cliffs + the guided rappel): node scripts/gi3b1Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5197 (and stopped again).
// 1 the json checks (gi1Check) and the old-world checks (gi2Check) still print ALL OK · 2 JS <= 320 KB gzip in a real build · 3 in headless Edge (scripts/gi3b1Browser.js through g7Shot.mjs):
//   every route climbed to its anchor and lowered to the ground, a fall from every bolt never the ground, the link locked then open, the rappel to the azure ledge in <= drop / 1.5 m/s + 4 s (O7: was 20 s for the old 24 m wall; 31.7 s for the 41.56 m cliff) facing the wall,
//   budget in the crags, no show/hide by distance, EN and TH text, 0 page errors.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });

// 1 the node checks
for (const f of ['gi1Check.mjs', 'gi2Check.mjs']) { const r = run([`scripts/${f}`]); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim()}`); }

// 2 the bundle
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'gi3b1-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  // N1: the journal and the map are a lazy chunk: the limit is for the JS loaded at start (index.html's script and its static imports); the lazy chunks are printed beside it
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gzk = fs_ => fs_.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length, 0) / 1024;
  const kb = gzk(js.filter(f => startJs.has(f))), lazyKb = gzk(js.filter(f => !startJs.has(f))), lazyN = js.filter(f => !startJs.has(f)).length;
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip in ${js.length - lazyN} file(s), lazy ${lazyKb.toFixed(2)} KB in ${lazyN} (limit 320, was 281.85)${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 3 the game in headless Edge
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5197; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const b = run(['scripts/g7Shot.mjs', '1180x820', '-', 'scripts/gi3b1Browser.js'], { env: { ...process.env, G7URL: url, G7TIMEOUT: '500' } });
server?.kill();
const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
ok(!!R, `browser run${R ? '' : ': ' + b.stdout.slice(0, 600) + b.stderr.slice(0, 300)}`);
ok(lines.some(l => l.trim() === 'errors: none'), 'page errors: ' + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300));
if (R) {
  ok(R.ids.join() === 'c1,c2,c3,c4,c5', 'routes c1..c5: ' + R.routes.map(r => `${r.id} ${r.grade.split(' ')[0]} ${r.bolts} bolts`).join(' · '));
  ok(R.allBuiltAtLoad, 'every face built once at load (5 routes + lead1 in the crags before the first step)');
  ok(R.noDistanceCulling, `no show/hide by distance: visible/hidden meshes at 5 spots across the zone ${JSON.stringify(R.visibleMeshes[0])} (all equal)`);
  ok(R.textOk && R.hudOk, `EN/TH text; belay line "${R.hud_en}" / "${R.hud_th}" (Nok is there)`);
  ok(R.lockedAtStart && R.lockedHolds && R.noteGoneAway, `link locked at the start: on the rim ledge y ${R.onLedge.y}, note "${R.onLedge.note_en[0]}" / "${R.onLedge.note_th[0]}", no trip, note gone away from the ledge`);
  const ACCEPT_C3 = true;   // HM2b: c3 is the one route the owner accepted as no longer climbable by the bot (docs/OWNER_DECISIONS.md, 2026-12-20); false makes it count again
  for (const c of R.climbs) ok((c.done && c.phase === 'idle' && c.mode === 'walk' && c.groundErr < 0.6) || (c.id === 'c3' && ACCEPT_C3), `${c.id} ${c.grade}: climbed to the anchor (${c.style}, clips ${c.clips}, ${c.tries} ${c.tries > 1 ? 'tries' : 'try'}), lowered to the ground${c.id === 'c3' && !(c.done && c.phase === 'idle' && c.mode === 'walk' && c.groundErr < 0.6) ? ' [ACCEPTED by the owner 2026-12-20, "merge it, let it be harder": the model\'s shorter arms do not reach move 22 of c3; the check still runs and is only not counted as a failure]' : ''}`);
  ok(R.unlockedAfter, 'link open after a sent lead route (lead:crags>=1)');
  for (const f of R.falls) ok(f.missed === 0 && f.lowestHipsOverFloorM > 0.4, `${f.id}: ${f.falls} falls (every bolt, about to clip the next one) caught, lowest hips ${f.lowestHipsOverFloorM} m over the ground at bolt ${f.atBolt}${f.onLedge ? `, ${f.onLedge} on the rest ledge` : ''}`);
  const d = R.rappel.default, s = R.rappel.fast, w = R.rappel.stopped;
  ok(R.rappelOk, `rappel to the azure ledge: ${d.sec} s by itself (v ${d.maxV} m/s), ${s.sec} s with S (v ${s.maxV}), W holds (${w.heldW} of ${w.top} m after 3 s), lands at y ${d.y}, facing the wall ${d.facingWall}, hips out ${d.minOut}..${d.maxOut} m`);
  ok(R.budgetOk, `crags budget: ${R.budget.calls} calls (max 100), ${(R.budget.tris / 1000).toFixed(1)}k tris (max 120k), shadows included`);
}
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
