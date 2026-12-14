// F3 (owner 2026-12-14, the climbing controls): node scripts/f3Checks.mjs
// 1 the mouse: left button = left hand, right = right, wherever the cursor is; both at once; Shift+click for feet and hips; no context menu; touch, dyno and the wheel as before
// 2 which hand holds what: a ring and L / R on every gripping hand, read back from screenshots in 36 poses where the body hides a hand; the outline through the body
// 3 the shiver before a pump fall: from drop - 20, stronger up to drop; match and let go of the tired hand on a big hold stops it; the one-time card
// The mouse here is DevTools input (real pointer events, chords and Shift included), not dispatched events. Page side: scripts/f3Browser.js.
// Env: G7URL=http://localhost:<port>/?debug uses a running dev server (else one on port 5209). F3_SIZES=1180x820,1920x1080.
// F3_PREFIX=before F3_ONLY=shots: only the screenshots, under another name (used once on the build before F3, for the before pictures).
import { guardPort, guardAlive } from './viteGuard.mjs';
import { launchEdge } from './edgeProfile.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const sizes = (process.env.F3_SIZES || '1180x820,1920x1080').split(','), shotDir = path.join(root, 'docs', 'cards', 'shots-f3');
const ONLY = process.env.F3_ONLY || '', PREFIX = process.env.F3_PREFIX || 'after';
fs.mkdirSync(shotDir, { recursive: true });
const EXE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

let server = null, url = process.env.G7URL;
if (!url) {
  const port = 5209; await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
}
const PAGE = fs.readFileSync(path.join(root, 'scripts', 'f3Browser.js'), 'utf8');

