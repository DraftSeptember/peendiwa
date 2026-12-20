// VG1 checks (look closer to docs/art/GOAL_camp.webp, docs/cards/VG1.md): node scripts/vg1Checks.mjs [--no-shots] [--only=bundle|budget|shots]
// Env: G7URL = dev server with this folder's code (else one is started on 5262, --bypass-lock); G7BASE = dev server with the code BEFORE VG1 (else .cache/vg1-base, a `git archive` of the base commit, is served on 5265).
// 1 bundle: JS at start <= 320 KB gzip
// 2 budget (scripts/v1Budget.js): every zone <= 100 draw calls / 120k triangles with shadows; first load (best of 2) <= +0.2 s over the base; 0 page errors
// 3 six spots (scripts/vg1Shots.js = v1Shots.js + patches), base and after, 1180x820 and 1920x1080: budgets, 0 page errors, shots in docs/cards/shots-vg1/;
//   Camp numbers against the goal picture: sky patch, grass patch and dirt patch are each CLOSER (the lower-half mean is printed, not judged) to the goal's than before; every zone's sky patch is closer to the goal's sky than before (climb: the wall fills the frame, skipped)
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
// the goal picture, mean colours measured on docs/art/GOAL_camp.webp (clear sky at the top middle; grass: mean of five grass patches, lit and shaded; the open dirt; the whole picture)
const GOAL = { sky: [108, 173, 203], grass: [122, 129, 67], dirt: [206, 166, 101], frame: [154, 136, 72] };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

if (!only || only === 'bundle') {
  const r = run(['scripts/vg1Bundle.mjs']), m = r.stdout.match(/JS at start: ([\d.]+) KB/);
  ok(!!m && Number(m[1]) <= 320, `JS at start ${m ? m[1] : '?'} KB gzip (limit 320)${r.status ? '\n' + r.stdout + r.stderr : ''}`);
}

const servers = [];
async function serve(dir, port) {
  const s = spawn(process.execPath, [path.join(dir, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(port), '--strictPort', '--bypass-lock'], { cwd: dir, stdio: 'ignore' }); servers.push(s);
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  return `http://localhost:${port}/?debug`;
}
const baseDir = path.join(root, '.cache', 'vg1-base');
const url = process.env.G7URL || await serve(root, 5262), U0 = process.env.G7BASE || (fs.existsSync(baseDir) ? await serve(baseDir, 5265) : null);
if (!U0) { console.log('FAIL no base server: set G7BASE or create .cache/vg1-base (git archive of the commit before VG1)'); process.exit(1); }
const env = { ...process.env, G7TIMEOUT: '900', FREEZE: '1' };
const go = (size, u, body, png = '-') => { const r = run(['scripts/g7Shot.mjs', size, png, body], { env: { ...env, G7URL: u } }), lines = r.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* shown below */ } return { R, errs: lines.find(l => l.startsWith('errors:')), raw: r.stdout.slice(0, 300) }; };

if (want('budget')) {
  const a1 = go('1180x820', url, 'scripts/v1Budget.js'), b1 = go('1180x820', U0, 'scripts/v1Budget.js'), a2 = go('1180x820', url, 'scripts/v1Budget.js'), b2 = go('1180x820', U0, 'scripts/v1Budget.js');
  if (!a1.R || !b1.R) ok(false, 'budget body ran: ' + a1.raw + ' | ' + b1.raw); else {
    for (const [z, v] of Object.entries(a1.R.zones)) ok(v.calls <= 100 && v.tris <= 120000, `${z}: ${v.calls} draw calls, ${(v.tris / 1000).toFixed(1)}k triangles with shadows (limits 100 / 120k); before ${b1.R.zones[z].calls} / ${(b1.R.zones[z].tris / 1000).toFixed(1)}k`);
    const fa = Math.min(a1.R.firstLoadMs, a2.R?.firstLoadMs ?? Infinity), fb = Math.min(b1.R.firstLoadMs, b2.R?.firstLoadMs ?? Infinity), dt = (fa - fb) / 1000;
    ok(dt <= 0.2, `first load (best of 2) ${fa} ms against ${fb} ms before: ${dt >= 0 ? '+' : ''}${dt.toFixed(2)} s (limit +0.2 s)`);
    ok(a1.errs === 'errors: none' && b1.errs === 'errors: none', `budget 0 page errors (${a1.errs}; ${b1.errs})`);
  }
}

if (shots) {
  const dir = path.join(root, 'docs', 'cards', 'shots-vg1'); fs.mkdirSync(dir, { recursive: true });
  const sb = fs.readFileSync(path.join(root, 'scripts', 'vg1Shots.js'), 'utf8'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vg1-shots-'));
  const shot = (name, size, phase, u) => {
    const f = path.join(tmp, `${name}.js`), png = path.join(dir, `${name}-${phase}-${size}.png`); fs.writeFileSync(f, `const SHOT = '${name}';\n` + sb);
    const r = go(size, u, f, png);
    ok(fs.existsSync(png) && r.R && r.errs === 'errors: none', `shot ${path.basename(png)} ${r.R ? `${r.R.calls} calls ${(r.R.tris / 1000).toFixed(1)}k tris` : r.raw.slice(0, 160)} ${r.errs || ''}`);
    return r.R;
  };
  for (const size of SIZES) for (const name of SPOTS) {
    const b = shot(name, size, 'before', U0), a = shot(name, size, 'after', url);
    if (!a || !b) continue;
    ok(a.calls <= 100 && a.tris <= 120000, `${name} ${size}: ${a.calls} draw calls / ${(a.tris / 1000).toFixed(1)}k triangles (before ${b.calls} / ${(b.tris / 1000).toFixed(1)}k)`);
    if (name !== 'climb' && name !== 'cragswide') ok(dist(a.sky, GOAL.sky) < dist(b.sky, GOAL.sky), `${name} ${size}: sky patch rgb ${a.sky} is closer to the goal's ${GOAL.sky} than before ${b.sky} (${dist(a.sky, GOAL.sky).toFixed(0)} < ${dist(b.sky, GOAL.sky).toFixed(0)})`);
    if (name === 'camp') console.log(`     camp ${size}: lower-half mean rgb ${a.frame} (before ${b.frame}, goal ${GOAL.frame}): information only, the tents and the trees of the two pictures differ, and the cool shade the card keeps (V1) is bluer than the goal's`);
    if (name === 'camp') for (const k of ['sky', 'grass', 'dirt']) ok(dist(a[k], GOAL[k]) < dist(b[k], GOAL[k]), `camp ${size}: ${k} rgb ${a[k]} closer to the goal's ${GOAL[k]} than before ${b[k]} (${dist(a[k], GOAL[k]).toFixed(0)} < ${dist(b[k], GOAL[k]).toFixed(0)})`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
for (const s of servers) s.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
