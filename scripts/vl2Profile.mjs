// VL2: where do the long frames of lead / mono at 1920x1080 come from?  node scripts/vl2Profile.mjs   (timing: run it with no other suite running)
// Plays the f4 scene (scripts/f4Frames.js) on the built game with a probe in front of it (the page side below), once per variant, and prints per scene and variant:
//   frame p50 / p99 / max, over 33 ms; the CPU time of the game's rAF callback (logic + render submit); the render submit alone (post.render); the GPU wait (gl.finish after it, only with the 'fin' variant:
//   it removes the pipelining, so frame times of a 'fin' run are not comparable, the wait is); the shader links that happened during the measured part; and what the long frames were doing.
// Env: VL2_SCENES=lead,mono  VL2_SIZES=1920x1080  VL2_VARIANTS=base,fin,nosh (comma list; any of: base fin nosh dpr75 dpr50 nosky nofar hidezone)  VL2_DIST=<a built folder to reuse>  VL2_OUT=<json file>  VL2_PROFILE=1 (CPU profile of the long frames; build not minified)
import { guardPort, guardAlive } from './viteGuard.mjs';
import { launchEdge } from './edgeProfile.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
const EXE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const SCENES = (process.env.VL2_SCENES || 'lead,mono').split(','), SIZES = (process.env.VL2_SIZES || '1920x1080').split(','), VARIANTS = (process.env.VL2_VARIANTS || 'base,fin,nosh,dpr75').split(',');
const TRAILS = JSON.parse(fs.readFileSync(path.join(here, 'src', 'data', 'island.json'), 'utf8')).trails;
const PROFILE = process.env.VL2_PROFILE === '1';

