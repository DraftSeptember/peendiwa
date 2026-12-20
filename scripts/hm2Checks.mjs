// HM2 (owner 2026-12-20, card docs/cards/HM2.md): the player is the owner's rigged model in EVERY mode, never the ellipsoid figure; the character creator is off.   node scripts/hm2Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5262 (and stopped again).
//      HM2_SIZES=1180x820,1920x1080 (default) · HM2_ONLY=walk,lead (a list of case names) · HM2_LOAD=1 also times the first load against a baseline build: HM2_BASE=<dist of main> HM2_NEW=<dist of this branch>
// Browser cases: scripts/hm2Browser.js (one case per headless Edge run through scripts/g7Shot.mjs, FREEZE=1). Shots go to docs/cards/shots-hm2/<name>-1920x1080.png (the other size: a temp folder).
// Per case: 0 ellipsoid figures that are the player's (rig.draw is wrapped and the poses compared), the rigged model visible at the player's hips, as tall as a person, no NaN, no stretch past the joints,
// <= 100 calls and <= 120k tris, 0 page errors. Plus: the first start (new save, no ?debug) has no creator; the gear panel has no "Change look"; the first frame already has the model.
import { guardPort, guardAlive } from './viteGuard.mjs';
import { launchEdge } from './edgeProfile.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, ...opt });
const sizes = (process.env.HM2_SIZES || '1180x820,1920x1080').split(','), only = process.env.HM2_ONLY ? process.env.HM2_ONLY.split(',') : null;
const shotDir = path.join(root, 'docs', 'cards', 'shots-hm2'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hm2-')); fs.mkdirSync(shotDir, { recursive: true });
const EXE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5262; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const base = url.replace(/\/\?.*$/, '/');

// one page in headless Edge: opens `u` on an empty save, runs `fn` (async, in the page) once the loading card is gone, optionally takes a screenshot of that instant
async function page(u, size, fn, { shot = null, early = false } = {}) {
  const [W, H] = size.split('x').map(Number), dbg = 9500 + Math.floor(Math.random() * 400);
  const edge = launchEdge(EXE, ['--headless=new', `--remote-debugging-port=${dbg}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--lang=en-US', '--accept-lang=en-US', `--window-size=${W},${H}`]);
  let ws; const errs = [];
  try {
    let tabs; for (let i = 0; i < 100; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); if (tabs.find(t => t.type === 'page')) break; } catch { /* wait */ } await sleep(200); }
    ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
    let n = 0; const pend = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === 'Runtime.consoleAPICalled' && /warn|error/.test(m.params.type)) errs.push('console ' + m.params.type + ': ' + m.params.args.map(x => x.value ?? x.description ?? '').join(' ').slice(0, 300));
    else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) errs.push('log: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
    else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
    const send = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
    const ev = async e => { let r; for (let i = 0; i < 40 && !r; i++) { r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (!r) await sleep(300); } if (r?.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r?.result?.value; };
    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ try { localStorage.clear(); } catch {} window.__t0 = performance.now(); new MutationObserver((m, o) => { if (!document.getElementById('load') && document.getElementById('c')) { window.__loaded = performance.now(); o.disconnect(); } }).observe(document, { childList: true, subtree: true }); }` });
    await send('Storage.clearDataForOrigin', { origin: u.match(/^\w+:\/\/[^/]+/)[0], storageTypes: 'local_storage,indexeddb,cookies,websql,service_workers' });
    await send('Page.navigate', { url: u });
    await ev(`new Promise((r,j)=>{let n=0;const f=()=>(!window.__loaded&&window.__game&&!document.getElementById('load')&&(window.__loaded=performance.now()),window.__loaded&&!document.getElementById('load'))?r(1):++n>1200?j(new Error('no game')):setTimeout(f,25);f()})`);
    if (!early) await sleep(2500);
    const res = JSON.parse(await ev(`(async()=>{const g=window.__game;${fn}\n})().then(v=>JSON.stringify(v))`));
    if (shot) { await sleep(150); fs.writeFileSync(shot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); }
    return { res, errs };
  } catch (e) { return { res: null, errs: [String(e?.message || e), ...errs] }; } finally { try { ws?.close(); } catch { /* gone */ } edge.close(); }
}

