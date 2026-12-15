// F4 (owner 2026-12-14, "ปรับเรื่องความสมูท"; card docs/cards/F4.md): node scripts/f4Checks.mjs   (run it with no other suite running: the frame times are real)
// 1 motion (scripts/f4Motion.js, dev server, loop stopped, stepped): no camera jump at a change of mode (>= 40), no body pop (>= 40), the same end places at 30 / 60 / 144 Hz
// 2 frames (scripts/f4Frames.js, the built game): six scenes at 1180x820 and 1920x1080: p50 <= 17.5 ms, p99 <= 25 ms, none over 50 ms after the warm-up; 4x CPU reported only
// 3 budgets: JS at start <= 320 KB gzip, <= 100 draw calls and <= 120k tris at the end of each scene
// Env: F4_ONLY=motion|dt|frames (a comma list), F4_SIZES=1180x820, F4_SCENES=walk,book, F4_CPU=0 (skip the 4x round), F4_ROOT=<another source tree, e.g. a copy of the
// commit before, for the "before" table>, F4_OUT=<file for the JSON of the numbers>. G7URL is used for the motion part if set (else a server of its own).
import { guardPort, guardAlive } from './viteGuard.mjs';
import { launchEdge } from './edgeProfile.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), root = process.env.F4_ROOT ? path.resolve(process.env.F4_ROOT) : here;
const req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
const EXE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const only = (process.env.F4_ONLY || 'motion,dt,frames').split(','), sizes = (process.env.F4_SIZES || '1180x820,1920x1080').split(',');
const SCENES = (process.env.F4_SCENES || 'walk,boulder,lead,mono,boat,book').split(',');
const TRAILS = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'island.json'), 'utf8')).trails;
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const NUM = { motion: {}, dt: {}, frames: {} };

const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
async function serve(args) {
  const port = await freePort(); await guardPort(port);
  const s = spawn(process.execPath, [vite, ...args, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* starting */ } await sleep(100); }
  guardAlive(s, port); return { url: `http://localhost:${port}/?debug`, stop: () => s.kill() };
}

