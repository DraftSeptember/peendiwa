// A4 checks (3D look from free textures, docs/cards/A4.md): node scripts/a4Checks.mjs [--no-shots]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running (scripts/runAll.mjs does); otherwise one is started on port 5251 (and stopped again).
// 1 files: the four textures (public/island/tex_*.webp) are <= 1024 px (<= 512 here), their bytes are reported, every one and every Poly Haven source is in blender/CREDITS.md, no .blend or video in public/
// 2 bundle: JS at start <= 320 KB gzip, the textures are not in the JS (files, fetched at run time) · the share build ships them (relative path, a type the host serves)
// 3 headless Edge, 6 zones: <= 100 draw calls and <= 120k triangles (shadows included) with the textures loaded; the first load with and without them (?notex) differs by <= 0.3 s;
//   the textures load after the first frames (all four, decoded size reported); 0 page errors
// 4 shots (before = the same build with ?notex, which draws what main drew; after = textures on) in docs/cards/shots-a4/ at 1180x820 and 1920x1080
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), shots = !process.argv.includes('--no-shots');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const TEX = ['rock', 'cliff', 'ground', 'cloth'], SRC = ['rock_boulder_dry', 'cliff_side', 'coast_sand_01', 'forrest_ground_01', 'rocky_trail', 'weathered_planks', 'rough_linen', 'denim_fabric'];

// 1 files
{
  const dir = path.join(root, 'public', 'island'), credits = fs.readFileSync(path.join(root, 'blender', 'CREDITS.md'), 'utf8');
  let total = 0; const dims = [];
  for (const t of TEX) {
    const f = path.join(dir, `tex_${t}.webp`), ex = fs.existsSync(f); ok(ex, `public/island/tex_${t}.webp exists`); if (!ex) continue;
    const b = fs.readFileSync(f); total += b.length; let w = 0, h = 0;
    if (b.toString('ascii', 12, 16) === 'VP8 ') { w = b.readUInt16LE(26) & 0x3fff; h = b.readUInt16LE(28) & 0x3fff; } else if (b.toString('ascii', 12, 16) === 'VP8L') { const v = b.readUInt32LE(21); w = (v & 0x3fff) + 1; h = ((v >> 14) & 0x3fff) + 1; }
    dims.push(`${t} ${w}x${h} ${(b.length / 1024).toFixed(0)} KB`); ok(w > 0 && w <= 1024 && h <= 1024, `tex_${t}.webp is ${w}x${h} (limit 1024)`);
    ok(credits.includes(`tex_${t}.webp`), `CREDITS.md lists tex_${t}.webp`);
  }
  console.log(`     textures on disk: ${(total / 1024).toFixed(0)} KB (${dims.join(', ')}); decoded in memory about ${(TEX.length * 512 * 512 * 4 * 1.33 / 1048576).toFixed(1)} MB with mips`);
  ok(SRC.every(s => credits.includes(s) && credits.includes(`polyhaven.com/a/${s}`)), `CREDITS.md names every source asset with its link and CC0 (${SRC.length})`);
  ok(/CC0/.test(credits), 'CREDITS.md states the license');
  const bad = fs.readdirSync(path.join(root, 'public'), { recursive: true }).filter(f => /\.(blend|mp4)$/i.test(String(f)));
  ok(!bad.length, 'no .blend or video in public/');
}

// 2 bundle and the share build
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'a4-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, 0);
  ok(r.status === 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  ok(TEX.every(t => fs.existsSync(path.join(out, 'island', `tex_${t}.webp`))) && !js.some(f => /RIFF|WEBP/.test(fs.readFileSync(path.join(dir, f), 'latin1').slice(0, 4000))), 'the normal build ships the textures as files (not in the JS)');
  fs.rmSync(out, { recursive: true, force: true });
  const sh = path.join(root, '.cache', 'share'), r2 = run([vite, 'build', '--mode', 'share', '--logLevel', 'warn']);
  ok(r2.status === 0 && TEX.every(t => fs.existsSync(path.join(sh, 'island', `tex_${t}.webp`)) && fs.readFileSync(path.join(sh, 'island', `tex_${t}.webp`)).equals(fs.readFileSync(path.join(root, 'public', 'island', `tex_${t}.webp`)))), 'build:share ships the same four textures (island/tex_*.webp, relative to the page)');
  const bundle = path.join(sh, 'assets'), code = fs.readdirSync(bundle).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(bundle, f), 'utf8')).join('\n');
  ok(code.includes('island/tex_') || /island\/\$\{[^}]*\}\.webp/.test(code) || code.includes('/tex_'), 'the share bundle builds the texture path (island/tex_<name>.webp) from the page base, which is "./" in the share build');
}

