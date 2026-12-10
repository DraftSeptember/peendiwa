// N16 checks (the training corner and the massage hut at Basecamp): node scripts/n16Checks.mjs [--sizes 1180x820,1920x1080] [--no-shots]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5199 (and stopped again).
// 1 a real build: JS at start <= 320 KB gzip, the training chunk lazy (not in the start JS).
// 2 at each size (EN), through g7Shot.mjs with FREEZE=1 and a fresh save, the body below:
//   - the props and the three circuits are there; Basecamp's budget (12 spots x 8 views: <= 100 calls, <= 120k tris, shadows included);
//   - each pill shows at its spot and a click at its centre does its thing; the panel's close button can be hit, Esc closes it, J swaps it for the journal (one panel at a time);
//   - the hangboard: three reps held with Space -> max stamina +2, saved (train.hang), the climb reads it (coreMax), a second session the same day gains nothing, a lost one says try again;
//   - the campus ladder: six taps on the beat -> dyno reach +1.5 cm, saved, the climb reads it (dynoAdd);
//   - the system wall: circuit 1 climbed for real (climbDriver) -> its time saved and shown;
//   - the massage: with 0 coins it says how many you need and takes nothing; with coins: the warm scene, coins -4, the day's pops and sessions gone, "Loose" saved and on the chip;
//     the mat leaves "Loose" as it is; the next climb runs at 0.9 pump cost (and its peak pump is lower), the chip says "this climb", the buff is used up; the mat then gives 0.95;
//   - the journal's Climber page shows the training section; no two HUD boxes overlap (chip, notes, pills, the corners); 0 page errors.
// 3 TH at 1180x820: the pills, the panel, the notes, the chip and the journal section in Thai.
// 4 shots: docs/cards/shots-n16/<state>-<size>.png (corner, hang, campus, wall, hut, scene, journal) and th-<state>-1180x820.png.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const SIZES = (arg('--sizes') || '1180x820,1920x1080').split(','), SHOTS = !process.argv.includes('--no-shots');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const shotsDir = path.join(root, 'docs', 'cards', 'shots-n16'); if (SHOTS) fs.mkdirSync(shotsDir, { recursive: true });

// 1 the bundle
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n16-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const imports = f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:^|[;\s])import\s*(?:[\w${}\s,*]+from\s*)?["']\.\/([^"']+\.js)["']/g)].map(m => m[1]);
  for (const f of [...startJs]) for (const q of [f, ...imports(f)]) if (!startJs.has(q)) { startJs.add(q); for (const z of imports(q)) startJs.add(z); }
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0);
  ok(r.status === 0 && kb <= 320, `build: JS at start ${kb.toFixed(2)} KB gzip (max 320)${r.status ? '\n' + r.stderr : ''}`);
  const tr = js.find(f => /^training-/.test(f)); ok(!!tr && !startJs.has(tr), `build: the training chunk is lazy (${tr} ${tr ? gz(tr).toFixed(2) + ' KB gzip' : 'missing'}, not in the start JS)`);
  fs.rmSync(out, { recursive: true, force: true });
}

