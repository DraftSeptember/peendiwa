// M1 (belay for a friend): node scripts/m1Checks.mjs
// Part 1, belaying Nok on the reworked belay (climb/belay.js + climb/nokSource.js): every draw clipped on two lead lines of the crags and on the Camp Pillar, the signal before a clip,
// the catch (soft / hard / late / no brake, the step in and the lift), the belay buttons on the route signs, and the JS loaded at start.
// (The card names "2 L6 lines": the island has no roof lines, so the two longest crag lines, c4 and c5, stand in for them. scripts/b1Checks.js was written for the old world and cannot run on
// the island: the island versions of those criteria are in n3 and n12, and the hop rule is checked again here.)
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5211 (and stopped again).
//      M1_SIZES=1180x820,1920x1080 (default) · M1_ONLY=catch,sign (cases by name) · M1_NOBUILD=1 skips the size check.
//      M1_BEFORE=1 takes only the "before" pictures: main as it was before this card (15b7f16), unpacked into .cache/m1-before and served on port 5212.
// Browser cases are in scripts/m1Browser.js (one case per headless Edge run through scripts/g7Shot.mjs); shots go to docs/cards/shots-m1/.
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { runNet } from './m1Net.mjs';
import { createRooms } from './netRelay.mjs';
import { clean, cleanName, cleanCode } from '../src/net/protocol.js';
import { createTracker, createSender, viewLag, unpack } from '../src/net/snapshots.js';
import { openTransport } from '../src/net/transport.js';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const sizes = (process.env.M1_SIZES || '1180x820,1920x1080').split(','), only = (process.env.M1_ONLY || '').split(',').filter(Boolean), shotDir = path.join(root, 'docs', 'cards', 'shots-m1');
fs.mkdirSync(shotDir, { recursive: true });

