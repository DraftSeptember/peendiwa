// B1 (bug hunt, owner 2026-12-14): regression checks for the hero and the climbing: node scripts/b1Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5257 (and stopped again).
// The browser case is scripts/b1Browser.js, one headless Edge run a size through scripts/g7Shot.mjs (a phone, and a desktop window).
// (scripts/b1Checks.js is another, older thing: the belayer's checks of card B1.md.)
// Card B4 adds: the camera with a trunk or cliff at your back, beside low rocks and standing still, and st.down after a rappel (scripts/b1Trunk.js); the longest frame on pressing
// climb and on walking in under the Monolith (scripts/b1Frames.js).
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
// one Edge run of a browser case; R = what its body returned
function run(body, label, query = '') {
  const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', '1180x820', '-', body], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, env: { ...process.env, G7URL: url + query, G7TIMEOUT: '500' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  ok(!!R, `${label} browser run${R ? '' : ': ' + b.stdout.slice(0, 500) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `${label} 0 page errors`);
  return R;
}
{   // B4: the walk camera (scripts/b1Trunk.js)
  const R = run('scripts/b1Trunk.js', 'trunk camera');
  if (R) {
    const t = R.tall.all, l = R.low, s = R.still;
    ok(t.n >= 30 && t.clear >= 0.9 * t.n, `trunk or cliff at your back: she is in sight from the camera at ${t.clear} of ${t.n} spots (at least 90%; the straight boom: ${t.clearOld}); trunks ${R.tall.trunk.clear}/${R.tall.trunk.n}, cliffs ${R.tall.cliff.clear}/${R.tall.cliff.n}${R.tall.bad.length ? ' ' + JSON.stringify(R.tall.bad) : ''}`);
    ok(t.d > t.dOld, `trunk or cliff at your back: the camera is ${t.d} m from her on average (the straight boom: ${t.dOld} m); ${R.tall.ms} ms an update, most ${R.tall.msMax}`);
    ok(l.n >= 95 && l.short <= 40, `beside low rocks on flat ground: pulled in at ${l.short} of ${l.n} spots (at most 40; the straight boom: ${l.shortOld}); in a low thing: ${l.inRock}; in all ${l.all} spots round everything she is hidden at ${l.hidden} (straight boom ${l.hiddenOld})`);
    ok(s.spots >= 10 && s.maxMove <= 0.05, `standing still where the camera looked for room: after 1 s it moves ${s.maxMove} m a frame at most (limit 0.05), ${s.spots} spots, 3 s each`);
    ok(s.walkedOut >= 10 && s.yawTouched === 0 && s.backErr <= 0.02, `your own camera angle is left alone (${s.yawTouched} rad) and the camera is back behind it in the open (${s.backErr} rad, ${s.walkedOut} spots)`);
    console.log(`     walking past, 4 m each: the camera's biggest step in a frame ${R.walkPast.max} m, over 0.6 m in ${R.walkPast.over06} of ${R.walkPast.frames} frames, 99th percentile ${R.walkPast.p99} m`);
    ok(R.rappel.started && R.rappel.mode === 'free' && R.rappel.down === null && R.rappel.legs === 1, `after the rappel st.down is empty: ${JSON.stringify(R.rappel)}`);
  }
}
for (const [id, name] of [['crags', 'a Crags line'], ['azure', 'an Azure line'], ['mono', 'Monolith pitch 1']]) {   // B4: pressing climb (scripts/b1Frames.js)
  const R = run('scripts/b1Frames.js', id + ' press', '&b1case=' + id);
  if (R) ok(R.before === 'walk' && R.mode === 'climb' && R.worst <= 50, `pressing climb on ${name}: the longest frame is ${R.worst} ms (at most 50)`);
}
{
  const R = run('scripts/b1Frames.js', 'Monolith approach', '&b1case=approach');
  if (R) ok(!R.early && R.built && R.worst <= 50, `walking in under the Monolith, its walls built on the way: the longest frame is ${R.worst} ms (at most 50)`);
}
server?.kill();
console.log(fail ? `\n${fail} FAILED` : '\nALL OK');
process.exit(fail ? 1 : 0);
