// N12 checks (fist bump, cheer and a small hub plaza): node scripts/n12Checks.mjs [--no-shots] [--all]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5197 (and stopped again).
// 1 the data (island.json plaza: on the west green of Basecamp, clear of its gates, its spots and the east side N16 uses; the Shoreline Loop goes round it)
// 2 a real build: JS at start <= 320 KB gzip, the plaza and social code is its own lazy chunk
// 3 in headless Edge at 1180x820 and 1920x1080 (scripts/n12Browser.js through g7Shot.mjs, FREEZE=1): the plaza's people wander (sit, chat, out to the routes and back, laps on
//   the plaza boulder) and keep clear of the old tree; a fist bump with Mali and with Nok (both fists meet, the spark, a line back, a new friend: the note, the save, the
//   journal's Climber page); cheer on a plaza climber, Nok on belay, the Monolith group and Nok's deep water laps (the word, the sparkle, the thank-you, the hold-on);
//   EN and TH; <= 100 calls and <= 120k tris at the plaza (shadows in); 0 page errors · 4 shots in docs/cards/shots-n12/ · --all: gi3b1, gi3b2, gi3b3, n1, n7, n10 too.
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

// 1 the data
{
  const P = D.plaza, camp = D.zones.find(z => z.id === 'camp'), [cx, cz] = P.at, reach = P.r + 1.2, d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const inZone = Math.abs(cx - camp.center[0]) + reach <= camp.size[0] / 2 && Math.abs(cz - camp.center[1]) + reach <= camp.size[1] / 2;
  const gates = D.links.flatMap(l => [l.a, l.b]).filter(e => e.zone === 'camp').map(e => e.pos), gateD = Math.min(...gates.map(g => d(g, P.at)));
  const spots = [camp.spawn.pos, camp.rest.pos, camp.rest.board, camp.rest.shop], spotD = Math.min(...spots.map(s => d(s, P.at)));
  const boulderD = d(P.boulder.at, P.at), east = Math.max(cx + reach, P.boulder.at[0] + 2, ...P.away.map(p => p[0]));
  const shore = D.hikes.find(h => h.id === 'shore').points, segD = (x, z, Q) => { let m = 1e9; for (let i = 1; i < Q.length; i++) { const [ax, az] = Q[i - 1], [bx, bz] = Q[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); m = Math.min(m, Math.hypot(ax + dx * t - x, az + dz * t - z)); } return m; };
  const trailD = segD(cx, cz, shore) - P.r, rockD = segD(P.boulder.at[0], P.boulder.at[1], shore) - Math.hypot(P.boulder.w, P.boulder.d) / 2;
  ok(P.zone === 'camp' && inZone && gateD >= 12 && spotD >= 12 && boulderD < P.r + 5 && east < 20 && trailD >= 3 && rockD >= 1 && P.benches >= 5 && Object.keys(P.spots).length >= 5,
    `the plaza at Basecamp [${P.at}] (ring ${P.r} m, ${P.benches} benches, the boulder ${boulderD.toFixed(1)} m off): inside the zone ${inZone}, ${gateD.toFixed(1)} m from the nearest gate, ${spotD.toFixed(1)} m from spawn / rest / board / shop, all of it west of x ${east.toFixed(1)} (N16 is on the east side, x 30-44), the Shoreline Loop goes round it (${trailD.toFixed(1)} m outside the ring, ${rockD.toFixed(1)} m past the boulder)`);
  const [ax, az] = P.away[P.away.length - 1], wGate = D.links.find(l => l.id === 'camp-woods').a.pos;
  ok(P.away.length >= 3 && d([ax, az], wGate) < 20 && az < wGate[1], `the way out to the routes: ${P.away.map(p => `[${p}]`).join(' ')} (past the woods gate [${wGate}])`);
}

