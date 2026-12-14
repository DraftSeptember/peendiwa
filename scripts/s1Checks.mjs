// S1 checks (the share build, docs/cards/S1.md): node scripts/s1Checks.mjs
// 1 npm run build:share -> .cache/share/ (never dist/): only file types the host serves, relative paths, the island's data the same bytes as public/island, start JS <= 320 KB gzip
// 2 the normal build still ships the real .bin files · 3 the save when the browser refuses storage (node)
// 4 headless Chrome: a small server stands in for the host (the game under /x/y/, any other file type refused), the game inside <iframe sandbox="allow-scripts allow-same-origin">,
//   at 1180x820 and at phone size, then once with storage blocked: the island draws, she walks, climbs a boulder to the top and boards the boat, with real clicks, keys and touches; 0 page errors.
// The screenshots go to .cache/s1/.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const share = path.join(root, '.cache', 'share'), shots = path.join(root, '.cache', 's1');
const SERVED = 'html css js mjs wasm json txt csv png jpg webp svg gif mp3 ogg wav mp4 webm woff2 ttf'.split(' ');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = args => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const rel = (d, f) => path.relative(d, f).replace(/\\/g, '/');

// ---- 1 the share build
const dist = path.join(root, 'dist'), distState = () => (fs.existsSync(dist) ? walk(dist).map(f => rel(dist, f) + ':' + fs.statSync(f).mtimeMs).join() : 'none');
const distBefore = distState(), built = run([vite, 'build', '--mode', 'share', '--logLevel', 'warn']);
ok(built.status === 0, `vite build --mode share${built.status ? '\n' + built.stderr : ''}`);
if (built.status) process.exit(1);
ok(distState() === distBefore, `dist/ not touched (${distBefore === 'none' ? 'there is none' : 'unchanged'})`);
const files = walk(share).map(f => rel(share, f)).sort();
const badType = files.filter(f => !SERVED.includes(path.extname(f).slice(1)));
ok(!badType.length && files.includes('index.html'), `${files.length} files, only types the host serves${badType.length ? ': not ' + badType.join(' ') : ''}`);
const total = files.reduce((a, f) => a + fs.statSync(path.join(share, f)).size, 0), gzipSize = f => zlib.gzipSync(fs.readFileSync(f), { level: 9 }).length;
console.log(`     .cache/share: ${total} bytes (${(files.reduce((a, f) => a + gzipSize(path.join(share, f)), 0) / 1024).toFixed(0)} KB if every file is gzipped)`);
for (const f of files) console.log(`       ${String(fs.statSync(path.join(share, f)).size).padStart(7)}  ${f}`);
const html = fs.readFileSync(path.join(share, 'index.html'), 'utf8'), refs = [...html.matchAll(/(?:src|href)="([^"]*)"/g)].map(m => m[1]);
ok(refs.length > 0 && refs.every(r => r.startsWith('./')), `index.html: every path relative ${JSON.stringify(refs)}`);
const data = path.join(root, 'public', 'island'), diff = fs.readdirSync(data).filter(f => {
  const bin = f.endsWith('.bin'), out = path.join(share, 'island', bin ? f.slice(0, -4) + '.txt' : f);
  if (!fs.existsSync(out)) return true;
  return !fs.readFileSync(path.join(data, f)).equals(bin ? Buffer.from(fs.readFileSync(out, 'utf8'), 'base64') : fs.readFileSync(out));
});
ok(!diff.length, `island data: every file of public/island is in the share build, same bytes once decoded${diff.length ? ': not ' + diff.join(' ') : ''}`);
const startJs = [...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]), kb = startJs.reduce((a, f) => a + gzipSize(path.join(share, 'assets', f)), 0) / 1024;
ok(startJs.length > 0 && kb <= 320, `share build: JS at start ${kb.toFixed(2)} KB gzip (limit 320)`);

