// V1 checks (graphics overhaul toward GOAL_camp, docs/cards/V1.md): node scripts/v1Checks.mjs [--no-shots] [--only=probe|budget|shots]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5253 (and stopped again).
// 1 bundle: JS at start <= 320 KB gzip
// 2 probe (scripts/v1Probe.js, 1180x820 and 1920x1080, before = ?v1=0): a pale ball over pale ground, read from the drawn picture: the shade side (ball) and the cast shadow (ground) are BRIGHTER than before and
//   not black, COOLER than the lit side (bluer), and the lit side is not darker than before
// 3 budget (scripts/v1Budget.js): every zone <= 100 draw calls and <= 120k triangles with shadows; first load (best of 2) <= +0.2 s over ?v1=0; 0 page errors
// 4 six spots (scripts/v1Shots.js): camp, coast, Crags wide, in the wall (c3), woods, azure, before (?v1=0) and after, at both sizes: budgets again, the sky is closer to the goal picture's than before (VG1; was: bluer and deeper), 0 page errors, the shots in docs/cards/shots-v1/
//   plus two ?ink=1 pictures (camp, Crags wide at 1920x1080): the line is drawn (the picture differs from the one without) and there are no page errors
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7), want = k => !only || only === k, shots = !process.argv.includes('--no-shots') && want('shots');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const SIZES = ['1180x820', '1920x1080'], SPOTS = ['camp', 'coast', 'cragswide', 'climb', 'woods', 'azure'];

// 1 bundle
if (!only) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'v1-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length / 1024, 0);
  ok(r.status === 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5253; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const env = { ...process.env, G7URL: url, G7TIMEOUT: '900', FREEZE: '1' };
const go = (size, u, body, png = '-') => { const r = run(['scripts/g7Shot.mjs', size, png, body], { env: { ...env, G7URL: u } }), lines = r.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* shown below */ } return { R, errs: lines.find(l => l.startsWith('errors:')), raw: r.stdout.slice(0, 300) }; };
const U0 = url + '&v1=0';

// 2 probe
if (want('probe')) for (const size of SIZES) {
  const a = go(size, url, 'scripts/v1Probe.js'), b = go(size, U0, 'scripts/v1Probe.js');
  if (!a.R || !b.R) { ok(false, `probe ${size} ran: ${a.raw} | ${b.raw}`); continue; }
  const A = a.R, B = b.R, f = o => `lum ${o.lum} blue ${o.blue} rgb ${o.rgb}`;
  console.log(`     ${size} after:  lit ${f(A.lit)} | shade ${f(A.shade)} | ground lit ${f(A.groundLit)} | ground shadow ${f(A.groundShade)}`);
  console.log(`     ${size} before: lit ${f(B.lit)} | shade ${f(B.shade)} | ground lit ${f(B.groundLit)} | ground shadow ${f(B.groundShade)}`);
  ok(A.shade.lum > B.shade.lum && A.groundShade.lum > B.groundShade.lum, `${size}: shade side ${A.shade.lum} > ${B.shade.lum} and cast shadow ${A.groundShade.lum} > ${B.groundShade.lum} (brighter than before: not solid)`);
  ok(A.shade.lum > 40 && A.groundShade.lum > 40, `${size}: the shade is not black (${A.shade.lum}, ${A.groundShade.lum} > 40)`);
  ok(A.shade.blue > A.lit.blue + 0.02 && A.groundShade.blue > A.groundLit.blue + 0.02, `${size}: the shade is cooler than the lit side (blue ${A.shade.blue} vs ${A.lit.blue}; shadow ${A.groundShade.blue} vs ${A.groundLit.blue}; before ${B.shade.blue} vs ${B.lit.blue})`);
  ok(A.lit.lum >= B.lit.lum - 12 && A.lit.lum > A.shade.lum + 25, `${size}: the lit side keeps its light (${A.lit.lum} vs before ${B.lit.lum}) and still reads above the shade (+${(A.lit.lum - A.shade.lum).toFixed(0)})`);
  ok(a.errs === 'errors: none' && b.errs === 'errors: none', `${size}: probe 0 page errors (${a.errs}; ${b.errs})`);
}

