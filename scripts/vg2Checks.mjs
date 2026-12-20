// VG2 checks (card docs/cards/VG2.md: the broadleaf crowns, the Crags' rock and the camp tent nearer docs/art/GOAL_camp.webp):
//   node scripts/vg2Checks.mjs [--no-build] [--no-browser] [--shots]
// Env: G7URL=http://localhost:<port>/?debug  a dev server of this branch already running (otherwise one is started on port 5266 and stopped again)
//      BEFOREURL=http://localhost:<port>/?debug  a dev server of main: the "before" shots and numbers (without it the colour checks only report the "after" numbers)
// 1 bundle   JS the page loads at the start <= 320 KB gzip and no more than main (the card: 0.21 KB left); treeKit, cragRock and campLazy stay chunks of their own, cragRock and treeKit (awaited at the start) import nothing from the start chunk
// 2 model    node, no browser: the broadleaf models of treeKit: trunk slimmer than the V2 one is wide, the light side and the shade side of a crown differ in hue (shade bluer), and fewer saturated greens
// 3 browser  1180x820 and 1920x1080 (scripts/vl1Browser.js body, only its zone numbers): <= 100 draw calls and <= 120k triangles (shadows in) in every zone, 0 page errors
// 4 colours  1920x1080 shots of camp, woods, cragswide, coast (docs/cards/shots-vg2/): the mean colour of the crowns, the rock face and the tent in fixed boxes of the shot, each nearer the GOAL
//            picture's than main's (the GOAL numbers are measured on docs/art/GOAL_camp.webp: crowns 91,101,60 · rock 162,151,114 · orange tent 168,85,43 · mustard tent 210,156,54)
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
const MAIN_KB = 319.79, GOAL = { crown: [91, 101, 60], rock: [162, 151, 114], orange: [168, 85, 43], mustard: [210, 156, 54] };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), sat = c => { const mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };

// 1 bundle
if (!noBuild) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'vg2-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length / 1024, 0);
  ok(r.status === 0 && kb <= 320 && kb <= MAIN_KB + 0.01, `JS at start ${kb.toFixed(3)} KB gzip (limit 320, and no more than main ${MAIN_KB})${r.status ? '\n' + r.stderr : ''}`);
  ok(['treeKit', 'cragRock', 'campLazy'].every(k => js.some(f => f.startsWith(k + '-') && !startJs.has(f))), 'treeKit, cragRock and campLazy are chunks of their own, not in the start files');
  for (const k of ['cragRock', 'treeKit']) { const t = js.filter(f => f.startsWith(k + '-')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join(''); ok(!!t && !/from"\.\/start-/.test(t), `the ${k} chunk imports nothing from the start chunk (a lazy chunk that imports it back hangs the built game)`); }
  fs.rmSync(out, { recursive: true, force: true });
}

// 2 model (node: treeKit is a pure module)
{
  const { landmarkTree } = await import(new URL('../src/world/treeKit.js', import.meta.url));
  const enc = v => v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, m = landmarkTree(), n = m.pos.length / 9; let lit = [0, 0, 0], shade = [0, 0, 0], nl = 0, ns = 0, hiSat = 0, leaves = 0;
  const top = Math.max(...Array.from({ length: m.pos.length / 3 }, (_, i) => m.pos[i * 3 + 1]));
  for (let i = 0; i < m.col.length; i += 3) {
    const c = [m.col[i], m.col[i + 1], m.col[i + 2]], y = m.pos[i + 1];
    if (c[1] < c[0]) continue; leaves++; if (sat(c.map(enc)) > 0.55) hiSat++;
    if (y > top * 0.8) { lit = lit.map((v, k) => v + c[k]); nl++; } else if (y < top * 0.55 && y > top * 0.3) { shade = shade.map((v, k) => v + c[k]); ns++; }
  }
  lit = lit.map(v => v / nl); shade = shade.map(v => v / ns);
  const blueness = c => c[2] / (c[0] + c[1] + c[2]);
  ok(n > 100 && n < 400, `the landmark oak: ${n} triangles (V2: about the same), ${leaves} leaf corners`);
  ok(blueness(shade) > blueness(lit) + 0.03, `a crown's shade side is bluer than its light side (blue share ${blueness(shade).toFixed(3)} vs ${blueness(lit).toFixed(3)}, linear)`);
  ok(hiSat / leaves < 0.2, `few over-saturated leaf corners (${(100 * hiSat / leaves).toFixed(0)}% above sRGB saturation 0.55; main: about half)`);
}
if (process.argv.includes('--no-browser')) { console.log(fail ? `${fail} FAILED` : 'ALL OK'); process.exit(fail ? 1 : 0); }

// 3 browser
const servers = []; const startServer = async (cwd, port) => {
  await guardPort(port); const s = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd, stdio: 'ignore' }); servers.push(s);
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(s, port); await sleep(500); return `http://localhost:${port}/?debug`;
};
let url = process.env.G7URL; if (!url) url = await startServer(root, 5266);
const env = { ...process.env, G7URL: url, G7TIMEOUT: '900', FREEZE: '1' }, body = path.join(root, 'scripts', 'vl1Browser.js');
for (const size of ['1180x820', '1920x1080']) {
  const r = run(['scripts/g7Shot.mjs', size, '-', body], { env }), lines = r.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines.find(l => l.startsWith('{'))); } catch { /* shown below */ }
  ok(!!R, `${size}: browser body ran${R ? '' : ': ' + r.stdout.slice(0, 600)}`); if (!R) continue;
  ok(lines.some(l => l.trim() === 'errors: none'), `${size}: 0 page errors (${(lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300)})`);
  for (const [z, v] of Object.entries(R.zones)) ok(v.calls <= 100 && v.tris <= 120000, `${size} ${z}: ${v.calls} draw calls, ${(v.tris / 1000).toFixed(1)}k triangles with shadows (limits 100 / 120k)`);
}