// ---------- one Edge at one size
async function open(size) {
  const [W, H] = size.split('x').map(Number), port = 9500 + Math.floor(Math.random() * 400);
  const edge = launchEdge(EXE, ['--headless=new', `--remote-debugging-port=${port}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--lang=en-US', '--accept-lang=en-US', `--window-size=${W},${H}`]);
  let tabs; for (let i = 0; i < 60; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.find(t => t.type === 'page')) break; } catch { /* wait */ } await sleep(200); }
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => (ws.onopen = r));
  let n = 0; const pend = new Map(), errs = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('console.error ' + m.params.args.map(a => a.value ?? a.description).join(' ')); };
  const send = (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async expression => { const r = (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(function run(t) { if (window.__frozen) raf(run); else f(t); }); }` });
  await send('Storage.clearDataForOrigin', { origin: url.match(/^\w+:\/\/[^/]+/)[0], storageTypes: 'local_storage,indexeddb,cookies,websql,service_workers' });
  const load = async () => { await send('Page.navigate', { url }); await sleep(500); await ev(`new Promise(r=>{let n=0;const f=()=>window.__game?r(1):++n>400?r(0):setTimeout(f,100);f()})`); await sleep(600); await ev(PAGE); };
  await load();
  const f3 = (fn, ...a) => ev(`window.__f3.${fn}(...${JSON.stringify(a)})`);
  // the real mouse. b: 1 left, 2 right (a bit mask of what is held after the event); shift = the Shift key down
  const mouse = (type, x, y, button, buttons, shift) => send('Input.dispatchMouseEvent', { type, x, y, button, buttons, modifiers: shift ? 8 : 0, clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse' });
  const png = async () => (await send('Page.captureScreenshot', { format: 'png' })).result.data;
  const shot = async name => { await ev(`(async()=>{window.__f3.freeze(false); await window.__f3.frames(4); window.__f3.freeze(true)})()`); fs.writeFileSync(path.join(shotDir, `${name}-${size}.png`), Buffer.from(await png(), 'base64')); };
  return { W, H, ev, f3, mouse, send, png, shot, errs, load, close: () => { try { ws.close(); } catch { /* closing */ } edge.close(); } };
}
// press a button, move by (dx, dy) in `parts`, leave it down
async function press(p, at, right, dx, dy, { shift = false, parts = 3, frames = 2 } = {}) {
  const button = right ? 'right' : 'left', bit = right ? 2 : 1;
  await p.mouse('mouseMoved', at[0], at[1], 'none', 0, shift); await p.mouse('mousePressed', at[0], at[1], button, bit, shift);
  const before = await p.f3('state');
  for (let i = 1; i <= parts; i++) { await p.mouse('mouseMoved', at[0] + dx * i / parts, at[1] + dy * i / parts, button, bit, shift); await p.f3('step', frames); }
  return { before, end: [at[0] + dx, at[1] + dy] };
}
const release = async (p, at, right, shift = false) => { await p.mouse('mouseReleased', at[0], at[1], right ? 'right' : 'left', 0, shift); await p.f3('step', 20); };
const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];

const WALLS = [['woods', 'mid'], ['crags', 'c1'], ['azure', 'd1']];

// ================================ 1 the mouse
async function mouseCases(p, T) {
  await p.ev(`window.__menu={seen:0,open:0}; addEventListener('contextmenu', e => { window.__menu.seen++; if (!e.defaultPrevented) window.__menu.open++; })`);
  const res = { L: [], R: [] };
  for (const [zone, id] of WALLS) {
    if (!(await p.f3('climb', zone, id))) { ok(false, `${T} mouse: could not climb ${id}`); continue; }
    let done = 0; const n = await p.ev('__game.climb.holds.length');
    for (let i = 2; done < 8 && i < Math.min(22, n - 2); i++) {   // not the top hold: holding it tops the climb out
      for (const [mine, other] of [['L', 'R'], ['R', 'L']]) {
        if (!(await p.f3('stance', i, i + 1))) break;
        // the button's own hand is `mine`; the cursor is on the OTHER hand
        const at = await p.f3('nearHand', other, done); if (!at) break;
        const right = mine === 'R', { before, end } = await press(p, at, right, mine === 'L' ? -34 : 34, -28), mid = await p.f3('state');
        await release(p, end, right);
        const moved = dist(mid.hands[mine].aim, before.hands[mine].aim), still = mid.hands[other].state === 'grip' && mid.hands[other].hold === before.hands[other].hold && mid.hands[other].src === null && dist(mid.hands[other].world, before.hands[other].world) < 0.002;
        res[mine].push({ id, i, ok: mid.grab?.kind === 'hand' && mid.grab.k === mine && mid.hands[mine].state === 'drag' && mid.hands[mine].src === 'mouse' + mine && moved > 12 && still, moved, grab: mid.grab, still });
      }
      done = Math.min(res.L.filter(r => r.id === id).length, res.R.filter(r => r.id === id).length);
    }
  }
  for (const k of ['L', 'R']) {
    const r = res[k], good = r.filter(q => q.ok), per = WALLS.map(([, id]) => `${id} ${good.filter(q => q.id === id).length}`);
    ok(r.length >= 20 && good.length === r.length, `${T} ${k === 'L' ? 'left' : 'right'} button on the ${k === 'L' ? 'right' : 'left'} hand: the ${k === 'L' ? 'left' : 'right'} hand moves, the other stays, ${good.length}/${r.length} positions (${per.join(', ')}; aim travelled >= ${Math.min(...r.map(q => q.moved)).toFixed(0)} px)${good.length === r.length ? '' : ' bad: ' + JSON.stringify(r.filter(q => !q.ok).slice(0, 3))}`);
  }

  // anywhere on the rock, far from both hands: still the button's hand
  await p.f3('climb', 'woods', 'mid');
  const far = [];
  for (const [fx, fy, right] of [[0.85, 0.55, false], [0.15, 0.55, true], [0.5, 0.85, false], [0.5, 0.2, true]]) {
    await p.f3('stance', 4, 5); const at = [p.W * fx, p.H * fy]; if (!(await p.f3('onCanvas', ...at))) continue;
    const { end } = await press(p, at, right, 20, -20); const s = await p.f3('state'); await release(p, end, right); far.push(s.grab?.kind === 'hand' && s.grab.k === (right ? 'R' : 'L'));
  }
  ok(far.length >= 3 && far.every(Boolean), `${T} a click far from the body moves that button's hand (${far.filter(Boolean).length}/${far.length})`);

  // both buttons at once: two pointers, like two fingers
  const both = [];
  for (const [zone, id] of WALLS) {
    await p.f3('climb', zone, id);
    for (const q of await p.f3('parallel')) {
      await p.f3('stance', q.i, q.j); const at = [p.W * 0.84, p.H * 0.62], to = [at[0] + q.d[0], at[1] + q.d[1]];
      await p.mouse('mouseMoved', at[0], at[1], 'none', 0); await p.mouse('mousePressed', at[0], at[1], 'left', 1); await p.mouse('mousePressed', at[0], at[1], 'right', 3);
      const held = await p.f3('state'); await p.mouse('mouseMoved', to[0], to[1], 'left', 3); await p.f3('step', 19);
      const mid = await p.f3('state'); await p.mouse('mouseReleased', to[0], to[1], 'left', 2); await p.mouse('mouseReleased', to[0], to[1], 'right', 0); await p.f3('step', 20);
      const end = await p.f3('state');
      const got = end.phase === 'climb' && ['L', 'R'].every(k => end.hands[k].state === 'grip' && end.hands[k].hold === q.to[k]);
      if (got) { both.push({ id, from: q.from, to: q.to, offT: mid.offT, dragged: held.hands.L.state === 'drag' && held.hands.R.state === 'drag' }); break; }
    }
  }
  ok(both.length >= 1 && both.every(b => b.dragged), `${T} both buttons pressed, one drag, released: both hands drag and both take new holds (${both.map(b => `${b.id} ${b.from.L},${b.from.R} -> ${b.to.L},${b.to.R}, both hands off ${b.offT} s of the 0.35 s limit`).join('; ') || 'none'})`);

  // Shift+click: the nearest limb, as before (feet and hips). Without Shift the same spot is the button's hand
  const feet = [];
  for (const [k, right] of [['L', false], ['R', true], ['L', true]]) {
    await p.f3('climb', 'woods', 'mid'); await p.f3('stance', 4, 5); const at = await p.f3('foot', k);
    const { before, end } = await press(p, at, right, k === 'L' ? -30 : 30, 26, { shift: true, parts: 4 }), mid = await p.f3('state'); await release(p, end, right, true); const after = await p.f3('state');
    feet.push({ k, button: right ? 'right' : 'left', ok: mid.grab.kind === 'foot' && mid.grab.k === k && mid.feet[k].state === 'drag' && dist(before.feet[k].world, after.feet[k].world) > 0.08 && ['L', 'R'].every(h => mid.hands[h].state === 'grip'), moved: dist(before.feet[k].world, after.feet[k].world).toFixed(2), state: after.feet[k].state });
  }
  ok(feet.every(f => f.ok), `${T} Shift+drag on a foot moves that foot, either button, hands stay: ${feet.map(f => `${f.button} on ${f.k} foot ${f.moved} m (${f.state})`).join(', ')}`);
  await p.f3('stance', 4, 5); let at = await p.f3('hips'); let r = await press(p, at, false, 40, 4, { shift: true, parts: 4 }); let mid = await p.f3('state'); await release(p, r.end, false, true);
  ok(mid.grab.kind === 'hips' && Math.hypot(...mid.shift) > 0.05 && mid.hands.L.state === 'grip', `${T} Shift+drag on the hips shifts them (${mid.shift} m)`);
  await p.f3('stance', 4, 5); at = await p.f3('foot', 'L'); r = await press(p, at, false, -20, 20); mid = await p.f3('state'); await release(p, r.end, false);
  ok(mid.grab.kind === 'hand' && mid.grab.k === 'L' && mid.feet.L.state !== 'drag', `${T} the same click on a foot without Shift takes the left hand, not the foot`);

  // no context menu: the rock, a HUD button, a card, with Shift, and walking about
  await p.f3('climb', 'woods', 'mid'); await p.f3('stance', 4, 5);
  const spots = await p.ev(`(()=>{const c=e=>{const b=document.querySelector(e)?.getBoundingClientRect(); return b&&b.width?[b.x+b.width/2,b.y+b.height/2]:null}; return [[innerWidth*0.8,innerHeight*0.6], c('#climbback'), c('#climbchip'), c('#climbhint'), c('#rope')].filter(Boolean)})()`);
  for (const [x, y] of spots) for (const shift of [false, true]) { await p.mouse('mouseMoved', x, y, 'none', 0, shift); await p.mouse('mousePressed', x, y, 'right', 2, shift); await p.mouse('mouseReleased', x, y, 'right', 0, shift); await p.f3('step', 30); }
  await p.ev(`(()=>{const g=__game; g.climb.S.phase='exit'; g.climb.S.t=0; window.__f3.step(40)})()`);
  await p.mouse('mousePressed', p.W / 2, p.H / 2, 'right', 2); await p.mouse('mouseReleased', p.W / 2, p.H / 2, 'right', 0);
  await sleep(100); const menu = await p.ev('window.__menu');
  ok(menu.seen >= spots.length * 2 && menu.open === 0, `${T} the context menu never opens: ${menu.seen} right clicks (rock, Back button, name chip, hint card, gauges, walking; with and without Shift), ${menu.open} unprevented`);

  // touch is as before: a finger near a limb takes that limb
  await p.f3('climb', 'woods', 'mid'); await p.f3('stance', 4, 5);
  const touch = await p.ev(`(()=>{const send=(t,id,x,y)=>document.getElementById('c').dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:id,pointerType:'touch',clientX:x,clientY:y,button:0,buttons:t==='pointerup'?0:1}));const f=window.__f3,out=[];for(const [i,pt] of [['R',f.hand('R')],['L',f.hand('L')]].entries()){send('pointerdown',700+i,...pt[1]);out.push([pt[0],__game.climb.S.last.grab.kind+' '+__game.climb.S.last.grab.k]);send('pointerup',700+i,...pt[1]);f.step(30);f.stance(4,5);}const a=f.foot('L');send('pointerdown',710,...a);out.push(['foot L',__game.climb.S.last.grab.kind+' '+__game.climb.S.last.grab.k]);send('pointerup',710,...a);return out})()`);
  ok(touch[0][1] === 'hand R' && touch[1][1] === 'hand L' && touch[2][1] === 'foot L', `${T} touch unchanged: a finger takes the limb it is on (${touch.map(t => t.join(' -> ')).join(', ')})`);

  // the wheel turns the grip, the dyno is charged with Space and caught with a click
  await p.f3('climb', 'woods', 'mid');
  const slots = await p.ev(`(()=>{const c=__game.climb,i=c.holds.findIndex(h=>h.slots.length>1);window.__f3.stance(i,i-1);c.S.lastGrip=c.hands.L.hold.i===i?'L':'R';return [i,c.S.lastGrip,c.hands[c.S.lastGrip].slot]})()`);
  await p.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p.W * 0.8, y: p.H * 0.6, deltaX: 0, deltaY: 120 }); await sleep(250); await p.f3('step', 20);
  const slot2 = await p.ev(`__game.climb.hands['${slots[1]}'].slot`);
  ok(slot2 !== slots[2], `${T} the mouse wheel still turns the grip (hold ${slots[0]}, slot ${slots[2]} -> ${slot2})`);
  const tried = []; let caught = null;
  for (let target = 3; target < 9 && !caught; target++) {
    await p.f3('climb', 'woods', 'easy'); if (!(await p.f3('stance', 2, 3))) continue;
    const aim = await p.ev(`(()=>{const c=__game.climb,w=c.S.wall,h=c.holds[${target}],V=__game.THREE.Vector3,d=w.gripPos(h,0,new V()).distanceTo(c.hands.L.grip);return h.y>c.hands.L.hold.y+0.3&&d>0.5&&d<1.1?c.holdScreen(${target},0):null})()`); if (!aim) continue;
    await p.mouse('mouseMoved', aim.x, aim.y, 'none', 0); await p.ev(`dispatchEvent(new KeyboardEvent('keydown',{code:'Space',bubbles:true}))`); await p.f3('step', 54);
    await p.ev(`dispatchEvent(new KeyboardEvent('keyup',{code:'Space',bubbles:true}))`); await p.f3('step', 22);
    await p.mouse('mousePressed', aim.x, aim.y, 'left', 1); const during = await p.ev(`['L','R'].map(k=>__game.climb.hands[k].state)`); await p.f3('step', 6); await p.mouse('mouseReleased', aim.x, aim.y, 'left', 0); await p.f3('step', 30);
    const d = await p.ev('__game.climb.S.last.dyno'); tried.push([target, d?.result, during.join(), d?.tap, d?.target, d?.k, d?.charge]); if (d?.result === 'catch' && !during.includes('drag')) caught = [target, d.tap];
  }
  ok(!!caught, `${T} dyno: Space charges, the left click catches in mid air and takes no hand (${caught ? `hold ${caught[0]}, tap at ${caught[1]?.toFixed(2)} s` : JSON.stringify(tried)})`);
}