// ---- part 2 without a browser: the door for what comes from the other machine, the relay's rooms, the predictor
if (!process.env.M1_BEFORE && (!only.length || only.includes('unit'))) {
  const good = { k: 's', t: 1000, n: 1, m: 'climb', r: 'c4', p: Array(45).fill(100), c: { ph: 'climb', cl: [0], wc: -1, ck: '', hg: false, sn: false, fn: 0, ta: 0, la: 0, f: null }, b: null };
  const bad = [null, 1, 'x', [], {}, { ...good, t: NaN }, { ...good, m: 'fly' }, { ...good, r: '<b>' }, { ...good, p: Array(44).fill(0) }, { ...good, p: [...good.p.slice(1), 1e9] }, { ...good, c: { ...good.c, cl: Array(99).fill(0) } }, { ...good, b: { st: 'x' } }, { k: 'hi', name: '' }, { k: 'pong', t0: 1 }];
  const extra = clean({ ...good, evil: '<img>' });
  ok(!!clean(good) && !!extra && !('evil' in extra) && bad.every(x => clean(x) === null), `messages: a good one passes (unknown fields dropped), ${bad.length} bad ones do not`);
  ok(cleanName('  a\u2028b\u0000c' + 'd'.repeat(30)) === 'abc' + 'd'.repeat(13) && cleanCode(' abcde ') === 'ABCDE' && cleanCode('ABC0O') === '' && cleanCode('<b>ab') === '', 'names are cut to 16 characters without control characters; codes are 5 of the clear letters');
  const out = [], r = createRooms((c, m) => out.push([c, m.ev, m.why ?? m.there ?? m.code ?? m.d]));
  r.handle('a', { op: 'create' }); const code = out[0][2]; r.handle('b', { op: 'join', code }); r.handle('c', { op: 'join', code }); r.handle('c', { op: 'join', code: 'ZZZZZ' }); r.handle('a', { op: 'data', d: 7 }); r.handle('a', { op: 'data', d: 'y'.repeat(9000) }); r.handle('c', { op: 'data', d: 8 }); r.drop('b'); r.drop('a');
  const log = out.map(x => x.join(':')).join(' ');
  ok(cleanCode(code) === code && log === `a:room:${code} b:room:${code} a:peer:true b:peer:true c:error:full c:error:nocode b:data:7 a:peer:false` && r.size === 0, `relay: rooms of two by code, a third and a wrong code refused, an oversize message and an outsider's dropped, an empty room closed`);
  const tr = createTracker(), at = t => Array.from({ length: 45 }, (_, i) => (i % 3 === 0 ? 3 * t / 1000 : 1)); let worst = 0;
  for (let now = 0, sent = 0; now < 4000; now += 16) { while (sent <= now - 150) { if (Math.sin(sent * 7.7) > -0.9) tr.push(sent, at(sent)); sent += 66; } const q = tr.sample(now, 0.016); if (q && now > 1000) worst = Math.max(worst, Math.abs(q[9] - 3 * now / 1000)); }
  ok(worst <= 0.15, `prediction: at 3 m/s, 150 ms late and some lost, at most ${worst.toFixed(3)} m out`);
  ok(openTransport() === null && openTransport('vite') === null && openTransport('p2p') === null, 'with no way to a friend the transport says null (the button is then not shown)');
  {   // the sender and the buffered view together, on a made-up climb: a move every 0.7 s, a lead fall, and one time put 20 m away; 150 ms line (+ 0..16 ms), 5 % lost
    let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, ease = x => x * x * (3 - 2 * x);
    const hips = ms => { const s = ms / 1000, step = Math.floor(s / 0.7), in1 = ease(Math.min(1, (s / 0.7 - step) / 0.45)); let y = 1 + 0.35 * (step + in1), x = 0.25 * Math.sin((step + in1) * 2.1);
      if (s > 6 && s < 9) { const tau = s - 6, top = 1 + 0.35 * 9; y = tau < 0.7 ? top - 4.9 * tau * tau : top - 4.9 * 0.49 + 0.25 * (1 - Math.exp(-(tau - 0.7) * 3)); x = 0.25 * Math.sin(9 * 2.1) * Math.exp(-tau); } if (s >= 12) y += 20; return [x, y, 0]; };
    const cm = ms => { const h = hips(ms); return Array.from({ length: 45 }, (_, i) => Math.round(h[i % 3] * 100)); };
    const sender = createSender(15), view = createTracker(), air = [], err = [], ages = []; let lag = 0, line = 0.05, frames = 0;
    for (let now = 0, f = 0; now < 16000; now = ++f * 1000 / 60) {
      for (const s of sender.feed(now, cm(now))) if (rnd() > 0.05) air.push({ at: now + 150 + rnd() * 16, ...s });
      for (let i = 0; i < air.length;) if (air[i].at <= now) { const m = air.splice(i, 1)[0]; line += ((now - m.t) / 1000 - line) * ((now - m.t) / 1000 > line ? 0.3 : 0.05); view.push(m.t, unpack(m.p)); } else i++;
      lag = viewLag(lag, line, true, 1 / 60); const q = view.sample(now, 1 / 60, lag); if (!q || now < 2000) continue;
      const T = now - lag * 1000, k = Math.floor(T * 60 / 1000), u = T * 60 / 1000 - k, a = hips(k * 1000 / 60), b = hips((k + 1) * 1000 / 60);   // the sender's screen at T: between its two frames round T
      const far = v => Math.hypot(q[9] - v[0], q[10] - v[1], q[11] - v[2]), jump = Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.35; err.push(jump ? Math.min(far(a), far(b)) : far(a.map((v, i) => v + (b[i] - v) * u))); ages.push(now - T); frames++;
    }
    const s = [...err].sort((a, b) => a - b), p95 = s[Math.floor(s.length * 0.95)], max = s[s.length - 1];
    ok(frames > 700 && p95 <= 0.15 && max <= 0.5 && Math.max(...ages) <= 300, `buffered view on a made-up climb (moves, a fall, a 20 m jump): p95 ${p95.toFixed(3)} m, at most ${max.toFixed(3)} m, ${Math.round(Math.max(...ages))} ms behind at most (limits 0.15, 0.5, 300)`);
  }
}

