// N10 checks (hiking: three trails with cairns and stamps, places to see with a Look, wild camps): node scripts/n10Checks.mjs [--no-shots] [--all]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5196 (and stopped again).
// 1 the data (island.json hikes / poi / wildCamps) · 2 a real build: JS at start <= 320 KB gzip, the hiking code is its own lazy chunk · 3 in headless Edge at 1180x820 and 1920x1080
//   (scripts/n10Browser.js through g7Shot.mjs, FREEZE=1): every trail walked end to end (each cairn counted, the stamp), every place's Look (the pill, the wide camera, the caption,
//   the journal entry), every camp pitched, a rest (saved, the respawn; My Camp's rest takes it back), <= 100 calls and <= 120k tris at every place, in every Look and at every camp,
//   the journal's map and Trails page, EN and TH, 0 page errors · 4 a reload after resting at a wild camp wakes you there (scripts/n10Reload.js + n10After.js, no FREEZE: the save
//   must survive) · 5 shots in docs/cards/shots-n10/ · --all: gi4, n1, n4, n6 too.
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), shots = !process.argv.includes('--no-shots');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const D = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'island.json'), 'utf8'));
const B = JSON.parse(fs.readFileSync(path.join(root, 'public', 'island', 'boulders.json'), 'utf8')).boulders;

// 1 the data
{
  const segD = (x, z, P) => { let d = 1e9; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
  const len = h => Math.round(h.points.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - h.points[i - 1][0], p[1] - h.points[i - 1][1]) : 0), 0));
  ok(D.hikes.length === 3 && ['shore', 'ridge', 'approach'].every(id => D.hikes.some(h => h.id === id)) && D.hikes.find(h => h.id === 'shore').loop, `3 trails: ${D.hikes.map(h => `${h.id}${h.loop ? ' (loop)' : ''} ${len(h)} m, ${h.points.length} points`).join(' · ')}`);
  const ids = D.poi.map(p => p.id);
  ok(D.poi.length >= 8 && D.poi.length <= 10 && new Set(ids).size === ids.length, `${D.poi.length} places to see (8-10): ${ids.join(', ')}`);
  ok(D.poi.filter(p => p.view).every(p => D.viewpoints.some(v => v.id === p.view)), 'a place that is a viewpoint names a real one: ' + D.poi.filter(p => p.view).map(p => p.view).join(', '));
  const pos = id => B.find(b => b.id === id)?.marker ?? D.problems.find(p => p.id === id)?.pos ?? (r => { if (!r) return null; const c = D.cliffs.find(q => q.id === r.cliff); return c?.pos; })(D.routes.find(r => r.id === id));
  const camps = D.wildCamps.map(c => { const h = D.hikes.find(q => q.id === c.hike), near = c.near.map(id => { const p = pos(id); return p ? Math.round(Math.hypot(p[0] - c.at[0], p[1] - c.at[1])) : null; }); return { c, onTrail: h ? +segD(c.at[0], c.at[1], h.points).toFixed(1) : null, near }; });
  ok(D.wildCamps.length === 3 && camps.every(q => q.onTrail !== null && q.onTrail <= 6 && q.near.every(d => d !== null && d <= 45)), '3 wild camps on their trails, by climbing: ' + camps.map(q => `${q.c.id} ${q.onTrail} m off ${q.c.hike}, climbing at ${q.near.join('/')} m`).join(' · '));
}