// ================================ 2 which hand holds what
async function ringCases(p, T) {
  const poses = [], walls = [['woods', 'easy'], ['woods', 'mid'], ['woods', 'hard'], ['azure', 'd1'], ['crags', 'c1'], ['azure', 'd2'], ['woods', 'woods-b2']], PER = 6, NEED = 36;
  let shown = 0, lowest = 1, tags = 0, hands = 0, hid = 0, outlined = 0, extra = 0, calls = 0, tris = 0; const bad = [];
  for (const [zone, id] of walls) {
    if (poses.length >= NEED) break;
    if (!(await p.f3('climb', zone, id))) continue;
    const n = await p.ev('__game.climb.holds.length'); let got = 0;
    // a mix: matched on one hold, neighbours, two apart
    for (let i = 2; got < PER && i < Math.min(n - 1, 24); i++) for (const j of [i, i - 1, i - 2]) {
      if (got >= PER || (j === i && got > PER / 2)) continue;
      if (!(await p.f3('stance', i, j))) continue;
      await p.ev(`(async()=>{window.__f3.freeze(false); await window.__f3.frames(3); window.__f3.freeze(true)})()`);   // drawn: truth, rings and picture are of one instant
      const truth = [await p.f3('hidden', 'L'), await p.f3('hidden', 'R')]; if (!truth.some(Boolean)) continue;
      const { info, stats } = await p.ev(`(()=>({info:__game.climb.handRings,stats:{calls:__game.stats.calls,tris:__game.stats.tris}}))()`);
      const with_ = await p.png(); await p.ev(`document.getElementById('handrings').style.visibility='hidden'`);
      const without = await p.png(); await p.ev(`document.getElementById('handrings').style.visibility=''`);
      const pix = await p.ev(`window.__f3.look(${JSON.stringify(with_)}, ${JSON.stringify(without)}, ${JSON.stringify(info)})`);
      if (process.env.F3_DBG && ['L', 'R'].some(k => pix[k] && (pix[k].ring < 0.75 || !pix[k].tag))) fs.writeFileSync(path.join(process.env.F3_DBG, `bad-${id}-${i}-${j}.png`), Buffer.from(with_, 'base64'));
      poses.push({ id, i, j }); got++; calls = Math.max(calls, stats.calls); tris = Math.max(tris, stats.tris);
      ['L', 'R'].forEach((k, x) => {
        hands++; const q = pix[k]; if (q) { lowest = Math.min(lowest, q.ring); if (q.ring >= 0.75) shown++; else bad.push([id, i, j, k, q.ring]); if (q.tag) tags++; }
        if (truth[x]) { hid++; if (info[k]?.xray) outlined++; else bad.push([id, i, j, k, 'no outline']); } else if (info[k]?.xray) extra++;
      });
    }
  }
  ok(poses.length >= 30, `${T} ${poses.length} poses where the body hides a hand (>= 3 of 5 rays against the character's mesh), on ${[...new Set(poses.map(q => q.id))].join(', ')}`);
  ok(shown === hands && tags === hands, `${T} the ring and its L / R are on the screenshot for every gripping hand: ring ${shown}/${hands} (least ${Math.round(lowest * 100)} % of 48 points show it, against the same frame without it), letter ${tags}/${hands}`);
  ok(hid >= 30 && outlined === hid, `${T} a hidden hand is outlined through the body: ${outlined}/${hid} (${extra} more outlined where the mesh just misses)`);
  ok(calls > 0 && calls <= 100 && tris <= 120000, `${T} budget in those poses: ${calls} draw calls (max 100), ${(tris / 1000).toFixed(1)}k triangles (max 120k)`);
  if (bad.length) console.log('  bad: ' + JSON.stringify(bad.slice(0, 8)));

  // while a hand is dragged: the ring of the hold it would take, through the body
  await p.f3('climb', 'woods', 'mid'); await p.ev(`(async()=>{const s=await import('/src/core/save.js'); s.recordMastery('mid',[2,3,4,5,6,7]); s.recordMastery('mid',[2,3,4,5,6,7]); s.recordMastery('mid',[2,3,4,5,6,7])})()`);
  await p.f3('climb', 'woods', 'mid'); await p.f3('stance', 4, 4);
  const at = await p.f3('hand', 'R'), to = await p.ev(`(()=>{const v=__game.climb.holdScreen(5,0);return [v.x,v.y]})()`);
  const s = await p.f3('state'), r = await press(p, at, true, to[0] - s.hands.R.aim[0], to[1] - s.hands.R.aim[1], { parts: 6 }); await p.f3('step', 30);
  const drag = await p.ev('__game.climb.handRings'), dom = await p.ev(`(()=>{const g=document.querySelector('#hrR .take');return {shown:g.style.display!=='none',tag:document.querySelector('#hrR .tag').style.display!=='none'}})()`);
  await release(p, r.end, true);
  ok(dom.shown && dom.tag && !!drag.R?.take, `${T} dragging the right hand: a dashed ring on the hold it would take (${JSON.stringify(drag.R?.take?.map(v => Math.round(v)))}) and R at the hand`);
}

