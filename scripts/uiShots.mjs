// G4b screenshots: 8 screens x 2 sizes x 2 languages of the real game, via headless Edge/Chrome + CDP. Dev server must run (npx vite --port 5193 --strictPort).
// node scripts/uiShots.mjs [outDir] [browserPath]  -> outDir/{ipad|phone}-{en|th}-{screen}.jpg. Only dispatched pointer events and __game.step are used (needs ?debug).
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

const OUT = process.argv[2] || 'docs/ui/shots-g4b', EXE = process.argv[3] || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', URL = 'http://localhost:5193/?debug';
const SIZES = { ipad: [1180, 820, false], phone: [390, 844, true] }, sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

async function run(sz, lang, port) {
  const [W, H, mobile] = SIZES[sz], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdw-'));
  const br = spawn(EXE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
  let tabs; for (let i = 0; i < 50; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.find(t => t.type === 'page')) break; } catch { /* wait */ } await sleep(200); }
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let n = 0; const pend = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async e => { const r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; };
  const A = {};
  const shot = async name => { await sleep(350); A[name] = await ev(`__uiMeasure.audit()`); const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 52 }); fs.writeFileSync(path.join(OUT, `${sz}-${lang}-${name}.jpg`), Buffer.from(r.result.data, 'base64')); };
  await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile });
  if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `if(!localStorage.getItem('peendiwa.v1'))localStorage.setItem('peendiwa.v1',JSON.stringify({lang:'${lang}'}))` });
  await send('Page.navigate', { url: URL });
  await ev(`new Promise(r=>{const f=()=>window.__game?r(1):setTimeout(f,100);f()})`); await ev(`import('/scripts/climbDriver.js')`); await ev(`import('/scripts/uiMeasure.js')`); await sleep(500);
  const toMarker = i => `(()=>{const g=__game,b=g.boulders[${i}],y=Math.atan2(-b.front.x,-b.front.z);g.teleport(b.marker.x,b.marker.z,y);g.cam.st.yaw=y;g.step(40)})()`;
  await shot('walk');
  await ev(toMarker(1)); await shot('marker');
  await ev(`(async()=>{const g=__game,n=g.npcs.list[0];g.teleport(n.x+1.3,n.z+1.3,0);g.cam.st.yaw=0;g.step(60);g.npcs.advance(n);g.step(200);g.npcs.advance(n);g.step(200)})()`); await shot('talk');
  await ev(`(()=>{const g=__game,n=g.npcs.list[0];g.teleport(0,6,0);g.step(60)})()`);
  await ev(toMarker(1)); await ev(`(()=>{__game.modes.enterClimb('mid');})()`); await ev(`(async()=>{const g=__game;for(let i=0;i<300&&g.climb.phase!=='climb';i++)g.step(1)})()`);
  // a left hand mid-drag towards hold 2 (touch events only): circle, ring, burst
  await ev(`(async()=>{const g=__game,C=g.climb,d=__climbDriver,tp=()=>{const v=C.holdScreen(2,0);return [v.x,v.y]};const o={mouse:false};window.__id=555;
    d.send('pointerdown',555,innerWidth*.25,innerHeight*.5,o);d.step(1);let px=innerWidth*.25,py=innerHeight*.5;
    for(let i=0;i<200;i++){const [ax,ay]=d.aimScreen('L'),[tx,ty]=tp(),ex=tx-ax,ey=ty-ay,dd=Math.hypot(ex,ey);if(dd<6)break;const m=Math.min(dd,14);px+=ex/dd*m;py+=ey/dd*m;d.send('pointermove',555,px,py,o);d.step(1)}
    d.step(10);window.__px=[px,py]})()`);
  await shot('climb');
  await ev(`(()=>{const d=__climbDriver,[px,py]=window.__px;d.send('pointerup',555,px,py,{mouse:false});d.step(12);__game.climb.S.stamina=14;d.step(10)})()`); await shot('tired');
  await ev(`(()=>{__game.climb.S.stamina=0;__game.step(50)})()`); await shot('fall');
  await ev(`(()=>{for(let i=0;i<400&&__game.climb.phase!=='idle';i++)__game.step(1)})()`); await shot('again');
  await ev(`__climbDriver.run('easy').then(r=>JSON.stringify(r))`).then(r => console.log(sz, lang, 'driver', r.slice(0, 80)));
  await shot('sent');
  await ev(`(()=>{__game.journal.hideSent();__game.journal.show()})()`); await shot('journal');
  const row = Object.entries(A).map(([k, a]) => `${k}:b${a.buttons}/t${a.texts} small${a.btnSmall.length + a.textSmall.length} edge${a.edge.length} clip${a.clip.length} zone${a.zone.length}`).join(" | ");
  console.log(sz, lang, row); fs.writeFileSync(path.join(process.env.AUDIT_DIR || os.tmpdir(), `uiaudit-${sz}-${lang}.json`), JSON.stringify(A, null, 1));
  ws.close(); br.kill(); await sleep(400); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
}
let port = 9340; for (const sz of Object.keys(SIZES)) for (const lang of ['en', 'th']) await run(sz, lang, port++);
console.log('done');
