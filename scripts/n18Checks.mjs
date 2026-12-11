// N18 (nature that reacts to you: bushes and grass bend round the hero, the water's rings and drops, animals that flee, falling leaves, the breeze's gust front, evening fireflies,
// low power): node scripts/n18Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running (start it fresh, with --strictPort); otherwise a fresh one is started on port 5238 (and stopped again).
//      N18_SIZES=1180x820,390x844 (default)
//      N18_BEFORE=1 measures the budget only and writes docs/cards/shots-n18/budget-before.json (run on main, before N18). The check compares every zone with it.
// 1 a real build: JS at start <= 320 KB gzip, the N18 code is its own lazy chunk (world/nature.js) · 2 in headless Edge (scripts/n18Browser.js through g7Shot.mjs, FREEZE=1) at each size:
//   bend, water, animals, details, low power, the budget at 53+ spots (<= 100 calls, <= 120k tris everywhere; Basecamp no more than +0.3k tris and +1 call over budget-before.json),
//   0 page errors · 3 shots in docs/cards/shots-n18/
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
const sizes = (process.env.N18_SIZES || '1180x820,390x844').split(','), before = !!process.env.N18_BEFORE, shotDir = path.join(root, 'docs', 'cards', 'shots-n18'), BUDGET = { calls: 100, tris: 120000 };
fs.mkdirSync(shotDir, { recursive: true });

