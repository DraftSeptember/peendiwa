// N8 checks (the new UI kit on every HUD and panel): node scripts/n8Checks.mjs [--shots before|after|none] [--only a,b] [--sizes 1180x820,...]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5197 (and stopped again).
// 1 a real build: JS at start <= 320 KB gzip · 2 every panel and HUD (scripts/n8Shots.js through g7Shot.mjs, FREEZE=1) at 1180x820, 1920x1080 and 390x844, EN and TH:
//   no two HUD boxes overlap, nothing off screen, every button on screen can be hit (elementFromPoint at its centre), 0 page errors; shots in docs/cards/shots-n8/<before|after>-<state>-<size>.png
// 3 the panels (scripts/n8Browser.js): Esc closes each one, one panel at a time (J while Gear is open, I while the journal is open, the shop, the map), the close button of the open one can be hit,
//   the focus goes back to its opener; every button has hover, press and focus styles; key caps by the pills and pebbles (keyboard) and none on touch.
// --shots before: only the shots and the probe (no pass/fail), for the "before" set taken on main's UI.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const mode = arg('--shots') || 'after', before = mode === 'before', SIZES = (arg('--sizes') || '1180x820,1920x1080,390x844').split(',');
const STATES = ['walk', 'climb', 'journal', 'map', 'gear', 'shop', 'toast', 'belay', 'camp', 'decorate', 'boat', 'pitch', 'trail', 'look'], only = arg('--only')?.split(',');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const shotsDir = path.join(root, 'docs', 'cards', 'shots-n8'); fs.mkdirSync(shotsDir, { recursive: true });

// 1 the bundle
if (!before) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n8-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const imports = f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:^|[;\s])import\s*(?:[\w${}\s,*]+from\s*)?["']\.\/([^"']+\.js)["']/g)].map(m => m[1]);
  for (const f of [...startJs]) for (const q of [f, ...imports(f)]) if (!startJs.has(q)) { startJs.add(q); for (const z of imports(q)) startJs.add(z); }
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0);
  ok(r.status === 0 && kb <= 320, `build: JS at start ${kb.toFixed(2)} KB gzip (max 320)${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 2 every state at every size
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5197; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const env = { ...process.env, G7URL: url, G7TIMEOUT: '400', FREEZE: '1' };
const g7 = (size, png, body) => new Promise(res => {   // one Edge per run (g7Shot.mjs takes its own profile slot, so runs can go side by side)
  const tmp = path.join(os.tmpdir(), `n8-body-${process.pid}-${Math.random().toString(36).slice(2)}.js`); fs.writeFileSync(tmp, body);
  const p = spawn(process.execPath, ['scripts/g7Shot.mjs', size, png, tmp], { cwd: root, env }); let so = '';
  p.stdout.on('data', d => (so += d)); p.stderr.on('data', d => (so += d)); p.on('close', () => { fs.rmSync(tmp, { force: true }); res(so); });
});
const shotsBody = fs.readFileSync(path.join(root, 'scripts', 'n8Shots.js'), 'utf8');
const jobs = []; for (const s of STATES) if (!only || only.includes(s)) { for (const size of SIZES) jobs.push({ s, size, L: 'en' }); if (!before) jobs.push({ s, size: '1180x820', L: 'th' }); }
const results = []; let next = 0;
const worker = async () => { while (next < jobs.length) {
  const j = jobs[next++], png = j.L === 'th' ? path.join(shotsDir, `th-${j.s}-${j.size}.png`) : path.join(shotsDir, `${before ? 'before' : 'after'}-${j.s}-${j.size}.png`);
  const body = `const SHOT = '${j.s}', LANG = '${j.L}';\n` + shotsBody; let so = await g7(j.size, mode === 'none' ? '-' : png, body);
  if (/^TIMEOUT/m.test(so)) so = await g7(j.size, mode === 'none' ? '-' : png, body);   // once more: a cold server (shaders compiling for three Edges at once) can miss the 400 s
  const lines = so.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  results.push({ ...j, R, errs: lines.find(l => l.startsWith('errors:')) || 'no report', raw: R ? '' : so.slice(0, 600) });
} };
await Promise.all([worker(), worker(), worker()]);
results.sort((a, b) => STATES.indexOf(a.s) - STATES.indexOf(b.s) || a.size.localeCompare(b.size) || a.L.localeCompare(b.L));
fs.writeFileSync(path.join(os.tmpdir(), `n8-${mode}.json`), JSON.stringify(results, null, 1));
for (const { s, size, L, R, errs, raw } of results) {
  const at = `[${s} ${size} ${L}]`;
  if (before) { console.log(`${at} ${R ? `overlaps ${R.overlaps.length}${R.overlaps.length ? ': ' + R.overlaps.join(' | ') : ''} · buttons not hit: ${R.buttons.filter(b => !b.hit).map(b => b.n).join(', ') || 'none'} · off screen: ${R.offscreen.join(', ') || 'none'}` : 'NO RESULT ' + raw} · ${errs.slice(0, 200)}`); continue; }
  ok(!!R, `${at} the state ran${R ? '' : ': ' + raw}`); ok(errs.trim() === 'errors: none', `${at} page ${errs.slice(0, 300)}`); if (!R) continue;
  ok(R.overlaps.length === 0, `${at} no HUD boxes overlap (${R.items.length} on screen${R.overlaps.length ? '; OVERLAP: ' + R.overlaps.join(' | ') : ''})`);
  ok(R.offscreen.length === 0, `${at} nothing off screen${R.offscreen.length ? ': ' + R.offscreen.join(', ') : ''}`);
  const miss = R.buttons.filter(b => !b.hit); ok((R.buttons.length > 0 || s === 'belay') && miss.length === 0, `${at} every button can be hit: ${R.buttons.length}${miss.length ? '; CANNOT: ' + miss.map(b => b.n).join(', ') : ''}`);
  if (['journal', 'map', 'gear', 'shop'].includes(s)) ok(R.panels === 1, `${at} one panel open (${R.panels})`);
}

// 3 the panels and the states of the buttons
if (!before) for (const size of SIZES) {
  const so = await g7(size, '-', fs.readFileSync(path.join(root, 'scripts', 'n8Browser.js'), 'utf8')), lines = so.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  const at = s => `[panels ${size}] ${s}`; ok(!!R, at('ran' + (R ? '' : ': ' + so.slice(0, 600)))); ok(lines.some(l => l.trim() === 'errors: none'), at('page ' + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300)));
  if (R) for (const [c, m] of R.res) ok(c, at(m));
}
if (server) server.kill();
console.log(before ? 'BEFORE SHOTS DONE' : fail ? `${fail} FAILED` : 'ALL OK');
process.exit(before ? 0 : fail ? 1 : 0);