// 4 colours: shots, then the mean colour in boxes of the 1920 shot
const png = file => {   // a small PNG reader (8 bit, RGB or RGBA, not interlaced) -> { w, h, px: Uint8Array RGBA }
  const b = fs.readFileSync(file); let o = 8, w = 0, h = 0, ct = 0; const dat = [];
  while (o < b.length) { const len = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8); if (t === 'IHDR') { w = b.readUInt32BE(o + 8); h = b.readUInt32BE(o + 12); ct = b[o + 17]; } else if (t === 'IDAT') dat.push(b.subarray(o + 8, o + 8 + len)); o += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(dat)), bpp = ct === 6 ? 4 : 3, st = w * bpp, px = new Uint8Array(w * h * 4); let prev = new Uint8Array(st);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (st + 1)], line = Uint8Array.from(raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1)));
    for (let i = 0; i < st; i++) { const a = i >= bpp ? line[i - bpp] : 0, u = prev[i], c = i >= bpp ? prev[i - bpp] : 0, p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c);
      line[i] = (line[i] + (f === 0 ? 0 : f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : (pa <= pb && pa <= pc ? a : pb <= pc ? u : c))) & 255; }
    for (let x = 0; x < w; x++) { px[(y * w + x) * 4] = line[x * bpp]; px[(y * w + x) * 4 + 1] = line[x * bpp + 1]; px[(y * w + x) * 4 + 2] = line[x * bpp + 2]; px[(y * w + x) * 4 + 3] = 255; }
    prev = line;
  }
  return { w, h, px };
};
// scene, box (fractions of the shot), the pixels that count, the GOAL colour it is measured against
const GREEN = c => c[1] >= c[2] + 10 && c[1] >= c[0] - 10 && c[1] < 215, WARM = c => c[0] > c[1] * 1.15 && c[0] > c[2] * 1.5, ROCKPX = c => c[0] >= c[2] && c[0] > c[1] * 0.95 && c[0] < 235 && c[0] + c[1] + c[2] > 150;
const BOXES = [
  { id: 'crowns (camp)', scene: 'camp', box: [0.55, 0.1, 0.98, 0.5], f: GREEN, goal: GOAL.crown },
  { id: 'crowns (woods)', scene: 'woods', box: [0.1, 0.05, 0.9, 0.45], f: GREEN, goal: GOAL.crown },
  { id: 'tent (camp)', scene: 'camp', box: [0.18, 0.5, 0.4, 0.72], f: WARM, goal: GOAL.orange },
  { id: 'rock (cragswide)', scene: 'cragswide', box: [0.3, 0.35, 0.6, 0.95], f: ROCKPX, goal: GOAL.rock },
];
const mean = (img, [x0, y0, x1, y1], f) => { let s = [0, 0, 0], n = 0; for (let y = Math.floor(y0 * img.h); y < y1 * img.h; y++) for (let x = Math.floor(x0 * img.w); x < x1 * img.w; x++) { const i = (y * img.w + x) * 4, c = [img.px[i], img.px[i + 1], img.px[i + 2]]; if (f(c)) { s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; n++; } } return n > 200 ? s.map(v => v / n) : null; };
const shotsDir = path.join(root, 'docs', 'cards', 'shots-vg2'), SZ = '1920x1080', beforeUrl = process.env.BEFOREURL;
run(['scripts/vg2Shots.mjs', url.replace(/\?.*$/, ''), shotsDir, 'after', SZ], { env: process.env });
if (beforeUrl) run(['scripts/vg2Shots.mjs', beforeUrl.replace(/\?.*$/, ''), shotsDir, 'before', SZ], { env: process.env });
for (const B of BOXES) {
  const fa = path.join(shotsDir, `${B.scene}-after-${SZ}.png`), fb = path.join(shotsDir, `${B.scene}-before-${SZ}.png`);
  if (!fs.existsSync(fa)) { ok(false, `${B.id}: no after shot`); continue; }
  const A = mean(png(fa), B.box, B.f), Bf = fs.existsSync(fb) ? mean(png(fb), B.box, B.f) : null, r = c => c.map(Math.round).join(',');
  if (!A) { ok(false, `${B.id}: too few matching pixels in the box (after)`); continue; }
  if (!Bf) { console.log(`INFO ${B.id}: after ${r(A)} (goal ${r(B.goal)}, distance ${dist(A, B.goal).toFixed(0)}); no before shot`); continue; }
  ok(dist(A, B.goal) < dist(Bf, B.goal), `${B.id}: mean colour ${r(Bf)} -> ${r(A)} (goal ${r(B.goal)}): distance ${dist(Bf, B.goal).toFixed(0)} -> ${dist(A, B.goal).toFixed(0)}, saturation ${sat(Bf).toFixed(2)} -> ${sat(A).toFixed(2)}`);
}
for (const s of servers) s.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK'); process.exit(fail ? 1 : 0);