const MODEL = `const m = g?.scene.getObjectByName('hero-model'); const rm = g?.rig.mesh;`;
const sane = (p, tag) => {   // one probe
  const b = p.model && p.ellipsoid === 0 && p.nan === 0 && p.height > 0.8 && p.height < 3.4 && p.fromHips < 1.3 && p.over < 0.8 && p.calls <= 100 && p.tris <= 120000;
  if (!b) console.log('   ', tag, JSON.stringify(p));
  return b;
};

// ---- the first start: a new save, nothing in the URL but ?debug&creator (the old way to force the creator): the creator stays shut, the model is in at the first frame
for (const size of sizes) {
  console.log(`\n== ${size}`);
  const f1 = path.join(size === '1920x1080' ? shotDir : tmp, `first-frame-${size}.png`);
  const a = await page(`${base}?debug&creator`, size, `${MODEL} return { model: !!m?.visible, rigFigureParts: rm ? rm.count : -1, creatorPanel: !!document.getElementById('cccss'), show: !!g.cam.st.show, uiOpen: g.modes.uiOpen, hero: [g.hero.s.x, g.hero.s.z], calls: (g.draw(), g.stats.calls), tris: g.stats.tris }`, { shot: f1, early: true });
  ok(!!a.res && a.errs.length === 0, `${size} first frame: page opens, 0 page errors${a.errs.length ? ' ' + a.errs.slice(0, 2) : ''}`);
  if (a.res) {
    ok(a.res.model, `${size} first frame: the rigged model is already drawn when the loading card goes (ellipsoid parts in the frame: ${a.res.rigFigureParts})`);
    ok(!a.res.creatorPanel && !a.res.show && !a.res.uiOpen, `${size} first start with ?creator: no character creator (panel ${a.res.creatorPanel}, camera turntable ${a.res.show}, ui open ${a.res.uiOpen})`);
  }
  const f2 = path.join(tmp, `plain-${size}.png`);   // the page as a player gets it: no ?debug at all
  const q = await page(`${base}`, size, `const hasModel = [...document.querySelectorAll('canvas')].length > 0; await new Promise(r => setTimeout(r, 2500)); return { panel: !!document.getElementById('cccss'), canvas: hasModel, ui: [...document.querySelectorAll('#ui *')].some(e => /creator|Done|Skin|Hair/i.test(e.className + ' ' + (e.dataset?.k || ''))) }`, { shot: f2, early: true });
  ok(!!q.res && q.errs.length === 0 && !q.res.panel && q.res.canvas, `${size} a new player with no URL flags: no creator after 2.5 s, page runs, 0 page errors${q.errs.length ? ' ' + q.errs.slice(0, 2) : ''}`);
}

