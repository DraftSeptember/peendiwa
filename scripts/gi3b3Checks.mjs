// G-I3b3 checks (the Monolith: wall base, three pitches, the summit): node scripts/gi3b3Checks.mjs [--no-shots]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise one is started on port 5197 (and stopped again).
// 1 gi1Check / gi2Check still ALL OK · 2 a real build: the JS at start, the Monolith's own lazy chunk · 3 in headless Edge at 1180x820 and 1920x1080 (scripts/gi3b3Browser.js through g7Shot.mjs, FREEZE=1):
//   the module is lazy, three routes with their anchors under the lips, the ledges hold you, budget at the wall base / each ledge / the summit, the group climbs by itself (seen), join -> lead pitch 1..3
//   with the climb driver, bring Nok up (held and alone), the summit view and stamp, three rappels to the ground with a photo on the rope, EN and TH text, 0 page errors · 4 shots in docs/cards/shots-gi3b3/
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

// 1 the node checks
for (const f of ['gi1Check.mjs', 'gi2Check.mjs']) { const r = run([`scripts/${f}`]); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim()}`); }

// 2 the bundle: the Monolith is its own lazy chunk (the JS at start is P2's to bring under 320 KB: printed, not judged here)
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'gi3b3-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const gz = f => zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length / 1024, kb = js.filter(f => startJs.has(f)).reduce((a, f) => a + gz(f), 0);
  const mono = js.filter(f => !startJs.has(f) && /islandPitch/.test(f)), monoKb = mono.reduce((a, f) => a + gz(f), 0);
  ok(r.status === 0 && mono.length === 1, `build: the Monolith is a lazy chunk (${mono.join() || 'none'}, ${monoKb.toFixed(2)} KB gzip); JS at start ${kb.toFixed(2)} KB gzip (limit 320: P2's JS trim)${r.status ? '\n' + r.stderr : ''}`);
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
  const b = run(['scripts/g7Shot.mjs', size, '-', 'scripts/gi3b3Browser.js'], { env });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported below */ }
  const at = s => `[${size}] ${s}`;
  ok(!!R, at(`browser run${R ? '' : ': ' + b.stdout.slice(0, 900) + b.stderr.slice(0, 300)}`));
  ok(lines.some(l => l.trim() === 'errors: none'), at('page errors: ' + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300)));
  if (!R) continue;
  if (process.env.GI3B3_JSON) fs.writeFileSync(path.join(os.tmpdir(), `gi3b3-${size}.json`), JSON.stringify(R, null, 1));
  ok(R.startZone === 'wallbase' || (R.lazy.before && !R.lazy.fetched && R.lazy.after), at(`lazy: no Monolith module before the wall base is shown (start zone ${R.startZone}, loaded after: ${R.lazy.after})`));
  ok(R.routesOk, at('routes: ' + R.routes.map(r => `${r.id} "${r.name}" ${r.grade.split(' ')[0]} ${r.bolts} bolts, foot ${r.base} (ledge ${r.below}), anchor ${r.anchorY} under the lip ${r.lip}`).join(' · ')));
  ok(R.ledgesOk, at('the ledges hold you: ' + R.ledges.map(l => `ledge ${l.k} (${l.top}): toward the lip y ${l.lipWalk[1]} z ${l.lipWalk[2]}, along y ${l.alongWalk[1]}`).join(' · ')));
  ok(R.boulders.length === 2 && R.boulders.every(b => b.holds >= 4 && b.pill), at('wall-base boulders: ' + R.boulders.map(b => `${b.id} ${b.grade} ${b.holds} holds`).join(', ')));
  ok(R.budgetOk, at('budget (max 100 calls, 120k tris, shadows in; worst of 8 headings at each place, and while leading / bringing Nok up / on the rappels): ' + Object.entries(R.budget).map(([k, v]) => `${k} ${v.calls} calls ${(v.tris / 1000).toFixed(1)}k`).join(' · ')));
  ok(R.groupOk, at(`the group on its own: ${R.group.steps.join(' ')} -> back at the foot after ~${R.group.sec} s (game time), Pim on pitch 1 on screen ${R.group.onScreen} times, rope drawn`));
  ok(R.joinPill.en === 'Join the groupPitch 1 of 3 · ' + R.routes[0].grade && /ปีนไปกับกลุ่ม/.test(R.joinPill.th || ''), at(`join pill "${R.joinPill.en}" / "${R.joinPill.th}"`));
  ok(R.multiOk, at('join -> multi-pitch: ' + (R.pitches || []).map(r => `P${r.k} ${r.climb?.done ? 'sent' : 'NOT sent'} (clips ${r.climb?.clips}/${r.climb?.bolts}, rope in Nok's hands ${r.climb?.rope}) -> lip y ${r.arrive?.at?.[1]} in ${r.arrive?.sec} s${r.leadPill ? ', pill "' + r.leadPill + '"' : ''}`).join(' · ') + ` · reached ${Object.keys(R.reached).join(',')}`));
  ok(R.bringOk, at('bring Nok up: ' + (R.pitches || []).map(r => `P${r.k} ${r.brought?.time} s (took in ${r.brought?.took} s, alone ${r.brought?.alone}, said ${r.brought?.said?.join('/')}), Nok at y ${r.brought?.nok?.[1]}`).join(' · ')));
  ok(R.summitOk, at(`summit: stamp "${R.pitches?.[2]?.view?.stamp}" / "${R.pitches?.[2]?.view?.stampTh}", wide camera at y ${R.pitches?.[2]?.view?.camY}, register ${R.summits.length}`));
  ok(R.photoOk, at(`photo on the rope: stopped (moved ${R.photo.ropeStillM} m), free camera moved ${R.photo.camMoved} m, buttons ${R.photo.buttons.join('/')}, saved ${R.photo.saved} PNG (${R.photo.size} chars), back on the rope ${R.photo.back}`));
  ok(R.downOk, at(`rappel down: pill "${R.downPill}", legs ${(R.down.legs || []).map(l => `${l.leg}: ${l.sec} s`).join(', ')}, end y ${R.down.end.at[1]} (ground ${R.down.end.ground}), ${R.down.end.mode}, group ${R.down.end.st}`));
  ok(R.textOk, at('EN/TH text: ' + ['bringUp', 'joinGroup', 'summitStamp', 'photoSaved'].map(k => `"${R.text.en[k]}"/"${R.text.th[k]}"`).join(' ')));
}