// ================================ 3 the shiver
const measure = `(pumps) => { const g=__game,c=g.climb,S=c.S,f=window.__f3, P=c.pose, J=['chest','hips','lEl','rEl'];
  const at=p=>{S.pump=p;S.core=c.coreMax;for(const k of ['L','R']){c.hands[k].crimpT=0;c.hands[k].dangT=0}f.step(1)};
  for(let i=0;i<90;i++)at(40); const base=Object.fromEntries(J.map(j=>[j,P[j].clone()])), bs=Object.fromEntries(J.map(j=>[j,f.scr(base[j])]));
  return pumps.map(p=>{let m=Object.fromEntries(J.map(j=>[j,0])),px=0;for(let i=0;i<40;i++){at(p);for(const j of J){m[j]=Math.max(m[j],P[j].distanceTo(base[j]));const s=f.scr(P[j]);px=Math.max(px,Math.hypot(s[0]-bs[j][0],s[1]-bs[j][1]))}}
    return {p,body:+Math.max(m.chest,m.hips).toFixed(4),arm:+Math.max(m.lEl,m.rEl).toFixed(4),px:+px.toFixed(1),level:+c.tired.level.toFixed(2)}}) }`;
const card = `(()=>{const h=document.getElementById('climbhint'),v=h&&getComputedStyle(h);return {shown:!!h&&v.display!=='none'&&v.visibility!=='hidden',text:h?.textContent??''}})()`;
async function shiverCases(p, T) {
  // the one-time card: a new save
  await p.ev(`localStorage.clear()`); await p.load(); await p.f3('climb', 'woods', 'mid'); await p.f3('stance', 4, 5);
  const pumpTo = (v, frames = 30) => p.ev(`(()=>{const c=__game.climb;for(let i=0;i<${frames};i++){c.S.pump=${v};for(const k of ['L','R'])c.hands[k].crimpT=0;window.__f3.step(1)}})()`);
  await pumpTo(63); const c63 = await p.ev(card); await pumpTo(67); const big = await p.ev(card);
  ok(!/Nearly pumped/.test(c63.text) && big.shown && /Nearly pumped/.test(big.text) && /Match your other hand/.test(big.text) && /press S/.test(big.text), `${T} first time past ${65}: a card says to match and shake ("${big.text}")`);
  await p.shot(`${PREFIX}-card`);
  await pumpTo(67, 700); const gone = await p.ev(card); await p.f3('climb', 'woods', 'mid'); await p.f3('stance', 4, 5); await pumpTo(70); const again = await p.ev(card);
  ok(!/Nearly pumped/.test(gone.shown ? gone.text : '') && !/Nearly pumped/.test(again.shown ? again.text : ''), `${T} the card leaves and does not come back on the next climb`);
  const crimp = await p.ev(`__game.climb.holds.findIndex((h,i)=>i>1&&h.type==='crimp')`); await p.f3('climb', 'woods', 'mid'); await p.f3('stance', crimp, crimp - 1); await pumpTo(70); const small = await p.ev(card);
  const smallK = await p.ev('__game.climb.tired');
  ok(smallK.small && small.shown && /too small to rest on/.test(small.text), `${T} tired hand on a crimp (hold ${crimp}): "${small.text}"`);
  await p.ev(`(async()=>{(await import('/src/data/lang.js')).setLang('th'); const s=JSON.parse(localStorage.getItem('peendiwa.v1')); delete s.tiredHint; localStorage.setItem('peendiwa.v1',JSON.stringify(s))})()`);
  await p.f3('climb', 'woods', 'mid'); await p.f3('stance', 4, 5); await pumpTo(70); const th = await p.ev(card);
  ok(th.shown && /แขนจะหมดแรง/.test(th.text) && /จับตัวเดียวกัน/.test(th.text), `${T} the same card in Thai: "${th.text}"`);
  await p.ev(`(async()=>{(await import('/src/data/lang.js')).setLang('en')})()`);

  // from drop - 20, stronger step by step
  await p.f3('climb', 'woods', 'mid'); await p.f3('stance', 4, 5);
  const pumps = [60, 62, 63, 64, 65, 66, 67, 70, 73, 76, 79, 82, 85, 90, 95], m = await p.ev(`(${measure})(${JSON.stringify(pumps)})`);
  const onset = m.find(q => q.body > 0.001)?.p, ramp = m.filter(q => q.p >= 66 && q.p <= 85), top = m.filter(q => q.p >= 85);
  ok(onset >= 64 && onset <= 66 && m.filter(q => q.p < onset).every(q => q.body < 0.0005 && q.arm < 0.0005), `${T} still below the onset, shaking from pump ${onset} (drop - 20 = 65, +-1)`);
  ok(ramp.every((q, i) => !i || (q.body > ramp[i - 1].body && q.arm > ramp[i - 1].arm)) && top.every(q => Math.abs(q.body - top[0].body) < 0.004), `${T} stronger at every step to drop (85), then held: body ${ramp.map(q => (q.body * 1000).toFixed(0)).join('/')} mm, arm ${ramp.map(q => (q.arm * 1000).toFixed(0)).join('/')} mm at pump ${ramp.map(q => q.p).join('/')} (screen up to ${top[0].px} px)`);

  // match on the big hold, let go of the other hand, shake out: the pump falls and the shiver stops (real clicks)
  const jug = await p.ev(`__game.climb.holds.findIndex((h,i)=>i>1&&h.type==='jug'&&h.slots.length>1)`);
  await p.f3('climb', 'woods', 'mid'); await p.f3('stance', jug, jug - 1);
  const held = await p.ev('({L:__game.climb.hands.L.hold.i,R:__game.climb.hands.R.hold.i})'), onJug = held.L === jug ? 'L' : 'R', other = onJug === 'L' ? 'R' : 'L';
  await p.ev(`(()=>{__game.climb.S.pump=82; window.__f3.step(1)})()`); const t0 = await p.ev('__game.climb.tired');
  const s = await p.f3('state'), goal = await p.ev(`(()=>{const v=__game.climb.holdScreen(${jug}, ${0});return [v.x,v.y]})()`), from = s.hands[other].aim, at = [p.W * 0.82, p.H * 0.6];
  const r = await press(p, at, other === 'R', goal[0] - from[0], goal[1] - from[1], { parts: 6 }); await p.f3('step', 30); await release(p, r.end, other === 'R');
  const matched = await p.ev('({m:__game.climb.matched,pump:__game.climb.pump,level:__game.climb.tired.level})');
  ok(t0.level > 0.5 && matched.m?.i === jug && matched.level === 0, `${T} at pump 82 the body shakes (level ${t0.level.toFixed(2)}); the other hand dragged onto the same jug (hold ${jug}) matches, and resting stops it`);
  // let go with a click of the other button: the hand left on the jug is the one that hung on (the match released)
  const pumpBefore = await p.ev(`(()=>{__game.climb.S.pump=80; return __game.climb.pump})()`);
  await p.mouse('mouseMoved', at[0], at[1], 'none', 0); await p.mouse('mousePressed', at[0], at[1], onJug === 'L' ? 'left' : 'right', onJug === 'L' ? 1 : 2); await p.mouse('mouseReleased', at[0], at[1], onJug === 'L' ? 'left' : 'right', 0);
  await p.f3('step', 2); const let_ = await p.f3('state'); await p.f3('step', 150);
  const rest = await p.ev('({pump:__game.climb.pump,level:__game.climb.tired.level,shake:__game.climb.shake,phase:__game.climb.phase})');
  ok(let_.hands[onJug].state === 'dangle' && let_.hands[other].state === 'grip' && rest.phase === 'climb' && rest.shake === onJug && rest.pump < pumpBefore - 20 && rest.level === 0, `${T} one click lets go of that hand, it shakes out (${rest.shake}) on the jug: pump ${pumpBefore.toFixed(0)} -> ${rest.pump.toFixed(0)} in 2.5 s, shiver level ${rest.level}`);
}