// ---- the modes
const browser = fs.readFileSync(path.join(root, 'scripts', 'hm2Browser.js'), 'utf8');
function runCase(name, size, shot) {
  const f = path.join(tmp, name + '.js'); fs.writeFileSync(f, `const CASE = ${JSON.stringify({ name })};\n${browser}`);
  const out = shot ? path.join(size === '1920x1080' ? shotDir : tmp, `${shot}-${size}.png`) : '-';
  const b = run(['scripts/g7Shot.mjs', size, out, f], { env: { ...process.env, G7URL: url, G7TIMEOUT: '500', FREEZE: '1' } });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines[0]); } catch { /* reported by the caller */ }
  return { R, clean: lines.some(l => l.trim() === 'errors: none'), out: R ? '' : b.stdout.slice(0, 600) + b.stderr.slice(0, 300) };
}
const CASES = [
  ['creator', null, R => { ok(R.gearOpen && !R.lookBtn && !R.panel && !R.show, `the gear panel opens (${R.gearOpen}) without "Change look" (${R.lookBtn}); creator panel ${R.panel}, turntable ${R.show}`); }],
  ['walk', 'walk', R => ok(R.walk.every((p, i) => sane(p, 'walk ' + i)), `walking: ${R.walk.length} probes, the model at the player, 0 ellipsoid player figures`)],
  ['v1', 'climb-v1', R => ok(R.started && R.climb.every((p, i) => sane(p, 'v1 ' + i)), `${R.wall} bouldering (${R.moves} moves, ${R.phase}): the model on the holds, 0 ellipsoid`)],
  ['lead', 'climb-c3', R => ok(R.started && R.climb.every((p, i) => sane(p, 'lead ' + i)), `${R.wall} lead (${R.moves} moves, ${R.phase}): the model on the holds, 0 ellipsoid`)],
  ['hang', 'hang-after-fall', R => ok(R.started && R.sawFall && R.hang.every((p, i) => sane(p, 'hang ' + i)) && R.fall.every((p, i) => sane(p, 'fall ' + i)) && sane(R.pre, 'pre'), `fall and hang on the rope (fall ${R.sawFall}, catch ${R.sawCatch}, ${R.fall.length} fall probes): the model, 0 ellipsoid, no twist (max over ${Math.max(...[...R.fall, ...R.hang].map(p => p.over))} m)`)],
  ['mono', 'climb-mono', R => ok(R.started && R.climb.every((p, i) => sane(p, 'mono ' + i)), `Monolith pitch 1 (${R.moves} moves, ${R.phase}): the model on the holds, 0 ellipsoid`)],
  ['belay', 'belay', R => ok(R.started && R.on && R.belay.every((p, i) => sane(p, 'belay ' + i)), `you belay Nok (c1): you are the model at the belay spot, 0 ellipsoid player figures (Nok on the rope stays the rig: ${R.belay.map(p => p.figures)} figures drawn)`)],
  ['monoBelay', 'belay-monolith', R => ok(R.stMode !== 'ledge' || (R.belayOn && R.bring.every((p, i) => sane(p, 'bring ' + i))), `Monolith bring-up (state ${R.stMode}): you are the model, 0 ellipsoid`)],
  ['kayak', 'kayak', R => ok(R.boarded && R.kayak.every((p, i) => sane(p, 'kayak ' + i)), `in the kayak: the model, 0 ellipsoid`)],
  ['rowboat', 'rowboat', R => ok(R.boarded && R.row.every((p, i) => sane(p, 'row ' + i)), `in the rowboat: the model, 0 ellipsoid`)],
  ['rappel', 'rappel', R => ok(R.rappelOn && R.rappel.every((p, i) => sane(p, 'rappel ' + i)), `on the rappel: the model, 0 ellipsoid`)],
  ['photo', 'photo', R => ok(R.on && R.model && R.unknownFigures === 0 && R.nan === 0 && R.calls <= 100 && R.tris <= 120000, `photo mode (pro): the model drawn, ${R.unknownFigures} figures that are not NPCs, ${R.calls} calls ${R.tris} tris`)],
  ['photoPose', 'photo-selfie', R => ok(R.on && R.model && R.unknownFigures === 0 && R.nan === 0 && R.calls <= 100 && R.tris <= 120000, `photo mode (selfie pose ${R.pose}): the posed model drawn, ${R.unknownFigures} figures that are not NPCs`)],
];
for (const size of sizes) for (const [name, shot, f] of CASES) {
  if (only && !only.includes(name)) continue;
  const r = runCase(name, size, shot); ok(!!r.R, `${size} ${name}: browser run${r.R ? '' : ': ' + r.out}`); ok(r.clean, `${size} ${name}: 0 page errors`); if (r.R) { try { f(r.R); } catch (e) { ok(false, `${size} ${name}: ${e.message}`); } }
}

// ---- the first load is not slower by more than 0.2 s than main (two builds served by vite preview, 5 loads each, the median)
if (process.env.HM2_LOAD) {
  const ports = [5263, 5264], dists = [process.env.HM2_BASE, process.env.HM2_NEW], t = [[], []], servers = [];
  for (let k = 0; k < 2; k++) { await guardPort(ports[k]); servers.push(spawn(process.execPath, [vite, 'preview', '--outDir', path.resolve(dists[k]), '--port', String(ports[k]), '--strictPort'], { cwd: root, stdio: 'ignore' })); }
  for (let i = 0; i < 100; i++) { try { await fetch(`http://localhost:${ports[0]}/`); await fetch(`http://localhost:${ports[1]}/`); break; } catch { await sleep(100); } }
  for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) { const r = await page(`http://localhost:${ports[k]}/?debug`, '1920x1080', `return window.__loaded`, { early: true }); t[k].push(r.res); if (!r.res) console.log("   load probe failed:", r.errs.slice(0, 2)); }
  for (const s of servers) s.kill();
  const med = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  console.log('load (ms, navigation -> loading card gone): base ' + t[0].map(Math.round) + ' · new ' + t[1].map(Math.round));
  ok(med(t[1]) - med(t[0]) <= 200, `first load: median ${Math.round(med(t[1]))} ms vs main ${Math.round(med(t[0]))} ms (limit +200 ms)`);
}
server?.kill();
console.log(fail ? `\nFAILED ${fail}` : '\nALL OK'); process.exit(fail ? 1 : 0);