// 2 the bundle
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'n12-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const imports = f => [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/(?:^|[;\s])import\s*(?:[\w${}\s,*]+from\s*)?["']\.\/([^"']+\.js)["']/g)].map(m => m[1]);
  for (const f of [...startJs]) for (const q of [f, ...imports(f)]) if (!startJs.has(q)) { startJs.add(q); for (const z of imports(q)) startJs.add(z); }
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0);
  const soc = js.filter(f => /^social-/.test(f)), socKb = soc.reduce((a, f) => a + gz(f), 0), inStart = js.filter(f => startJs.has(f)).some(f => /social-sparkle|plaza-far/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  ok(r.status === 0 && soc.length === 1 && !startJs.has(soc[0]) && !inStart && kb <= 320, `build: JS at start ${kb.toFixed(2)} KB gzip (max 320); the plaza and social code is a lazy chunk (${soc.join() || 'none'}, ${socKb.toFixed(2)} KB gzip), not in the start set${r.status ? ' · ' + (r.stderr || r.stdout).slice(0, 400) : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}

// 3 the game in headless Edge
let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5197; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
}
const env = { ...process.env, G7URL: url, G7TIMEOUT: '900', FREEZE: '1' };
for (const size of ['1180x820', '1920x1080']) {
  const b = run(['scripts/g7Shot.mjs', size, '-', 'scripts/n12Browser.js'], { env });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  const at = s => `[${size}] ${s}`;
  ok(!!R, at(`browser run${R ? '' : ': ' + b.stdout.slice(0, 900) + b.stderr.slice(0, 300)}`));
  ok(lines.some(l => l.trim() === 'errors: none'), at('page errors: ' + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300)));
  if (!R) continue;
  if (process.env.N12_JSON) fs.writeFileSync(path.join(os.tmpdir(), `n12-${size}.json`), JSON.stringify(R, null, 1));
  ok(R.lazy.made, at(`the plaza and social chunk loads and makes the plaza (fetched as its own module ${R.lazy.fetched})`));
  const Pr = R.props; ok(Pr.mesh && Pr.mat === 'MeshToonMaterial' && Pr.tris < 1500 && Pr.benches === D.plaza.benches && Pr.cols >= Pr.benches * 2 + 2, at(`the plaza props: one ${Pr.mat} mesh, ${Pr.tris} tris (benches, the old tree, the boulder, holds, pad), ${Pr.cols} colliders`));
  { const W = R.wander, A = W.acts, all = new Set(Object.values(A).flat());
    ok(['sit', 'chat', 'stand', 'walk', 'climb', 'away'].every(a => all.has(a)) && Object.values(A).every(v => v.length >= 4) && Object.values(W.dist).every(m => m > 25) && W.S.aways >= 1 && W.awaySec > 10 && W.S.laps >= 3 && W.S.tops >= 1 && W.S.falls >= 1 && W.shared >= 100,
      at(`2.5 min of the plaza: ${Object.entries(A).map(([k, v]) => `${k} ${v.join('/')} ${W.dist[k]} m`).join(' · ')}; out to the routes ${W.S.aways}x (${W.awaySec} s away); plaza boulder ${W.S.laps} laps, ${W.S.tops} tops, ${W.S.falls} falls; two or more in the plaza ${W.shared} of 150 s`));
    ok(W.S.chats >= 15 && W.said.length >= 5 && W.bubbles > 0, at(`they chat: ${W.S.chats} words in bubbles, ${W.said.length} different (${W.said.slice(0, 6).join(' / ')})`));
    ok(Object.values(W.minTree).every(m => m >= 2.0), at(`nobody walks through the old tree: closest ${Object.entries(W.minTree).map(([k, v]) => `${k} ${v} m`).join(', ')} (trunk and roots 1.9 m)`)); }
  { const B = R.bump, N = R.bumpNok;
    ok(B.near === 'mali' && /^Fist bump/.test(B.pill || '') && B.meet < 0.05 && B.held && B.spark > 0 && B.pillGone && B.line && /^New friend: Mali$/.test(B.note || '') && B.friends.mali && B.free && B.handBack > 0.3,
      at(`fist bump with Mali on her bench: pill "${B.pill}", the fists ${B.meet} m apart at the meet, both held still ${B.held}, ${B.spark} sparks, her line "${B.line}", note "${B.note}", saved ${JSON.stringify(B.friends)}, apart again ${B.handBack} m`));
    ok(B.again.bumps === 2 && B.again.first.join() === 'true,false' && !B.again.note, at(`a second bump with her: no second "New friend" (${B.again.first.join(', ')})`));
    ok(N.near === 'nok' && N.pill && N.meet < 0.05 && N.line && /^New friend: Nok$/.test(N.note || '') && N.friends.join() === 'mali,nok', at(`fist bump with Nok at the Crags: the fists ${N.meet} m apart, her line "${N.line}", "${N.note}", friends ${N.friends.join(', ')}`)); }
  { const G = R.page; ok(G.tab === 'Climber' && G.title === 'Friends 2/5' && G.list.length === 2 && G.list.every(l => /Friends since/.test(l)) && /Not met yet: Tong, Ploy, Ken/.test(G.rest || ''), at(`the journal's Climber page: "${G.title}" ${G.list.join(' | ')} · "${G.rest}"`)); }
  { const C = R.cheer, base = (o, kind) => o.target === kind && o.word && o.sparkle > 0;
    ok(base(C.plaza, 'plaza') && /^Cheer/.test(C.plaza.pill || '') && C.plaza.arms > 0 && !C.plaza.willFall && C.plaza.thanks && C.plaza.held && C.plaza.dist <= 25,
      at(`cheer a plaza climber (${C.plaza.dist} m): pill "${C.plaza.pill}", arms up ${C.plaza.arms}, "${C.plaza.word}", ${C.plaza.sparkle} stars, "${C.plaza.thanks}", the fall that was coming did not come: she topped out ${C.plaza.held}`));
    ok(C.belay.started && C.belay.mode === 'belay' && base(C.belay, 'belay') && /^Cheer/.test(C.belay.pill || '') && !C.belay.willFall && C.belay.thanks,
      at(`cheer Nok on belay at the Crags (${C.belay.dist} m from her belayer): "${C.belay.word}", ${C.belay.sparkle} stars, "${C.belay.thanks}", her fall on this try is off (pump ${C.belay.pump.join(' -> ')})`));
    ok(base(C.group, 'group') && C.group.who === 'pim' && C.group.arms > 0 && C.group.pace > 1.5 && C.group.paceAfter === 1 && C.group.thanks && C.group.dist <= 25,
      at(`cheer the Monolith group (Pim on lead, ${C.group.dist} m): "${C.group.word}", ${C.group.sparkle} stars, "${C.group.thanks}", a burst of pace ${C.group.pace}x, back to ${C.group.paceAfter}x after 6 s`));
    ok(C.dws.boarded && C.dws.target === 'dws' && C.dws.ownPill === 'Cheer' && C.dws.ourPillHidden && C.dws.dwsCheer && !C.dws.willFall && C.dws.sparkle > 0 && C.dws.boost === 'dws',
      at(`cheer Nok's deep water lap from the boat: its own pill "${C.dws.ownPill}" and H (no second pill ${C.dws.ourPillHidden}), the sparkle (${C.dws.sparkle}) and her fall is off`));
    ok(!C.none.pill && !C.none.cheered, at('nobody climbing near: no Cheer pill, H does nothing'));
    ok(R.cheerSaved === 4, at(`cheers counted in the save (the deep water one by dws.js as before): ${R.cheerSaved}`)); }
  { const T = R.th, E = R.en, thai = s => /[฀-๿]/.test(s || '');
    ok(T.lang === 'th' && /^ชนกำปั้น/.test(T.bumpPill) && thai(T.line) && T.note === 'เพื่อนใหม่: เคน' && /^เชียร์/.test(T.cheerPill) && thai(T.word) && /^เพื่อน 3\/5/.test(T.title || '') && /^เป็นเพื่อนกันตั้งแต่/.test(T.since || ''),
      at(`TH: "${T.bumpPill}", "${T.line}", "${T.note}", "${T.cheerPill}", "${T.word}", "${T.title}", "${T.since}"`));
    ok(E.lang === 'en' && /^Fist bump/.test(E.bumpPill) && !thai(E.line) && E.note === 'New friend: Tong' && /^Cheer/.test(E.cheerPill) && !thai(E.word) && /^Friends 4\/5/.test(E.title || '') && /^Friends since/.test(E.since || ''),
      at(`EN again: "${E.bumpPill}", "${E.line}", "${E.note}", "${E.cheerPill}", "${E.word}", "${E.title}"`)); }
  { const B = R.budget; ok(B.worst.tris <= 120000 && B.most.calls <= 100 && B.n >= 26, at(`budget at the plaza (max 100 calls, 120k tris, shadows in): ${B.n} views (6 places x 4 headings, a bump, a cheer), worst ${B.worst.tris} tris at ${B.worst.at}, most ${B.most.calls} calls at ${B.most.at}`)); }
}

// 4 shots
if (shots) {
  const dir = path.join(root, 'docs', 'cards', 'shots-n12'); fs.mkdirSync(dir, { recursive: true });
  const body = fs.readFileSync(path.join(root, 'scripts', 'n12Shots.js'), 'utf8'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'n12-shots-'));
  const list = [['plaza', '1920x1080', 'en'], ['plaza-near', '1180x820', 'en'], ['pills', '1180x820', 'en'], ['bump', '1180x820', 'en'], ['bump-nok', '1920x1080', 'en'], ['cheer', '1180x820', 'en'],
    ['cheer-belay', '1920x1080', 'en'], ['cheer-group', '1180x820', 'en'], ['cheer-dws', '1920x1080', 'en'], ['journal-friends', '1180x820', 'en'], ['pills', '1920x1080', 'th'], ['bump', '1180x820', 'th'], ['journal-friends', '1920x1080', 'th']];
  for (const [n, size, l] of list) {
    const f = path.join(tmp, `${n}-${l}.js`), png = path.join(dir, `${n}-${l}-${size}.png`); fs.writeFileSync(f, `const SHOT = '${n}', LANG = '${l}';\n` + body);
    const r = run(['scripts/g7Shot.mjs', size, png, f], { env }), lines = r.stdout.trim().split('\n'), res = lines[0] || '';
    ok(fs.existsSync(png) && !/EVAL ERROR/.test(r.stdout) && lines.some(q => q.trim() === 'errors: none'), `shot ${path.basename(png)} ${res.slice(0, 160)}`);
  }
  // the TH shots wrote 'th' into the shared Edge profile: put English back (and wait for Edge to write it) so the next check script starts as it expects
  const reset = path.join(tmp, 'reset.js'); fs.writeFileSync(reset, "const l = await import('/src/data/lang.js'); l.setLang('en'); const s = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'); s.lang = 'en'; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); await new Promise(r => setTimeout(r, 1500)); return { lang: s.lang };");
  const rr = run(['scripts/g7Shot.mjs', '1180x820', '-', reset], { env: { ...env, FREEZE: '' } }); ok(/"en"/.test(rr.stdout), 'profile left in English: ' + rr.stdout.trim().split('\n')[0]);
  fs.rmSync(tmp, { recursive: true, force: true });
}

// --all: the cards N12 must not break (the Crags belay, deep water, the Monolith group, the camp and its budget, hiking)
if (process.argv.includes('--all')) for (const [f, args] of [['gi3b1Checks.mjs', ['--no-shots']], ['gi3b2Checks.mjs', ['--no-shots']], ['gi3b3Checks.mjs', ['--no-shots']], ['n1Checks.mjs', ['--no-shots']], ['n7Checks.mjs', []], ['n10Checks.mjs', ['--no-shots']]]) {
  const r = run([`scripts/${f}`, ...args], { env: { ...process.env, G7URL: url, N7_NOREG: '1' } }); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim().slice(0, 300)}`);
  if (r.status !== 0) console.log(r.stdout.split('\n').filter(l => /^FAIL/.test(l)).join('\n').slice(0, 1500));
}
server?.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