// ---- the bundle: JS loaded at start (index.html's script and its static imports)
if (!process.env.M1_NOBUILD && !process.env.M1_BEFORE && !only.length) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'm1-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gz = list => list.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length, 0) / 1024;
  const kb = gz(js.filter(f => startJs.has(f))), lazy = js.filter(f => !startJs.has(f));
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip, lazy ${gz(lazy).toFixed(2)} KB in ${lazy.length} file(s) (limit 320)${r.status ? '\n' + r.stderr : ''}`);
}

const browserWanted = !(only.length && only.every(x => x === 'unit'));
// (M1_BEFORE: no checks of this build, only the old one's pictures)
let server = null, url = process.env.G7URL;
if (!url && browserWanted) {
  const port = 5211; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm1-')), browser = fs.readFileSync(path.join(root, 'scripts', 'm1Browser.js'), 'utf8');
function runCase(c, size, shot) {
  const f = path.join(tmp, 'case.js'); fs.writeFileSync(f, `const CASE = ${JSON.stringify(c)};\n${browser}`);
  const out = shot ? path.join(shotDir, `${shot}-${size}.png`) : '-';
  const b = run(['scripts/g7Shot.mjs', size, out, f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '500' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported by the caller */ }
  return { R, clean: lines.some(l => l.trim() === 'errors: none'), out: R ? '' : b.stdout.slice(0, 600) + b.stderr.slice(0, 300), shot: shot && fs.existsSync(out) };
}
const want = name => !only.length || only.includes(name);

if (process.env.M1_BEFORE) {   // the same three moments as the "after" pictures, on the old belay
  const old = path.join(root, '.cache', 'm1-before'), port = 5212; fs.mkdirSync(old, { recursive: true });
  const git = spawnSync('git', ['archive', '-o', '.cache/m1-before/old.tar', '15b7f16', 'src', 'public', 'scripts', 'index.html', 'vite.config.js', 'package.json'], { cwd: root }), unpacked = spawnSync('tar', ['-xf', 'old.tar'], { cwd: old });   // (relative names: a tar from Git reads "C:" as a host)
  if (git.status || unpacked.status) { ok(false, `could not unpack the old build: ${git.stderr}${unpacked.stderr}`); process.exit(1); }
  server?.kill(); await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: old, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
  for (const size of sizes) for (const k of ['clip', 'catch', 'hang']) { const r = runCase(`shot:${k}`, size, `before-${k}`); ok(r.shot && r.clean && !!r.R, `before-${k}-${size}.png${r.R ? '' : ': ' + r.out}`); }
  server.kill(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(fail ? `${fail} FAILED` : 'ALL OK'); process.exit(fail ? 1 : 0);
}

for (const size of browserWanted ? sizes : []) {
  console.log(`\n== ${size}`);
  const T = (name, c) => { const r = runCase(c, size); ok(!!r.R, `${size} ${name}: browser run${r.R ? '' : ': ' + r.out}`); ok(r.clean, `${size} ${name}: 0 page errors`); return r.R; };

  if (want('clipAll')) for (const id of ['c4', 'c5', 'lead1']) {
    const R = T(`clip all ${id}`, `clipAll:${id}`); if (!R) continue;
    ok(R.ok && R.ended && R.mode === 'walk' && R.clipped === R.bolts && R.sent, `${id}: ${R.clipped} of ${R.bolts} draws clipped, anchor reached, down, back to walking (${R.good} clips with rope in time)`);
    ok((R.rate === 'great' || R.rate === 'ok') && R.rateShown === true && !R.alone && R.run === 0 && R.minOver > 0.3, `${id}: rating "${R.rate}" and its line on screen "${R.rateText}"${R.rateShown ? '' : ` NOT SHOWN (${R.bubble}; alone ${R.alone}, run ${R.run})`}, hips never under ${R.minOver} m`);
  }
  if (want('signal')) {
    const R = T('clip signal', 'signal:c4');
    if (R) ok(R.sig >= 0.9 && R.sinkM >= 0.04 && R.headDropM >= 0.08 && R.headToYouM >= 0.06 && R.handUnderKnotM >= 0.08 && R.sigAfter === 0,
      `before a clip she shows it: hips sink ${R.sinkM} m, head ${R.headDropM} m down and ${R.headToYouM} m towards you, the hand goes ${R.handUnderKnotM} m under the knot first; gone after the clip (${R.sigAfter}); ${R.samples} frames of the reach`);
  }
  if (want('catch')) {
    const F = {}; for (const k of ['right', 'none', 'early', 'late', 'nobrake', 'small']) F[k] = T(`catch ${k}`, `catch:${k}`);
    if (Object.values(F).every(x => x && x.ok && x.forced)) {
      const row = k => `${k}: fall ${F[k].dropM} m, soft ${F[k].soft}, lifted ${F[k].liftM} m`;
      ok(F.right.soft && !F.none.soft && !F.early.soft && !F.late.soft && !F.nobrake.soft, `the soft catch needs the tap on time (${['right', 'none', 'early', 'late', 'nobrake'].map(k => `${k} ${F[k].soft}`).join(', ')})`);
      ok(F.nobrake.run === 1 && F.right.run === 0 && F.right.dropM >= F.none.dropM - 0.01 && F.nobrake.dropM > F.none.dropM + 0.5, `fall distance differs as before: soft ${F.right.dropM} m, hard ${F.none.dropM} m, no brake ${F.nobrake.dropM} m`);
      ok(F.none.dropM >= 3 && F.none.liftM >= 0.2 && F.nobrake.liftM >= 0.2 && F.late.liftM >= 0.2, `a fall of 3 m or more lifts you off your feet by at least 0.2 m (${row('none')}; ${row('nobrake')})`);
      ok(F.small.dropM < 1.5 && F.small.liftM < 0.05, `a small fall does not (${row('small')})`);
      ok(F.right.stepM >= 0.2 && F.right.stepM >= F.none.stepM + 0.15 && Math.abs(F.right.after) < 0.05, `the soft catch shows on the belayer: a step of ${F.right.stepM} m in to the wall (hard catch ${F.none.stepM} m), back down after (${F.right.after} m)`);
      ok(Object.values(F).every(x => !x.ground && x.lowest > 0.3), `never the ground (lowest hips ${Math.min(...Object.values(F).map(x => x.lowest))} m)`);
    } else ok(false, `${size} catch: the forced falls did not all happen (${JSON.stringify(F)})`);
  }
  if (want('sign')) {
    const R = T('route signs', 'sign');
    if (R) {
      const ids = R.lines.map(l => l.id).sort().join();
      ok(ids === 'c1,c2,c3,c4,c5' && R.lines.every(l => l.button && !l.disabled && l.on && l.took === l.id && l.climbing && l.back === 'walk'), `each crag line is chosen from its face's sign and Nok climbs that one (${R.lines.map(l => `${l.face}:${l.id}>${l.took}`).join(' ')})`);
      ok(R.lead1Pill === 'lead1', `the Camp Pillar has no sign: its "Belay Nok" pill / key B starts it (${R.lead1Pill})`);
      ok(R.small >= 44 && R.offScreen === 0, `sign buttons ${Math.round(R.small)} px high or more, all on the screen`);
    }
    const Q = T('route signs, Nok resting', 'sign:tired');
    if (Q) ok(Q.lines.length === 5 && Q.lines.every(l => l.button && l.disabled && !l.on), `after a Scary belay the sign says she rests and nothing starts ("${Q.lines[0]?.text}")`);
  }
  if (want('net')) await runNet({ url, size, ok, shotDir });
  if (!only.length || only.includes('shot')) {
    const got = []; for (const [n, c] of [['after-clip', 'shot:clip'], ['after-catch', 'shot:catch'], ['after-hang', 'shot:hang'], ['sign', 'signShot']]) { const r = runCase(c, size, n); got.push(r.shot && r.clean && r.R ? n : `${n}(!)`); }
    ok(got.every(n => !n.endsWith('(!)')), `shots in docs/cards/shots-m1/ at ${size}: ${got.join(' ')}`);
  }
}
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
