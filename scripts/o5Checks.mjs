// O5 checks (the kayak you paddle yourself, fast travel from the map): node scripts/o5Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5193 (and stopped again). SIZES=1180x820 for one size.
// NOBUILD=1 skips the build. NOSHOTS=1 skips the shots.
// 1 JS at start <= 320 KB gzip in a real build · 2 in headless Edge (scripts/o5Browser.js through g7Shot.mjs): board at the pier, a scripted paddle round the whole
//   island back to the pier (never inside the land or a rock, never stuck), land; pier -> Sunlit Coast and land; the edge turns it back; ramming the shore and
//   backing off; out of the land when put in it; the Azure kayak beside the rowboat; <= 100 calls and <= 120k tris (shadows included) on the kayak all the way;
//   a warp from the map's Go tag to each of the 7 places; EN/TH; 0 page errors · 3 the shots in docs/cards/shots-o5/.
import { guardPort, guardAlive } from './viteGuard.mjs';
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
const CALLS = 100, TRIS = 120000, PLACES = ['camp', 'coast', 'woods', 'crags', 'azure', 'wallbase', 'home'];

// 1 the bundle
if (!process.env.NOBUILD) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'o5-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const gzk = l => l.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024, kb = gzk(js.filter(f => startJs.has(f)));
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 2 the game in headless Edge
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5193; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const RES = {};
for (const size of SIZES) {
  const b = run(['scripts/g7Shot.mjs', size, '-', 'scripts/o5Browser.js'], { env: { ...process.env, G7URL: url, G7TIMEOUT: '1200' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* below */ }
  ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 800) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 400));
  if (!R) continue; RES[size] = R;
  const p = R.pier, L = R.lap;
  ok(p.pill && p.text === 'Paddle' && p.can && !p.far && p.boarded && p.on, `${size} pier: pill "${p.text}" by the kayak at ${p.boat} (not from Basecamp's middle), boarded`);
  ok(L.done && L.inside === 0 && L.stuckSec < 3 && Math.abs(L.windDeg) >= 355, `${size} round the island: ${L.reached}/${L.wps} waypoints in ${L.sec} s, ${L.dist} m, wound ${L.windDeg}° round the middle, hull inside land or rock ${L.inside} frames, longest slow spell ${L.stuckSec} s, bumps ${L.bumps}`);
  ok(L.dock === 'pier' && L.canLand && L.landed && L.heroOnLand && L.walks && Math.hypot(L.parked[0] - 66.2, L.parked[1] - 235) < 1, `${size} back at the same pier: "Get out" lands you at ${L.hero} (on the pier's T end, walking again), the kayak tied at ${L.parked}`);
  const un = R.under; ok(!!un && un.done && un.inside === 0 && un.stuckSec < 3 && un.deck > 1.5, `${size} under the boardwalk (deck ${un?.deck} m over the sea bed's ${un?.bed}): into the bay north of it and back out, ${un?.reached}/${un?.wps} waypoints in ${un?.sec} s, inside ${un?.inside} frames, longest slow spell ${un?.stuckSec} s`);
  const c = R.coast; ok(c.done && c.inside === 0 && c.dock === 'coast' && c.landed && c.zone === 'coast', `${size} pier -> Sunlit Coast in ${c.sec} s (inside ${c.inside}), landed at ${c.hero} in ${c.zone}`);
  const e = R.edge; ok(e.turns >= 1 && e.maxD <= e.hard && e.facing > 0.5 && e.hint === 'kayakEdge', `${size} the sea's edge: straight out, it turned back by itself after ${e.firstSec} s (furthest ${e.maxD} m, soft ${e.soft}, hard ${e.hard}), now facing home (${e.facing})`);
  const m = R.ram; ok(m.inside === 0 && m.bowGround < -0.4 && m.backedOff > 3, `${size} rammed the beach 8 s: stopped at ${m.atWall} (ground under the bow ${m.bowGround}), never inside; pulled back ${m.backedOff} m`);
  const u = R.unstick; ok(u.free && u.sec < 3, `${size} put inside the beach: out to open water at ${u.at} in ${u.sec} s`);
  const a = R.azure; ok(a.pill && a.text === 'Paddle' && a.rowPill && a.nearest === 1 && a.boarded && a.trip.done && a.trip.inside === 0 && a.dock === 'azure' && a.landed && a.rowStill, `${size} Azure: both pills (kayak, rowboat), the Azure kayak boarded, out round the trawler and back in ${a.trip.sec} s (inside ${a.trip.inside}), landed at ${a.hero}; the rowboat still boards`);
  ok(R.home.dock === 'pier' && R.home.homed >= 1, `${size} the pier's kayak, left at the coast, is back at the pier (${R.home.pier}) once you are far from it`);
  const worst = R.budget.reduce((w, q) => ({ calls: Math.max(w.calls, q.calls), tris: Math.max(w.tris, q.tris) }), { calls: 0, tris: 0 }), over = R.budget.filter(q => q.calls > CALLS || q.tris > TRIS);
  ok(!over.length, `${size} budget on the kayak at ${R.budget.length} points (the lap every 25 s, the docks, off each side): worst ${worst.calls} calls, ${Math.round(worst.tris / 1000)}k tris${over.length ? ' OVER: ' + over.map(q => `${q.name} ${q.calls}/${q.tris}`).join(', ') : ''}`);
  const W = R.warp;
  ok(PLACES.every(id => W.seen.includes(id)) && PLACES.filter(id => id !== 'camp').every(id => W.tags.includes(id)) && !W.tags.includes('camp') && !W.tags.includes('summit'), `${size} map: a Go tag on every place reached but here (${W.tags.join(' ')}), "${W.tagText}" (${W.tagLabel}), ${W.tagBox?.slice(0, 2).join('x')} px`);
  ok(W.pages?.length === 7 && W.pages.every(w => w.had && w.closed && w.here === w.id && w.off < 2 && w.mode === 'walk') && !W.pageHere, `${size} warp from each place's journal page (O6): ${(W.pages || []).map(w => `${w.id} ${w.had && w.here === w.id && w.off < 2 ? 'ok' : JSON.stringify(w)}`).join(', ')}; no Go on the page of where you are: ${!W.pageHere}`);
  for (const w of W.list) ok(w.had && w.closed && w.here === w.id && w.off < 2 && !w.ui && w.mode === 'walk', `${size} warp to ${w.id}: the journal closed, at its spawn (${w.off} m off) in ${w.sec} s, walking`);
  ok(W.onlyCampSeen.length === 0 && W.kayakOn && W.fromKayak === false, `${size} no Go tag for a place not reached (only Basecamp reached: tags [${W.onlyCampSeen}]), no warp from the kayak`);
  const T = R.lang; ok(T.en.board === 'Paddle' && T.en.out === 'Get out' && /[฀-๿]/.test(T.th.board) && /[฀-๿]/.test(T.th.out) && /[฀-๿]/.test(T.th.hint) && /[฀-๿]/.test(T.th.go) && /[฀-๿]/.test(T.th.edge), `${size} EN/TH: "${T.en.board}"/"${T.th.board}", "${T.en.out}"/"${T.th.out}", hint "${T.th.hint}", "${T.en.go}"/"${T.th.go}"`);
}
fs.mkdirSync(path.join(root, '.cache'), { recursive: true }); fs.writeFileSync(path.join(root, '.cache', 'o5-result.json'), JSON.stringify(RES, null, 1));

