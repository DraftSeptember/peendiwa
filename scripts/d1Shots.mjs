// D1 shots: the same four views before and after the deep water solo rework, at both desktop sizes. node scripts/d1Shots.mjs <before|after> [name,name]
// Env: G7URL to use a running dev server (else one is started on a free port and stopped), SIZES=1180x820 for one size. Written to docs/cards/shots-d1/<tag>-<name>-<size>.png
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const PRE = `const step = n => g.step(n, 1 / 60), D = g.dws; const key = c => dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); g.goto('azure'); step(30); g.flushExtras(true); step(10);\n`;
// climb d<id> to the share `k` of its holds (the driver's own hands), then let the camera settle
const up = (id, k) => `const w = g.climb.walls['${id}']; const o = await window.__climbDriver.run('${id}', { preset: 'fast', stop: Math.max(3, Math.round(w.holds.length * ${k})) }); step(30);`;
export const SHOTS = {
  // the cliffs from the boat at its spot
  boat: `${PRE}D.board(); for (let i = 0; i < 60 * 60 && D.mode !== 'out'; i++) step(1); g.cam.st.yaw = -Math.PI / 2; g.cam.st.pitch = 0.1; step(240); return { mode: D.mode };`,
  // half way up d3
  climb: `${PRE}${up('d3', 0.5)} return { phase: g.climb.phase, stopped: o.stopped };`,
  // in the air off d7
  fall: `${PRE}${up('d7', 0.75)} key('Escape'); const y0 = g.hero.pose.hips.y; let n = 0; for (; n < 300 && !(g.climb.phase === 'fall' && g.hero.pose.hips.y < y0 * 0.45); n++) step(1); return { phase: g.climb.phase, from: y0, at: g.hero.pose.hips.y };`,
  // the splash of the same fall
  splash: `${PRE}${up('d7', 0.75)} const s0 = D.st.splashes | 0; key('Escape'); let n = 0; for (; n < 600 && (D.st.splashes | 0) <= s0; n++) step(1); step(16); return { splashes: D.st.splashes, sec: n / 60 };`,
};

const free = () => new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
export async function shoot(tag, { url, names = Object.keys(SHOTS), sizes = ['1180x820', '1920x1080'], log = console.log } = {}) {
  const dir = path.join(root, 'docs', 'cards', 'shots-d1'); fs.mkdirSync(dir, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1-shots-')), res = {};
  let server = null;
  if (!url) {
    const port = await free(), vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
    server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
    for (let i = 0; i < 200; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* starting */ } await sleep(200); }
  }
  for (const size of sizes) for (const name of names) {
    const f = path.join(tmp, name + '.js'), png = path.join(dir, `${tag}-${name}-${size}.png`); fs.writeFileSync(f, SHOTS[name]);
    const r = spawnSync(process.execPath, ['scripts/g7Shot.mjs', size, png, f], { cwd: root, encoding: 'utf8', env: { ...process.env, G7URL: url, G7TIMEOUT: '300' } });
    const lines = r.stdout.trim().split('\n'), okErr = lines.some(l => l.trim() === 'errors: none');
    let o = null; try { o = JSON.parse(lines[0]); } catch { /* reported */ }
    res[`${name}-${size}`] = { o, errors: !okErr, png };
    log(`${tag} ${name} ${size}: ${o ? lines[0].slice(0, 160) : r.stdout.slice(0, 300) + r.stderr.slice(0, 200)}${okErr ? '' : ' [page errors: ' + (lines.find(l => l.startsWith('errors:')) || '?').slice(0, 300) + ']'}`);
  }
  server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
  return res;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tag = process.argv[2] || 'after', names = process.argv[3]?.split(',');
  await shoot(tag, { url: process.env.G7URL, ...(names && { names }), ...(process.env.SIZES && { sizes: process.env.SIZES.split(',') }) });
  process.exit(0);
}
