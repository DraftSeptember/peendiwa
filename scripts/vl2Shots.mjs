// VL2: before / after pictures of the two climbs at 1920x1080 and how far they differ.   node scripts/vl2Shots.mjs <dist before> <dist after> <out folder>
// (the game's loop runs, so clouds, grass and leaves are a moment apart in the two: the diff is read as a share of pixels that moved by more than 12/255 and where they are, not as zero.)
import { guardPort, guardAlive } from './viteGuard.mjs';
import { launchEdge } from './edgeProfile.mjs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
const EXE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const [DB, DA, OUT] = process.argv.slice(2).map(p => path.resolve(p)); fs.mkdirSync(OUT, { recursive: true });
const TRAILS = JSON.parse(fs.readFileSync(path.join(here, 'src', 'data', 'island.json'), 'utf8')).trails;
const PROFILE = false;
const freePort = () => new Promise((res, rej) => { const s = net.createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
async function serve(dist) {
  const port = await freePort(); await guardPort(port);
  const s = spawn(process.execPath, [vite, 'preview', '--outDir', dist, '--port', String(port), '--strictPort'], { cwd: here, stdio: 'ignore' });
  for (let i = 0; i < 300; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* starting */ } await sleep(100); }
  guardAlive(s, port); return { url: `http://localhost:${port}/?debug`, stop: () => s.kill() };
}
function page(url, size, arg, body, { timeout = 600, shot = null } = {}) {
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
      if (shot) { await sleep(400); fs.writeFileSync(shot, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); }
      return { res: JSON.parse(res), errs, prof, t0 };
    } catch (e) { return { res: null, errs: [String(e?.message || e)] }; } finally { clearTimeout(timer); try { ws?.close(); } catch { /* gone */ } edge.close(); }
  })();
}

const SCENES = {
  lead: `const raf = () => new Promise(r => requestAnimationFrame(r)), sec = async s => { const t = performance.now(); while (performance.now() - t < s * 1000) await raf(); };
    g.goto('crags'); g.flushExtras(true); const b = g.routeSet.faces.flatMap(f => f.routes).find(r => r.id === 'c3') || g.routeSet.faces[0].routes[0];
    g.goto('crags'); g.flushExtras(true); for (let i = 0; i < 10; i++) await raf(); const yaw = Math.atan2(-b.front.x, -b.front.z); g.teleport(b.marker.x, b.marker.z, yaw); g.cam.st.yaw = yaw; await sec(1);
    g.modes.enterClimb(b.id); await sec(3.5); return b.id;`,
  mono: `const raf = () => new Promise(r => requestAnimationFrame(r)), sec = async s => { const t = performance.now(); while (performance.now() - t < s * 1000) await raf(); };
    g.goto('wallbase'); await g.loadPitch(); await sec(1.5); const d = g.pitch.debug; d.unjoin(); d.groupBase(); const r = d.routes[0]; g.teleport(r.marker.x, r.marker.z + 1.2, Math.PI); g.cam.st.yaw = Math.PI; await sec(1);
    d.join(); for (let i = 0; i < 600 && g.climb.phase !== 'climb'; i++) await raf(); await sec(2.5); return g.climb.phase;`,
};
function png(buf) {   // 8-bit RGB / RGBA, not interlaced
  let o = 8, W = 0, H = 0, ch = 4; const idat = [];
  while (o < buf.length) { const n = buf.readUInt32BE(o), t = buf.toString('latin1', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + n); if (t === 'IHDR') { W = d.readUInt32BE(0); H = d.readUInt32BE(4); ch = d[9] === 6 ? 4 : 3; } else if (t === 'IDAT') idat.push(d); o += 12 + n; }
  const raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(W * H * ch), st = W * ch; let prev = Buffer.alloc(st);
  for (let y = 0; y < H; y++) { const f = raw[y * (st + 1)], line = raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1)), cur = px.subarray(y * st, (y + 1) * st);
    for (let x = 0; x < st; x++) { const a = x >= ch ? cur[x - ch] : 0, b = prev[x], c = x >= ch ? prev[x - ch] : 0; let v = line[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; } cur[x] = v & 255; }
    prev = cur; }
  return { W, H, ch, px };
}
const DIR = { before: DB, after: DA };
for (const sc of Object.keys(SCENES)) {
  const f = {};
  for (const k of ['before', 'after']) { f[k] = path.join(OUT, `${sc}-${k}-1920x1080.png`); const sv = await serve(DIR[k]); const r = await page(sv.url, '1920x1080', { trails: TRAILS }, SCENES[sc], { shot: f[k] }); sv.stop(); console.log(sc, k, JSON.stringify(r.res), r.errs.slice(0, 2)); }
  const A = png(fs.readFileSync(f.before)), B = png(fs.readFileSync(f.after)); let n = 0, sum = 0, bx = [1e9, 1e9, -1, -1];
  for (let y = 0; y < A.H; y++) for (let x = 0; x < A.W; x++) { let m = 0; for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(A.px[(y * A.W + x) * A.ch + c] - B.px[(y * A.W + x) * B.ch + c])); sum += m; if (m > 12) { n++; bx = [Math.min(bx[0], x), Math.min(bx[1], y), Math.max(bx[2], x), Math.max(bx[3], y)]; } }
  console.log(`${sc}: ${A.W}x${A.H}, pixels moved by more than 12/255: ${n} (${(100 * n / (A.W * A.H)).toFixed(3)} %), mean largest-channel difference ${(sum / (A.W * A.H)).toFixed(3)}, box of them ${bx}`);
}
process.exit(0);
