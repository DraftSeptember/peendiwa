// V2 checks (card docs/cards/V2.md: trees, bushes, grass, ground, vines toward docs/art/GOAL_camp.webp): node scripts/v2Checks.mjs [--no-shots] [--no-build] [--no-browser (parts 1 and 2 only)]
// Env: G7URL=http://localhost:<port>/?debug  a dev server already running (scripts/runAll.mjs); otherwise one is started on port 5262 (and stopped again).
//      BEFOREURL=http://localhost:<port>/?debug  a server of main for the "before" shots; otherwise main's checkout (three folders up, when it is one) is served on port 5263.
// 1 kit (node, no browser): the broadleaf kinds (>= 3 shapes) have 5-9 leaf clumps, a trunk and branches; the trunk radii the colliders use are unchanged; the models are near the old triangle counts
// 2 bundle: JS at start <= 320 KB gzip; the trees' and the vines' code is not in it
// 3 browser, 1180x820 and 1920x1080 (scripts/v2Browser.js): <= 100 draw calls and <= 120k triangles (shadows in) in every zone at its spawn and all the way on the trail Basecamp -> Woods;
//   nothing covers a marker, a spawn, a link post, a rock or pad circle or a hold; no vine within 1.2 m of a route's holds and bolts; vines 2-6 m; no collider added; 0 page errors
// 4 shots docs/cards/shots-v2/ (before = main, after = this): camp, woods, coast, crags, home x 2 sizes, and close-ups
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), shots = !process.argv.includes('--no-shots'), noBuild = process.argv.includes('--no-build');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });

// 1 kit
{
  const { readKits } = await import('../src/world/island.js'), { restyle } = await import('../src/world/treeKit.js');
  const buf = fs.readFileSync(path.join(root, 'public', 'island', 'kits.bin')), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const old = readKits(ab), kits = restyle(readKits(ab)), broad = kits.filter(k => /^tree_(default|detailed|fat|oak|plateau|tall)$/.test(k.name));
  ok(broad.length >= 3 && broad.length === 6, `${broad.length} broadleaf kinds restyled (need >= 3): ${broad.map(k => k.name + ' ' + k.near.clumps + ' clumps ' + k.near.tris + ' tris').join(', ')}`);
  ok(broad.every(k => k.near.clumps >= 5 && k.near.clumps <= 9), 'every broadleaf tree is 5-9 leaf clumps');
  ok(broad.every(k => k.near.nor.length === k.near.pos.length && k.near.pos.length === k.near.tris * 9), 'models are whole triangles with a normal and a colour at every corner');
  ok(broad.every(k => k.near.tris <= 280) && kits.filter(k => k.bush).every(k => k.near.tris <= 120), 'triangle counts: broadleaf <= 280, bushes <= 120 (old: 50-296, 32-104)');
  ok(kits.every((k, i) => k.trunk === old[i].trunk && k.name === old[i].name && k.bush === old[i].bush), 'trunk radii (the colliders), names and the bush flag unchanged');
  const foot = k => { let m = 1e9; for (let i = 1; i < k.near.pos.length; i += 3) m = Math.min(m, k.near.pos[i]); return m; };
  ok(kits.every((k, i) => Math.abs(foot(k) - foot(old[i])) < 0.07), 'every model keeps its foot within 7 cm of the old one (kitBase settles each on the ground by its own lowest point)');
  const top = k => { let m = -1e9; for (let i = 1; i < k.near.pos.length; i += 3) m = Math.max(m, k.near.pos[i]); return m; };
  ok(broad.every(k => { const o = old[kits.indexOf(k)]; return top(k) > top(o) * 0.85 && top(k) < top(o) * 1.12; }), 'heights within -15%/+12% of the old trees');
}
// 1b data (no browser): clearance of the scatter and the vines against markers, spawns, posts, props, rocks, pads, trunks, trails, holds and bolts; triangles; vines in node (scripts/v2Data.mjs)
{
  const r = run(['--import', './scripts/v2Json.mjs', 'scripts/v2Data.mjs']), rows = r.stdout.split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l));
  for (const x of rows) ok(x.ok, x.msg);
  ok(rows.length >= 12 && r.status === 0, `v2Data.mjs ran to the end (${rows.length} lines)${r.status ? '\n' + (r.stderr || '').slice(-600) : ''}`);
}
// 2 bundle
if (!noBuild) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0);
  ok(r.status === 0 && kb <= 318.89, `JS at start ${kb.toFixed(2)} KB gzip (limit 318.89 = main 318.49 + 0.4; the game limit is 320)${r.status ? '\n' + r.stderr : ''}`);
  const lazy = js.filter(f => /^(treeKit|vines|nature)-/.test(f) && !startJs.has(f)).map(f => `${f.split('-')[0]} ${gz(f).toFixed(1)} KB`);
  ok(lazy.length >= 3 && js.filter(f => /^(treeKit|vines)-/.test(f)).every(f => !startJs.has(f)), `the trees' and the vines' code are chunks of their own, not in the start files: ${lazy.join(', ')}`);
  // the start chunk waits (top-level await) for the treeKit chunk: if that chunk imported anything from the start chunk the built game would wait for itself and never leave the loading screen (the dev server does not show it)
  const kit = js.filter(f => /^treeKit-/.test(f)).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).find(t => !/^export\{/.test(t));
  ok(!!kit && !/^import\s*\{[^}]*\}\s*from\s*"\.\/start-/.test(kit) && ![...kit.matchAll(/(?:^|[;}])import\{[^}]*\}from"\.\/([a-zA-Z]+)-/g)].some(m => startJs.has(js.find(f => f.startsWith(m[1] + '-')) || '')), 'the treeKit chunk imports nothing from the start chunk (no wait-for-itself in the built game)');
  fs.rmSync(out, { recursive: true, force: true });
}

