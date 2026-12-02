// G4b item 10 (reduced motion): headless Edge with prefers-reduced-motion emulated both ways. Lists every element that still runs a CSS animation or transition, and whether dialogue types on.
// Dev server must run on 5193. node scripts/uiReduced.mjs [browserPath]
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const EXE = process.argv[2] || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', sleep = ms => new Promise(r => setTimeout(r, ms));
async function run(reduce, port) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdw-')), br = spawn(EXE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  let tabs; for (let i = 0; i < 50; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.find(t => t.type === 'page')) break; } catch { /* wait */ } await sleep(200); }
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let n = 0; const pend = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  const send = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async e => { const r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception?.description)); return r.result.value; };
  await send('Page.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 1180, height: 820, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduce ? 'reduce' : 'no-preference' }] });
  await send('Page.navigate', { url: 'http://localhost:5193/?debug' });
  await ev(`new Promise(r=>{const f=()=>window.__game?r(1):setTimeout(f,100);f()})`); await ev(`import('/scripts/climbDriver.js')`); await sleep(400);
  const out = await ev(`(async()=>{const g=__game,C=g.climb,d=__climbDriver,res={mq:matchMedia('(prefers-reduced-motion: reduce)').matches};
    const anim=()=>[...document.querySelectorAll('body *')].filter(e=>{const s=getComputedStyle(e);return s.animationName!=='none'||parseFloat(s.transitionDuration)>0}).map(e=>(e.id?'#'+e.id:'')+'.'+String(e.className?.baseVal??e.className).split(' ').join('.'));
    const n=g.npcs.list[0]; g.teleport(n.x+1.3,n.z+1.3,0); g.step(40); g.npcs.advance(n); res.typingRightAfterTap=n.bubble.typing; res.talkAnim=anim().filter(x=>x.includes('bub')||x.includes('go'));
    const b=g.boulders[1],y=Math.atan2(-b.front.x,-b.front.z); g.teleport(b.marker.x,b.marker.z,y); g.step(40); g.modes.enterClimb('mid'); for(let i=0;i<300&&C.phase!=='climb';i++)g.step(1);
    let px=innerWidth*.25,py=innerHeight*.5,o={mouse:false}; d.send('pointerdown',9,px,py,o); g.step(1); for(let i=0;i<150;i++){const v=C.holdScreen(2,0),[ax,ay]=d.aimScreen('L'),ex=v.x-ax,ey=v.y-ay,dd=Math.hypot(ex,ey);if(dd<5)break;const m=Math.min(dd,14);px+=ex/dd*m;py+=ey/dd*m;d.send('pointermove',9,px,py,o);g.step(1)} g.step(8);
    C.S.stamina=10; g.step(3); const og=document.querySelector('#ohL');
    res.climbAnimating=anim(); res.burstVisible=og.querySelector('.bu').style.display!=='none'; res.ropeLow=document.getElementById('rope').classList.contains('low'); res.fillWidth=document.querySelector('#rope .rf').getAttribute('stroke-width'); res.fray=!!document.querySelector('#rope .rr').getAttribute('d');
    return res})()`);
  ws.close(); br.kill(); await sleep(400); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ } return out;
}
console.log('no-preference', JSON.stringify(await run(false, 9360)));
console.log('reduce', JSON.stringify(await run(true, 9361)));