// 3 budget and first load
if (want('budget')) {
  const a1 = go('1180x820', url, 'scripts/v1Budget.js'), b1 = go('1180x820', U0, 'scripts/v1Budget.js'), a2 = go('1180x820', url, 'scripts/v1Budget.js'), b2 = go('1180x820', U0, 'scripts/v1Budget.js');
  if (!a1.R || !b1.R) ok(false, 'budget body ran: ' + a1.raw + ' | ' + b1.raw); else {
    for (const [z, v] of Object.entries(a1.R.zones)) ok(v.calls <= 100 && v.tris <= 120000, `${z}: ${v.calls} draw calls, ${(v.tris / 1000).toFixed(1)}k triangles with shadows (limits 100 / 120k); before ${b1.R.zones[z].calls} / ${(b1.R.zones[z].tris / 1000).toFixed(1)}k`);
    const fa = Math.min(a1.R.firstLoadMs, a2.R?.firstLoadMs ?? Infinity), fb = Math.min(b1.R.firstLoadMs, b2.R?.firstLoadMs ?? Infinity), dt = (fa - fb) / 1000;
    ok(dt <= 0.2, `first load (best of 2) ${fa} ms [${a1.R.firstLoadMs}, ${a2.R?.firstLoadMs}] against ${fb} ms before (?v1=0) [${b1.R.firstLoadMs}, ${b2.R?.firstLoadMs}]: ${dt >= 0 ? '+' : ''}${dt.toFixed(2)} s (limit +0.2 s)`);
    ok(a1.errs === 'errors: none' && b1.errs === 'errors: none', `budget 0 page errors (${a1.errs}; ${b1.errs})`);
  }
}

// 4 six spots, before and after, two sizes, and the ink pictures
if (shots) {
  const dir = path.join(root, 'docs', 'cards', 'shots-v1'); fs.mkdirSync(dir, { recursive: true });
  const sb = fs.readFileSync(path.join(root, 'scripts', 'v1Shots.js'), 'utf8'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v1-shots-')), got = {};
  const shot = (name, size, phase, u) => {
    const f = path.join(tmp, `${name}.js`), png = path.join(dir, `${name}-${phase}-${size}.png`); fs.writeFileSync(f, `const SHOT = '${name}';\n` + sb);
    const r = go(size, u, f, png); got[`${name}-${phase}-${size}`] = r.R;
    ok(fs.existsSync(png) && r.R && r.errs === 'errors: none', `shot ${path.basename(png)} ${r.R ? `${r.R.calls} calls ${(r.R.tris / 1000).toFixed(1)}k tris` : r.raw.slice(0, 160)} ${r.errs || ''}`);
    return r.R;
  };
  for (const size of SIZES) for (const name of SPOTS) {
    const b = shot(name, size, 'before', U0), a = shot(name, size, 'after', url);
    if (a && b) {
      ok(a.calls <= 100 && a.tris <= 120000, `${name} ${size}: ${a.calls} draw calls / ${(a.tris / 1000).toFixed(1)}k triangles (before ${b.calls} / ${(b.tris / 1000).toFixed(1)}k)`);
      // VG1 (owner 2026-12-20, "closer to the goal picture"): the goal's sky is a lighter, teal-leaning blue (108,173,203), so V1's "deeper blue than before" no longer holds; the check now asks the sky patch to be closer to the goal's than the ?v1=0 sky was (Crags wide has the sun in the patch, the wall fills climb: skipped)
      const gd = c => Math.hypot(c[0] - 108, c[1] - 173, c[2] - 203);
      ok(gd(a.sky) < gd(b.sky) || name === 'climb' || name === 'cragswide', `${name} ${size}: the sky patch is closer to the goal's sky (108,173,203) than before (rgb ${a.sky} vs ${b.sky})`);
    }
  }
  for (const name of ['camp', 'cragswide']) { const a = got[`${name}-after-1920x1080`]; const i = shot(name, '1920x1080', 'ink', url + '&ink=1'); const pa = path.join(dir, `${name}-after-1920x1080.png`), pi = path.join(dir, `${name}-ink-1920x1080.png`); ok(!!i && fs.existsSync(pi) && fs.existsSync(pa) && !fs.readFileSync(pa).equals(fs.readFileSync(pi)), `ink picture ${name} drawn and different from the one without the line`); if (a && i) ok(a.calls === i.calls || Math.abs(a.calls - i.calls) <= 2, `${name} ink: draw calls unchanged (no new pass: ${a.calls} vs ${i.calls})`); }
  fs.rmSync(tmp, { recursive: true, force: true });
}
server?.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