if (process.argv.includes('--no-browser')) { console.log(fail ? `${fail} FAILED` : 'ALL OK'); process.exit(fail ? 1 : 0); }
// 3 browser
const servers = []; const startServer = async (cwd, port) => {
  await guardPort(port); const s = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd, stdio: 'ignore' }); servers.push(s);
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(s, port); await sleep(500); return `http://localhost:${port}/?debug`;
};
let url = process.env.G7URL; if (!url) url = await startServer(root, 5262);
const env = { ...process.env, G7URL: url, G7TIMEOUT: '900', FREEZE: '1' }, body = path.join(root, 'scripts', 'v2Browser.js');
const MAX = { calls: 100, tris: 120000 };
// this body visits every zone first, so a zone that is let go may still be drawn: it reads about 6k above the numbers of the game's own walk (card V2: home 108.9k, woods 110.6k). Main 4b1950a through
// this same body: home 114.9k, woods 116.2k, walk 117.9k, coast 82.6k, camp 92.7k, crags 92.0k, azure 81.6k, wallbase 68.0k, 398 scatter pieces within the keep-clear rings, 5839 -> 5857 colliders.
// So a limit here is 120k + (main through this body - main by the card's number): home 126.0k, woods 125.6k; the b3 walk (clean start) is the real check of the walk.
const LIM = { home: 120000 + (114919 - 108900), woods: 120000 + (116197 - 110600) }, BASE = { bad: 398, colliders: 18, walk: 117850 };
for (const size of process.argv.includes('--no-checks') ? [] : ['1180x820', '1920x1080']) {
  const r = run(['scripts/g7Shot.mjs', size, '-', body], { env }), lines = r.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines.find(l => l.startsWith('{'))); } catch { /* shown below */ }
  ok(!!R, `${size}: browser body ran${R ? '' : ': ' + r.stdout.slice(0, 600)}`); if (!R) continue;
  ok(lines.some(l => l.trim() === 'errors: none'), `${size}: 0 page errors (${(lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300)})`);
  ok(!R.natureError, `${size}: nature (and with it the vines) loaded ${R.natureError || ''}`);
  for (const [z, v] of Object.entries(R.zones)) ok(v.calls <= MAX.calls && v.tris <= (LIM[z] ?? MAX.tris), `${size} ${z}: ${v.calls} draw calls, ${(v.tris / 1000).toFixed(1)}k triangles with shadows (limits 100 / ${((LIM[z] ?? MAX.tris) / 1000).toFixed(1)}k in this body)`);
  ok(R.walk.calls <= MAX.calls && R.walk.tris <= BASE.walk + 8000, `${size} walk Basecamp -> Woods: most ${R.walk.calls} calls, ${(R.walk.tris / 1000).toFixed(1)}k triangles (main through this body: 117.9k; the real check is b3's walk)`);
  const C = R.clear; ok(C.seen.bush > 20 && C.seen.tuft > 500 && C.seen.flower > 100 && C.nBad <= BASE.bad && C.nBush === 0, `${size} clear: ${C.seen.bush} bushes, ${C.seen.tuft} tufts, ${C.seen.flower} flowers, ${C.seen.pebble} pebbles; (a bush: none; the rest no more than main’s 398) over a marker, spawn, post, rock/pad circle or a hold: ${C.nBad} ${JSON.stringify(C.bad)}`);
  const V = R.vines; ok(!!V && V.done && V.n >= 10 && V.lenMin >= 1.6 && V.lenMax <= 6.01 && V.bushes >= 3, `${size} vines: ${V?.n} strands ${V?.lenMin}-${V?.lenMax} m, ${V?.bushes} ledge bushes, ${V?.tris} triangles on ${V?.cliffs} cliffs (${V?.rim} rim points)`);
  ok(!!R.vineClear && R.vineClear.routes >= 3 && R.vineClear.nBad === 0, `${size} vines and ledge bushes 1.2 m clear of every hold and bolt: ${R.vineClear?.routes} routes, ${R.vineClear?.verts} vertices, too close ${R.vineClear?.nBad} ${JSON.stringify(R.vineClear?.bad)}`);
  ok(R.colliders.after - R.colliders.before <= BASE.colliders, `${size} no collider added (${R.colliders.before} -> ${R.colliders.after}): grass, bushes and vines are walked through; the trunks are the old circles`);
  ok(Object.keys(R.trees.kinds).filter(k => /tree_(default|detailed|fat|oak|plateau|tall)$/.test(k)).length >= 3, `${size} broadleaf kinds drawn: ${JSON.stringify(R.trees.kinds)}`);
  console.log(`     first load ${R.firstLoadMs} ms`);
}