// one page in headless Edge: load the game, run `body` (the text of an async function body with `g` = __game) with window.__f4 = arg
async function page(url, size, arg, body, { freeze = false, cpu = 1, timeout = 900, profile = false } = {}) {
  const [W, H] = size.split('x').map(Number), dbg = 9500 + Math.floor(Math.random() * 400);
  const edge = launchEdge(EXE, ['--headless=new', `--remote-debugging-port=${dbg}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--lang=en-US', '--accept-lang=en-US', `--window-size=${W},${H}`]);
  let ws, timer;
  try {
    let tabs; for (let i = 0; i < 100; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); if (tabs.find(t => t.type === 'page')) break; } catch { /* wait */ } await sleep(200); }
    ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
    let n = 0; const pend = new Map(), errs = [];
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error ' + m.params.args.map(a => a.value ?? a.description).join(' ')); };
    const send = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
    // (no result: the page was navigating. A wait is asked again; a run is not, or it would start over on the new page half-way)
    const ev = async (e, tries = 40) => { let r; for (let i = 0; i < tries && !r; i++) { r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (!r) await sleep(300); } if (!r) throw new Error('the page went away (a reload) while this ran'); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    // an empty save and the same "random" numbers each time; freeze: after the load card the game's own loop never runs (g.step moves time)
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ try { localStorage.clear(); } catch {} let s = 7; Math.random = () => ((s = s * 16807 % 2147483647) - 1) / 2147483646;${freeze ? " const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => document.getElementById('load') ? raf(f) : 0;" : ''} }` });
    await send('Storage.clearDataForOrigin', { origin: url.match(/^\w+:\/\/[^/]+/)[0], storageTypes: 'local_storage,indexeddb,cookies,websql,service_workers' });
    await send('Page.navigate', { url });
    await ev(`new Promise((r,j)=>{let n=0;const f=()=>window.__game&&!document.getElementById('load')?r(1):++n>600?j(new Error('no game')):setTimeout(f,100);f()})`);
    await sleep(freeze ? 400 : 3000);   // (the lazy chunks of the idle time)
    if (cpu > 1) await send('Emulation.setCPUThrottlingRate', { rate: cpu });
    let t0 = 0; if (profile) { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 500 }); await send('Profiler.start'); t0 = await ev('performance.now()'); }
    const run = ev(`(async()=>{window.__f4=${JSON.stringify(arg)};const g=__game;${body}\n})().then(v=>JSON.stringify(v))`, 1);
    const res = await Promise.race([run, new Promise((_, j) => { timer = setTimeout(() => j(new Error('timeout ' + timeout + ' s')), timeout * 1000); })]);
    const prof = profile ? (await send('Profiler.stop')).result.profile : null;
    return { res: JSON.parse(res), errs, prof, t0 };
  } catch (e) { return { res: null, errs: [String(e?.message || e)] }; } finally { clearTimeout(timer); try { ws?.close(); } catch { /* gone */ } edge.close(); }
}
// self time per function inside the long frames (spikes: { t, ms } in the page's clock; t0: that clock when the profile began)
function hot(prof, t0, spikes) {
  const by = new Map(prof.nodes.map(n => [n.id, n])), sum = new Map(); let t = 0, all = 0;
  const win = spikes.map(s => [s.t - s.ms - t0, s.t - t0]);
  for (let i = 0; i < prof.samples.length; i++) {
    t += prof.timeDeltas[i] / 1000; if (!win.some(([a, b]) => t > a && t <= b)) continue;
    const f = by.get(prof.samples[i]).callFrame, key = `${f.functionName || '(anonymous)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`, ms = prof.timeDeltas[i + 1] / 1000 || 0.5;
    if (f.functionName === '(idle)') continue; sum.set(key, (sum.get(key) || 0) + ms); all += ms;
  }
  return { busyMs: +all.toFixed(0), top: [...sum].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${v.toFixed(0)} ms  ${k}`) };
}
const script = f => fs.readFileSync(path.join(here, 'scripts', f), 'utf8');

// ---- the build (also the JS at start)
const PROFILE = process.env.F4_PROFILE === '1';   // F4_PROFILE=1: a CPU profile of each scene, and where the time of its long frames went
let dist = null;
function build() {
  if (dist) return dist;
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'f4-build-'));
  const r = spawnSync(process.execPath, [vite, 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'warn', ...(PROFILE ? ['--minify', 'false'] : [])], { cwd: root, encoding: 'utf8' });
  const dir = path.join(dist, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  const html = fs.existsSync(path.join(dist, 'index.html')) ? fs.readFileSync(path.join(dist, 'index.html'), 'utf8') : '', start = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]));
  const kb = js.filter(f => start.has(f)).reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f))).length, 0) / 1024;
  NUM.jsKB = +kb.toFixed(2); ok(r.status === 0 && js.length > 0 && (PROFILE || kb <= 320), `JS at start ${kb.toFixed(2)} KB gzip (limit 320${PROFILE ? '; not minified for the profile, not judged' : ''})${r.status ? '\n' + r.stderr : ''}`);
  return dist;
}

// ---- 1 motion
if (only.includes('motion') || only.includes('dt')) {
  const server = process.env.G7URL && !process.env.F4_ROOT ? { url: process.env.G7URL, stop() {} } : await serve([]);
  const body = script('f4Motion.js');
  await page(server.url, '1180x820', {}, 'return 1;', { freeze: true });   // one load first: vite's first optimising of three reloads the page
  if (only.includes('motion')) {
    const all = { transitions: 0, events: 0, byKind: {} };
    for (const part of (process.env.F4_PARTS || 'climb,travel,walk').split(',')) {
      const { res: R, errs } = await page(server.url, '1180x820', { part, trails: TRAILS }, body, { freeze: true, timeout: 1500 });
      ok(!!R && !errs.length, `motion ${part}: ran, 0 page errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ').slice(0, 600) : ''}`);
      if (!R) continue; NUM.motion[part] = R;
      const nt = Object.values(R.transitions).reduce((a, b) => a + b, 0), ne = Object.values(R.events).reduce((a, b) => a + b, 0); all.transitions += nt; all.events += ne; for (const [k, v] of Object.entries(R.events)) all.byKind[k] = (all.byKind[k] || 0) + v;
      console.log(`     ${part}: ${R.frames} frames, ${nt} changes ${JSON.stringify(R.transitions)}, events ${JSON.stringify(R.events)}`);
      console.log(`     ${part}: notes ${R.notes.join('; ')}`);
      ok(R.camCounts['0.1'] === 0, `motion ${part}: camera jumps over 0.1 m and 3x the 10 frames before: ${R.camCounts['0.1']} (over 0.05 m: ${R.camCounts['0.05']}; largest spike ${R.camWorst} m; ${R.camUnderFade} more under a full fade, not counted)${R.cam.length ? ' ' + JSON.stringify(R.cam.slice(0, 8)) : ''}`);
      ok(R.hipCount === 0, `motion ${part}: hips over 0.15 m a frame outside a fall: ${R.hipCount} (largest ${R.hipWorst} m; ${R.hipsUnderFade} moves under a full fade and ${R.hipsAtSwap} at a change of body (belay, boat), not counted)${R.hips.length ? ' ' + JSON.stringify(R.hips.slice(0, 8)) : ''}`);
    }
    ok(all.transitions >= 40, `motion: ${all.transitions} changes of camera tested (>= 40)`);
    ok(['start', 'grab', 'release', 'match', 'top', 'land'].every(k => all.byKind[k] > 0) && all.events >= 40, `motion: ${all.events} body events tested (>= 40) ${JSON.stringify(all.byKind)}`);
  }
  if (only.includes('dt')) {
    const at = {};
    for (const hz of [30, 60, 144]) {
      const { res: R, errs } = await page(server.url, '1180x820', { part: 'dt', hz }, body, { freeze: true, timeout: 600 });
      ok(!!R && !errs.length, `dt ${hz} Hz: ran${errs.length ? ': ' + errs.slice(0, 3).join(' | ').slice(0, 400) : ''}`); if (R) at[hz] = R;
    }
    NUM.dt = at;
    if (at[30] && at[60] && at[144]) {
      const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      // the end places (card: <= 5 cm) and, for information, places in the middle of a motion
      for (const [name, end] of [['walk', true], ['stance', true], ['moveL', true], ['moveR', true], ['after', true], ['walkOn', false], ['walkUp', false], ['moveLHalf', false], ['moveLSnap', false], ['moveRSnap', false], ['drop', false]]) {
        const keys = Object.keys(at[60][name] || {}), d = Object.fromEntries(keys.map(k => [k, Math.max(dist3(at[30][name][k], at[60][name][k]), dist3(at[144][name][k], at[60][name][k]), dist3(at[30][name][k], at[144][name][k]))]));
        const worst = Math.max(...Object.values(d)), say = `dt ${name}: apart ${(worst * 100).toFixed(1)} cm ${JSON.stringify(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, +(v * 100).toFixed(1)])))}`;
        if (end) ok(worst <= 0.05, say); else console.log('     ' + say + ' (mid-motion, not a criterion)');
      }
    }
  }
  server.stop();
}