// ================================ shots (also run alone on the old build for the "before" pictures)
async function shots(p) {
  for (const [n, zone, id, i, j] of [[1, 'woods', 'mid', 8, 8], [2, 'woods', 'hard', 9, 7], [3, 'azure', 'd1', 5, 5]]) {
    await p.f3('climb', zone, id); await p.f3('stance', i, j); await p.ev(`(()=>{window.__f3.step(150)})()`); await p.shot(`${PREFIX}-rings-${n}`);
  }
  for (const [n, pump] of [[1, 70], [2, 78], [3, 85]]) {
    await p.f3('climb', 'woods', 'mid'); await p.f3('stance', 4, 5);
    await p.ev(`(()=>{const c=__game.climb;for(let i=0;i<600;i++){c.S.pump=${pump};for(const k of ['L','R'])c.hands[k].crimpT=0;window.__f3.step(1)}})()`); await p.shot(`${PREFIX}-shake-${n}`);
  }
}

// ================================ run
for (const size of sizes) {
  console.log(`\n== ${size}`);
  const p = await open(size);
  const part = async (name, f) => { try { await f(); } catch (e) { ok(false, `${size} ${name}: ${e.message.split('\n')[0]}`); } };
  if (ONLY !== 'shots') {
    await part('mouse', () => mouseCases(p, size));
    await part('rings', () => ringCases(p, size));
    await part('shiver', () => shiverCases(p, size));
  }
  if (size === '1180x820') { await p.ev(`localStorage.clear()`); await p.load(); await p.ev(`localStorage.setItem('peendiwa.v1', JSON.stringify({ tiredHint: { big: true, small: true }, shakeHint: true, hintsOver: true, matchTags: 9 }))`); await p.load(); await part('shots', () => shots(p)); }
  ok(p.errs.length === 0, `${size}: 0 console errors${p.errs.length ? ': ' + p.errs.slice(0, 3).join(' | ') : ''}`);
  p.close();
}
server?.kill();

// ---------- JS at start
if (ONLY !== 'shots') {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'f3-build-')), r = spawnSync(process.execPath, [vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'], { cwd: root, encoding: 'utf8' });
  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8'), start = [...new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1]))];
  const kb = start.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(out, 'assets', f)), { level: 9 }).length, 0) / 1024;
  ok(r.status === 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip (limit 320, was 316.34 before F3)`);
  fs.rmSync(out, { recursive: true, force: true });
}
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
