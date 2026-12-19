// B5 (the bugs left open by D1, F4 and M1; owner 2026-12-19): node scripts/b5Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug a dev server already running (else one on 5217) · B5_SIZES=1180x820,1920x1080 (default) · B5_ONLY=nok,rowboat,kayak,look,tight (by name: load, nok, ...)
// Each check failed on main 0b0dbdb and passes now (the numbers of that run are on the card, docs/cards/B5.md). Browser cases are in scripts/b5Browser.js, one headless Edge run each.
//   load     the first load (?debug, 1180x820) is 2.4 s or less (it was 2.6 s: the rock-ledge colliders were built inside it, not after it)
//   nok      Nok's slip comes after 40% of the route (the node part: for every route, every roll) and, in the game, she is 3+ m up when she slips at the earliest place
//   rowboat  getting into the rowboat and out of it at the mooring: no frame moves the figure more than 12 cm, it ends on the seat, the boat leaves after, you walk to the shore
//   kayak    getting into a kayak and out of it at the Azure dock: the same
//   look     the Look button of d1..d7 is on the buoy's label, and key L: the camera looks at the face, L again: you are swimming where you were
//   tight    a friend's rope with no slack stops the climber's hands (above the hold they are on); with slack they go on
// (The friend's name against the "Clipping!" bubble is measured in scripts/m1Checks.mjs -> m1Net.mjs, on the belayer's screen of a real two-page run.)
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
const sizes = (process.env.B5_SIZES || '1180x820,1920x1080').split(','), only = (process.env.B5_ONLY || '').split(',').filter(Boolean), want = n => !only.length || only.includes(n);

// ---- node: where Nok may slip
if (want('nok')) {
  const { slipAt } = await import('../src/climb/nokPlan.js').catch(() => ({}));
  const island = JSON.parse(fs.readFileSync(path.join(root, 'src/data/island.json'), 'utf8')), holds = [39, 46, 43, 50, 57, 49, 70];   // d1..d7 (gi3b2Checks prints these)
  const old = (n, r) => 3 + Math.floor(r * Math.max(1, n - 8));
  const rolls = Array.from({ length: 101 }, (_, i) => i / 100), pick = f => holds.flatMap(n => rolls.map(r => f(n, r)));
  ok(typeof slipAt === 'function', 'src/climb/nokPlan.js exports slipAt(n, roll)'); void island;
  if (slipAt) {
    const worst = holds.map(n => ({ n, lo: Math.min(...rolls.map(r => slipAt(n, r))), hi: Math.max(...rolls.map(r => slipAt(n, r))) })), before = Math.min(...pick(old));
    ok(worst.every(w => w.lo >= Math.max(14, Math.ceil(w.n * 0.4)) && w.hi <= w.n - 6), `her slip is at hold ${worst.map(w => `${w.lo}-${w.hi} of ${w.n}`).join(' · ')} (the earliest was hold ${before} before: 2-4 hand moves, a metre up)`);
  }
}

// ---- the browser cases
let server = null, url = process.env.G7URL;
const browserNames = ['load', 'nok', 'rowboat', 'kayak', 'look', 'tight'].filter(want);
if (!url && browserNames.length) {
  const port = 5217; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'b5-')), browser = fs.readFileSync(path.join(root, 'scripts', 'b5Browser.js'), 'utf8');
function runCase(c, size) {
  const f = path.join(tmp, 'case.js'); fs.writeFileSync(f, `const CASE = ${JSON.stringify(c)};\n${browser}`);
  const b = run(['scripts/g7Shot.mjs', size, '-', f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '400' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  return { R, clean: lines.some(l => l.trim() === 'errors: none'), out: R ? '' : b.stdout.slice(0, 500) + b.stderr.slice(0, 300) };
}
const STEP = 0.12;   // m: the most a figure may move in one frame while it gets on or off a boat (a walk is 4 cm, the rowing boat 7 cm)
for (const size of sizes) {
  if (!browserNames.length) break;
  console.log(`\n== ${size}`);
  const T = (name, f) => { if (!want(name)) return; const r = runCase(name, size); ok(!!r.R, `${size} ${name}: browser run${r.R ? '' : ': ' + r.out}`); ok(r.clean, `${size} ${name}: 0 page errors`); if (r.R) f(r.R); };
  T('load', R => ok(R.first <= 2400, `${size} first load ${R.first} ms (limit 3000; this check holds it to 2400 for the slow rounds of a busy machine; before B5: 2.6-3.1 s here, the rock-ledge colliders were built inside it) · island files ${R.data} ms, first frame started at ${R.marks['boot:start']} ms, shaders ${R.marks['boot:draw'] - R.marks['boot:logic']} ms`));
  T('nok', R => ok(R.falls === 1 && R.gain >= 3 && R.holds >= 14, `${size} Nok slips at the earliest place the game allows: ${R.route} hold ${R.holds} of ${R.n}, hips ${R.gain} m up, after ${R.sec} s (needs 3 m)`));
  T('rowboat', R => {
    ok(R.board && R.far > 4 && R.mode === 'out' && R.seatErr < 1 && R.on.maxPos <= STEP && R.on.maxHips <= STEP * 1.5, `${size} into the rowboat from ${R.far} m: most in one frame ${R.on.maxPos} m (hips ${R.on.maxHips} m), ${R.on.sec} s to row out, ${R.seatErr} m from the boat (limit ${STEP})`);
    ok(R.backMode === 'none' && R.back.maxPos <= STEP && R.back.maxHips <= STEP * 1.5 && R.ledge > 0, `${size} out of the rowboat: most in one frame ${R.back.maxPos} m (hips ${R.back.maxHips} m), ${R.back.sec} s, standing on the shore at ${R.at}`);
  });
  T('kayak', R => {
    ok(R.board && R.state.on && !R.state.boarding && R.on.maxPos <= STEP && R.on.maxHips <= STEP * 1.5, `${size} into a kayak from ${R.near} m: most in one frame ${R.on.maxPos} m (hips ${R.on.maxHips} m), ${R.on.sec} s, seated and paddling (limit ${STEP})`);
    ok(R.canLand && R.land && R.landed && R.off.maxPos <= STEP && R.off.maxHips <= STEP * 1.5, `${size} out of the kayak at the dock: most in one frame ${R.off.maxPos} m (hips ${R.off.maxHips} m), ${R.off.sec} s, on the dock at ${R.at}`);
  });
  T('look', R => ok(R.route === 'd3' && R.tag && R.pills >= 1 && R.mode === 'inspect' && R.swimming === 'swim' && R.moved0 < 0.3 && R.back === 'walk' && R.swimBack === 'swim' && R.moved < 0.5, `${size} Look on d3's buoy: label ${R.tag}, ${R.pills} Look button(s), L -> mode ${R.mode}, the swimmer waits (${R.moved0} m), L again -> ${R.back}, still swimming ${R.swimBack}, ${R.moved} m from where it was`));
  T('tight', R => ok(R.tight.flag === true && R.tight.top <= 1 && R.tight.fail && R.open.flag === false && R.open.stopped === 14 && R.open.top >= 13, `${size} a tight rope (no slack): the hands stay on hold ${R.tight.top} (${R.tight.fail}); with slack given they reach hold ${R.open.top} (${R.open.stopped ? 'stopped at ' + R.open.stopped : R.open.fail})`));
}
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