// ---- 2 frames, on the built game
if (only.includes('frames')) {
  build();
  const server = await serve(['preview', '--outDir', dist]);
  const body = script('f4Frames.js'), CPU = process.env.F4_CPU === '0' ? [1] : [1, 4];
  for (const cpu of CPU) for (const size of sizes) for (const scene of SCENES) {
    const { res: R, errs, prof, t0 } = await page(server.url, size, { scene, trails: TRAILS }, body, { cpu, timeout: cpu > 1 ? 1500 : 600, profile: PROFILE });
    const tag = `${scene} ${size}${cpu > 1 ? ' 4x CPU' : ''}`;
    if (!R) { ok(false, `frames ${tag}: did not run: ${errs.slice(0, 3).join(' | ').slice(0, 600)}`); continue; }
    NUM.frames[tag] = R;
    const say = `frames ${tag}: p50 ${R.p50} p99 ${R.p99} max ${R.max} ms, over 33: ${R.over33}, over 50: ${R.over50} of ${R.n}`;
    if (cpu > 1) console.log('     ' + say + ' (report only)');
    else {
      ok(R.p50 <= 17.5 && R.p99 <= 25 && R.over50 === 0 && !errs.length, say + (errs.length ? ' errors: ' + errs.slice(0, 3).join(' | ').slice(0, 400) : ''));
      ok(R.calls <= 100 && R.tris <= 120000, `budget ${tag}: ${R.calls} calls, ${(R.tris / 1000).toFixed(1)}k tris at the end`);
    }
    if (R.spikes.length) console.log('     long frames ' + JSON.stringify(R.spikes.slice(0, 6)));
    if (prof && R.spikes.length) { R.hot = hot(prof, t0, R.spikes); console.log(`     in the long frames: ${R.hot.busyMs} ms busy\n       ` + R.hot.top.join('\n       ')); }
  }
  server.stop();
}
if (dist) fs.rmSync(dist, { recursive: true, force: true });
if (process.env.F4_OUT) fs.writeFileSync(process.env.F4_OUT, JSON.stringify(NUM, null, 1));
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
