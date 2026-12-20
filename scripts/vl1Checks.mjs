// VL1 checks (card docs/cards/VL1.md: the green slab under the Crags' cliff, vines in the wind, the grass round the hero): node scripts/vl1Checks.mjs [--no-build] [--no-browser] [--shots]
// Env: G7URL=http://localhost:<port>/?debug  a dev server already running; otherwise one is started on port 5264 (and stopped again).
//      BEFOREURL=http://localhost:<port>/?debug  a server of main (for --shots); the grass bend itself is the n7 case 'grass' (scripts/n7Checks.mjs).
// 1 bundle   JS the page loads at the start <= 320 KB gzip (default level) and no more than 0.05 KB over main (319.85); cragRock and the vines are chunks of their own
// 2 browser  1180x820 and 1920x1080 (scripts/vl1Browser.js): <= 100 draw calls and <= 120k triangles (shadows in) in every zone; no big face of the Crags' rock looks down over the ground (0.1 - 2.8 m);
//            the vines: the tips sway > 0 and <= 0.1 m in 2 s of the game's wind, the tops move < 1 cm, and the pixels round the tips change between two moments of the wind; 0 page errors
// 3 shots    docs/cards/shots-vl1/ (scripts/vl1Shots.mjs): the Crags' cliff feet from 9 positions, before (main) and after
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), noBuild = process.argv.includes('--no-build');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
const MAIN_KB = 319.85;

// 1 bundle
if (!noBuild) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'vl1-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length / 1024, 0);
  ok(r.status === 0 && kb <= 320 && kb <= MAIN_KB + 0.05, `JS at start ${kb.toFixed(3)} KB gzip (default level; limit 320, and at most main ${MAIN_KB} + 0.05)${r.status ? '\n' + r.stderr : ''}`);
  ok(['cragRock', 'vines', 'nature'].every(k => js.some(f => f.startsWith(k + '-') && !startJs.has(f))), 'cragRock, vines and nature are chunks of their own, not in the start files');
  const crag = js.filter(f => /^cragRock-/.test(f)).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('');
  ok(!!crag && !/from"\.\/(start|nature|vines)-/.test(crag), 'the cragRock chunk imports nothing from the start chunk (a lazy chunk that imports it back hangs the built game)');
  fs.rmSync(out, { recursive: true, force: true });
}
if (process.argv.includes('--no-browser')) { console.log(fail ? `${fail} FAILED` : 'ALL OK'); process.exit(fail ? 1 : 0); }

// 2 browser
const servers = []; const startServer = async (cwd, port) => {
  await guardPort(port); const s = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd, stdio: 'ignore' }); servers.push(s);
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(s, port); await sleep(500); return `http://localhost:${port}/?debug`;
};
let url = process.env.G7URL; if (!url) url = await startServer(root, 5264);
const env = { ...process.env, G7URL: url, G7TIMEOUT: '900', FREEZE: '1' }, body = path.join(root, 'scripts', 'vl1Browser.js');
// the same loop as v2Browser.js, so home and woods read about 6k over the game's own walk (V2 card): limits as scripts/v2Checks.mjs has them
const LIM = { home: 120000 + (114919 - 108900), woods: 120000 + (116197 - 110600) };
for (const size of ['1180x820', '1920x1080']) {
  const r = run(['scripts/g7Shot.mjs', size, '-', body], { env }), lines = r.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines.find(l => l.startsWith('{'))); } catch { /* shown below */ }
  ok(!!R, `${size}: browser body ran${R ? '' : ': ' + r.stdout.slice(0, 600)}`); if (!R) continue;
  ok(lines.some(l => l.trim() === 'errors: none'), `${size}: 0 page errors (${(lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300)})`);
  ok(!R.natureError && R.vinesDone, `${size}: nature and the vines loaded and built ${R.natureError || ''}`);
  for (const [z, v] of Object.entries(R.zones)) ok(v.calls <= 100 && v.tris <= (LIM[z] ?? 120000), `${size} ${z}: ${v.calls} draw calls, ${(v.tris / 1000).toFixed(1)}k triangles with shadows (limits 100 / ${((LIM[z] ?? 120000) / 1000).toFixed(1)}k in this body)`);
  const F = R.floors, big = Math.max(0, ...F.worst.map(w => w[3]));
  ok(F.cliffs >= 1 && F.tris > 1000 && F.bigDown > 20 && big < 5, `${size} Crags rock: ${F.hung} downward faces (of ${F.bigDown} big ones) over the ground within 2.8 m, the largest ${big} m2 (before: floors of 8.5, 21.4 and 37.8 m2 under the west end; the limit is < 5 m2)`);
  const V = R.vine;
  ok(V.hasSw && V.tipN >= 50 && V.topN >= 50, `${size} vines: ${V.verts} vertices, ${V.tipN} tip vertices and ${V.topN} top ones sampled, each with its sway weight`);
  ok(V.windAdvanced && V.tipMove > 0.005 && V.tipMaxOffset > 0 && V.tipMaxOffset <= 0.1001, `${size} vine tips over ${V.windMoved} s of wind: move ${(V.tipMove * 100).toFixed(1)} cm, at most ${(V.tipMaxOffset * 100).toFixed(1)} cm from rest (need > 0 and <= 10 cm)`);
  ok(V.topMaxOffset < 0.01 && V.topMove < 0.01, `${size} vine tops (fixed to the rock): move ${(V.topMove * 100).toFixed(2)} cm, at most ${(V.topMaxOffset * 100).toFixed(2)} cm from rest (need < 1 cm)`);
  ok(V.tipsOnScreen >= 5 && V.tipPixels > 100 && V.topPixels <= V.tipPixels * 0.02, `${size} vine pixels between two moments of the wind: ${V.tipPixels} round ${V.tipsOnScreen} tips, ${V.topPixels} round ${V.topsOnScreen} tops`);
}

// 3 shots
if (process.argv.includes('--shots')) {
  const dir = path.join(root, 'docs', 'cards', 'shots-vl1'), before = process.env.BEFOREURL;
  for (const [phase, u] of [['after', url.replace(/\/\?debug$/, '')], ...(before ? [['before', before.replace(/\/\?debug$/, '')]] : [])]) {
    const r = run(['scripts/vl1Shots.mjs', u, dir, phase, '1920x1080', 'cragswide', 'foot:crags-sw:0:6:1.6', 'foot:crags-sw:50:6:1.6', 'foot:crags-sw:-50:6:1.6', 'foot:crags-w:0:6:1.6', 'foot:crags-w:50:6:1.6', 'foot:crags-w:-50:6:1.6', 'foot:crags-w:180:6:1.6', 'foot:crags-w:-110:6:1.6', 'foot:crags-nw:0:6:1.6', 'foot:crags-nw:180:6:1.6', 'foot:crags-n:0:6:1.6', 'vineseq']);
    const lines = r.stdout.trim().split('\n'); ok(lines.length >= 13 && lines.every(l => !/EVAL ERROR|ERROR/.test(l)), `${phase} shots: ${lines.length} scenes`);
  }
}
for (const s of servers) s.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
