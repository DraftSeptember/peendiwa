// N3 (climbing feel: match, chalk, shake) and N5 (belaying Nok on the island, the free belay camera): node scripts/n3Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5203 (and stopped again).
//      N3_SIZES=1180x820,1920x1080 (default)   N3_NOREG=1 skips the regression runs (gi3b1Checks, gi4Checks, which also build the bundle and check JS <= 320 KB gzip).
// Browser cases are in scripts/n3Browser.js (one case per headless Edge run through scripts/g7Shot.mjs); shots go to docs/cards/shots-n3/<case>-<W>x<H>.png.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const sizes = (process.env.N3_SIZES || '1180x820,1920x1080').split(','), shotDir = path.join(root, 'docs', 'cards', 'shots-n3');
fs.mkdirSync(shotDir, { recursive: true });

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5203; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'n3-')), browser = fs.readFileSync(path.join(root, 'scripts', 'n3Browser.js'), 'utf8');
// one case in one Edge run: returns { R (the case's JSON), errors (page errors line ok), out }
function runCase(c, size, shot) {
  const f = path.join(tmp, 'case.js'); fs.writeFileSync(f, `const CASE = ${JSON.stringify(c)};\n${browser}`);
  const out = shot ? path.join(shotDir, `${shot}-${size}.png`) : '-';
  const b = run(['scripts/g7Shot.mjs', size, out, f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '500' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported by the caller */ }
  return { R, clean: lines.some(l => l.trim() === 'errors: none'), out: R ? '' : b.stdout.slice(0, 500) + b.stderr.slice(0, 300), shot: shot && fs.existsSync(out) };
}
const near = (a, b, e) => Math.abs(a - b) <= e;
const good = r => r === 'great' || r === 'ok';

for (const size of sizes) {
  console.log(`\n== ${size}`);
  const T = (name, c, f) => { const r = runCase(c, size); ok(!!r.R, `${size} ${name}: browser run${r.R ? '' : ': ' + r.out}`); ok(r.clean, `${size} ${name}: 0 page errors`); if (r.R) f(r.R); };

  // ---- N3: match
  T('match', 'match', R => {
    const j = R.jug, c = R.crimp;
    ok(j.sameHold && j.slots[0] !== j.slots[1] && j.wide === 2, `match on a jug: both hands on hold ${j.id}, slots ${j.slots} (two halves, side by side)`);
    ok(near(j.rate, -8, 0.6) && j.drainKind === 'match', `matched jug rests: pump ${j.rate}/s (spec about -8/s), drain ${j.drain}/s as "${j.drainKind}", badge "${R.tag.badgeText}"`);
    ok(c.sameHold && c.wide === 1 && c.apart < 0.35, `match on a crimp: one slot, hands ${c.apart} m apart`);
    ok(near(c.ratio, 1.3, 0.05) && c.rate > c.rateWithoutExtra, `matched crimp costs more: ${c.rate}/s vs ${c.rateWithoutExtra}/s on the same grip without the match (x${c.ratio}, spec +30%), badge "${c.badgeText}"`);
    ok(R.freeHalf.slots[0] !== R.freeHalf.slots[1] && R.freeHalf.onJugBoth, `a hand aimed at the taken half of a big hold lands on the free half: slots ${R.freeHalf.slots}`);
    const T4 = R.tags;
    ok(T4[0].shown && T4[0].goneAfter && T4[1].shown && T4[2].shown && !T4[3].shown && T4[3].saved === 3, `"Match" tag on the first 3 climbs only (saved ${T4.map(t => t.saved)}), gone again after its time`);
  });

  // ---- N3: chalk
  T('chalk', 'chalk', R => {
    ok(near(R.seconds, 0.6, 0.05) && R.maxDipM >= 0.2 && R.nearestToBagM < 0.3, `chalk dip: ${R.seconds} s (spec 0.6), the hand travels ${R.maxDipM} m and comes within ${R.nearestToBagM} m of the bag`);
    ok(R.tint >= 0.9 && R.chalkedLeft > 25 && R.badge, `hand white (tint ${R.tint}), friction lasts (${R.chalkedLeft} s left), badge "${R.badgeText}"`);
    const ts = R.movesLog.map(m => m.tint); ok(R.movesLog.length >= 2 && R.movesLog.every(m => m.ok) && ts.every((t, i) => t < (i ? ts[i - 1] : R.tint)), `the tint fades over the next moves: ${R.tint} > ${ts.join(' > ')}`);
  });

  // ---- N3: shake
  T('shake', 'shake', R => {
    ok(R.shakeRange.x >= 0.15 && R.shakeRange.x >= 5 * Math.max(R.idleRange.x, 0.02), `shake vs idle: hand swing ${JSON.stringify(R.shakeRange)} m against ${JSON.stringify(R.idleRange)} m idle`);
    ok(R.kind === 'shake' && R.drain >= 10 && R.pumpAfter < R.pumpBefore - 15, `pump drains visibly: ${R.pumpBefore} -> ${R.pumpAfter} (${R.drainPerS}/s), drain "${R.kind}"`);
    ok(R.tick && R.trailLines > 0 && R.barColour === '#9bd36f', `green tick ${R.tick}, bar ${R.barColour}, ${R.trailLines} wiggle-trail segments`);
  });

  // ---- N5: belaying Nok on the island (the island versions of the B1 checks)
  for (const id of ['c1', 'lead1']) T(`belay ${id}`, `belay:${id}`, R => {
    ok(R.started && R.ended && R.mode === 'walk' && R.nokHere, `${id}: belay started from the pill, ended back in walk mode, Nok on the island`);
    ok(good(R.rate) && !R.fell && !R.alone && R.deck === 0 && R.run === 0, `${id}: a lazy-but-attentive belayer gets "${R.rate}" (${JSON.stringify(R.count)}), no fall, no deck`);
    ok(R.minHipsOverFloor > 0.3 && R.hudItemsMax <= 4, `${id}: hips never below ${R.minHipsOverFloor} m, at most ${R.hudItemsMax} HUD items at once`);
  });
  T('belay camera', 'belayCam', R => {
    ok(Math.abs(R.afterDrag.turned) > 3 && R.afterDrag.limitOld === null, `drag orbits freely: yaw turned ${R.afterDrag.turned} rad (the old camera stopped at +-1.3)`);
    ok(R.heldAfter4s.yawChange === 0, `no forced look-at or auto-return: yaw change over 4 s of belaying ${R.heldAfter4s.yawChange}, Nok ${R.afterDrag.nokOffCentreDeg} deg off the centre of the view`);
    ok(R.zoom.in[1] > R.zoom.in[0] && R.zoom.out[1] < R.zoom.out[0] && R.aboveGround > 0, `wheel zooms: ${R.zoom.in} then ${R.zoom.out} (limits ${R.zoom.min}..${R.zoom.max}), camera ${R.aboveGround} m above the ground`);
    ok(R.fallFrame.before === 0 && R.fallFrame.during > 0.3 && R.after.frame === 0, `the soft frame only while Nok falls: ${R.fallFrame.before} -> ${R.fallFrame.during} -> ${R.after.frame}`);
  });
  T('belay rules', 'belayRules', R => {
    ok(R.lazy.ended && R.lazy.rate === 'scary', `no input at all ends safely and rates "${R.lazy.rate}"`);
    ok(R.fallSoft.soft && !R.fallSoft.ground && R.fallNoBrake.run > 0 && !R.fallNoBrake.ground && !R.fallHard.soft && !R.fallHard.ground, `falls: soft ${R.fallSoft.soft}, no brake runs ${R.fallNoBrake.run}, hard ${!R.fallHard.soft}; the ground never reached (hips >= ${Math.min(R.fallSoft.minHipsOverFloor, R.fallNoBrake.minHipsOverFloor, R.fallHard.minHipsOverFloor)} m)`);
  });
  T('belay pill', 'pill', R => {
    ok(R.pill && /Belay Nok/.test(R.txt) && R.startedByKey && R.backToWalk, `pill "${R.txt}" on the route marker, key B starts the belay, stop returns to walk`);
    ok(R.nokHereCrags && !R.nokHereWoods && R.spots.join() === 'c1,c2,c3,c4,c5', `"Nok: On belay" line only where Nok is (crags ${R.nokHereCrags}, woods ${R.nokHereWoods}); Nok at ${R.spots}`);
  });

  // ---- shots
  const shots = [['match-jug', 'matchShot'], ['match-crimp', 'matchShot:crimp'], ['chalk-dip', 'chalkShot:dip'], ['chalk-puff', 'chalkShot:puff'], ['chalk-white', 'chalkShot:white'],
    ['shake-idle', 'shakeShot:idle'], ['shake-swing', 'shakeShot:shake'], ['belay-view', 'belayShot:view'], ['belay-orbit', 'belayShot:orbit'], ['belay-fall', 'belayShot:fall'], ['belay-rope-tight', 'belayShot:tight'], ['belay-rope-loose', 'belayShot:loose']];
  const got = []; for (const [n, c] of shots) { const r = runCase(c, size, n); got.push(r.shot && r.clean ? n : `${n}(!)`); }
  ok(got.every(n => !n.endsWith('(!)')), `shots in docs/cards/shots-n3/ at ${size}: ${got.join(' ')}`);
}
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });

// ---- regressions: the G-I3b1 and G-I4 checks still ALL OK (gi3b1Checks also builds the bundle: JS <= 320 KB gzip, the crags budget with Nok in it)
if (!process.env.N3_NOREG) {
  console.log('\n== regressions');
  for (const f of ['gi3b1Checks.mjs', 'gi4Checks.mjs']) {
    const r = run([`scripts/${f}`], { env: { ...process.env, ...(process.env.G7URL ? {} : { G7URL: '' }) } }), lines = r.stdout.trim().split('\n');
    const tail = lines.filter(l => /^(FAIL|ALL OK|\d+ FAILED)|JS \d|crags budget/.test(l.trim()));
    ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${tail.join(' | ').slice(0, 400)}`);
  }
}
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