// ---- 2 the normal build is what it was
{
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 's1-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const list = r.status ? [] : walk(out).map(f => rel(out, f)), bins = fs.readdirSync(data).filter(f => f.endsWith('.bin'));
  const js = r.status ? [] : [...fs.readFileSync(path.join(out, 'index.html'), 'utf8').matchAll(/="\/assets\/([^"]+\.js)"/g)].map(m => m[1]), k = js.reduce((a, f) => a + gzipSize(path.join(out, 'assets', f)), 0) / 1024;
  ok(r.status === 0 && bins.every(f => list.includes('island/' + f)) && !list.some(f => f.endsWith('.txt')), `normal build: ${bins.length} real .bin files, no .txt`);
  ok(js.length > 0 && k <= 320, `normal build: paths from / as before, JS at start ${k.toFixed(2)} KB gzip (limit 320)`);
  fs.rmSync(out, { recursive: true, force: true });
}

// ---- 3 storage refused: the save lives for the visit
{
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  const s = await import('../src/core/save.js');
  let threw = null; try { s.recordTick('easy'); s.setSavedLang('th'); } catch (e) { threw = e.message; }
  ok(!threw && !!s.getTicks().easy && s.getLang() === 'th', `storage refused: no crash, the visit remembers its own ticks and language${threw ? ': ' + threw : ''}`);
}

// ---- sound refused: a browser that will not make, or not start, the audio context (node: the game's own sound is off in config.js, so the page cannot show this)
{
  let made = 0, unhandled = 0; const count = () => { unhandled++; }; process.on('unhandledRejection', count);
  const a = await import('../src/audio.js');
  globalThis.window = { AudioContext: class { constructor() { made++; throw new Error('NotAllowedError'); } } };
  let threw = null; try { a.startAudio(); a.startAudio(); a.toggleAudio(); } catch (e) { threw = e.message; }
  ok(!threw && made === 3, `sound refused when the context is made: caught, and tried again on the next tap${threw ? ': ' + threw : ''}`);
  const node = () => new Proxy(function () {}, { get: (_, k) => (k === 'getChannelData' ? () => new Float32Array(8) : k === 'then' ? undefined : node()), apply: () => node(), set: () => true });
  globalThis.window = { AudioContext: class { constructor() { return new Proxy({ sampleRate: 8, currentTime: 0, state: 'suspended', resume: () => Promise.reject(new Error('NotAllowedError')) }, { get: (t, k) => (k in t ? t[k] : node()) }); } } };
  const timer = globalThis.setInterval; globalThis.setInterval = () => 0;
  threw = null; try { a.startAudio(); a.startAudio(); } catch (e) { threw = e.message; }
  globalThis.setInterval = timer; await sleep(50); process.off('unhandledRejection', count);
  ok(!threw && !unhandled, `sound refused when it is started (resume rejects): caught${threw ? ': ' + threw : ''}${unhandled ? ', ' + unhandled + ' unhandled' : ''}`);
  delete globalThis.window;
}