// the body (runs in the page: g = __game)
const BODY = String.raw`
const res = [], ok = (c, m) => res.push([!!c, m]), step = (n, dt = 1 / 60) => g.step(n, dt), H = () => g.train.hud, sv = () => JSON.parse(localStorage.getItem('peendiwa.v1') || '{}');
const key = (code, type = 'keydown') => dispatchEvent(new KeyboardEvent(type, { code, key: code === 'Space' ? ' ' : code, bubbles: true }));
const vis = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
const hit = el => { el.scrollIntoView?.({ block: 'nearest' }); const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y); return !!e && (e === el || el.contains(e)); };
const click = el => { const r = el.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); (e && (e === el || el.contains(e)) ? el : null)?.click(); return !!e && (e === el || el.contains(e)); };
const pill = k => document.querySelector('.trainpill[data-k="' + k + '"]');
const toast = () => document.getElementById('traintoast'), chip = () => document.getElementById('trainbuff');
const goStand = k => { const s = g.train.stand(k); g.teleport(s.x, s.z, s.yaw); g.cam.st.yaw = s.yaw; step(8); };
const hook = () => g.train.hook, refresh = () => { hook().reset(); g.climb.refresh(); };
const W = innerWidth, Hh = innerHeight;
function overlaps() {   // the HUD boxes on screen: no two overlap (the corners' children, the pills, the notes)
  const els = [...document.querySelectorAll('#hud-tl>*, #hud-tr>*, #hud-bc>*, #hud-bl>*, .trainpill, .bub, #traintoast')].filter(e => vis(e) && !e.closest('.trb'));
  const R = els.map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width > 1 && r.height > 1), bad = [];
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const [a, p] = R[i], [b, q] = R[j]; if (a.contains(b) || b.contains(a)) continue; if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) bad.push((a.id || a.className.split(' ')[0]) + ' x ' + (b.id || b.className.split(' ')[0])); }
  const off = R.filter(([, r]) => r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > Hh + 1).map(([e]) => e.id || e.className.split(' ')[0]);
  return { bad, off, n: R.length };
}
const shot = {};   // the state the page is left in for the photo
if (LANG === 'th') { (await import('/src/data/lang.js')).setLang('th'); }
const T = (await import('/src/data/lang.js')).t;
for (let i = 0; i < 100 && !g.loadTrain; i++) await new Promise(r => setTimeout(r, 100));   // __game is there a moment before the island's last blocks
g.goto('camp'); step(5); await g.loadTrain(); step(10);
const TR = g.train;
ok(TR && TR.props?.isMesh && TR.circuits.length === 3, 'the props mesh and three circuits are there (' + (TR?.circuits.map(b => b.id + ' ' + b.grade + ' ' + b.holds.length + ' holds').join(', ')) + ')');
ok(TR.circuits.every(b => b.holds.length >= 5 && b.holds.length <= 8), 'the circuits are short: 5 to 8 holds each');
// ---- budget at Basecamp (shadows included), all of N16 on: 12 spots x 8 views
if (!SHOT || SHOT === 'all') {
  let mx = { calls: 0, tris: 0, at: '' };
  for (const [x, z] of [[20,172],[5,178],[29,176],[40,165],[-5,170],[45,182],[34.6,166],[36,175],[38,160],[14,166],[30,168],[41,176]]) for (let k = 0; k < 8; k++) {
    g.teleport(x, z, 0); g.cam.st.yaw = k * Math.PI / 4; step(4); g.draw(0); if (g.stats.tris > mx.tris) mx.at = x + ',' + z + ' view ' + k; mx.calls = Math.max(mx.calls, g.stats.calls); mx.tris = Math.max(mx.tris, g.stats.tris);
  }
  ok(mx.calls <= 100 && mx.tris <= 120000, 'Basecamp budget with N16: ' + mx.calls + ' calls (max 100), ' + (mx.tris / 1000).toFixed(1) + 'k tris (max 120k), worst at ' + mx.at);
}
// ---- the pills
const lab = { hang: T('trHang'), campus: T('trCampus'), hut: T('massageFor', 4), mat: T('trMat') };
for (const k of ['hang', 'campus', 'hut', 'mat']) { goStand(k); const p = pill(k); ok(vis(p) && p.textContent.includes(lab[k]) && TR.near === k, 'pill ' + k + ' at its spot: "' + (p?.textContent || '') + '"'); ok(vis(p) && hit(p), 'pill ' + k + ' can be hit'); }
if (SHOT === 'corner') { goStand('hang'); const s = g.train.stand('hang'); g.teleport(s.x + 2.2, s.z + 3, s.yaw); g.cam.st.yaw = s.yaw + 0.5; step(30); g.draw(0); return { res, shot: SHOT }; }

// ---- the hangboard
goStand('hang'); ok(click(pill('hang')) && H().isOpen && H().kind === 'hang', 'the Hangboard pill opens the hangboard game');
const back = document.getElementById('trainp'), x = back.querySelector('.closex'); ok(vis(x) && hit(x), 'its close button can be hit');
ok(document.querySelectorAll('.trb[style*="flex"], .n9b[style*="flex"]').length === 1 && !g.journal.open, 'one panel open');
{ const k = [...back.querySelectorAll('.trt, .trd, .trh, svg.trg, .trs, button.big, .tro button')].filter(vis).map(e => [e, e.getBoundingClientRect()]), bad = []; for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) { const p = k[i][1], q = k[j][1]; if (p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1) bad.push(k[i][0].className.baseVal ?? k[i][0].className); } ok(!bad.length && k.length >= 6, 'the panel: title, how-to, board, status and buttons, none over another (' + k.length + (bad.length ? '; OVERLAP ' + bad.join(', ') : '') + ')'); }
const c0 = (refresh(), g.climb.coreMax);
key('Space'); step(2); ok(H().game?.phase === 'hang', 'Space: hanging (' + H().game?.phase + ')');
if (SHOT === 'hang') { step(150); g.draw(0); return { res, shot: SHOT }; }
step(306); ok(H().game.ok === 1 && H().game.phase === 'rest', 'rep 1 held 5 s, now resting (' + H().game.ok + ', ' + H().game.phase + ')'); key('Space', 'keyup');
step(185); key('Space'); step(306); key('Space', 'keyup'); step(185); key('Space'); step(306); key('Space', 'keyup'); step(190);
const st = back.querySelector('.trs')?.textContent || '';
ok(H().game?.phase === 'done' && H().game.score === 3, 'three reps held: ' + st);
let tr = sv().train; refresh();
ok(tr?.hang?.days === 1 && tr.hang.best === 3 && st.includes(T('trGainCore', 2)), 'the gain is saved: hang ' + JSON.stringify(tr?.hang));
ok(g.climb.coreMax === c0 + 2, 'the climb reads it: max stamina ' + c0 + ' -> ' + g.climb.coreMax);
ok(sv().progress?.day?.sessions === 1, 'it counts as a training session (' + sv().progress?.day?.sessions + ')');
// a second session the same day: no gain; a lost one: try again
H().start(); H().input(true); step(306); H().input(false); step(185); H().input(true); step(306); H().input(false); step(185); H().input(true); step(306); H().input(false); step(190);
ok(sv().train.hang.days === 1 && (back.querySelector('.trs')?.textContent || '').includes(T('trDoneToday')), 'a second session the same day gains nothing: ' + back.querySelector('.trs')?.textContent);
H().start(); for (let k = 0; k < 3; k++) { H().input(true); step(60); H().input(false); step(190); }
ok(H().game.phase === 'done' && H().game.score < 2 && (back.querySelector('.trs')?.textContent || '').includes(T('trTryAgain')), 'letting go too soon: ' + back.querySelector('.trs')?.textContent);
key('KeyJ'); step(3); ok(!H().isOpen && g.journal.open, 'J swaps the hangboard for the journal (one panel at a time)'); key('Escape'); step(3);
ok(!g.journal.open && !H().isOpen && g.modes.mode === 'walk' && !g.modes.uiOpen, 'Esc closes the journal, walking again');

// ---- the campus ladder (tap on each beat)
goStand('campus'); ok(click(pill('campus')) && H().isOpen && H().kind === 'campus', 'the Campus board pill opens the campus game');
const C = { beat: 0.8, lead: 1.2 }, d0 = (refresh(), g.climb.mod.dynoAdd);
key('Space'); key('Space', 'keyup'); ok(H().game?.phase === 'run', 'the first tap starts it');
let tt = 0; const to = s => { const n = Math.round((s - tt) * 60); step(n); tt += n / 60; };
for (let k = 1; k <= 6; k++) { to(C.lead + k * C.beat); key('Space'); key('Space', 'keyup'); if (SHOT === 'campus' && k === 3) { step(20); g.draw(0); return { res, shot: SHOT }; } }
to(C.lead + 6 * C.beat + 0.4);
const cs = back.querySelector('.trs')?.textContent || ''; tr = sv().train; refresh();
ok(H().game?.phase === 'done' && H().game.score === 6, 'six taps on the beat: ' + cs);
ok(tr.campus.days === 1 && tr.campus.best === 6 && cs.includes(T('trGainDyno', 1.5)), 'the gain is saved: campus ' + JSON.stringify(tr.campus));
ok(Math.abs(g.climb.mod.dynoAdd - d0 - 0.015) < 1e-9, 'the climb reads it: dyno reach +' + ((g.climb.mod.dynoAdd - d0) * 100).toFixed(1) + ' cm');
H().start(); step(Math.round((C.lead + C.beat - 0.4) * 60)); H().input(true); H().input(false); step(400);
ok(H().game.phase === 'done' && H().game.score < 4, 'taps off the beat do not pass (' + H().game.score + ' of 6)');
key('Escape'); step(3); ok(!H().isOpen && !g.modes.uiOpen, 'Esc closes the campus game');

// ---- the system wall: circuit 1, climbed for real
const r1 = await window.__climbDriver.run('circuit1'); step(60); g.journal.hideSent?.(); step(5);
tr = sv().train; ok(r1.done && tr.circuits.circuit1 > 0, 'circuit 1 climbed (' + r1.moves + ' moves): its time is saved (' + tr.circuits.circuit1 + ' s)');
ok(vis(toast()) && toast().textContent.includes(T('trCircuit')[0]), 'its time is shown: "' + toast().textContent + '"');
if (SHOT === 'wall') { g.teleport(34.6, 166, Math.PI); g.cam.st.yaw = Math.PI; step(40); g.draw(0); return { res, shot: SHOT }; }

// ---- the massage: no coins, then coins
goStand('hut'); const coins = () => TR.rub.gear.coins;
const setCoins = n => { const s = sv(); s.gear = { ...(s.gear || {}), coins: n }; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); TR.rub.gear.reset(); };
setCoins(0); step(2); click(pill('hut')); step(5);
ok(!TR.rub.S && sv().train.buff == null && coins() === 0 && toast().textContent.includes(T('rubShort', 4)), 'no coins: nothing taken, it says "' + toast().textContent + '"');
setCoins(10); { const s = sv(); s.progress.day.pops = 4; s.progress.day.sessions = 5; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); } refresh();
const tired0 = g.climb.mod.tired; step(250);
ok(click(pill('hut')) && TR.rub.S?.k === 'rub', 'the Massage pill starts the massage');
step(42); const sc = document.getElementById('trainscene');
ok(vis(sc) && +getComputedStyle(sc).opacity > 0.9 && sc.textContent.includes(T('rubAhh')), 'the warm scene: lying on the mat under the lamp ("' + sc.textContent + '")');
if (SHOT === 'scene') { g.draw(0); return { res, shot: SHOT }; }
step(150); refresh();
ok(coins() === 6, 'coins are charged: 10 -> ' + coins());
ok(sv().train.buff === 'loose' && vis(chip()) && chip().textContent.includes(T('buffLoose')) && chip().textContent.includes(T('buffNext', 10)), 'Loose is saved and shown: "' + chip().textContent + '"');
ok(tired0 === true && !g.climb.mod.tired && sv().progress.day.pops === 0 && sv().progress.day.sessions === 0, 'the pump of the day is gone (tired ' + tired0 + ' -> ' + g.climb.mod.tired + ')');
ok(!vis(sc) && toast().textContent.includes(T('rubDone')) && g.modes.mode === 'walk' && !g.modes.uiOpen, 'back to walking: "' + toast().textContent + '"');
goStand('mat'); click(pill('mat')); step(5);
ok(!TR.rub.S && sv().train.buff === 'loose' && toast().textContent.includes(T('matLoose')), 'the mat leaves Loose as it is: "' + toast().textContent + '"');
const ov = overlaps(); ok(ov.bad.length === 0 && ov.off.length === 0, 'no HUD boxes overlap with the chip and the note (' + ov.n + ' on screen' + (ov.bad.length ? '; OVERLAP ' + ov.bad.join(' | ') : '') + (ov.off.length ? '; OFF ' + ov.off.join(', ') : '') + ')');
if (SHOT === 'hut') { g.teleport(33.5, 179.5, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; step(30); g.draw(0); return { res, shot: SHOT }; }
// the next climb: 0.9 pump cost, the chip says "this climb", used up
let seen = null; const r2 = await window.__climbDriver.run('circuit1', { before: i => { if (i === 3) seen = { loose: g.climb.loose, now: chip()?.dataset.now, chip: chip()?.textContent }; } }); step(60); g.journal.hideSent?.(); step(5);
ok(r2.done && seen?.loose === 0.9 && seen.now === '1' && seen.chip.includes(T('buffNow', 10)), 'the next climb runs at 0.9 pump cost, the chip says "' + seen?.chip + '"');
ok(r2.peak < r1.peak, 'its peak pump is lower: ' + r1.peak + ' -> ' + r2.peak + ' on the same circuit');
ok(sv().train.buff == null && !vis(chip()), 'the buff is used up, the chip is gone');
goStand('mat'); const cm = coins(); ok(click(pill('mat')) && TR.rub.S?.k === 'mat', 'the Stretch pill starts the stretch (free)'); step(130);
ok(sv().train.buff === 'stretch' && coins() === cm && chip().textContent.includes(T('buffStretch')), 'Stretched is saved, no coins taken (' + cm + ' -> ' + coins() + '): "' + chip().textContent + '"');
seen = null; const r3 = await window.__climbDriver.run('circuit1', { before: i => { if (i === 3) seen = { loose: g.climb.loose }; } }); step(60); g.journal.hideSent?.(); step(5);
ok(r3.done && seen?.loose === 0.95, 'the stretch: the next climb runs at 0.95 pump cost (' + seen?.loose + ')');

// ---- the journal's Climber page
g.journal.show('@me'); step(5); const sec = document.querySelector('[data-k="train"]');
ok(vis(sec) && sec.textContent.includes(T('trHangLine', 1, 5, 2)) && sec.textContent.includes(T('trCampusLine', 1, 5, 1.5)) && sec.textContent.includes(T('trCircuit')[0]), 'the journal Climber page shows the training: "' + (sec?.textContent || '').slice(0, 160) + '"');
if (SHOT === 'journal') { sec.scrollIntoView({ block: 'center' }); g.draw(0); return { res, shot: SHOT }; }
key('Escape'); step(3); ok(!g.journal.open, 'Esc closes the journal');
res.push([true, 'END']); return { res, shot: SHOT || 'all' };
`;

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5199; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const env = { ...process.env, G7URL: url, G7TIMEOUT: '500', FREEZE: '1' };
const g7 = (size, png, body) => new Promise(res => {
  const tmp = path.join(os.tmpdir(), `n16-body-${process.pid}-${Math.random().toString(36).slice(2)}.js`); fs.writeFileSync(tmp, body);
  const p = spawn(process.execPath, ['scripts/g7Shot.mjs', size, png, tmp], { cwd: root, env }); let so = '';
  p.stdout.on('data', d => (so += d)); p.stderr.on('data', d => (so += d)); p.on('close', () => { fs.rmSync(tmp, { force: true }); res(so); });
});
const jobs = [];
for (const size of SIZES) jobs.push({ size, L: 'en', S: 'all' });
jobs.push({ size: '1180x820', L: 'th', S: 'all' });
if (SHOTS) for (const s of ['corner', 'hang', 'campus', 'wall', 'hut', 'scene', 'journal']) { for (const size of [...SIZES, '390x844']) jobs.push({ size, L: 'en', S: s }); jobs.push({ size: '1180x820', L: 'th', S: s }); }
let next = 0; const out = [];
const worker = async () => { while (next < jobs.length) {
  const j = jobs[next++], png = j.S === 'all' ? '-' : path.join(shotsDir, `${j.L === 'th' ? 'th-' : ''}${j.S}-${j.size}.png`);
  const body = `const SHOT = ${j.S === 'all' ? 'null' : `'${j.S}'`}, LANG = '${j.L}';\n` + BODY; let so = await g7(j.size, png, body);
  if (/^TIMEOUT/m.test(so) || /Edge did not start/.test(so)) so = await g7(j.size, png, body);   // once more: a cold server, or Edge busy
  const lines = so.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  out.push({ ...j, R, errs: lines.find(l => l.startsWith('errors:')) || 'no report', raw: R ? '' : so.slice(0, 800) });
} };
await Promise.all([worker(), worker()]);
for (const { size, L, S, R, errs, raw } of out.sort((a, b) => (a.S === 'all' ? 0 : 1) - (b.S === 'all' ? 0 : 1))) {
  const at = `[${S} ${size} ${L}]`;
  ok(!!R, `${at} ran${R ? '' : ': ' + raw}`); ok(errs.trim() === 'errors: none', `${at} page ${errs.slice(0, 300)}`); if (!R) continue;
  if (S === 'all') ok(R.res.at(-1)?.[1] === 'END', `${at} the run reached its end (${R.res.length} checks)`);
  if (S === 'all' || L === 'th' || size === '390x844') for (const [c, m] of R.res) if (m !== 'END' && (S === 'all' || !c)) ok(c, `${at} ${m}`);   // a shot's own checks repeat the full run's: only a failure is shown
}
if (server) server.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
