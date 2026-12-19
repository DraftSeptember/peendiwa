// D1 checks (Azure as deep water solo, docs/cards/D1.md): node scripts/d1Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a running dev server (else one is started on port 5199 and stopped). PARTS=world,release,camera,shots to run some only.
// 1 the start JS in a real build (<= 320 KB gzip) · 2 in headless Edge (scripts/d1Browser.js): steep faces and a roof, deep water under every metre of every line, no
//   walking start, the swim and boat starts, all 7 topped and the jump, a release at every metre (where you land, the camera on you, the pose, the splash by height, the
//   height on the label), water on screen at 25 / 50 / 90 % of every line (1180x820 and 1920x1080), the record after a reload, the budget, 0 page errors · 3 the shots.
import { guardPort, guardAlive } from './viteGuard.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { shoot, SHOTS } from './d1Shots.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const PARTS = (process.env.PARTS || 'build,world,release,wall,camera,shots').split(',');

if (PARTS.includes('build')) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'd1-build-')), r = spawnSync(process.execPath, [vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, encoding: 'utf8' });
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', start = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const gz = list => list.reduce((s, f) => s + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024, kb = gz(js.filter(f => start.has(f))), azure = js.filter(f => /^azure/.test(f));
  ok(r.status === 0 && kb > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip (limit 320); deep water solo is its own chunk, ${gz(azure).toFixed(2)} KB, not in the start files: ${azure.length === 1 && !start.has(azure[0])}`);
  ok(azure.length === 1 && !start.has(azure[0]), 'the Azure chunk is loaded after start');
  fs.rmSync(out, { recursive: true, force: true });
}

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5199; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd1-')), body = fs.readFileSync(path.join(root, 'scripts', 'd1Browser.js'), 'utf8');
function browse(label, size, part, ids, then = null) {
  const f = path.join(tmp, 'part.js'); fs.writeFileSync(f, `const PART = '${part}', IDS = ${JSON.stringify(ids)};\n${body}`);
  const env = { ...process.env, G7URL: url, G7TIMEOUT: '900' };
  if (then) { env.THEN = path.join(tmp, 'then.js'); fs.writeFileSync(env.THEN, then); }
  const t0 = Date.now(), r = spawnSync(process.execPath, ['scripts/g7Shot.mjs', size, '-', f], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, env });
  const lines = r.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported */ }
  ok(!!R, `${label}: browser run (${Math.round((Date.now() - t0) / 1000)} s)${R ? '' : ' ' + r.stdout.slice(0, 700) + r.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), `${label}: page errors: ${(lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300)}`);
  if (R && then) { const l = lines.find(x => x.startsWith('after reload')); try { R.then = JSON.parse(l.slice('after reload '.length)); } catch { R.then = null; } }
  if (process.env.DUMP && R) fs.writeFileSync(path.join(process.env.DUMP, `d1-${part}-${size}-${(ids || []).join('')}.json`), JSON.stringify(R, null, 1));
  return R;
}
const budgetOk = (label, list) => ok(list.length > 0 && list.every(b => b.calls <= 100 && b.tris <= 120000), `${label} budget: ${list.length} views, most ${Math.max(...list.map(b => b.calls))} draw calls (<= 100), ${(Math.max(...list.map(b => b.tris)) / 1000).toFixed(1)}k triangles with shadows (<= 120k)`);