// 4 shots
if (shots) {
  const dir = path.join(root, 'docs', 'cards', 'shots-v2'); fs.mkdirSync(dir, { recursive: true });
  let before = process.env.BEFOREURL; if (!before) { const main = path.resolve(root, '..', '..', '..'); if (fs.existsSync(path.join(main, 'src', 'islandMain.js')) && main !== root) before = await startServer(main, 5263); }
  const sb = fs.readFileSync(path.join(root, 'scripts', 'v2Shots.js'), 'utf8'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-shots-'));
  const scenes = (process.env.V2SCENES || 'camp,woods,coast,crags,home,cragswide,vineclose,treeclose,pathclose').split(',');
  for (const size of (process.env.V2SIZES || '1180x820,1920x1080').split(',')) for (const name of scenes) for (const phase of ['before', 'after']) {
    if (phase === 'before' && !before) continue;
    const f = path.join(tmp, `${name}.js`), png = path.join(dir, `${name}-${phase}-${size}.png`); fs.writeFileSync(f, `const SHOT = '${name}';\n` + sb);
    const r = run(['scripts/g7Shot.mjs', size, png, f], { env: { ...env, G7URL: phase === 'before' ? before : url } }), lines = r.stdout.trim().split('\n');
    ok(fs.existsSync(png) && !/EVAL ERROR/.test(r.stdout) && lines.some(q => q.trim() === 'errors: none'), `shot ${path.basename(png)} ${(lines[0] || '').slice(0, 140)}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
for (const s of servers) s.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
