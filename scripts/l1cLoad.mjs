// L1c: load time to the first game frame of a built game, in headless Edge. node scripts/l1cLoad.mjs <distDir> [runs]
// Serves the folder itself, hooks requestAnimationFrame before the page runs: time from navigation start to the end of the first frame that draws (pixel read back).
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
import { launchEdge } from './edgeProfile.mjs';
const [dist, runs = '5'] = process.argv.slice(2), EXE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', sleep = ms => new Promise(r => setTimeout(r, ms));
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, s) => { let f = path.join(dist, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith(path.sep) || f === path.normalize(dist)) f = path.join(f, 'index.html'); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(e ? '' : d); }); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = 9500 + Math.floor(Math.random() * 400), edge = launchEdge(EXE, ['--headless=new', `--remote-debugging-port=${port}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--window-size=1180,820']);
let tabs; for (let i = 0; i < 50; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.find(t => t.type === 'page')) break; } catch { /* wait */ } await sleep(200); }
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
let n = 0; const pend = new Map(), errs = []; ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description); };
const send = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { f(t); if (window.__ff === undefined && window.__game && !document.getElementById('load')) { const c = document.getElementById('c'), gl = c && c.getContext('webgl2'); if (gl) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); window.__ff = performance.now(); } } }); }` });
const ms = [];
for (let i = 0; i < Number(runs) + 1; i++) {
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/?debug&run=${i}` }); await sleep(300);
  let v; for (let k = 0; k < 300 && !v; k++) { v = (await send('Runtime.evaluate', { expression: 'window.__ff', returnByValue: true })).result?.result?.value; if (!v) await sleep(100); }
  if (i) ms.push(Math.round(v));   // the first run warms the browser and is left out
}
console.log(JSON.stringify({ dist, firstFrameMs: ms, median: [...ms].sort((a, b) => a - b)[ms.length >> 1], errors: errs }));
ws.close(); edge.close(); server.close(); process.exit(0);