let tops = null;
if (PARTS.includes('world')) {
  const W = browse('world', '1180x820', 'world', null);
  if (W) {
    const list = W.routes;
    ok(list.map(r => r.id).join() === 'd1,d2,d3,d4,d5,d6,d7' && list.map(r => r.grade).join() === '5c,6a,6a+,6b,6b+,6c,7a', `7 routes, grades in the same order: ${list.map(r => `${r.id} ${r.grade} ${r.h} m`).join(' · ')}`);
    const steep = list.filter(r => r.avg >= 15), roofs = list.filter(r => r.roof >= 2);
    ok(steep.length >= 5, `overhang (average past vertical, measured on the rock): ${list.map(r => `${r.id} ${r.avg}°`).join(', ')}: ${steep.length} of 7 at 15° or more (need 5)`);
    ok(roofs.length >= 1, `roof (45° or more for 2 m or more): ${roofs.map(r => `${r.id} ${r.roof} m`).join(', ') || 'none'}`);
    ok(list.every(r => r.wet === r.points), `deep water (>= 3 m) straight under the climber, every 1 m from 1 m to the top, 3 places across each line: ${list.reduce((s, r) => s + r.wet, 0)} of ${list.reduce((s, r) => s + r.points, 0)} points${list.filter(r => r.worst).map(r => ` · ${r.id} ${JSON.stringify(r.worst)}`).join('')}`);
    ok(W.spots === 0 && W.walk.every(w => w.phase === 'idle' && w.gap > 3) && list.every(r => r.markerGround <= W.sea - 3), `no walking start: no walk prompts for d1..d7, E on the nearest dry ledge (${Math.min(...W.walk.map(w => w.gap))} m or more from the buoy) does nothing, every buoy over water ${Math.max(...list.map(r => r.markerGround))} m or lower`);
    ok(W.swim.every(s => s.found && s.pill && s.phase === 'climb' && s.hands > 0 && s.hands <= 2.2 && s.hips < 1.3), `swim start: ${W.swim.map(s => `${s.id} ${s.phase} hands ${s.hands} m`).join(' · ')} (pill "${W.swim[0]?.text}")`);
    ok(W.boat.boarded && W.boat.found && W.boat.phase === 'climb', `from the boat ("Swim to the wall"): swam ${W.boat.sec} s to d4 and got on (${W.boat.phase})`);
    ok(W.tops.every(t => t.done && t.phase === 'top' && t.splashed), `climbDriver tops all 7 and jumps: ${W.tops.map(t => `${t.id} ${t.done ? 'top' : 'FAIL ' + t.fail} from ${t.from} m, splash ${t.big}, "${t.label} m"`).join(' · ')}`);
    ok(W.tops.every(t => Math.abs(t.label - t.from) <= 0.55), 'jump labels within 0.5 m of the height you jumped from');
    budgetOk('world', W.budget); tops = W.tops;
  }
}

let falls = [];
if (PARTS.includes('release')) {
  const then = `const s = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'); g.goto('azure'); g.step(30, 1 / 60); g.teleport(236, 100, 0); g.step(30, 1 / 60); g.journal.show('@me'); await new Promise(r => setTimeout(r, 300)); return { high: s.highSplash ?? null, line: (document.querySelector('.jin')?.textContent.match(/Highest splash: \\d+ m/) || [null])[0] };`;
  let high = null, best = 0, after = null, budget = [];
  for (const ids of [['d1', 'd2', 'd3'], ['d4', 'd5'], ['d6'], ['d7']]) {
    const R = browse('release ' + ids.join(' '), '1180x820', 'release', ids, ids[0] === 'd7' ? then : null); if (!R) continue;
    falls.push(...R.falls); budget.push(...R.budget); if (ids[0] === 'd7') { after = R.then; high = R.high; }
  }
  const good = falls.filter(f => !f.fail);
  ok(falls.length >= 60 && good.length === falls.length, `releases at every metre: ${good.length} of ${falls.length}${falls.filter(f => f.fail).map(f => ` · ${f.id} hold ${f.stop}: ${f.fail}`).join('')}`);
  ok(good.every(f => f.splashed && f.land && f.swim), `every release lands in deep water and you swim: ${good.filter(f => f.splashed && f.land && f.swim).length}/${good.length}${good.filter(f => !f.land).map(f => ` · ${f.id} from ${f.from} m at ${f.landAt} ${JSON.stringify(f.landWhy)}`).slice(0, 5).join('')}`);
  const air = good.reduce((s, f) => s + f.air, 0), airWet = good.reduce((s, f) => s + f.airWet, 0);
  ok(air > 0 && airWet === air, `and all the way down there is only water under you: ${airWet}/${air} frames in the air`);
  const frames = good.reduce((s, f) => s + f.frames, 0), seen = good.reduce((s, f) => s + f.seen, 0), low = good.filter(f => f.seen < f.frames * 0.95);
  ok(frames > 0 && seen >= frames * 0.95 && !low.length, `the camera sees you in ${(100 * seen / frames).toFixed(1)}% of ${frames} falling frames, every fall 95% or more${low.map(f => ` · LOW ${f.id} from ${f.from} m ${f.seen}/${f.frames}`).slice(0, 6).join('')}`);
  const high4 = good.filter(f => f.from >= 6);
  const posed = high4.filter(f => f.hands >= 0.35 && f.legs >= 0.15 && f.tuck && f.tuck.hands > 0 && f.tuck.feet > 0.4 && f.tuck.head > 0.3);
  ok(posed.length === high4.length && high4.length > 0, `falls of 6 m or more: arms and legs go (hands move ${Math.min(...high4.map(f => f.hands))} m or more), then feet first with the arms up: ${posed.length}/${high4.length}${high4.filter(f => !posed.includes(f)).slice(0, 4).map(f => ` · ${f.id} ${f.from} m ${JSON.stringify([f.hands, f.legs, f.tuck])}`).join('')}`);
  const wrong = good.filter(f => !(Math.abs(f.label - f.from) <= 0.55) || f.text !== `Splash! ${f.label} m`);
  ok(!wrong.length, `the label reads the height (within 0.5 m) on all ${good.length}${wrong.slice(0, 4).map(f => ` · ${f.id} ${f.from} m "${f.text}"`).join('')}`);
  const near = h => good.reduce((a, f) => (Math.abs(f.from - h) < Math.abs(a.from - h) ? f : a), good[0]);
  const six = near(6), eighteen = near(18), sorted = [...good].sort((a, b) => a.from - b.from);
  ok(six && eighteen && six.big < eighteen.big && sorted.every((f, i) => !i || f.big >= sorted[i - 1].big - 0.011), `splash by height: ${six?.from} m → ${six?.big}, ${eighteen?.from} m → ${eighteen?.big}, never smaller from higher`);
  ok(good.every(f => f.shake > 0 && f.sway > 0.04), `up again with a shake of the head (${Math.min(...good.map(f => f.sway))} m or more)`);
  best = Math.max(0, ...good.map(f => f.label));
  ok(high === best && after?.high === best && after?.line === `Highest splash: ${best} m`, `the highest fall is kept after a reload and shown in the journal: saved ${high}, after reload ${after?.high}, "${after?.line}" (highest ${best})`);
  if (budget.length) budgetOk('falls', budget);
  if (tops) { const rows = tops.map(t => { const h = Math.max(...good.filter(f => f.id === t.id).map(f => f.from)), f = good.find(q => q.id === t.id && q.from === h); return f ? { id: t.id, jump: t.big, fall: f.big, per: (t.big / Math.min(2.3, Math.max(0.7, 0.55 + t.from / 11))), spread: t.spread } : null; }).filter(Boolean);
    ok(rows.length === 7 && rows.every(q => q.per >= 1.3), `the jump from the top splashes bigger than a fall from the same height (x${rows.map(q => q.per.toFixed(2)).join(', x')}), arms out to ${Math.max(...rows.map(q => q.spread))} m`); }
}

