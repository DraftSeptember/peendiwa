// Boot checks: node scripts/bootChecks.mjs
// The BUILT game (vite build + vite preview: the dev server never showed this) opens with every kind of save that changes what is loaded before the first frame: none, last
// seen at My Camp, asleep at each wild camp, last seen at Azure. Without ?debug: the first frame within gi4's load limit, 0 errors. With ?debug: you are where the save says,
// with that place's lazy chunk in. Env: BOOT_DIST=<folder> checks an existing build instead of making one.
// Why it matters: a lazy chunk imports from the entry chunk, so a top-level `await` of one in the entry hangs the built page on its loading card for good.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchEdge } from './edgeProfile.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), EXE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const LIMIT = 3000, WAIT = 30000, KEY = 'peendiwa.v1';
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

let out = process.env.BOOT_DIST, made = null;
if (!out) {
  out = made = fs.mkdtempSync(path.join(os.tmpdir(), 'boot-build-'));
  const r = spawnSync(process.execPath, [vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  ok(r.status === 0, `vite build${r.status ? '\n' + r.stderr : ''}`);
  if (r.status) process.exit(1);
}
const free = () => new Promise(res => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const port = await free(), server = spawn(process.execPath, [vite, 'preview', '--outDir', out, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
const URL_ = `http://localhost:${port}/`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(URL_)).ok) break; } catch { /* starting */ } await sleep(200); }

const dbg = await free(), edge = launchEdge(EXE, ['--headless=new', `--remote-debugging-port=${dbg}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--lang=en-US']);
const done = code => { edge.close(); server.kill(); if (made) fs.rmSync(made, { recursive: true, force: true }); process.exit(code); };
let tabs; for (let i = 0; i < 75; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${dbg}/json`)).json(); if (tabs.find(t => t.type === 'page')) break; } catch { /* starting */ } await sleep(200); }
if (!tabs?.find(t => t.type === 'page')) { ok(false, 'Edge did not start'); done(1); }
const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
let n = 0, errs = []; const pend = new Map();
ws.onmessage = e => {
  const m = JSON.parse(e.data), p = m.params;
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  else if (m.method === 'Runtime.exceptionThrown') errs.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
  else if (m.method === 'Runtime.consoleAPICalled' && p.type === 'error') errs.push('console.error ' + p.args.map(a => a.value ?? a.description).join(' '));
  else if (m.method === 'Log.entryAdded' && p.entry.level === 'error' && !/\/favicon\.ico$/.test(p.entry.url || '')) errs.push(`${p.entry.source}: ${p.entry.text} ${p.entry.url || ''}`);   // (not the favicon: the browser asks for one by itself, the game names none)
};
const send = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const until = async expression => { for (let t = 0; t < WAIT; t += 200) { const v = await ev(expression); if (v) return v; await sleep(200); } return null; };
await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 820, deviceScaleFactor: 1, mobile: false });

const camp = id => ({ hike: { camps: { [id]: { pitched: '2026-12-01', rests: 1 } }, respawn: id } });
const island = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'island.json'), 'utf8'));
// there: run in the ?debug page, true when you are where the save says
const CASES = [
  { name: 'no save', save: null, there: `!!__game.here` },
  { name: 'saved at My Camp', save: { island: { zone: 'home' } }, there: `__game.here === 'home' && !!__game.camp.fire` },
  ...island.wildCamps.map(c => ({ name: `asleep at ${c.id}`, save: camp(c.id), there: `(() => { const g = __game, at = g.hike?.camps.spawnOf('${c.id}'); return !!at && g.here === at.zone && Math.hypot(g.hero.s.x - at.pos[0], g.hero.s.z - at.pos[1]) < 2; })()` })),
  { name: 'saved at Azure', save: { island: { zone: 'azure' } }, there: `__game.here === 'azure' && !!__game.az` },
];
for (const c of CASES) {
  await send('Page.navigate', { url: 'about:blank' });
  await send('Storage.clearDataForOrigin', { origin: URL_.slice(0, -1), storageTypes: 'all' });
  const source = `if (location.protocol === 'http:') { try { ${c.save ? `localStorage.setItem('${KEY}', ${JSON.stringify(JSON.stringify(c.save))})` : ''} } catch {} new MutationObserver((_, o) => { if (document.body && !document.getElementById('load')) { window.__up = Math.round(performance.now()); o.disconnect(); } }).observe(document, { childList: true, subtree: true }); }`;
  const script = (await send('Page.addScriptToEvaluateOnNewDocument', { source })).result.identifier;
  errs = [];
  await send('Page.navigate', { url: URL_ });
  const up = await until('window.__up || 0');
  await sleep(1500);   // what comes right after the first frame (idle chunks) may still complain
  ok(!!up && up <= LIMIT, `${c.name}: first frame at ${up ? up + ' ms' : `none in ${WAIT / 1000} s`} (at most ${LIMIT})`);
  ok(!errs.length, `${c.name}: 0 errors${errs.length ? ': ' + errs.slice(0, 3).join(' | ').slice(0, 400) : ''}`);
  errs = [];
  await send('Page.navigate', { url: URL_ + '?debug' });
  const there = await until(`!!window.__game && (${c.there})`);
  ok(!!there && !errs.length, `${c.name}, with ?debug: you are there${errs.length ? ': ' + errs.slice(0, 3).join(' | ').slice(0, 400) : ''}`);
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
}
console.log(fail ? `${fail} FAILED` : 'ALL OK');
done(fail ? 1 : 0);