// 3 the shots
if (!process.env.NOSHOTS) {
  const shotDir = path.join(root, 'docs', 'cards', 'shots-o5'); fs.mkdirSync(shotDir, { recursive: true }); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'o5-shots-'));
  const PRE = `const step = n => g.step(n, 1 / 60), P = g.paddle, s = g.input.stick; const lang = await import(performance.getEntriesByType('resource').map(e => e.name).find(n => n.split('?')[0].endsWith('/src/data/lang.js')) ?? '/src/data/lang.js');
lang.setLang(LANG); g.goto('camp'); step(20); g.teleport(57, 188.5, 0); g.cam.st.yaw = 0; step(20); g.flushExtras(true);\n`;
  const go = `const go = (H, n) => { for (let i = 0; i < n; i++) { const d = H - g.cam.st.yaw; Object.assign(s, { active: true, x: -Math.sin(d), y: Math.cos(d), mag: 1 }); step(1); } Object.assign(s, { active: false, x: 0, y: 0, mag: 0 }); };\n`;
  const SHOTS = {
    'pier-pill': PRE + `g.cam.st.yaw = 0.35; g.cam.st.pitch = 0.12; step(60); return { pill: P.pill.visible };`,
    'paddling': PRE + go + `P.board(); go(Math.PI * 0.9, 60 * 9); g.cam.st.yaw = P.boat.yaw + 2.3; g.cam.st.pitch = 0.18; go(P.boat.yaw, 20); return { v: P.st.v, at: [P.boat.x, P.boat.z] };`,
    'round-west': PRE + `P.board(); const b = P.boat; b.x = -280; b.z = 120; b.yaw = Math.PI * 0.95; g.cam.st.yaw = b.yaw - 0.5; g.cam.st.pitch = 0.1; step(90); g.flushExtras(true); step(20); return { at: [b.x, b.z] };`,
    'azure-dock': PRE + `g.goto('azure'); step(30); g.teleport(246, 144, 0.1); g.cam.st.yaw = 0.1; g.cam.st.pitch = 0.14; step(60); return { kayak: P.pill.visible, row: g.dws.boatPill.visible };`,
    'land-pill': PRE + go + `P.board(); go(Math.PI, 60 * 3); go(0, 60 * 2); step(60); g.cam.st.yaw = Math.PI * 0.85; g.cam.st.pitch = 0.15; step(40); return { out: P.pill.visible, dock: P.st.dock?.id };`,
    'map-go': PRE + `for (const id of ['coast', 'woods', 'crags', 'azure', 'wallbase', 'home', 'camp']) { g.goto(id); step(15); } g.journal.show(); for (let i = 0; i < 40 && !g.journal.el?.querySelector('.mapw'); i++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 500)); return { tags: [...document.querySelectorAll('.mwarp')].length };`,
  };
  const LIST = [['pier-pill', '1180x820', 'en'], ['paddling', '1180x820', 'en'], ['round-west', '1920x1080', 'en'], ['azure-dock', '1180x820', 'en'], ['land-pill', '1180x820', 'th'], ['map-go', '1180x820', 'en'], ['map-go', '1180x820', 'th'], ['map-go', '390x844', 'en']];
  for (const [k, size, lg] of LIST) {
    const f = path.join(tmp, k + '.js'); fs.writeFileSync(f, SHOTS[k].replace('LANG', JSON.stringify(lg))); const name = `${k}-${size}-${lg}.png`;
    const r = run(['scripts/g7Shot.mjs', size, path.join(shotDir, name), f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '600' } });
    const lines = r.stdout.trim().split('\n'); ok(fs.existsSync(path.join(shotDir, name)) && lines.some(l => l.trim() === 'errors: none'), `shot ${name}: ${lines[0]?.slice(0, 160)}`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
if (server) server.kill();
console.log(fail ? `${fail} FAIL` : 'ALL OK');
process.exit(fail ? 1 : 0);
