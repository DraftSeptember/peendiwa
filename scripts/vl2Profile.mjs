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
const VAR = window.__f4.variant || 'base', cvs = document.getElementById('c'), gl = cvs.getContext('webgl2');
const P = window.__vl2 = { rows: [], links: [], cb: [], tick: 0, fr: 0 };
const lk = gl.linkProgram.bind(gl); gl.linkProgram = p => { P.links.push({ fr: P.fr, t: +performance.now().toFixed(1) }); return lk(p); };
const raf0 = window.requestAnimationFrame.bind(window); let lastTs = -1, acc = 0, accAt = 0;
window.requestAnimationFrame = f => raf0(ts => { const a = performance.now(); f(ts); const d = performance.now() - a; if (ts !== lastTs) { if (lastTs >= 0) P.cb.push({ t: accAt, ms: +acc.toFixed(2) }); lastTs = ts; acc = 0; accAt = a; } acc += d; });
const fin = VAR.includes('fin'), pr = g.post.render;
const X0 = gl.getExtension('EXT_disjoint_timer_query_webgl2'), DRAWS = VAR.includes('draws'), X = DRAWS ? null : X0; P.timer = !!X0;
if (DRAWS) {   // one timer query round every draw call: which draws cost the GPU time (by viewport, program, count)
  const progs = new Map(), agg = new Map(), pq = []; let nfr = 0;
  const info = p => { let i = progs.get(p); if (!i) { const fs = gl.getAttachedShaders(p).map(sh => gl.getShaderSource(sh)).find(t => t.includes('gl_FragColor') || t.includes('pc_fragColor')) || ''; i = { id: progs.size, len: fs.length, flags: ['rkL:rock', 'PAL[:snap', 'uAO:post', 'uS.z:sea', 'hor,:sky', 'uSway:sway', 'uDet:det', 'shadowMap:shadow', 'vFogY:fog', 'USE_INSTANCING:inst'].filter(f => fs.includes(f.split(':')[0])).map(f => f.split(':')[1]).join('+') }; progs.set(p, i); } return i; };
  for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const o = gl[fn].bind(gl);
    gl[fn] = (...a) => {
      if (pq.length > 400) return o(...a);
      const q = gl.createQuery(); gl.beginQuery(X0.TIME_ELAPSED_EXT, q); const r = o(...a); gl.endQuery(X0.TIME_ELAPSED_EXT);
      const vp = gl.getParameter(gl.VIEWPORT), pi = info(gl.getParameter(gl.CURRENT_PROGRAM)); q.key = vp[2] + 'x' + vp[3] + ' prog' + pi.id + '[' + pi.flags + '|' + pi.len + '] ' + fn.replace('draw', '') + ' n=' + a[fn.includes('Elements') ? 1 : 2] + (fn.includes('Instanced') ? ' x' + a[4] : ''); pq.push(q); return r;
    };
  }
  const poll = () => { while (pq.length && gl.getQueryParameter(pq[0], gl.QUERY_RESULT_AVAILABLE)) { const q = pq.shift(); if (!gl.getParameter(X0.GPU_DISJOINT_EXT)) { const e = agg.get(q.key) || { ms: 0, n: 0 }; e.ms += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; e.n++; agg.set(q.key, e); } gl.deleteQuery(q); } };
  P.draws = () => { for (let i = 0; i < 50; i++) poll(); return { frames: nfr, top: [...agg].map(([k, v]) => [k, +(v.ms / Math.max(1, nfr)).toFixed(3), v.n]).sort((a, b) => b[1] - a[1]).slice(0, 24) }; };
  P.resetDraws = () => { agg.clear(); nfr = 0; }; P.tickDraws = () => { nfr++; poll(); };
} const pend = []; let cur = null, ph = 0, row = null;
// two timer queries a frame: 'scene' = everything up to the MSAA resolve (the sun's shadow pass and the scene), 'post' = the resolve and the composite pass (the first gl.blitFramebuffer splits them)
const begin = k => { if (!X || pend.length > 12) { cur = null; return; } cur = gl.createQuery(); gl.beginQuery(X.TIME_ELAPSED_EXT, cur); cur.k = k; cur.row = row; };
const endq = () => { if (cur) { gl.endQuery(X.TIME_ELAPSED_EXT); pend.push(cur); cur = null; } };
const bl = gl.blitFramebuffer.bind(gl); gl.blitFramebuffer = (...a) => { if (ph === 1) { endq(); begin('post'); ph = 2; } return bl(...a); };
if (VAR.includes('noao')) { const u3 = gl.uniform3fv.bind(gl); gl.uniform3fv = (loc, v, ...r) => u3(loc, v && v.length === 3 && v[2] === 1 && Math.abs(v[0] - 0.85) < 1e-3 && Math.abs(v[1] - 0.75) < 1e-3 ? [v[0], v[1], 0] : v, ...r); }
g.post.render = (s, c) => {
  if (DRAWS) P.tickDraws();
  const t0 = performance.now(); row = { t: +t0.toFixed(1), sub: 0, fin: 0, gpu: -1, scene: -1, post: -1 }; P.rows.push(row); P.fr++; ph = 1; begin('scene');
  pr(s, c); endq(); ph = 0;
  const t1 = performance.now(); let t2 = t1; if (fin) { gl.finish(); t2 = performance.now(); } row.sub = +(t1 - t0).toFixed(2); row.fin = +(t2 - t1).toFixed(2);
  while (pend.length && gl.getQueryParameter(pend[0], gl.QUERY_RESULT_AVAILABLE)) { const q = pend.shift(); if (!gl.getParameter(X.GPU_DISJOINT_EXT)) q.row[q.k] = +(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6).toFixed(2); gl.deleteQuery(q); }
};
if (VAR.includes('order')) { let last = -1e9; const pr2 = g.post.render; g.post.render = (s, c) => { const now = performance.now(); if (now - last > 500) { last = now; s.traverse(o => { if (!o.isMesh) return; if (o.renderOrder === -2 && o.geometry.type === 'SphereGeometry') o.renderOrder = 100; else if (/^ground-/.test(o.name)) o.renderOrder = 1; }); } return pr2(s, c); }; }
if (VAR.includes('nosh')) g.sun.castShadow = false;
if (VAR.includes('dpr')) { const k = VAR.includes('dpr50') ? 0.5 : 0.75; const w = innerWidth, h = innerHeight; g.post.resize(w, h, k); }
if (VAR.includes('nosky')) g.sky.visible = false;
`;
// shader experiments (text swaps in the shader source before it compiles; the look changes, the point is the GPU time): noao2 = no contact darkening, notexR = no photo rock textures, notexN = no noise-texture fetches, noflat = no rock surface at all
const SHADER_HOOK = `{ const V2 = '__VARIANT__', o = WebGL2RenderingContext.prototype.shaderSource, H = 'vec4 T0(sampler2D s, vec2 p){ return vec4(.5); }\\n';
  WebGL2RenderingContext.prototype.shaderSource = function (sh, src) {
    if (src.includes('gl_FragColor') || src.includes('pc_fragColor')) {
      if (V2.includes('noao2') && src.includes('uAO')) src = src.replace('uAO.z>0.', 'false');
      if (V2.includes('notexR') && src.includes('uTR')) src = src.replace(/texture2D\\(uT[RC],/g, 'T0(uTR,').replace('void main(', H + 'void main(');
      if (V2.includes('notexN') && src.includes('uN,')) src = src.replace(/texture2D\\(uN,/g, 'T0(uN,').replace('void main(', H + 'void main(');
    }
    return o.call(this, sh, src);
  }; }`;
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
      await send('Page.addScriptToEvaluateOnNewDocument', { source: SHADER_HOOK.replace('__VARIANT__', arg.variant || 'base') });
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
const body = PROBE + body0.replace(tail, 'return { vl2: window.__vl2, draws: window.__vl2.draws?.(), ...res,');
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2) : 0; };
const mean = a => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : 0);
const server = await serve(dist), OUT = {};
if (process.env.VL2_BODY) {   // VL2_BODY=<file>: run that page-side body (g = __game) once and print what it returns
  const r = await page(server.url, SIZES[0], { trails: TRAILS, variant: 'base' }, fs.readFileSync(process.env.VL2_BODY, 'utf8'));
  console.log(JSON.stringify(r.res, null, 1), r.errs.slice(0, 3)); server.stop(); process.exit(0);
}
for (const size of SIZES) for (const scene of SCENES) for (const variant of VARIANTS) {
  const { res: R, errs, prof, t0 } = await page(server.url, size, { scene, trails: TRAILS, variant }, body);
  const tag = `${scene} ${size} ${variant}`;
  if (!R) { console.log(`${tag}: did not run: ${errs.slice(0, 2).join(' | ')}`); continue; }
  const rows = R.vl2.rows.slice(-(R.n + 1)), t1 = rows[0]?.t ?? 0, cb = R.vl2.cb.filter(c => c.t >= t1).map(c => c.ms), links = R.vl2.links.filter(l => l.t >= t1);
  const sub = rows.map(r => r.sub), fin = rows.map(r => r.fin), gpu = rows.map(r => (r.scene >= 0 && r.post >= 0 ? r.scene + r.post : -1)).filter(x => x >= 0), scn = rows.map(r => r.scene).filter(x => x >= 0), pst = rows.map(r => r.post).filter(x => x >= 0);
  OUT[tag] = { p50: R.p50, p99: R.p99, max: R.max, over33: R.over33, over50: R.over50, n: R.n, calls: R.calls, tris: R.tris, cb: { mean: mean(cb), p99: q(cb, 0.99), max: q(cb, 1) }, sub: { mean: mean(sub), p99: q(sub, 0.99), max: q(sub, 1) }, fin: { mean: mean(fin), p99: q(fin, 0.99), max: q(fin, 1) }, gpu: { timer: R.vl2.timer, n: gpu.length, mean: mean(gpu), p50: q(gpu, 0.5), p99: q(gpu, 0.99), max: q(gpu, 1), over12: gpu.filter(x => x > 12).length, scene: mean(scn), post: mean(pst), postP99: q(pst, 0.99) }, links: links.length, spikes: R.spikes.slice(0, 6) };
  console.log(`${tag}: frame p50 ${R.p50} p99 ${R.p99} max ${R.max}, over33 ${R.over33} over50 ${R.over50} of ${R.n} | rAF cb mean ${OUT[tag].cb.mean} p99 ${OUT[tag].cb.p99} max ${OUT[tag].cb.max} | submit mean ${OUT[tag].sub.mean} p99 ${OUT[tag].sub.p99} | GPU (timer ${OUT[tag].gpu.timer}, ${OUT[tag].gpu.n} frames) mean ${OUT[tag].gpu.mean} p50 ${OUT[tag].gpu.p50} p99 ${OUT[tag].gpu.p99} max ${OUT[tag].gpu.max} over12 ${OUT[tag].gpu.over12} | scene ${OUT[tag].gpu.scene} post ${OUT[tag].gpu.post} (p99 ${OUT[tag].gpu.postP99}) | shader links ${links.length} | ${R.calls} calls ${(R.tris / 1000).toFixed(1)}k tris`);
  if (R.draws) { console.log(`   per draw (ms a frame over ${R.draws.frames} frames; sum of the top ${R.draws.top.length}: ${R.draws.top.reduce((a, b) => a + b[1], 0).toFixed(2)})`); for (const [k, v, n] of R.draws.top) console.log(`     ${v.toFixed(3)}  ${k}  (${n})`); }
  { const hi = rows.map((r, i) => ({ i, scene: r.scene, post: r.post })).filter(r => r.scene >= 0 && r.post >= 0 && r.scene + r.post > 15), runs = []; for (const h of hi) { const l = runs[runs.length - 1]; if (l && h.i - l.end <= 2) { l.end = h.i; l.n++; l.sc += h.scene; l.po += h.post; } else runs.push({ start: h.i, end: h.i, n: 1, sc: h.scene, po: h.post }); }
    if (runs.length) console.log('   GPU > 15 ms runs (frame index of the measured part: n frames, mean scene / post): ' + runs.slice(0, 14).map(r => `${r.start}:${r.n}f ${(r.sc / r.n).toFixed(1)}/${(r.po / r.n).toFixed(1)}`).join(' | ') + (runs.length > 14 ? ` ... ${runs.length} runs` : '')); }
  if (R.spikes.length) console.log('   long frames ' + JSON.stringify(R.spikes.slice(0, 6)));
  if (prof && R.spikes.length) { const h = hot(prof, t0, R.spikes); console.log(`   in the long frames: ${h.busyMs} ms busy\n     ` + h.top.join('\n     ')); }
  if (errs.length) console.log('   errors ' + errs.slice(0, 2).join(' | ').slice(0, 300));
}
server.stop(); if (own) fs.rmSync(dist, { recursive: true, force: true });
if (process.env.VL2_OUT) fs.writeFileSync(process.env.VL2_OUT, JSON.stringify(OUT, null, 1));
process.exit(0);