if (PARTS.includes('wall')) for (const size of (process.env.SIZES || '1180x820,1920x1080').split(',')) {
  const R = browse('wall ' + size, size, 'wall', null); if (!R) continue;
  const good = R.falls.filter(f => !f.fail), over = good.filter(f => f.max > 0.2);   // C7: 0.1 -> 0.2. The play lens is now 116 deg with k 1.0 (it was 74 / 0.05): the same fall camera sees the cliff beside the line at the edges of the picture, so 11-17% of the grid reaches rock that was outside a 74 deg picture. A rock over a fifth of the frame still fails (the hero is judged apart: the release part, `sees`)
  ok(good.length === 21 && good.every(f => f.frames > 0) && !over.length, `${size} no wall across the picture in a fall: ${good.length} of 21 falls (low, half way, high on 7 lines), the most a steep thing between the camera and you takes is ${(100 * Math.max(0, ...good.map(f => f.max))).toFixed(0)}% of the frame (at most 20, C7)${over.slice(0, 5).map(f => ` · ${f.id} from ${f.from} m: ${(100 * f.max).toFixed(0)}% at ${f.at} m ${JSON.stringify(f.who)}`).join('')}`);
  ok(good.length > 0 && good.every(f => f.ms <= 50), `${size} picking the fall's camera: the longest of a fall's first frames takes ${Math.max(0, ...good.map(f => f.ms))} ms (at most 50)`);
}

if (PARTS.includes('camera')) for (const size of ['1180x820', '1920x1080']) {
  const R = browse('camera ' + size, size, 'camera', null); if (!R) continue;
  const low = R.views.filter(v => v.phase !== 'climb' || v.water < 0.2);
  ok(R.views.length === 21 && !low.length, `${size} water on screen while climbing at 25 / 50 / 90% of every route (rays through the screen): least ${(100 * Math.min(...R.views.map(v => v.water))).toFixed(0)}%, mean ${(100 * R.views.reduce((s, v) => s + v.water, 0) / R.views.length).toFixed(0)}% (need 20%)${low.map(v => ` · ${v.id} ${v.k} ${v.phase} ${(100 * v.water).toFixed(0)}%`).join('')}`);
  budgetOk(size + ' climbing', R.budget);
}

if (PARTS.includes('shots')) {
  const notes = [], res = await shoot('after', { url, log: m => notes.push(m) }), dir = path.join(root, 'docs', 'cards', 'shots-d1');
  const pairs = Object.keys(res).filter(k => !res[k].errors && res[k].o && fs.existsSync(res[k].png) && fs.existsSync(path.join(dir, `before-${k}.png`)));
  ok(pairs.length === Object.keys(SHOTS).length * 2, `before / after shots in docs/cards/shots-d1/: ${pairs.length} pairs (${pairs.join(', ')})${pairs.length === Object.keys(res).length ? '' : ' · ' + notes.filter(n => n.includes('[page errors') || !n.includes('{')).join(' | ')}`);
}
server?.kill(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