// ---- 4 in the browser
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', txt: 'text/plain; charset=utf-8' };
const BASE = '/x/y/', refused = [];
const host = `<!doctype html><meta charset="utf-8"><title>host</title><style>html,body{margin:0;height:100%;overflow:hidden}iframe{border:0;width:100%;height:100%;display:block}</style><iframe id="f" sandbox="allow-scripts allow-same-origin"></iframe>`;
const server = http.createServer((q, res) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/host.html') return res.writeHead(200, { 'content-type': MIME.html }).end(host);
  if (p === '/favicon.ico') return res.writeHead(204).end();
  const name = p.startsWith(BASE) ? p.slice(BASE.length) || 'index.html' : null, file = name && path.join(share, name);
  if (!file || !file.startsWith(share + path.sep) || !SERVED.includes(path.extname(file).slice(1)) || !fs.existsSync(file)) { refused.push(p); return res.writeHead(404).end('not found'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(file).slice(1)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(fs.readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

process.env.EDGE_PROFILE_ROOT ||= path.join(root, '.cache', 'chrome-profiles');   // its own profiles: never an Edge one
const { launchEdge } = await import('./edgeProfile.mjs');   // (the launcher takes any Chromium)
fs.mkdirSync(shots, { recursive: true });

async function browser(name, W, H, { phone = false, blocked = false } = {}) {
  console.log(`---- ${name}: ${W}x${H}${phone ? ', touch' : ''}${blocked ? ', storage blocked' : ''}`);
  const dport = 9100 + Math.floor(Math.random() * 300);
  const chrome = launchEdge(CHROME, ['--headless=new', `--remote-debugging-port=${dport}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--autoplay-policy=user-gesture-required', '--lang=en-US', '--accept-lang=en-US', `--window-size=${W},${H}`]);
  let ws;
  try {
    let tab; for (let i = 0; i < 60 && !tab; i++) { try { tab = (await (await fetch(`http://127.0.0.1:${dport}/json`)).json()).find(t => t.type === 'page'); } catch { /* starting */ } if (!tab) await sleep(200); }
    if (!tab) throw new Error('Chrome did not start');
    ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('no devtools socket')); });
    let n = 0; const pend = new Map(), errs = [], urls = [];
    ws.onmessage = e => {
      const m = JSON.parse(e.data), p = m.params;
      if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id); }
      else if (m.method === 'Runtime.exceptionThrown') errs.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
      else if (m.method === 'Runtime.consoleAPICalled' && p.type === 'error') errs.push('console.error ' + p.args.map(a => a.value ?? a.description).join(' '));
      else if (m.method === 'Log.entryAdded' && p.entry.level === 'error') errs.push(`${p.entry.source}: ${p.entry.text} ${p.entry.url || ''}`);
      else if (m.method === 'Network.requestWillBeSent') urls.push(p.request.url);
    };
    const send = async (method, params = {}) => { const id = ++n; const r = await new Promise(res => { pend.set(id, res); ws.send(JSON.stringify({ id, method, params })); }); if (r.error) throw new Error(method + ': ' + r.error.message); return r.result; };
    const top = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    // code run inside the game's frame; `g` is __game (only with ?debug)
    const game = async body => { const s = await top(`document.getElementById('f').contentWindow.eval(${JSON.stringify(`(async()=>{const g=window.__game;${body}})().then(v=>JSON.stringify(v??null))`)})`); return JSON.parse(s); };
    const until = async (body, sec = 30) => { for (let i = 0; i < sec * 10; i++) { try { const v = await game(body); if (v) return v; } catch { /* the frame is loading */ } await sleep(100); } return null; };

    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: phone });
    if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    // blocked: what a browser that refuses storage does (every frame): the two storages throw on touch, IndexedDB throws on open
    if (blocked) await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const no = () => { throw new DOMException('blocked for this check', 'SecurityError'); }; for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { configurable: true, get: no }); if (window.IDBFactory) IDBFactory.prototype.open = no; }` });
    await send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });

    const shot = async label => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(shots, `${name}-${label}.png`), Buffer.from(r.data, 'base64')); return r.data; };
    const colours = png => top(`new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = 200; c.height = Math.round(200 * i.height / i.width); const x = c.getContext('2d'); x.drawImage(i, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data, s = new Set(); for (let k = 0; k < d.length; k += 4) s.add((d[k] >> 4) << 8 | (d[k + 1] >> 4) << 4 | d[k + 2] >> 4); r(s.size); }; i.src = 'data:image/png;base64,${png}'; })`);
    // real input: a mouse click or a finger tap, a held key or a finger drag on the left half (the walk stick)
    const tap = async (x, y) => {
      if (phone) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(60); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      else for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      await sleep(150);
    };
    const key = (type, code, vk, k) => send('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: vk });
    const forward = async ms => {
      if (phone) {
        const x = Math.round(W * 0.22), y = Math.round(H * 0.72);
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 6; i++) { await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 9 }] }); await sleep(30); }
        await sleep(ms); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else { await key('rawKeyDown', 'KeyW', 87, 'w'); await sleep(ms); await key('keyUp', 'KeyW', 87, 'w'); }
      await sleep(400);
    };
    const open = async query => {
      await top(`document.getElementById('f').src = ${JSON.stringify(BASE + 'index.html' + query)}`);
      await sleep(300);
      const up = await until(`return !document.getElementById('load') && !!document.getElementById('c')?.width && location.search === ${JSON.stringify(query)}`, 90);
      await top(`(() => { const f = document.getElementById('f'); f.focus(); f.contentWindow.focus(); })()`); await sleep(800);
      return !!up;
    };
    await send('Page.navigate', { url: origin + '/host.html' }); await sleep(500);

    // the page as a tester opens it: no ?debug
    ok(await open(''), `${name}: the page a tester opens (no ?debug) starts`);
    ok(await game(`return !g && document.getElementById('c').getContext('webgl2') !== null`), `${name}: no debug hook there, the WebGL canvas is up`);
    const a = await shot('1-start'), ca = await colours(a);
    ok(ca > 60, `${name}: the island draws (${ca} colour groups on screen)`);
    await tap(Math.round(W * 0.7), Math.round(H * 0.45)); await forward(2000);
    const b = await shot('2-walked');
    ok(a !== b && await colours(b) > 60, `${name}: after ${phone ? 'a drag on the stick' : 'holding W'} the view has changed`);
    if (blocked) ok(await game(`try { localStorage.length; return false; } catch { return true; }`), `${name}: storage really is refused inside the frame`);

    // the same build with ?debug, to read what happens
    ok(await open('?debug'), `${name}: starts with ?debug`);
    ok(await game(`g.draw(); return g.stats.calls > 10 && g.stats.tris > 10000 && g.backdrop != null`), `${name}: island drawn ${JSON.stringify(await game(`g.draw(); return { calls: g.stats.calls, tris: g.stats.tris }`))}`);
    await tap(Math.round(W * 0.7), Math.round(H * 0.45)); await sleep(300);
    ok(await game(`return g.audioInfo().ctx === null`), `${name}: no sound starts, neither on load nor on a ${phone ? 'tap' : 'click'} (config sound: false)`);

    const p0 = await game(`return [g.hero.s.x, g.hero.s.z]`); await forward(2000); const p1 = await game(`return [g.hero.s.x, g.hero.s.z]`), went = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    ok(went > 2, `${name}: she walks (${went.toFixed(1)} m)`);

    // a boulder: stand at it, tap its "Climb" pill, then climb it to the top (scripts/climbDriver.js: pointer events on the canvas)
    const find = `const Z = [...g.zones.values()].find(Z => Z.walls.some(w => w.id === 'easy')), w = Z.walls.find(w => w.id === 'easy');`;
    await game(`${find} g.goto(Z.z.id); g.step(20); const yaw = Math.atan2(-w.front.x, -w.front.z); g.teleport(w.marker.x, w.marker.z, yaw); g.cam.st.yaw = yaw; g.step(30); return true`);
    const pill = await until(`${find} const r = w.pill.el.getBoundingClientRect(); return w.pill.visible && r.width > 0 ? [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)] : null`, 10);
    if (pill) await tap(...pill);
    ok(!!pill && !!await until(`return g.climb.phase === 'climb'`, 20), `${name}: the boulder's Climb pill starts the climb`);
    await sleep(800); await shot('3-climbing');
    await game(fs.readFileSync(path.join(root, 'scripts', 'climbDriver.js'), 'utf8') + '; return true');
    const c = await game(`const r = await window.__climbDriver.run('easy'); return { done: r.done, moves: r.moves, fail: r.fail || null }`);
    ok(c.done, `${name}: she climbs it to the top ${JSON.stringify(c)}`);
    ok(!!await until(`return g.modes.mode === 'walk'`, 30) || await game(`window.__game.goto('camp'); g.step(120); return g.modes.mode === 'walk'`), `${name}: back on her feet`);
    // the Sent card of that climb: tapped away, as a player does
    const keep = await until(`const b = document.querySelector('.jc.sentc button.cta'), r = b?.getBoundingClientRect(); return b && r.width > 0 ? [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)] : null`, 15);
    if (keep) await tap(...keep);
    ok(!!keep && !!await until(`return !g.modes.uiOpen`, 10), `${name}: the Sent card shows, and a ${phone ? 'tap' : 'click'} closes it`);

    // the boat: on the pier, tap the pill, paddle
    await game(`g.goto('camp'); g.step(30); g.teleport(61.5, 235, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; g.step(30); return true`);
    const kp = await until(`const e = document.querySelector('.kayakpill'), r = e?.getBoundingClientRect(); return e && r.width > 0 && getComputedStyle(e).visibility !== 'hidden' ? [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)] : null`, 10);
    if (kp) await tap(...kp);
        ok(!!kp && !!await until(`return g.paddle.on`, 5), `${name}: she boards the boat from the pier's pill`);
    const q0 = await game(`return [g.paddle.boat.x, g.paddle.boat.z]`); await forward(3000);
    const q1 = await game(`return g.paddle.boat ? [g.paddle.boat.x, g.paddle.boat.z] : null`), rowed = q1 ? Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) : 0;
    ok(rowed > 2, `${name}: the boat paddles (${rowed.toFixed(1)} m)`);
    const boxes = await until(`return g.paddle.st.boxes`, 10);
    ok(boxes > 0, `${name}: the rocks in the water are loaded (island/markers.json under the sub-path: ${boxes} boxes)`);
    await shot('4-boat');

    // every lazy chunk resolves under the sub-path
    await game(`g.goto('camp'); g.step(30); return true`);
    const chunks = await game(`const names = ['loadPitch', 'loadHike', 'loadTrain', 'loadBoards', 'loadSocial', 'loadPhoto', 'loadScan', 'loadNature'], bad = []; await g.camp.ready(); for (const k of names) { try { await g[k](); } catch (e) { bad.push(k + ': ' + e.message); } } return { n: names.length + 1, bad }`);
    ok(!chunks.bad.length, `${name}: ${chunks.n} lazy chunks load ${JSON.stringify(chunks.bad)}`);
    await key('rawKeyDown', 'KeyJ', 74, 'j'); await key('keyUp', 'KeyJ', 74, 'j');
    ok(!!await until(`return !!document.querySelector('.jc')?.offsetParent || [...document.querySelectorAll('.jr-back')].some(e => getComputedStyle(e).display !== 'none')`, 10), `${name}: the journal opens`);
    await sleep(500); await shot('5-journal');

    ok(await open('?debug'), `${name}: a reload starts again`);
    const here = await game(`return g.here`);
    console.log(`     after the reload she is in "${here}"`);
    const kept = await game(`try { return JSON.parse(localStorage.getItem('peendiwa.v1'))?.ticks?.easy ?? null; } catch { return 'refused'; }`);
    ok(blocked ? kept === 'refused' : !!kept, `${name}: ${blocked ? 'storage blocked: the reload is a new visit and starts without a crash' : 'the tick on the boulder is still saved after a reload (' + kept + ')'}`);

    await sleep(1500);
    ok(!errs.length, `${name}: page errors: ${errs.length ? JSON.stringify(errs.slice(0, 5)) : 'none'}`);
    const outside = [...new Set(urls.filter(u => u.startsWith('http') && !u.startsWith(origin + BASE) && u !== origin + '/host.html' && u !== origin + '/favicon.ico'))];
    ok(!outside.length, `${name}: ${urls.length} requests, all under ${BASE}${outside.length ? ': not ' + outside.join(' ') : ''}`);
    // the error net itself: an error thrown in the frame must be seen
    const seen = errs.length; await game(`setTimeout(() => { throw new Error('s1 self test'); }, 0); return true`); await sleep(500);
    ok(errs.length > seen, `${name}: (an error thrown in the frame is caught by this check)`);
  } catch (e) { ok(false, `${name}: ${e.stack || e}`); }
  finally { try { ws?.close(); } catch { /* gone */ } chrome.close(); }
}

const only = process.argv[2];
for (const [name, W, H, o] of [['desk', 1180, 820, {}], ['phone', 390, 844, { phone: true }], ['blocked', 1180, 820, { blocked: true }]]) if (!only || only === name) await browser(name, W, H, o);
ok(!refused.length, `the host refused nothing${refused.length ? ': ' + [...new Set(refused)].join(' ') : ''}`);
server.close();
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