// 4 shots
if (shots) {
  const dir = path.join(root, 'docs', 'cards', 'shots-gi3b3'); fs.mkdirSync(dir, { recursive: true });
  const body = fs.readFileSync(path.join(root, 'scripts', 'gi3b3Shots.js'), 'utf8'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gi3b3-shots-'));
  const list = [['wallbase-join', '1180x820', 'en'], ['group-climbing', '1180x820', 'en'], ['lead-pitch2', '1180x820', 'en'], ['bring-up', '1180x820', 'en'], ['summit-stamp', '1920x1080', 'en'], ['summit-stamp', '1180x820', 'th'],
    ['rappel-photo', '1180x820', 'en'], ['monolith-wide', '1920x1080', 'en'], ['ledge2-view', '1920x1080', 'en']];
  for (const [name, size, l] of list) {
    const f = path.join(tmp, `${name}-${l}.js`), png = path.join(dir, `${name}-${l}-${size}.png`); fs.writeFileSync(f, `const SHOT = '${name}', LANG = '${l}';\n` + body);
    const r = run(['scripts/g7Shot.mjs', size, png, f], { env }), lines = r.stdout.trim().split('\n'), res = lines[0] || '';
    ok(fs.existsSync(png) && !/EVAL ERROR/.test(r.stdout) && lines.some(q => q.trim() === 'errors: none'), `shot ${path.basename(png)} ${res.slice(0, 160)}`);
  }
  // the TH shot wrote 'th' into the shared Edge profile: put English back (and wait for Edge to write it) so the next check script starts as it expects
  const reset = path.join(tmp, 'reset.js'); fs.writeFileSync(reset, "const l = await import('/src/data/lang.js'); l.setLang('en'); const s = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'); s.lang = 'en'; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); await new Promise(r => setTimeout(r, 3000)); return l.lang;");
  const rr = run(['scripts/g7Shot.mjs', '1180x820', '-', reset], { env: { ...env, FREEZE: '' } }); ok(/"en"/.test(rr.stdout), 'profile left in English: ' + rr.stdout.trim().split('\n')[0]);
  fs.rmSync(tmp, { recursive: true, force: true });
}
server?.kill();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