// 1 the bundle
if (!before) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n18-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const imports = f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:^|[;\s])import\s*(?:[\w${}\s,*]+from\s*)?["']\.\/([^"']+\.js)["']/g)].map(m => m[1]);
  for (const f of [...startJs]) for (const q of [f, ...imports(f)]) if (!startJs.has(q)) { startJs.add(q); for (const z of imports(q)) startJs.add(z); }
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0);
  const nat = js.filter(f => /^nature-/.test(f)), natKb = nat.reduce((a, f) => a + gz(f), 0), inStart = js.filter(f => startJs.has(f)).some(f => /n18-bush|n18crab/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  ok(r.status === 0 && nat.length === 1 && !startJs.has(nat[0]) && !inStart && kb <= 320, `build: JS at start ${kb.toFixed(2)} KB gzip (max 320); N18 is a lazy chunk (${nat.join() || 'none'}, ${natKb.toFixed(2)} KB gzip), not in the start set${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5238; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'n18-')), browser = fs.readFileSync(path.join(root, 'scripts', 'n18Browser.js'), 'utf8');
function runCase(c, size, shot) {   // one case in one Edge run: { R (the case's JSON), clean (0 page errors), shot }
  const f = path.join(tmp, 'case.js'); fs.writeFileSync(f, `const CASE = ${JSON.stringify(c)};\n${browser}`);
  const out = shot ? path.join(shotDir, `${shot}-${size}.png`) : '-';
  const b = run(['scripts/g7Shot.mjs', size, out, f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '600', FREEZE: '1' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported by the caller */ }
  return { R, clean: lines.some(l => l.trim() === 'errors: none'), out: R ? '' : b.stdout.slice(0, 600) + b.stderr.slice(0, 300), shot: shot && fs.existsSync(out) };
}
const perZone = R => { const z = {}; for (const r of R) { const q = (z[r.zone] ||= { calls: 0, tris: 0, spots: 0, spawn: null }); q.calls = Math.max(q.calls, r.calls); q.tris = Math.max(q.tris, r.tris); q.spots++; if (r.spot === 'spawn') q.spawn = [r.calls, r.tris]; } return z; };
const beforeFile = path.join(shotDir, 'budget-before.json'), prev = !before && fs.existsSync(beforeFile) ? JSON.parse(fs.readFileSync(beforeFile, 'utf8')) : null, keep = {};

for (const size of sizes) {
  console.log(`\n== ${size}`);
  const T = (name, c, f) => { const r = runCase(c, size); ok(!!r.R, `${size} ${name}: browser run${r.R ? '' : ': ' + r.out}`); ok(r.clean, `${size} ${name}: 0 page errors`); if (r.R) f(r.R); return r.R; };

  T('budget', { name: 'budget', nature: !before }, R => {
    const Z = perZone(R); keep[size] = Z;
    const over = R.filter(r => r.calls > BUDGET.calls || r.tris > BUDGET.tris);
    ok(over.length === 0, `${R.length} spots in ${Object.keys(Z).length} zones: <= ${Math.max(...R.map(r => r.calls))} calls, <= ${Math.max(...R.map(r => r.tris))} tris (limits ${BUDGET.calls} / ${BUDGET.tris})${over.length ? ' OVER: ' + JSON.stringify(over.slice(0, 4)) : ''}`);
    for (const [id, q] of Object.entries(Z)) {
      const p = prev?.[size]?.[id];
      console.log(`     ${id.padEnd(9)} max ${q.calls} calls / ${q.tris} tris over ${q.spots} spots (spawn ${q.spawn?.join(' / ')})${p ? `   before ${p.calls} / ${p.tris}: ${q.calls - p.calls >= 0 ? '+' : ''}${q.calls - p.calls} calls, ${q.tris - p.tris >= 0 ? '+' : ''}${q.tris - p.tris} tris` : ''}`);
    }
    if (!before) {
      const p = prev?.[size]?.camp, q = Z.camp;
      ok(!!p && q.calls - p.calls <= 1 && q.tris - p.tris <= 300, `Basecamp (camp) worst spot ${q.calls} calls / ${q.tris} tris; before N18 ${p ? `${p.calls} / ${p.tris}: +${q.calls - p.calls} calls, ${q.tris - p.tris >= 0 ? '+' : ''}${q.tris - p.tris} tris (max +1 / +300)` : 'missing (run N18_BEFORE=1 on main)'}`);
    }
  });
  if (before) continue;
  // (camp first, as in the full pass: going from the boot straight to My Camp's spawn is 92 calls / 125k on main itself, without N18; see the Log)
  T('budget, evening', { name: 'budget', nature: true, eve: true, only: ['camp', 'home', 'woods'] }, R => {
    const Z = perZone(R), over = R.filter(r => r.calls > BUDGET.calls || r.tris > BUDGET.tris);
    ok(over.length === 0, `evening (fireflies on), Basecamp then My Camp and the woods, ${R.length} spots: ${Object.entries(Z).map(([id, q]) => `${id} <= ${q.calls} calls / ${q.tris} tris`).join(', ')}${over.length ? ' OVER: ' + JSON.stringify(over.slice(0, 4)) : ''}`);
  });

  T('bend', { name: 'bend' }, R => {
    ok(R.bushMeshes > 0 && R.patched === R.bushMeshes && R.trees, `the woods' ${R.bushMeshes} bush meshes have the push (${R.patched} patched, the trees keep their own material: ${R.trees})`);
    ok(R.bushDiff >= 40, `a bush bends away from the hero: the same frame with the hero beside it / far away differs in ${R.bushDiff} of ${R.boxPx} pixels round it`);
    ok(R.wakeDiff >= 40 && R.trail.lag > 0.3 && R.trail.lag < 3 && R.trail.r > 1, `the wake: grass and bushes stay parted behind the hero (the trail point alone moves ${R.wakeDiff} pixels; it follows ${R.trail.lag} m behind, radius ${R.trail.r} m)`);
  });
  T('water', { name: 'water' }, R => {
    ok(!!R.spot, `a shallow spot at the coast: ${JSON.stringify(R.spot)} (x, z, depth m)`);
    if (!R.spot) return;
    ok(!R.dry.wet && R.dry.steps === 0, `on dry land: no water fx (wet ${R.dry.wet}, steps ${R.dry.steps})`);
    ok(R.wade.wet && R.wade.entries >= 1 && R.wade.steps >= 2 && R.wade.rings >= 2 && R.wade.drops >= 4, `wading in: ${R.wade.entries} entry splash, ${R.wade.steps} splashing steps at ${R.wade.depth} m deep; ${R.wade.rings} rings and ${R.wade.drops} drops in the air`);
    ok(R.still.drops === 0, `standing still in the water: only a slow ring (${R.still.rings} rings, ${R.still.drops} drops)`);
    ok(R.dws.extra === 1 && R.dws.drops >= 12 && R.dws.rings >= 2, `DWS: a splash in the sea brings N18's own burst too (${R.dws.drops} drops, ${R.dws.rings} rings)`);
    ok(R.swim.mode === 'swim' && R.swim.wake >= 3, `swimming leaves a wake: ${R.swim.wake} rings in 3 s`);
    ok(R.calls <= BUDGET.calls && R.tris <= BUDGET.tris, `in the water with the rings and drops up: ${R.calls} calls, ${R.tris} tris`);
  });
  T('animals', { name: 'animals' }, R => {
    ok(R.walk13.state === 'perch' && R.run13.state === 'fly', `birds: walking 13 m away they stay (${R.walk13.state}, scare ${R.walk13.scare} m); running there they lift off (${R.run13.state}, scare ${R.run13.scare} m)`);
    ok(R.butterfly.found && R.butterfly.d1 > R.butterfly.d0 + 1 && R.butterfly.y1 > R.butterfly.y0 && R.butterfly.fled >= 1, `a butterfly drifts away from the hero: ${R.butterfly.d0} -> ${R.butterfly.d1} m, ${R.butterfly.y0} -> ${R.butterfly.y1} m up`);
    const c = R.crabs; ok(c.n >= 2 && c.onSand, `${c.n} crabs on the coast's sand`);
    ok(c.idle === 'idle' && c.fled >= 1 && c.moved > 1.5 && c.away > 1 && c.drawn, `a crab scuttles off: ${c.idle} -> run (${c.fled}x, now ${c.st}), ${c.moved} m in 1.5 s, ${c.away} m farther from the hero`);
    ok(c.back === 'idle' && c.home < 0.6, `with the hero gone it comes back to its spot (${c.back}, ${c.home} m off)`);
  });
  T('details', { name: 'details' }, R => {
    ok(R.falls.sources > 20 && R.falls.on >= 8 && R.falls.fell >= 6 && R.falls.high >= 3, `leaves fall from the trees: ${R.falls.on} falling from ${R.falls.sources} crowns, ${R.falls.fell} of 10 lower after 1 s, ${R.falls.high} still above 1.5 m`);
    ok(R.gust.peak > 0.6 && R.gust.end === 0 && R.gust.moved > 30 && R.gust.diffPx > 400, `the breeze: a gust front runs ${R.gust.moved.toFixed(0)} m downwind (strength peaks ${R.gust.peak}, then 0); the grass under it moves (${R.gust.diffPx} pixels)`);
    ok(R.guideGust.fronts === 0 && R.guideGust.setGuide === 'undefined', `O3: no guiding gust: holding G sends no front (${R.guideGust.fronts}), no setGuide (${R.guideGust.setGuide})`);
    const f = R.ff; ok(f.homeEve.glows > 0 && f.homeEve.night > 0.9 && f.woodsEve.glows > 0 && f.woodsEve.night > 0.9, `evening: fireflies at My Camp (${f.homeEve.glows}) and in the woods (${f.woodsEve.glows})`);
    ok(f.homeMorn.glows === 0 && f.woodsMorn.glows === 0 && f.campMorn.glows > 0, `morning: none at My Camp or in the woods; Basecamp keeps N7's (${f.campMorn.glows})`);
  });
  T('low', { name: 'low' }, R => {
    ok(!R.high.low && R.high.falls > 0 && R.high.bushes > 0, `full: ${R.high.falls} falling leaves, ${R.high.bushes} bush meshes bend, ${R.high.maxDrops} drops / ${R.high.maxRings} rings in the pool`);
    ok(R.low.low && R.low.falls === 0 && R.low.bushes === 0 && R.low.front === 0 && R.low.trail === 0 && R.low.burst.drops <= R.low.cap.drops && R.low.burst.rings <= R.low.cap.rings && R.low.cap.drops < R.high.maxDrops,
      `low power: no falling leaves, bushes back on the plain material, no gust front, no wake; a burst is ${R.low.burst.drops} drops / ${R.low.burst.rings} rings (cap ${R.low.cap.drops} / ${R.low.cap.rings})`);
    ok(!R.back.low && R.back.falls > 0 && R.back.bushes > 0, `back to full: ${R.back.falls} falling leaves, ${R.back.bushes} bush meshes`);
  });
  // shots
  const SH = [['woods', { zone: 'woods', sim: 4 }], ['coast', { zone: 'coast', sim: 3 }], ['home', { zone: 'home', sim: 3 }], ['camp', { zone: 'camp', sim: 3 }]], got = [];
  for (const [n, c] of SH) { const r = runCase({ name: 'look', ...c }, size, `n18-${n}`); got.push(r.shot && r.clean ? n : n + '(!)'); }
  for (const k of ['wade', 'crab', 'gust', 'evening', 'falls']) { const r = runCase({ name: 'scene', k }, size, `n18-${k}`); got.push(r.shot && r.clean && r.R ? k : k + '(!)'); }
  ok(got.every(n => !n.endsWith('(!)')), `shots in docs/cards/shots-n18/ at ${size}: ${got.join(' ')}`);
}
if (before) { fs.writeFileSync(beforeFile, JSON.stringify(keep, null, 1)); console.log('wrote ' + beforeFile); }
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
