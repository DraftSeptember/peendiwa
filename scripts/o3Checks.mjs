// O3 (the owner's 2026-12-11 points 4, 8, 9, 10): falls do not sink into rock or ground and barely bounce; the fist bump keeps the arm's length; speech bubbles only for
// a speaker in your zone, on screen, within 25 m, cleared on a zone change; no guiding wind left. node scripts/o3Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5241 (and stopped again).
//      O3_CASES=falls,gamefall,bump,bubbles,nowind,shots (default: all)   O3_SIZE=1180x820
// Browser cases are in scripts/o3Browser.js (one case per headless Edge run through scripts/g7Shot.mjs).
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const size = process.env.O3_SIZE || '1180x820', cases = (process.env.O3_CASES || 'falls,gamefall,bump,bubbles,nowind,shots').split(',');

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5241; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'o3-')), browser = fs.readFileSync(path.join(root, 'scripts', 'o3Browser.js'), 'utf8');
function runCase(c, shot = '-') {
  const f = path.join(tmp, 'case.js'); fs.writeFileSync(f, `const CASE = ${JSON.stringify(c)};\n${browser}`);
  const b = run(['scripts/g7Shot.mjs', size, shot, f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '600', FREEZE: '1' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  return { R, clean: lines.some(l => l.trim() === 'errors: none'), out: R ? '' : b.stdout.slice(0, 800) + b.stderr.slice(0, 300) };
}
const T = (name, f) => { if (!cases.includes(name)) return; const r = runCase(name); ok(!!r.R, `${name}: browser run${r.R ? '' : ': ' + r.out}`); ok(r.clean, `${name}: 0 page errors`); if (r.R) { console.log('  ' + JSON.stringify(r.R)); f(r.R); } };

T('falls', R => {
  for (const [k, x] of Object.entries(R.rows)) ok(x.maxPenCm <= 5 && x.maxRebound <= 0.1, `fall ${k} m x${x.n}: deepest ${x.maxPenCm} cm (${x.penJoint}; limit 5), rebound max ${(x.maxRebound * 100).toFixed(1)}% mean ${(x.meanRebound * 100).toFixed(1)}% of the drop (limit 10%), settled ${x.settled}/${x.n}`);
});
T('gamefall', R => {
  const done = R.game.filter(x => !x.err); ok(done.length >= 3, `the game's own falls: ${done.length} climbs let go (${R.game.filter(x => x.err).map(x => x.id + ':' + x.err).join(', ') || 'none failed'})`);
  for (const x of done) ok(x.penCm <= 5, `${x.id} let go at stop ${x.stop} (hips ${x.h0} m up): deepest ${x.penCm} cm (${x.j})`);
});
T('bump', R => {
  for (const x of R.bumps) ok(x.armDev <= 0.02 && x.meet <= 0.12 && x.mid <= 0.12, `bump ${x.who} from ${x.from} m: arm length ${(x.armDev * 100).toFixed(2)}% off at most (hero ${x.heroArm} m, theirs ${x.otherArm} m; limit 2%), fists ${x.meet} m apart at the meet, ${x.mid} m off the middle, walked ${x.walked} m (them ${x.theyWalked} m), gap at the meet ${x.gap} m`);
  ok(R.bumps.length >= 10, `${R.bumps.length} bumps (10 asked)`);
});
T('bubbles', R => {
  for (const x of R.zones) ok(x.before && x.after === 0, `zone change ${x.from} -> ${x.to}: ${x.before ? 'a bubble was up' : 'NO bubble before'}, ${x.after} speech bubble(s) left after the change`);
  ok(R.zones.length >= 5, `${R.zones.length} zone changes (5 asked)`);
  ok(R.far.shownNear && !R.far.shownFar, `a speaker 20 m off shows its bubble (${R.far.shownNear}), 30 m off it is hidden (${R.far.shownFar})`);
  ok(R.offscreen.on && !R.offscreen.off, `on screen it shows (${R.offscreen.on}); turned away (behind the camera) it is hidden (${R.offscreen.off})`);
});
T('nowind', R => {
  ok(!R.hasSetGuide && R.streak === 0 && R.windTurn < 0.05, `hold G for 2 s: no guide API (${R.hasSetGuide}), ${R.streak} streak leaves, the wind turned ${R.windTurn} rad (ambient only)`);
  ok(R.grassSway, `the ambient wind still sways: angle ${R.ang0} -> ${R.ang1}, gust ${R.gust0} -> ${R.gust1}`);
  ok(!R.hintEl && !R.hintText, `the place card has no G line (${R.hintEl}) and no gust hint in the strings (${R.hintText})`);
});

// shots: docs/cards/shots-o3/after-<name>-<size>.png
if (cases.includes('shots')) {
  const dir = path.join(root, 'docs', 'cards', 'shots-o3'); fs.mkdirSync(dir, { recursive: true });
  for (const n of ['bump', 'fall']) { const png = path.join(dir, `after-${n}-${size}.png`), r = runCase('shot-' + n, png); ok(!!r.R && r.clean && fs.existsSync(png), `shot ${path.basename(png)} ${JSON.stringify(r.R)}`); }
}

server?.kill();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
