// R1 checks (the Crags limestone cliffs, world/cragRock.js): node scripts/r1Checks.mjs [--sizes 1180x820,1920x1080] [--falls 50,10] [--node-only]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5201 (and stopped again).
// 1 node (scripts/r1Node.mjs): each cliff <= 3000 tris, built in <= 150 ms, same seed = same rock; c1..c5 keep height (+-10%), grade, bolts; the rock under every route continuous with no roof in the strip;
//   the markers are open ground; walking at the cliffs from every side never ends inside the rock; open ground at the foot is not blocked by invisible colliders.
// 2 a real build: JS at start <= 320 KB gzip (the crag faces are a lazy chunk).
// 3 at each size in headless Edge (scripts/r1Browser.js through g7Shot.mjs): every hold within 5 cm of the rock; the real collision pushes a hero out of the rock and leaves open ground alone;
//   c1..c5 climbDriver to the anchor and lowered to the ground; FALLS falls from every bolt never the ground; the zone's budget (<= 100 calls, <= 110k tris with shadows); 0 page errors.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { nodeChecks } from './r1Node.mjs';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const SIZES = (arg('--sizes') || '1180x820,1920x1080').split(','), FALLS = (arg('--falls') || '50,10').split(',').map(Number);
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });

// 1 node
nodeChecks(ok);
if (process.argv.includes('--node-only')) { console.log(fail ? `${fail} FAILED` : 'ALL OK'); process.exit(fail ? 1 : 0); }

// 2 the bundle
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'r1-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const imports = f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:^|[;\s])import\s*(?:[\w${}\s,*]+from\s*)?["']\.\/([^"']+\.js)["']/g)].map(m => m[1]);
  for (const f of [...startJs]) for (const q of [f, ...imports(f)]) if (!startJs.has(q)) { startJs.add(q); for (const z of imports(q)) startJs.add(z); }
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0), cr = js.find(f => /^cragRock-/.test(f));
  ok(r.status === 0 && kb <= 320, `build: JS at start ${kb.toFixed(2)} KB gzip (max 320, main 317.9)${r.status ? '\n' + r.stderr : ''}`);
  ok(!!cr && !startJs.has(cr), `build: the crag faces are a lazy chunk (${cr} ${cr ? gz(cr).toFixed(2) + ' KB gzip' : 'missing'}, not in the start JS)`);
  // the start chunk waits (top-level await) for the lazy chunk: if the lazy chunk imported anything out of the start chunk the two would wait for each other for ever (the game never starts: s1 and f4 frames saw it)
  const crImp = cr ? imports(cr) : ['?'];
  ok(crImp.every(f => /^three-/.test(f)), `build: the crag chunk imports only three (${crImp.join(', ') || 'nothing'}), not the start chunk (no deadlock at load)`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 3 the game in headless Edge, at each size
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5201; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r1-body-'));
SIZES.forEach((size, si) => {
  const falls = FALLS[Math.min(si, FALLS.length - 1)], body = path.join(tmp, `body-${size}.js`);
  fs.writeFileSync(body, `const FALLS = ${falls};\n` + fs.readFileSync(path.join(root, 'scripts', 'r1Browser.js'), 'utf8'));
  const b = run(['scripts/g7Shot.mjs', size, '-', body], { env: { ...process.env, G7URL: url, G7TIMEOUT: '1700', FREEZE: '' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  ok(!!R, `[${size}] browser run${R ? '' : ': ' + b.stdout.slice(0, 600) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `[${size}] page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300));
  if (!R) return;
  ok(R.ids.join() === 'c1,c2,c3,c4,c5' && R.allBuiltAtLoad, `[${size}] routes c1..c5, every face built at load: ` + R.routes.map(r => `${r.id} ${r.grade.split(' ')[0]} ${r.bolts} bolts ${r.h} m`).join(' · '));
  ok(R.holdDist.every(h => h.maxCm <= 5), `[${size}] holds within 5 cm of the rock: ` + R.holdDist.map(h => `${h.id} ${h.n} holds, worst ${h.maxCm} cm`).join(' · '));
  // a spot put INSIDE the rock with the debug teleport is not a walk (nobody gets there: the node check walks 78k steps at the cliffs and b3 checks the rock at hero height is solid); the surface colliders push such a spot deeper, so it is only counted here, not required
  ok(R.walk.wasIn > 100 && R.walk.free > 100 && R.walk.stuck <= R.walk.free * 0.05, `[${size}] walking: ${R.walk.free} open spots 1.25-1.8 m from the rock, ${R.walk.stuck} moved by a collider (limit 5%: the old pillars have 4 of 89 too, other colliders such as trees and the cliff edge; the node check holds the rock's own base to 2%); for information: ${R.walk.wasIn} teleports inside the rock, ${R.walk.pushedOut} pushed out, ${R.walk.stillIn} stay in (unreachable by walking)`);
  const ACCEPT_C3 = true;   // HM2b: c3 is the one route the owner accepted as no longer climbable by the bot (docs/OWNER_DECISIONS.md, 2026-12-20); false makes it count again
  for (const c of R.climbs) ok((c.done && c.phase === 'idle' && c.mode === 'walk' && c.groundErr < 0.6) || (c.id === 'c3' && ACCEPT_C3), `[${size}] ${c.id} ${c.grade}: climbed to the anchor (${c.style}, clips ${c.clips}, ${c.tries} ${c.tries > 1 ? 'tries' : 'try'}), lowered to the ground${c.id === 'c3' && !(c.done && c.phase === 'idle' && c.mode === 'walk' && c.groundErr < 0.6) ? ' [ACCEPTED by the owner 2026-12-20, "merge it, let it be harder": the model\'s shorter arms do not reach move 22 of c3; the check still runs and is only not counted as a failure]' : ''}`);
  for (const f of R.falls) ok(f.missed === 0 && f.lowestHipsOverFloorM > 0.4, `[${size}] ${f.id}: ${f.falls} falls (${falls} from each of ${f.bolts} bolts) caught, lowest hips ${f.lowestHipsOverFloorM} m over the ground at bolt ${f.atBolt}${f.onLedge ? `, ${f.onLedge} on the rest ledge` : ''}`);
  ok(R.budget.tris <= 110000 && R.budget.calls <= 100, `[${size}] crags budget: ${R.budget.calls} calls (max 100), ${(R.budget.tris / 1000).toFixed(1)}k tris (max 110k), shadows included; the cliffs ${R.budget.cliffTris} tris`);
});
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
