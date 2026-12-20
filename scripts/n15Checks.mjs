// N15 + N13 checks (the camp boards, the week's event): node scripts/n15Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5199 (and stopped again). SIZES=1180x820 for one size, NOBUILD=1 skips the bundle size.
// 1 JS at start <= 320 KB gzip in a real build (the boards, the panel and the events are a lazy chunk) · 2 in headless Edge at 1180x820 and 1920x1080 (scripts/n15Browser.js through g7Shot.mjs):
//   a board opens at each camp (Basecamp, My Camp, the three wild camps), Join from a board starts the Monolith's group climb, a pinned plan brings Fah to the route at its time,
//   each event (forced) counts its progress and unlocks its reward, the real date turns them, EN and TH, <= 100 calls and <= 120k tris at each board, 0 page errors · 3 the shots in docs/cards/shots-n15/.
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

// 1 the bundle
if (!process.env.NOBUILD) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n15-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length / 1024;
  const kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0), boardF = js.filter(f => /^board-/.test(f)), eventsIn = f => fs.readFileSync(path.join(dir, f), 'utf8').includes('Round-Island');
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip in ${startJs.size} file(s) (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  ok(boardF.length === 1 && !startJs.has(boardF[0]) && ![...startJs].some(f => /board|events|boardPanel/.test(f)), `the boards, the panel and the events are lazy: ${boardF.join(', ')} ${boardF.map(f => gz(f).toFixed(2) + ' KB').join('')}; event names in the start chunk: ${[...startJs].filter(eventsIn).join(', ') || 'only as strings'}`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 2 the game in headless Edge
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5199; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const shotDir = path.join(root, 'docs', 'cards', 'shots-n15'); fs.mkdirSync(shotDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'n15-shots-'));
const PRE = `const step = n => g.step(n, 1 / 60), key = c => dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })), sleep = ms => new Promise(r => setTimeout(r, ms));
const modUrl = name => performance.getEntriesByType('resource').map(e => e.name).find(n => n.split('?')[0].endsWith('/src/' + name)) ?? '/src/' + name;
for (let i = 0; i < 150 && !g.boards; i++) await sleep(100); const B = g.boards, CO = await import(modUrl('world/conditions.js'));
const send = id => dispatchEvent(new CustomEvent('climb:complete', { detail: { id, nok: false } })); localStorage.removeItem('peendiwa.v1'); g.gear.reset(); g.gear.dress(); CO.setClock(1, 0);
const sp = id => B.spots.find(s => s.id === id);
const at = (s, d = 0, side = 0, pitch = 0.12) => { g.goto(s.zone); step(20); g.flushExtras(true); const yaw = Math.atan2(s.pos[0] - s.front[0], s.pos[1] - s.front[1]), fx = Math.sin(yaw), fz = Math.cos(yaw);
  g.teleport(s.front[0] - fx * d + fz * side, s.front[1] - fz * d - fx * side, yaw); g.cam.st.yaw = yaw; g.cam.st.pitch = pitch; step(40); };\n`;
const SHOTS = {
  'board-camp': PRE + `B.events.force('rally'); for (const id of ['easy', 'mid', 'hard']) send(id); at(sp('camp')); key('KeyE'); step(5); return { open: !!document.querySelector('.n9b [data-board]') };`,
  'board-home': PRE + `at(sp('home'), 3.2, 1.2); return { pill: document.querySelector('.boardpill')?.style.display };`,
  'board-wild': PRE + `at(sp('approach-camp'), 3.4, -1.4); return { pill: document.querySelector('.boardpill')?.style.display };`,
  pin: PRE + `at(sp('approach-camp')); key('KeyE'); step(3); document.querySelector('.n9b [data-k="pin"]').click(); step(3); return { routes: document.querySelectorAll('.n9b [data-k^="route-"]').length };`,
  fah: PRE + `B.pin('hard', { day: 1, slot: 0 }); g.goto('woods'); step(20); g.flushExtras(true); step(30); const F = B.fah.n, w = [...g.zones.values()].flatMap(Z => Z.walls).find(x => x.id === 'hard');
    const dx = F.x - w.marker.x, dz = F.z - w.marker.z, dl = Math.hypot(dx, dz), yaw = Math.atan2(-dx, -dz) + 0.35; g.teleport(F.x - Math.sin(yaw) * 4.5, F.z - Math.cos(yaw) * 4.5, yaw); g.cam.st.yaw = yaw; g.cam.st.pitch = 0.15; step(60); return { on: F.on, said: B.fah.bubble.visible };`,
  'event-page': PRE + `B.events.force('dws'); for (const d of ['d1', 'd2', 'd3']) send(d); g.goto('camp'); step(20); g.journal.show('@event'); await sleep(300); step(3); return { ev: document.querySelector('.hk[data-ev]')?.dataset.k2 };`,
  reward: PRE + `B.events.force('wall'); const SV = await import(modUrl('core/save.js')); for (const k of ['pitch1', 'pitch2', 'pitch3', 'summit']) SV.recordReached(k); step(80); g.gear.equip('t4');
    at(sp('camp'), 2.5, 0); const yaw = g.cam.st.yaw + Math.PI; g.cam.st.yaw = yaw; step(40); return { owns: g.gear.owns('t4'), note: document.getElementById('n15note')?.textContent };`,
};
const shotRes = {}; let allErrs = true;
const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);
for (const size of SIZES) {
  const b = run(['scripts/g7Shot.mjs', size, '-', 'scripts/n15Browser.js'], { env: { ...process.env, G7URL: url, G7TIMEOUT: '480' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 800) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300));
  if (R) {
    const want = ['camp', 'home', 'shore-camp', 'ridge-camp', 'approach-camp'];
    ok(sameList(R.boards.map(o => o.id), want) && R.boards.every(o => o.inZone && o.near === o.id && o.pill && o.pillText === 'Read board' && o.open === o.id && o.uiOpen && sameList(o.sections, ['plans', 'groups', 'mine', 'tips']) && o.ev && o.closed) && !R.pillFar,
      `${size} a board opens at each camp: ${R.boards.map(o => `${o.id} (${o.island ? "the island's own board" : 'ours'}, "${o.title}")`).join(', ')}; pill by the board only, E opens, Esc closes`);
    const J = R.join; ok(J.plansLine && J.mode === 'climb' && J.joined && J.k === 1 && J.isPitch && J.nok === 'belay' && !J.panel && J.after.mode === 'walk' && !J.after.joined,
      `${size} Join from the board starts the Monolith group climb: ${J.ms} ms to the wall foot, on ${J.on} (pitch 1), Nok belays; leaving it ends it (${JSON.stringify(J.after)})`);
    const P = R.plan; ok(P.routes >= 5 && P.whens.length === 3 && /^Now/.test(P.whens[0]) && P.saved?.slot === 1 && P.state === 'state-wait' && /I'll come/.test(P.note) && /^You: .+ at 14:00$/.test(P.line),
      `${size} pin a plan: ${P.routes} routes near the board, times ${P.whens.join(' / ')}; "${P.line}", Fah answers ${P.note}`);
    ok(!P.before && P.on && P.dist < 4 && /^Here for your plan/.test(P.said ?? '') && P.done && P.cheer === 'Nice send!' && P.boardSays === 'state-done' && !P.later.on && P.missed === 'missed' && !P.missedOn && P.unpinned,
      `${size} the plan brings Fah: not there before its time, at ${P.id} at 14:00 (${P.dist} m from its marker) saying "${P.said}", cheers the send ("${P.cheer}"), gone when the time is over; a missed plan brings no one`);
    const exp = { rally: [0, 0, 1], dws: [0, 1, 5], wall: [0, 2], trek: [0, 1] };
    for (const [id, o] of Object.entries(R.events)) if (process.env.N15_DEBUG) console.log('   ', id, JSON.stringify(o)); 
    for (const [id, o] of Object.entries(R.events)) ok(sameList(o.steps, exp[id]) && o.end === o.goal && o.owns && o.done && o.worn === o.reward && o.once && /^Event reward:/.test(o.note) && o.banner.ev === id && o.banner.k2 === `${o.goal}/${o.goal}` && o.banner.got && o.page.ev === id && o.page.stamp && o.page.next.length === 3 && o.page.rewards.includes(o.reward + ':yes'),
      `${size} event ${id} (forced): progress ${o.steps.join(' -> ')} -> ${o.end} of ${o.goal}, reward ${o.reward} unlocked once and worn, "${o.note}", the board's banner and the journal's Event page show ${o.page.k2}`);
    const D = R.byDate; ok(new Set(D.slice(0, 4)).size === 4 && D[4] === D[0] && D[5] === D[4] && /^\w+-w\d+$/.test(R.now), `${size} the real date picks one a week, in turn: ${D.join(', ')} (this week ${R.now})`);
    ok(R.shopRewards.length === 0 && R.kinds.boulders >= 8 && R.kinds.d1 === 'dws', `${size} the shop sells no reward; a lead send, Nok's send and a repeat do not count for the rally`);
    const L = R.lang; ok(L.en.pill === 'Read board' && L.th.pill === 'อ่านบอร์ด' && /Notice board/.test(L.en.board) && /บอร์ดประกาศ/.test(L.th.board) && /แผนปีนวันนี้/.test(L.th.board) && L.en.tab === 'Event' && L.th.tab === 'กิจกรรม' && L.th.page && L.en.page !== L.th.page,
      `${size} EN/TH: pill "${L.en.pill}" / "${L.th.pill}", tab "${L.en.tab}" / "${L.th.tab}", event "${L.en.page}" / "${L.th.page}"`);
    ok(R.budgetOk, `${size} budget at each board: ${R.budget.map(b => `${b.name} ${b.calls} calls ${(b.tris / 1000).toFixed(1)}k`).join(', ')} (max 100 calls, 120k tris)`);
    ok(R.final.mode === 'walk' && !R.final.uiOpen && R.final.phase === 'idle', `${size} ends walking with no card open: ${JSON.stringify(R.final)}`);
  }
  for (const [name, body] of Object.entries(SHOTS)) {
    const f = path.join(tmp, name + '.js'), png = path.join(shotDir, `${name}-${size}.png`); fs.writeFileSync(f, body);
    const s = run(['scripts/g7Shot.mjs', size, png, f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '200' } }), sl = s.stdout.trim().split('\n'); let o = null; try { o = JSON.parse(sl[0]); } catch { /* below */ }
    shotRes[`${name}-${size}`] = o; if (!sl.some(l => l.trim() === 'errors: none')) { allErrs = false; console.log(`  shot ${name}-${size}: ${s.stdout.slice(0, 400)}`); }
  }
}
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
ok(allErrs && Object.values(shotRes).every(Boolean), `shots in docs/cards/shots-n15: ${Object.entries(shotRes).map(([k, v]) => `${k} ${JSON.stringify(v)}`).join(', ')} (0 page errors)`);
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
