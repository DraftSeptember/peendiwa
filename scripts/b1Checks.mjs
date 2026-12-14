// B1 (bug hunt, owner 2026-12-14): regression checks for the hero and the climbing: node scripts/b1Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5257 (and stopped again).
// The browser case is scripts/b1Browser.js, one headless Edge run a size through scripts/g7Shot.mjs (a phone, and a desktop window).
// (scripts/b1Checks.js is another, older thing: the belayer's checks of card B1.md.)
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5257; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
for (const size of ['390x844', '1180x820']) {
  const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', size, '-', 'scripts/b1Browser.js'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, G7URL: url, G7TIMEOUT: '500' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 500) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `${size} 0 page errors`);
  if (!R) continue;
  for (const k of ['cancel0', 'cancel1']) {
    const c = R[k]; ok(c.charged === 'charge' && c.dyno === null && c.phase === 'climb' && c.hands.every(h => h === 'grip'), `${size} dyno: a cancelled touch (${k === 'cancel0' ? 'left' : 'right'} thumb first) does not jump: ${JSON.stringify(c)}`);
  }
  ok(R.lift.charged === 'charge' && R.lift.phase === 'dyno', `${size} dyno: lifting both thumbs still jumps: ${JSON.stringify(R.lift)}`);
}
{   // the walk camera on high ground (scripts/b1Camera.js)
  const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', '1180x820', '-', 'scripts/b1Camera.js'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, G7URL: url, G7TIMEOUT: '500' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  ok(!!R, `camera browser run${R ? '' : ': ' + b.stdout.slice(0, 500) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), 'camera 0 page errors');
  if (R) ok(R.samples > 1000 && R.inside === 0, `camera inside a solid thing on high ground: ${R.inside} of ${R.samples} spots ${R.ex.length ? JSON.stringify(R.ex) : ''}`);
  if (R) ok(R.plaza.rocks === 3 && !R.plaza.inRock, `back to the plaza boulder: the camera is not inside it: ${JSON.stringify(R.plaza)}`);
}
server?.kill();
console.log(fail ? `\n${fail} FAILED` : '\nALL OK');
process.exit(fail ? 1 : 0);
