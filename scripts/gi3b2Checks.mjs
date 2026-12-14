// G-I3b2 checks (deep water solo at Azure + the rowboat): node scripts/gi3b2Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5199 (and stopped again). SIZES=1180x820 to run one size only.
// 1 the json checks (gi1Check, gi2Check) · 2 JS <= 320 KB gzip in a real build · 3 in headless Edge at 1180x820 and 1920x1080 (scripts/gi3b2Browser.js through g7Shot.mjs): the 7 routes d1..d7 topped by
//   climbDriver, the top waits for the jump, the jump and a fall end in a splash and a swim to a rope ladder (<= 20 s) and out on the ledge, the boat (pill, row out, watch with the free camera, Nok's laps,
//   the cheer, swim to the wall, row back), EN and TH, <= 100 calls and <= 120k tris at the cliffs and on the boat, 0 page errors · 4 the shots in docs/cards/shots-gi3b2/.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const SIZES = (process.env.SIZES || '1180x820,1920x1080').split(',');

// 1 the node checks
for (const f of ['gi1Check.mjs', 'gi2Check.mjs']) { const r = run([`scripts/${f}`]); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim()}`); }

// 2 the bundle
if (!process.env.NOBUILD) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'gi3b2-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gzk = fs_ => fs_.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024;
  const kb = gzk(js.filter(f => startJs.has(f))), lazyKb = gzk(js.filter(f => !startJs.has(f))), lazyN = js.filter(f => !startJs.has(f)).length;
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip in ${js.length - lazyN} file(s), lazy ${lazyKb.toFixed(2)} KB in ${lazyN} (limit 320, was about 310)${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 3 the game in headless Edge
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5199; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const shotDir = path.join(root, 'docs', 'cards', 'shots-gi3b2'); fs.mkdirSync(shotDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gi3b2-shots-'));
// the shots: one fresh page each (a body that has `g = __game`; returns a little JSON)
const PRE = `const step = n => g.step(n, 1 / 60), D = g.dws; const key = c => dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); g.goto('azure'); step(30); g.flushExtras(true); step(10);\n`;
const SHOTS = {
  ledge: PRE + `g.teleport(251, 140, Math.PI); g.cam.st.yaw = Math.PI * 0.93; g.cam.st.pitch = 0.07; step(80); return { near: g.nearMarker() };`,
  routeMarker: PRE + `const m = g.azSet.routes.find(r => r.id === 'd3').marker; D.startSwim(m.x + 1.6, m.z, -Math.PI / 2, 'exit'); g.cam.st.yaw = -Math.PI / 2; g.cam.st.pitch = 0.1; step(80); return { near: g.nearMarker() };`,
  boat: PRE + `g.cam.st.yaw = 0.35; g.cam.st.pitch = 0.1; step(60); return { pill: D.boatPill.visible, can: D.canBoard() };`,
  out: PRE + `D.board(); step(60 * 26); return { mode: D.mode, bar: D.st.bar };`,
  watch: PRE + `D.board(); step(60 * 26); D.watchStart(); let n = 0; for (; n < 60 * 60 && !(D.npcOn && (g.climb.S.hands.L.hold?.i ?? 0) >= 12); n++) step(1); key('KeyH'); step(30); return { mode: D.mode, route: D.npc.route, hold: g.climb.S.hands.L.hold?.i, emote: D.emote.visible, sec: n / 60 };`,
  swim: PRE + `D.startSwim(262, 74, Math.PI * 1.5, 'fall'); step(150); return { mode: D.mode, hint: D.st.hint };`,
  top: PRE + `await window.__climbDriver.run('d1', { preset: 'fast' }); step(40); return { phase: g.climb.phase, bar: D.st.bar, hint: D.st.hint };`,
  splash: PRE + `await window.__climbDriver.run('d2', { preset: 'fast' }); key('Space'); let n = 0; for (; n < 600 && !(D.st.splashes > 0); n++) step(1); step(12); return { splashes: D.st.splashes, sec: n / 60 };`,
};
const shotRes = {}; let allErrs = true;
for (const size of SIZES) {
  const b = run(['scripts/g7Shot.mjs', size, '-', 'scripts/gi3b2Browser.js'], { env: { ...process.env, G7URL: url, G7TIMEOUT: '540' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 600) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300));
  if (R) {
    ok(R.ids.join() === 'd1,d2,d3,d4,d5,d6,d7' && R.cliffs >= 4, `${size} routes ${R.routes.map(r => `${r.id} ${r.grade} ${r.holds} holds`).join(' · ')}; ${R.cliffs} faces; ${R.ladders} rope ladders`);
    ok(R.routes.every(r => r.dws && r.bolts === 0) && R.noRope && R.markersInWater, `${size} deep water routes: no bolts, no rope, every start buoy in deep water (D1; x ${R.routes.map(r => r.markerX).join(', ')})`);
    for (const t of R.tops) ok(t.done && t.ticked && t.phase === 'top' && t.stillTop && t.pill.join() === 'jump' && t.inWater && t.fromTop === 'jump' && t.splashes >= 1 && t.out && t.outSec <= 20 && t.ledgeErr < 0.5 && t.onLedge && t.walk, `${size} ${t.id} ${t.grade}: topped (${t.tries} ${t.tries > 1 ? 'tries' : 'try'}) and ticked, waits on the top holds, "Let go" jump from ${t.fellFrom} m: splash after ${t.toSwimSec} s, swim to a ladder and out in ${t.outSec} s, on the ledge`);
    for (const f of R.falls) ok(f.splashes >= 1 && f.toSwimSec <= 6 && f.out && f.outSec <= 20 && f.ledgeErr < 0.5 && f.again, `${size} ${f.id}: a fall from ${f.fromY} m (Esc at hold ${f.stopped}): splash, swim ${f.outSec} s (limit 20), out on the ledge, the route climbed again`);
    const B = R.boat;
    ok(B.pillAtStart && B.pillText === 'Take the boat' && !B.far && B.boarded, `${size} boat: pill "${B.pillText}" at the mooring, not far from it, boarded`);
    ok(B.mode === 'out' && B.rowSec > 5 && B.rowSec <= 40 && B.bar.join() === 'watch,swim,back' && B.heroOnBoat < 1 && B.drift > 0.3, `${size} rowed out in ${B.rowSec} s to ${B.boatAt}, pills ${B.bar}, you are in the boat (${B.heroOnBoat} m from it), it drifts ${B.drift} m in 5 s`);
    ok(B.watch.mode === 'watch' && B.watch.orbit && B.watch.moved > 2 && B.watch.bar.join() === 'cheer,swim,stop', `${size} Watch: the free orbit camera (a drag moved it ${B.watch.moved} m), pills ${B.watch.bar}`);
    ok(B.npc.started === 1 && B.npc.maxY - B.npc.y0 > 3 && B.npc.grips > 8 && B.npc.tops + B.npc.falls >= 1, `${size} Nok climbs ${B.npc.route} while you watch: hips ${B.npc.y0} m to ${B.npc.maxY} m, ${B.npc.grips} hand moves, ${B.npc.falls ? 'came off' : 'topped out'} after ${B.npc.sec} s`);
    ok(B.npcTop && B.npcTop.tops >= 1 && B.npcTop.splash, `${size} Nok tops out and dives (${B.npcTop?.sec} s, splash ${B.npcTop?.splash})`);
    ok(B.cheer.emote && B.cheer.text === 'Go, go!' && B.cheer.thanks && B.cheer.thanksText === 'Thanks!' && B.cheer.gone && B.cheer.saved === 1, `${size} Cheer (H): "${B.cheer.text}" bubble, her answer "${B.cheer.thanksText}", both gone after, counted ${B.cheer.saved} in the save`);
    ok(B.back.mode === 'none' && B.back.onLedge && B.back.sec <= 40, `${size} Row back: ${B.back.sec} s, standing on the ledge at ${B.back.at}`);
    ok(B.boarded2 && B.swim.out && B.swim.onLedge && B.swim.sec <= 30, `${size} Swim to the wall from the boat: in the water ${B.swim.at}, to a ladder and out in ${B.swim.sec} s; the boat went home (${B.swim.boat})`);
    ok(R.langOk, `${size} EN/TH: pills ${R.lang.en.pills} / ${R.lang.th.pills}; boat "${R.lang.en.boat}" / "${R.lang.th.boat}"; hint "${R.lang.th.hint}"`);
    ok(R.budgetOk, `${size} budget: ${R.budget.map(b => `${b.name} ${b.calls} calls ${(b.tris / 1000).toFixed(1)}k`).join(', ')} (max 100 calls, 120k tris, shadows included)`);
    ok(R.final.mode === 'none' && R.final.phase === 'idle', `${size} ends standing: ${JSON.stringify(R.final)}`);
  }
  // 4 the shots
  for (const [name, body] of Object.entries(SHOTS)) {
    const f = path.join(tmp, name + '.js'), png = path.join(shotDir, `${name}-${size}.png`); fs.writeFileSync(f, body);
    const s = run(['scripts/g7Shot.mjs', size, png, f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '200' } }), sl = s.stdout.trim().split('\n'); let o = null; try { o = JSON.parse(sl[0]); } catch { /* below */ }
    shotRes[`${name}-${size}`] = o; if (!sl.some(l => l.trim() === 'errors: none')) { allErrs = false; console.log(`shot ${name}-${size}: ${s.stdout.slice(0, 500)}`); }
  }
}
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
ok(allErrs && Object.values(shotRes).every(Boolean), `shots in docs/cards/shots-gi3b2: ${Object.keys(shotRes).join(', ')} (0 page errors)`);
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
