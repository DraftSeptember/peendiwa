// C7 (owner 2026-12-19, card docs/cards/C7.md): the play camera like the reference video's technique, close low follow and a very wide curved lens: node scripts/c7Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug for a dev server that is already running; otherwise one is started on port 5258 (and stopped again).
// The browser case is scripts/c7Browser.js, one headless Edge run a size through scripts/g7Shot.mjs (1180x820 and 1920x1080 judged; 390x844 judged for what holds on a phone).
// Judged: the hero is 25-40 % of the screen high in the lower half when walking (a phone: 20-45 %, all in the picture); the level horizon bends by at least 3 % of the screen height (a phone: 1 %) between its middle and
// 4 % in from either edge; the picture's four corners are not black; a ball drawn at nine places of a 3x3 grid (corners at 4 %) is where worldToScreen puts it, within 8 px (every label, bubble and ring uses worldToScreen);
// over a walk of 600 frames and a grid of snapped spots (woods, camp, coast) the camera is never inside a collider or under the ground. The old suites that measure the camera too (b1, f4, n3, d1, gi3b1, gi3b3, m1, n16, s1) are run apart by runAll.
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5258; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
for (const size of ['1180x820', '1920x1080', '390x844']) {
  const phone = size === '390x844', b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', size, '-', 'scripts/c7Browser.js'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, G7URL: url, G7TIMEOUT: '500', FREEZE: '1' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 500) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `${size} 0 page errors`);
  if (!R) continue;
  const [lo, hi] = phone ? [0.15, 0.45] : [0.25, 0.4];
  ok(R.fov >= 100 && R.k >= 0.8, `${size} lens: fov ${R.fov}, k ${R.k} (a very wide curved lens: fov at least 100, k at least 0.8)`);
  for (const w of R.walk) ok(w.h >= lo && w.h <= hi && w.cy > 0.5 && w.cy + w.h / 2 < 0.98 && Math.abs(w.cx - 0.5) < 0.03, `${size} walking at ${w.id}: the hero is ${(w.h * 100).toFixed(1)}% of the screen high (${lo * 100}-${hi * 100}%), centre at ${(w.cx * 100).toFixed(0)}% across and ${(w.cy * 100).toFixed(0)}% down (lower half, all in the picture)`);
  const bend = R.horizon.m.y - (R.horizon.l.y + R.horizon.r.y) / 2;
  const need = phone ? 0.01 : 0.03;   // (a tall screen is narrow: the edge is nearer the middle, so the same lens bends the line less)
  ok(bend >= need && Math.abs(R.horizon.l.y - R.horizon.r.y) < 0.005, `${size} the horizon bends: ${(bend * 100).toFixed(1)}% of the screen height between its middle (${R.horizon.m.y}) and 4% in from the edges (${R.horizon.l.y} / ${R.horizon.r.y}); at least ${need * 100}%`);
  ok(R.corners.every(v => v > 20), `${size} no black corner: the four corners' brightness ${R.corners.join(' / ')} (over 20 of 255)`);
  const worst = Math.max(...R.project.map(p => p.err ?? 999));
  ok(R.project.length === 9 && R.project.every(p => p.px > 20) && worst <= 8, `${size} a ball drawn at 9 places of the screen (corners at 4%) is where worldToScreen puts it: ${R.project.filter(p => p.px > 20).length}/9 found, the worst ${worst} px (at most 8)`);
  ok(R.camera.n >= 800 && R.camera.moved > 15 && R.camera.bad === 0 && R.camera.minUp >= 0.1, `${size} a walk of 600 frames in the woods, the camp and the coast, and ${R.camera.n - 600} snapped spots on a 2.5 m grid there: the camera is in a solid thing or under the ground ${R.camera.bad} times of ${R.camera.n}, lowest ${R.camera.minUp} m over the ground ${R.camera.ex.length ? JSON.stringify(R.camera.ex) : ''}`);
}
server?.kill();
console.log(fail ? `\n${fail} FAILED` : '\nALL OK');
process.exit(fail ? 1 : 0);