// 2 the bundle
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n10-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  // the start set: index.html's scripts and every chunk they import statically
  const imports = f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:^|[;\s])import\s*(?:[\w${}\s,*]+from\s*)?["']\.\/([^"']+\.js)["']/g)].map(m => m[1]);
  for (const f of [...startJs]) for (const q of [f, ...imports(f)]) if (!startJs.has(q)) { startJs.add(q); for (const z of imports(q)) startJs.add(z); }
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0);
  const hike = js.filter(f => /^trails-/.test(f)), hikeKb = hike.reduce((a, f) => a + gz(f), 0), inStart = js.filter(f => startJs.has(f)).some(f => /createWildCamps|lookcap|trailstamp/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  ok(r.status === 0 && hike.length === 1 && !startJs.has(hike[0]) && !inStart && kb <= 320, `build: JS at start ${kb.toFixed(2)} KB gzip (max 320); the hiking code is a lazy chunk (${hike.join() || 'none'}, ${hikeKb.toFixed(2)} KB gzip), not in the start set${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 3 the game in headless Edge
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5196; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const env = { ...process.env, G7URL: url, G7TIMEOUT: '900', FREEZE: '1' };
const name = (k, id) => ({ hike: { shore: 'Shoreline Loop', ridge: 'Crag Ridge Trail', approach: 'Monolith Approach' }, camp: { 'shore-camp': 'Driftwood Camp', 'ridge-camp': 'Ridge Camp', 'approach-camp': 'Pine Shelf Camp' } }[k][id]);
for (const size of ['1180x820', '1920x1080']) {
  const b = run(['scripts/g7Shot.mjs', size, '-', 'scripts/n10Browser.js'], { env });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  const at = s => `[${size}] ${s}`;
  ok(!!R, at(`browser run${R ? '' : ': ' + b.stdout.slice(0, 900) + b.stderr.slice(0, 300)}`));
  ok(lines.some(l => l.trim() === 'errors: none'), at('page errors: ' + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300)));
  if (!R) continue;
  if (process.env.N10_JSON) fs.writeFileSync(path.join(os.tmpdir(), `n10-${size}.json`), JSON.stringify(R, null, 1));
  const K = R.marks;
  ok(K.mat === 'MeshToonMaterial' && K.tris < 3000 && !K.shadow && K.nearCrags >= 1 && K.nearCrags <= 4 && K.nearCamp >= 1 && K.nearCamp <= 4, at(`the cairns, posts and camp rings: ${K.chunks} cell meshes, ${K.tris} tris in all, no shadow, only the cells near you drawn (${K.nearCrags} in the crags, ${K.nearCamp} at camp); trails ${R.trails.map(t => `${t.id} ${t.cairns} cairns / ${t.len} m`).join(', ')}`));
  for (const w of R.walk) ok(w.done && !w.stuck && w.got === w.of && w.done && /TRAIL WALKED/.test(w.stamp || '') && (w.stamp || '').includes(name('hike', w.id)),
    at(`walk ${w.id}: end to end in ${w.sec} s${w.stuck ? ' STUCK at ' + w.stuck.at + ' -> ' + w.stuck.to : ''}, cairns ${w.got}/${w.of}, saved done ${w.done}, stamp "${w.stamp}"`));
  for (const p of R.poi) {
    const m = p.mid || {}, a = p.after || {};
    ok(/^Look: /.test(p.pill || '') && p.on && m.moved > 2 && m.fovUp > 5 && m.ui && /Added to the journal/.test(m.cap || '') && !a.looking && !a.ui && !a.cap && a.fovBack === 0 && !!p.seen,
      at(`${p.id}: pill "${p.pill}", camera moved ${m.moved} m and widened ${m.fovUp}°, caption "${(m.cap || '').slice(0, 70)}", back to walking (fov ${a.fovBack}, ui ${a.ui}), journal entry ${p.seen}`));
  }
  for (const c of R.camps) ok(c.pill === `Pitch tent · ${name('camp', c.id)}F` && c.built && c.saved?.pitched && c.tentScale === 1 && c.restPill === `Rest here · ${name('camp', c.id)}F`,
    at(`${c.id}: pill "${c.pill}", tent and fire built ${c.built}, saved ${JSON.stringify(c.saved)}, rest pill "${c.restPill}"`));
  { const r = R.camps.find(c => c.rest)?.rest || {};
    ok(r.respawn === 'ridge-camp' && r.rests === 1 && r.hero?.[0] === r.wake?.[0] && r.hero?.[1] === r.wake?.[1] && r.slot1 !== r.slot0 && !r.ui && +r.veil === 0 && /Rested at Ridge Camp/.test(r.note || ''),
      at(`rest at Ridge Camp: respawn ${r.respawn}, rests ${r.rests}, woke at ${r.hero} (wake ${r.wake}), slot ${r.slot0} -> ${r.slot1}, "${r.note}"`)); }
  ok(R.myCampRest.before === 'ridge-camp' && R.myCampRest.rested && R.myCampRest.after === null, at(`My Camp's rest takes the respawn back: ${R.myCampRest.before} -> ${R.myCampRest.after}`));
  { const bad = Object.entries(R.budget).filter(([, v]) => v.calls > 100 || v.tris > 120000), worst = Object.entries(R.budget).reduce((a, b) => (b[1].tris > a[1].tris ? b : a)), most = Object.entries(R.budget).reduce((a, b) => (b[1].calls > a[1].calls ? b : a));
    ok(!bad.length && Object.keys(R.budget).length === D.poi.length * 2 + D.wildCamps.length, at(`budget (max 100 calls, 120k tris, shadows in; worst of 8 headings at each place and camp, and in the middle of each Look): ${Object.keys(R.budget).length} spots, most calls ${most[1].calls} (${most[0]}), most tris ${(worst[1].tris / 1000).toFixed(1)}k (${worst[0]})${bad.length ? ' OVER: ' + bad.map(([k, v]) => `${k} ${v.calls}/${v.tris}`).join(', ') : ''}`)); }
  const nv = D.viewpoints.filter(v => v.pos).length, M = R.map;
  ok(M.hikes === 3 && M.done === 3 && M.poi === D.poi.length && M.seen === D.poi.length && M.camps === 3 && M.pitched === 3 && M.views === nv && /Hiking trail\|Place to see\|Wild camp/.test(M.key),
    at(`journal map: ${M.hikes} trails (${M.done} walked), ${M.poi} places (${M.seen} seen), ${M.camps} camps (${M.pitched} pitched), ${M.views} viewpoint stars (as before), key "${M.key}"`));
  const P = R.page;
  ok(P.tab === 'Trails' && P.hikes.length === 3 && P.hikes.every(h => /(\d+)\/\1 TRAIL WALKED/.test(h)) && P.views.length === D.poi.length && P.views.every(v => v.endsWith(':1')) && P.camps.length === 3 && /oldest tree/.test(P.note || ''),
    at(`Trails page: ${P.hikes.join(' | ')} · camps ${P.camps.map(c => c.slice(0, 40)).join(' | ')} · views ${P.views.length}, old tree "${P.note}"`));
  const T = R.th;
  ok(T.lang === 'th' && T.tab === 'เส้นเดิน' && T.hike === 'เส้นรอบชายหาด' && T.view?.includes('ซุ้มหินกลางทะเล') && T.camp?.startsWith('แคมป์สันผา') && /เส้นเดินป่า\|จุดที่น่าดู\|แคมป์กลางทาง/.test(T.key) && /^ชมวิว: ซุ้มหินกลางทะเล/.test(T.pill || '') && T.texts.join() === 'เดินครบเส้น,กางเต็นท์,พักที่นี่,บันทึกลงสมุดแล้ว',
    at(`TH: tab "${T.tab}", "${T.hike}", "${T.view}", "${T.camp}", pill "${T.pill}", ${T.texts.join(' / ')}`));
  ok(/^Look: Sea Arch/.test(R.en.pill || '') && R.en.texts.join() === 'TRAIL WALKED,Pitch tent,Rest here,Added to the journal' && R.strings.poi && R.strings.hikes && R.strings.camps, at(`EN again: pill "${R.en.pill}"; every trail, place and camp has its EN and TH text`));
}

// 4 a reload after resting at a wild camp (no FREEZE: FREEZE clears the save on every load)
for (const size of ['1180x820', '1920x1080']) {
  const b = run(['scripts/g7Shot.mjs', size, '-', 'scripts/n10Reload.js'], { env: { ...env, FREEZE: '', THEN: path.join(root, 'scripts', 'n10After.js') } });
  const lines = b.stdout.trim().split('\n'); let A = null, Z = null; try { A = JSON.parse(lines[0]); Z = JSON.parse(lines.find(l => l.startsWith('after reload'))?.slice(13)); } catch { /* reported below */ }
  ok(!!A && !!Z && lines.some(l => l.trim() === 'errors: none'), `[${size}] reload run${A && Z ? '' : ': ' + b.stdout.slice(0, 600)} · page errors: ${(lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 200)}`);
  if (A && Z) ok(A.respawn === 'ridge-camp' && A.zoneNow === 'coast' && Z.hikeAtBoot && Z.here === 'crags' && Z.off < 0.5 && Z.tent && !Z.inCollider && Z.respawn === 'ridge-camp' && Z.lang === 'en',
    `[${size}] pitched and rested at Ridge Camp ("${A.pitch}", "${A.rest}"), walked to the ${A.zoneNow}, reloaded: hiking loaded before the first frame ${Z.hikeAtBoot}, woke in the ${Z.here} ${Z.off} m from the camp's wake spot, by the tent ${Z.tent} (profile back to ${Z.lang})`);
}

// 5 shots
if (shots) {
  const dir = path.join(root, 'docs', 'cards', 'shots-n10'); fs.mkdirSync(dir, { recursive: true });
  const body = fs.readFileSync(path.join(root, 'scripts', 'n10Shots.js'), 'utf8'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'n10-shots-'));
  const list = [['look-sea-arch', '1180x820', 'en'], ['look-old-tree', '1180x820', 'en'], ['look-fern-falls', '1180x820', 'en'], ['cairns-ridge', '1180x820', 'en'], ['trail-stamp', '1180x820', 'en'],
    ['pitch-pill', '1180x820', 'en'], ['camp-rest', '1180x820', 'en'], ['journal-trails', '1180x820', 'en'], ['look-summit', '1920x1080', 'en'], ['look-coast-rock', '1920x1080', 'en'], ['look-mono-foot', '1920x1080', 'en'],
    ['camp-pitched', '1920x1080', 'en'], ['journal-map', '1920x1080', 'en'], ['journal-trails', '1180x820', 'th'], ['look-sunset-pier', '1180x820', 'th'], ['camp-rest', '1180x820', 'th']];
  for (const [n, size, l] of list) {
    const f = path.join(tmp, `${n}-${l}.js`), png = path.join(dir, `${n}-${l}-${size}.png`); fs.writeFileSync(f, `const SHOT = '${n}', LANG = '${l}';\n` + body);
    const r = run(['scripts/g7Shot.mjs', size, png, f], { env }), lines = r.stdout.trim().split('\n'), res = lines[0] || '';
    ok(fs.existsSync(png) && !/EVAL ERROR/.test(r.stdout) && lines.some(q => q.trim() === 'errors: none'), `shot ${path.basename(png)} ${res.slice(0, 160)}`);
  }
  // the TH shots wrote 'th' into the shared Edge profile: put English back (and wait for Edge to write it) so the next check script starts as it expects
  const reset = path.join(tmp, 'reset.js'); fs.writeFileSync(reset, "const l = await import('/src/data/lang.js'); l.setLang('en'); const s = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'); s.lang = 'en'; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); await new Promise(r => setTimeout(r, 3000)); return l.lang;");
  const rr = run(['scripts/g7Shot.mjs', '1180x820', '-', reset], { env: { ...env, FREEZE: '' } }); ok(/"en"/.test(rr.stdout), 'profile left in English: ' + rr.stdout.trim().split('\n')[0]);
  fs.rmSync(tmp, { recursive: true, force: true });
}

// --all: the cards N10 must not break
if (process.argv.includes('--all')) for (const [f, args] of [['gi4Checks.mjs', ['--no-shots']], ['n1Checks.mjs', ['--no-shots']], ['n4Checks.mjs', ['--no-shots', '--no-gi4']], ['n6Checks.mjs', ['--no-shots']]]) {
  const r = run([`scripts/${f}`, ...args], { env: { ...process.env, G7URL: url } }); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim().slice(0, 300)}`);
}
server?.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