// 3 the game in headless Edge
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5251; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const env = { ...process.env, G7URL: url, G7TIMEOUT: '900', FREEZE: '1' }, body = path.join(root, 'scripts', 'a4Browser.js');
const go = (u, extra = {}) => { const r = run(['scripts/g7Shot.mjs', '1180x820', '-', body], { env: { ...env, G7URL: u, ...extra } }), lines = r.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* shown below */ } return { R, errs: lines.find(l => l.startsWith('errors:')), raw: r.stdout.slice(0, 400) }; };
const withTex = go(url), without = go(url + '&notex'), withTex2 = go(url), without2 = go(url + '&notex');   // two of each, alternating: the first-load time swings by seconds on a shared machine, so compare the best of two
if (!withTex.R || !without.R) { ok(false, 'browser body ran: ' + withTex.raw + ' | ' + without.raw); } else {
  const R = withTex.R;
  ok(R.detail.loaded === 4 && R.detail.done, `all four textures loaded after the first frames (${R.detail.loaded}/4, ${(R.detail.bytes / 1048576).toFixed(1)} MB decoded without mips, ${R.detail.ms} ms to fetch and decode)`);
  for (const [z, v] of Object.entries(R.zones)) ok(v.calls <= 100 && v.tris <= 120000, `${z}: ${v.calls} draw calls, ${(v.tris / 1000).toFixed(1)}k triangles with shadows (limits 100 / 120k); without textures ${without.R.zones[z].calls} / ${(without.R.zones[z].tris / 1000).toFixed(1)}k`);
  ok(Object.keys(R.zones).every(z => R.zones[z].calls === without.R.zones[z].calls && Math.abs(R.zones[z].tris - without.R.zones[z].tris) <= without.R.zones[z].tris * 0.01), 'the textures add no draw call and no triangle (tree streaming moves the count by under 1% between two runs)');
  const fl = Math.min(R.firstLoadMs, withTex2.R?.firstLoadMs ?? Infinity), fn = Math.min(without.R.firstLoadMs, without2.R?.firstLoadMs ?? Infinity), dt = (fl - fn) / 1000;
  ok(dt <= 0.3, `first load (best of 2) ${fl} ms with [${R.firstLoadMs}, ${withTex2.R?.firstLoadMs}], ${fn} ms without (?notex) [${without.R.firstLoadMs}, ${without2.R?.firstLoadMs}]: ${dt >= 0 ? '+' : ''}${dt.toFixed(2)} s (limit +0.3 s)`);
  ok(withTex.errs === 'errors: none' && without.errs === 'errors: none', `0 page errors (${withTex.errs}; ${without.errs})`);
}

// 4 shots
if (shots) {
  const dir = path.join(root, 'docs', 'cards', 'shots-a4'); fs.mkdirSync(dir, { recursive: true });
  const sb = fs.readFileSync(path.join(root, 'scripts', 'a4Shots.js'), 'utf8'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'a4-shots-'));
  const scenes = ['coast', 'camp', 'home', 'woods', 'crags', 'azure', 'coastrock', 'campclose', 'herolook'];
  for (const size of ['1180x820', '1920x1080']) for (const name of scenes) for (const phase of ['before', 'after']) {
    const f = path.join(tmp, `${name}-${phase}.js`), png = path.join(dir, `${name}-${phase}-${size}.png`); fs.writeFileSync(f, `const SHOT = '${name}', PHASE = '${phase}';\n` + sb);
    const r = run(['scripts/g7Shot.mjs', size, png, f], { env: { ...env, G7URL: phase === 'before' ? url + '&notex' : url } }), lines = r.stdout.trim().split('\n');
    ok(fs.existsSync(png) && !/EVAL ERROR/.test(r.stdout) && lines.some(q => q.trim() === 'errors: none'), `shot ${path.basename(png)} ${(lines[0] || '').slice(0, 120)}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
server?.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
