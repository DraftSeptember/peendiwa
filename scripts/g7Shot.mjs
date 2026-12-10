// G7 helper: node scripts/g7Shot.mjs <WxH> <out.png|-> <jsFile>  runs jsFile (async body, has `g=__game`) in headless Edge at the size, then screenshots.
// The body may return a value (printed as JSON). Needs dev server on port 5195. Page errors are printed.
import fs from 'node:fs';
import { launchEdge } from './edgeProfile.mjs';
const [size, out, jsFile] = process.argv.slice(2), [W, H] = size.split('x').map(Number), mobile = W < 600;
const EXE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', URL = process.env.G7URL || 'http://localhost:5195/?debug', sleep = ms => new Promise(r => setTimeout(r, ms));
const port = 9500 + Math.floor(Math.random() * 400);
// reusable profile on this drive (scripts/edgeProfile.mjs); edge.close() ends the whole Edge tree and frees the slot, and also runs on any exit
const edge = launchEdge(EXE, ['--headless=new', `--remote-debugging-port=${port}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--lang=en-US', '--accept-lang=en-US', `--window-size=${W},${H}`]);   // P2: English, whatever the machine's language
let cleaned = false; const cleanup = () => { if (cleaned) return; cleaned = true; try { ws?.close(); } catch { /* ignore */ } edge.close(); };
let ws; const bail = (msg, code = 1) => { console.log(msg); cleanup(); process.exit(code); };
process.on('SIGINT', () => bail('interrupted', 130)); process.on('SIGTERM', () => bail('terminated', 143));
process.on('uncaughtException', e => bail('ERROR ' + (e?.stack || e))); process.on('unhandledRejection', e => bail('ERROR ' + (e?.stack || e)));
setTimeout(() => bail('TIMEOUT after ' + (process.env.G7TIMEOUT || 600) + ' s'), 1000 * (process.env.G7TIMEOUT || 600)).unref();
let tabs; for (let i = 0; i < 50; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.find(t => t.type === 'page')) break; } catch { /* wait */ } await sleep(200); }
if (!tabs?.find(t => t.type === 'page')) bail('ERROR Edge did not start (no page on port ' + port + ')');
ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
let n = 0; const pend = new Map(), errs = []; ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error ' + m.params.args.map(a => a.value ?? a.description).join(' ')); };
const send = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async e => { let r; for (let i = 0; i < 20 && !r; i++) { r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (!r) await sleep(300); } if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; };
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: Number(process.env.DSF || 1), mobile: mobile || !!process.env.TOUCH });
if (mobile || process.env.TOUCH) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
// PERF1 FREEZE=1: the game's own loop never runs and Math.random is seeded, so two builds draw the same instants (only the body's step / draw move time)
if (process.env.FREEZE) await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ try { localStorage.clear(); } catch {} let s = 7; Math.random = () => ((s = s * 16807 % 2147483647) - 1) / 2147483646; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => document.getElementById('load') ? raf(f) : 0; }` });
// P2: every run starts from an empty save. The profile slots (edgeProfile.mjs) are reused, so a save an earlier run left behind (the language switched to Thai, a zone, a camp) came back.
await send('Storage.clearDataForOrigin', { origin: URL.match(/^\w+:\/\/[^/]+/)[0], storageTypes: 'local_storage,indexeddb,cookies,websql,service_workers' });
await send('Page.navigate', { url: URL });
await ev(`new Promise(r=>{let n=0;const f=()=>window.__game?r(1):++n>250?r(0):setTimeout(f,100);f()})`);
for (const s of ['climbDriver', 'climbChecks', 'climbShots', 'uiMeasure', 'sectorChecks', 'climbBudget', 'g12Checks', 'g13Checks', 'g13bChecks', 'g14Checks', 'g9Falls', 'g15Checks', 'g13cChecks', 'l1Checks', 'g7Overlap', 'g12bChecks', 'g16aChecks', 'g14cChecks', 'l1bChecks', 'l4Checks', 'gaugeChecks', 'w1Checks', 'p1Checks', 'l1cChecks', 'perf1Checks', 'l6Checks', 'l1dChecks', 'b1Checks']) await ev(`import('/scripts/${s}.js')`);
await sleep(400);
if (process.env.THROTTLE) await send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.THROTTLE) });
const code = fs.readFileSync(jsFile, 'utf8');
let res; try { res = await ev(`(async()=>{const g=__game;${code}\n})().then(v=>JSON.stringify(v))`); } catch (e) { console.log('EVAL ERROR', e.message); }
if (res !== undefined) console.log(res);
if (out !== '-') { await sleep(300); const cl = process.env.CLIP?.split(',').map(Number); const r = await send('Page.captureScreenshot', { format: 'png', ...(cl ? { clip: { x: cl[0], y: cl[1], width: cl[2], height: cl[3], scale: cl[4] || 1 } } : {}) }); fs.writeFileSync(out, Buffer.from(r.result.data, 'base64')); }
if (process.env.THEN) { await send('Page.reload'); await sleep(800); await ev(`new Promise(r=>{let n=0;const f=()=>window.__game?r(1):++n>250?r(0):setTimeout(f,100);f()})`); for (const s of ['climbDriver', 'climbChecks', 'g13Checks', 'g13cChecks', 'l1Checks', 'l1bChecks', 'l4Checks', 'gaugeChecks', 'w1Checks', 'p1Checks', 'perf1Checks', 'l6Checks', 'l1dChecks', 'b1Checks']) await ev(`import('/scripts/${s}.js')`); console.log('after reload', await ev(`(async()=>{const g=__game;${fs.readFileSync(process.env.THEN, 'utf8')}\n})().then(v=>JSON.stringify(v))`)); }
console.log('errors:', errs.length ? errs : 'none');
cleanup();
process.exit(0);