const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
async function serve(dist) {
  const port = await freePort(); await guardPort(port);
  const s = spawn(process.execPath, [vite, 'preview', '--outDir', dist, '--port', String(port), '--strictPort'], { cwd: here, stdio: 'ignore' });
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* starting */ } await sleep(100); }
  guardAlive(s, port); return { url: `http://localhost:${port}/?debug`, stop: () => s.kill() };
}
// the page side: a probe, then the f4 scene itself (its result gets the probe's rows)
const PROBE = `
const V = window.__f4.variant || 'base', cvs = document.getElementById('c'), gl = cvs.getContext('webgl2');
const P = window.__vl2 = { rows: [], links: [], cb: [], tick: 0, fr: 0 };
const lk = gl.linkProgram.bind(gl); gl.linkProgram = p => { P.links.push({ fr: P.fr, t: +performance.now().toFixed(1) }); return lk(p); };
const raf0 = window.requestAnimationFrame.bind(window); let lastTs = -1, acc = 0, accAt = 0;
window.requestAnimationFrame = f => raf0(ts => { const a = performance.now(); f(ts); const d = performance.now() - a; if (ts !== lastTs) { if (lastTs >= 0) P.cb.push({ t: accAt, ms: +acc.toFixed(2) }); lastTs = ts; acc = 0; accAt = a; } acc += d; });
const fin = V.includes('fin'), pr = g.post.render;
g.post.render = (s, c) => { const t0 = performance.now(); pr(s, c); const t1 = performance.now(); let t2 = t1; if (fin) { gl.finish(); t2 = performance.now(); } P.rows.push({ t: +t0.toFixed(1), sub: +(t1 - t0).toFixed(2), fin: +(t2 - t1).toFixed(2) }); P.fr++; };
if (V.includes('nosh')) g.sun.castShadow = false;
if (V.includes('dpr')) { const k = V.includes('dpr50') ? 0.5 : 0.75; const w = innerWidth, h = innerHeight; g.post.resize(w, h, k); }
if (V.includes('nosky')) g.sky.visible = false;
`;
function page(url, size, arg, body, { timeout = 600 } = {}) {
  return (async () => {
    const [W, H] = size.split('x').map(Number), dbg = 9500 + Math.floor(Math.random() * 400);
    const edge = launchEdge(EXE, ['--headless=new', `--remote-debugging-port=${dbg}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--lang=en-US', '--accept-lang=en-US', `--window-size=${W},${H}`]);
    let ws, timer;
    try {
      let tabs; for (let i = 0; i < 100; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); if (tabs.find(t => t.type === 'page')) break; } catch { /* wait */ } await sleep(200); }
      ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
      let n = 0; const pend = new Map(), errs = [];
      ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
      const send = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
      const ev = async (e, tries = 40) => { let r; for (let i = 0; i < tries && !r; i++) { r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (!r) await sleep(300); } if (!r) throw new Error('page went away'); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
      await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ try { localStorage.clear(); } catch {} let s = 7; Math.random = () => ((s = s * 16807 % 2147483647) - 1) / 2147483646; }` });
      await send('Storage.clearDataForOrigin', { origin: url.match(/^\w+:\/\/[^/]+/)[0], storageTypes: 'local_storage,indexeddb,cookies,websql,service_workers' });
      await send('Page.navigate', { url });
      await ev(`new Promise((r,j)=>{let n=0;const f=()=>window.__game&&!document.getElementById('load')?r(1):++n>600?j(new Error('no game')):setTimeout(f,100);f()})`);
      await sleep(3000);
      let t0 = 0; if (PROFILE) { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 500 }); await send('Profiler.start'); t0 = await ev('performance.now()'); }
      const run = ev(`(async()=>{window.__f4=${JSON.stringify(arg)};const g=__game;${body}\n})().then(v=>JSON.stringify(v))`, 1);
      const res = await Promise.race([run, new Promise((_, j) => { timer = setTimeout(() => j(new Error('timeout')), timeout * 1000); })]);
      const prof = PROFILE ? (await send('Profiler.stop')).result.profile : null;
      return { res: JSON.parse(res), errs, prof, t0 };
    } catch (e) { return { res: null, errs: [String(e?.message || e)] }; } finally { clearTimeout(timer); try { ws?.close(); } catch { /* gone */ } edge.close(); }
  })();
}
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
let dist = process.env.VL2_DIST ? path.resolve(process.env.VL2_DIST) : null, own = false;
if (!dist) {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'vl2-build-')); own = true;
  const r = spawnSync(process.execPath, [vite, 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'warn', ...(PROFILE ? ['--minify', 'false'] : [])], { cwd: here, encoding: 'utf8' });
  if (r.status) { console.log(r.stderr); process.exit(1); }
}
console.log('dist', dist);
const body0 = fs.readFileSync(path.join(here, 'scripts', 'f4Frames.js'), 'utf8'), tail = 'return { ...res,';
if (!body0.includes(tail)) throw new Error('f4Frames.js changed: the probe cannot find its return');
const body = PROBE + body0.replace(tail, 'return { vl2: window.__vl2, ...res,');
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : 0; };
const mean = a => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : 0);
const server = await serve(dist), OUT = {};
for (const size of SIZES) for (const scene of SCENES) for (const variant of VARIANTS) {
  const { res: R, errs, prof, t0 } = await page(server.url, size, { scene, trails: TRAILS, variant }, body);
  const tag = `${scene} ${size} ${variant}`;
  if (!R) { console.log(`${tag}: did not run: ${errs.slice(0, 2).join(' | ')}`); continue; }
  const rows = R.vl2.rows.slice(-(R.n + 1)), t1 = rows[0]?.t ?? 0, cb = R.vl2.cb.filter(c => c.t >= t1).map(c => c.ms), links = R.vl2.links.filter(l => l.t >= t1);
  const sub = rows.map(r => r.sub), fin = rows.map(r => r.fin);
  OUT[tag] = { p50: R.p50, p99: R.p99, max: R.max, over33: R.over33, over50: R.over50, n: R.n, calls: R.calls, tris: R.tris, cb: { mean: mean(cb), p99: q(cb, 0.99), max: q(cb, 1) }, sub: { mean: mean(sub), p99: q(sub, 0.99), max: q(sub, 1) }, fin: { mean: mean(fin), p99: q(fin, 0.99), max: q(fin, 1) }, links: links.length, spikes: R.spikes.slice(0, 6) };
  console.log(`${tag}: frame p50 ${R.p50} p99 ${R.p99} max ${R.max}, over33 ${R.over33} over50 ${R.over50} of ${R.n} | rAF cb mean ${OUT[tag].cb.mean} p99 ${OUT[tag].cb.p99} max ${OUT[tag].cb.max} | submit mean ${OUT[tag].sub.mean} p99 ${OUT[tag].sub.p99} | gpu wait mean ${OUT[tag].fin.mean} p99 ${OUT[tag].fin.p99} max ${OUT[tag].fin.max} | shader links ${links.length} | ${R.calls} calls ${(R.tris / 1000).toFixed(1)}k tris`);
  if (R.spikes.length) console.log('   long frames ' + JSON.stringify(R.spikes.slice(0, 6)));
  if (prof && R.spikes.length) { const h = hot(prof, t0, R.spikes); console.log(`   in the long frames: ${h.busyMs} ms busy\n     ` + h.top.join('\n     ')); }
  if (errs.length) console.log('   errors ' + errs.slice(0, 2).join(' | ').slice(0, 300));
}
server.stop(); if (own) fs.rmSync(dist, { recursive: true, force: true });
if (process.env.VL2_OUT) fs.writeFileSync(process.env.VL2_OUT, JSON.stringify(OUT, null, 1));
process.exit(0);
