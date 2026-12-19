// M1 part 2 checks: two players in two pages of one headless Edge (each its own browser context: its own save), through the dev server's relay, with the game's own loop running
// (no stepping: the line is real time). A climbs, B belays. Used by scripts/m1Checks.mjs: runNet({url, size, ok, shotDir}).
import fs from 'node:fs';
import path from 'node:path';
import { launchEdge } from './edgeProfile.mjs';

const EXE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', sleep = ms => new Promise(r => setTimeout(r, ms));
const BAD_LINE = { delay: 150, loss: 0.05 };

// ---- a little CDP client
async function socket(address) {
  const ws = new WebSocket(address); await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('no websocket ' + address)); });
  let n = 0; const pend = new Map(), listeners = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else for (const f of listeners) f(m); };
  return { listeners, send: (method, params = {}) => new Promise(r => { const id = ++n; pend.set(id, r); ws.send(JSON.stringify({ id, method, params })); }), close: () => ws.close() };
}
export async function browser([W, H], extra = []) {
  const port = 9900 + Math.floor(Math.random() * 90);
  const edge = launchEdge(EXE, ['--headless=new', `--remote-debugging-port=${port}`, '--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--lang=en-US', '--accept-lang=en-US', `--window-size=${W},${H}`,
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', ...extra]);
  let v; for (let i = 0; i < 60 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(200); } }
  if (!v) { edge.close(); throw new Error('Edge did not start'); }
  const root = await socket(v.webSocketDebuggerUrl);
  async function tab(url, size = [W, H]) {
    const ctx = (await root.send('Target.createBrowserContext')).result.browserContextId;
    const target = (await root.send('Target.createTarget', { url: 'about:blank', browserContextId: ctx, newWindow: true })).result.targetId;
    const s = await socket(`ws://127.0.0.1:${port}/devtools/page/${target}`), errors = [];
    s.listeners.push(m => { if (m.method === 'Runtime.exceptionThrown') errors.push(String(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300)); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300)); });
    await s.send('Page.enable'); await s.send('Runtime.enable');
    await s.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: false });
    const ev = async e => { const r = (await s.send('Runtime.evaluate', { expression: `{ ${e}\n }`, awaitPromise: true, returnByValue: true })).result; if (r?.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 400)); return r?.result?.value; };
    if (url) { await s.send('Page.navigate', { url }); await sleep(500); await ev(`new Promise((r, x) => { let n = 0; const f = () => window.__game ? r(1) : ++n > 600 ? x(new Error('no game')) : setTimeout(f, 100); f(); })`); await ev(`(${kit})()`); }
    return { ev, errors, send: s.send, shot: async () => (await s.send('Page.captureScreenshot', { format: 'png' })).result.data, close: async () => { s.close(); await root.send('Target.closeTarget', { targetId: target }); } };
  }
  return { tab, close: () => { try { root.close(); } catch { /* gone */ } edge.close(); } };
}

// ---- what runs in each page: keys, the two players' hands, the recorder. (Real keys; the climber's hands are placed hold by hold, as Nok's are, and everything else is the game's)
const kit = () => {
  const g = window.__game, C = g.climb, held = new Set();
  const wall = () => performance.timeOrigin + performance.now();
  const key = (c, d) => { if (d === held.has(c)) return; d ? held.add(c) : held.delete(c); dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })); };
  const tap = c => { dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })); };
  const release = () => { for (const k of [...held]) key(k, false); };
  const m = window.__m1 = { key, tap, release, wall, bot: null, rec: null, log: [], frames: 0, calls: 0, tris: 0, said: [] };
  const loop = () => { m.frames++; try { m.rec?.(); m.bot?.(); } catch (e) { console.error('kit ' + e.stack); m.bot = null; } m.calls = Math.max(m.calls, g.stats.calls); m.tris = Math.max(m.tris, g.stats.tris); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  // the climber: the lower hand to the next hold every 0.7 s, clip what is in reach, sit still when told
  const grip = (k, hold, slot) => { const S = C.S, h = S.hands[k]; h.src = null; h.cand = null; h.rope = false; h.state = 'snap'; h.hold = hold; h.slot = slot; h.from.copy(h.pos); h.snapT = 0; h.slideT = 0; S.wall.gripPos(hold, slot, h.grip); h.lastHold = hold.i; };
  const isOn = h => h.state === 'grip' || h.state === 'snap';
  let moved = 0, sat = 0;
  m.climber = () => () => {
    const S = C.S, lead = C.leadMode, L = lead.L; if (!L || S.phase !== 'climb' || L.sent) return;
    S.pump = Math.min(S.pump, 8); const holds = S.wall.holds, now = wall();
    if (L.hang) {   // sitting on the rope: a few seconds, then back on the highest pair in reach
      if (!sat) sat = now; if (now - sat < 5000 || L.taking === undefined) return;
      const at = new g.THREE.Vector3(), top = Math.max(0, ...holds.filter(h => S.wall.gripPos(h, 0, at).y < g.hero.pose.hips.y + 1.1).map(h => h.i));
      grip('L', holds[Math.max(0, top - 1)], 0); grip('R', holds[top], 0); moved = now; sat = 0; return;
    }
    sat = 0; if (L.clip) return;
    const q = lead.clippable(); if (q) { lead.startClip(q); return; }
    if (now - moved < 700) return;
    const top = Math.max(...['L', 'R'].map(k => (isOn(S.hands[k]) ? S.hands[k].hold.i : -1))), next = holds[top + 1];
    if (!next) { if (now - moved > 2000) { lead.forceClip(L.bolts.length - 1); moved = now; } return; }
    const y = k => (isOn(S.hands[k]) ? S.hands[k].hold.y : -1);
    grip(y('L') <= y('R') ? 'L' : 'R', next, 0); moved = now;
  };
  // the belayer: what the screen asks (S at a clip, Space as they come off, Shift at the ring), W and the brake for a Take, brake + S to lower
  m.belayer = () => { let tapped = false; return () => {
    const b = g.belay.on && g.belay.B; if (!b) { release(); return; }
    const c = g.belay.cue, cap = c && c.cap && c.cap.key;
    if (b.said.length > m.said.length) m.said = b.said.map(s => s[1]);
    key('KeyS', cap === 'S' || b.step === 'lower' || b.step === 'top' || (b.step === 'climb' && b.slack < 0.3));
    key('KeyW', b.step === 'hang' && b.slack > 0.02);
    key('Space', cap === 'Space' || (b.step === 'hang' && b.slack <= 0.02) || b.step === 'top' || b.step === 'lower');
    if (b.step === 'catch') m.catchInfo = { meet: b.meet, tapAt: b.tapAt, hopEarly: b.hopEarly, braked: b.braked, tightAt: b.tightAt, time: +b.time.toFixed(2), cap: cap ?? null };
    if (b.meet === null) tapped = false; else if (!tapped && b.time >= b.meet - 0.01) { tap('ShiftLeft'); tapped = true; }
  }; };
  return true;
};

export const until = async (tab, expr, ms, every = 100) => { const t0 = Date.now(); for (;;) { if (await tab.ev(expr)) return (Date.now() - t0) / 1000; if (Date.now() - t0 > ms) return null; await sleep(every); } };
const pct = (list, p) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : NaN; };
const f3 = x => (Number.isFinite(x) ? +x.toFixed(3) : x);
// distance of each of B's samples [time, x, y, z] from where A was at that time (A's log interpolated; where A's own body jumps between two frames there is no in between: either of the two);
// `worst` gets the sample that is farthest off
function errors(a, b, worst = {}) {
  const out = []; let i = 0;
  for (const [t, x, y, z] of b) {
    while (i < a.length - 2 && a[i + 1][0] < t) i++; const p = a[i], q = a[i + 1]; if (!q || t < p[0] || t > q[0]) continue;
    const k = (t - p[0]) / Math.max(1e-6, q[0] - p[0]), far = v => Math.hypot(x - v[1], y - v[2], z - v[3]);
    const d = Math.hypot(q[1] - p[1], q[2] - p[2], q[3] - p[3]) > 0.35 ? Math.min(far(p), far(q)) : far(p.map((v, i) => (i && i < 4 ? v + (q[i] - v) * k : v)));
    out.push(d); if (!(d <= worst.d)) Object.assign(worst, { d, t, phase: q[4] });
  }
  return out;
}
const hipsOf = 'window.__m1.log = []; window.__m1.rec = () => { const g = window.__game, h = g.hero.pose.hips; window.__m1.log.push([window.__m1.wall(), h.x, h.y, h.z, g.climb.phase]); };';
// the measure of the belay's picture (card M1, lead 2026-12-15): each of B's samples says which moment of A's it shows (net.shown, the sender's clock: here one machine, one clock);
// the error is against where A was at that moment, and how old the moment was when B's screen had it is the delay the player sees
const hipsSeen = 'window.__m1.log = []; window.__m1.rec = () => { const p = window.__game.net?.pose; if (p) window.__m1.log.push([window.__m1.wall(), p[9], p[10], p[11]]); };';

// pairing through the panel the player sees (M1b): A makes an invite, its text is read from the box and pasted into B's, B's reply text is pasted back into A's. Nothing else passes between the pages.
export const pairP2p = async (A, B, nameA, nameB, { pre = '', wait = true } = {}) => {
  const open = t => t.ev(`window.__game.netApi.openPanel(); const m = document.querySelector('.fr-mode'); if (m && m.style.display !== 'none' && /same Wi-Fi/.test(m.textContent)) m.click(); 1`);
  const fill = (t, text) => t.ev(`const i = document.querySelector('.fr-in'); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input')); 1`);
  const outText = t => t.ev(`document.querySelector('.fr-out').value`);
  const t0 = Date.now();
  await A.ev(`localStorage.setItem('peendiwa.friendName', '${nameA}'); window.__game.loadFriend().then(() => 1)`); await B.ev(`localStorage.setItem('peendiwa.friendName', '${nameB}'); window.__game.loadFriend().then(() => 1)`);
  if (pre) for (const t of [A, B]) await t.ev(pre + '; 1');
  await open(A); await open(B);
  await A.ev(`document.querySelector('.fr-create').click(); 1`);
  const gotInvite = await until(A, `document.querySelector('.fr-out').value.length > 0`, 15000, 50), invite = await outText(A);
  await fill(B, invite); await B.ev(`document.querySelector('.fr-go').click(); 1`);
  const gotReply = await until(B, `document.querySelector('.fr-out').value.length > 0`, 15000, 50), reply = await outText(B);
  await fill(A, reply); await A.ev(`document.querySelector('.fr-go').click(); 1`);
  if (!wait) return { invite, reply, gotInvite, gotReply };
  const seenA = await until(A, `!!window.__game.net.pose && window.__game.net.name === '${nameB}'`, 25000, 50), seenB = await until(B, `!!window.__game.net.pose && window.__game.net.name === '${nameA}'`, 25000, 50);
  for (const t of [A, B]) await t.ev(`document.querySelector('.fr-close').click(); 1`);
  const shown = await A.ev(`document.querySelector('.fr-card').style.display`) === 'none' && await A.ev('window.__game.modes.uiOpen') === false;   // (the panel closes and the game is playable again)
  return { invite, reply, gotInvite, gotReply, seenA, seenB, took: (Date.now() - t0) / 1000, shown };
};
export async function runNet({ url, size, ok, shotDir, via = 'vite', tag = '', edgeArgs = [] }) {
  const tagged = size + tag, dim = size.split('x').map(Number), br = await browser(dim, edgeArgs), shots = {};
  const strip = async (name, pngs, scale) => {   // pictures of one page in a row, each scaled
    const page = await br.tab(null, [Math.round((dim[0] * scale + 8) * pngs.length), Math.round(dim[1] * scale)]);
    await page.ev(`document.documentElement.innerHTML = '<body style="margin:0;background:#26312f;display:flex;gap:8px"></body>'; const ims = ${JSON.stringify(pngs)}.map(x => { const i = document.createElement('img'); i.width = ${Math.round(dim[0] * scale)}; i.src = 'data:image/png;base64,' + x; document.body.appendChild(i); return i; }); Promise.all(ims.map(i => i.decode())).then(() => 1)`);
    fs.writeFileSync(path.join(shotDir, `${name}${tag}-${size}.png`), Buffer.from(await page.shot(), 'base64')); shots[name] = true; await page.close();
  };
  const sideBySide = async (name, a, b) => {
    const [x, y] = [await a.shot(), await b.shot()], page = await br.tab(null, [dim[0] * 2 + 8, dim[1]]);
    await page.ev(`document.documentElement.innerHTML = '<body style="margin:0;background:#26312f;display:flex;gap:8px"><img><img></body>'; const im = document.querySelectorAll('img'); im[0].src = 'data:image/png;base64,${x}'; im[1].src = 'data:image/png;base64,${y}'; Promise.all([...im].map(i => i.decode())).then(() => 1)`);
    fs.writeFileSync(path.join(shotDir, `${name}${tag}-${size}.png`), Buffer.from(await page.shot(), 'base64')); shots[name] = true; await page.close();
  };
  try {
    const A = await br.tab(url), B = await br.tab(url);
    let code = '';
    if (via === 'p2p') {
      const r = await pairP2p(A, B, 'Ann', 'Bo'); code = r.invite;
      ok(r.gotInvite !== null && r.gotReply !== null && r.seenA !== null && r.seenB !== null && r.invite.length <= 600 && r.shown === true, `${tagged} pair by pasting two codes: invite ${r.invite.length} characters, reply ${r.reply.length}, linked and both see each other ${f3(r.took)} s after the first click (the invite took ${f3(r.gotInvite)} s, the reply ${f3(r.gotReply)} s; limit 600 characters)`);
    } else {
      await A.ev(`localStorage.setItem('peendiwa.friendName', 'Ann'); window.__game.loadFriend().then(f => { f.open('create'); return 1; })`);
      await B.ev(`localStorage.setItem('peendiwa.friendName', 'Bo'); window.__game.loadFriend().then(() => 1)`);
      const gotCode = await until(A, `!!window.__game.net.code`, 5000); code = await A.ev(`window.__game.net.code`);
      await B.ev(`window.__game.netApi.open('join', ${JSON.stringify(code)})`);
      const seenA = await until(A, `!!window.__game.net.pose && window.__game.net.name === 'Bo'`, 5000, 50), seenB = await until(B, `!!window.__game.net.pose && window.__game.net.name === 'Ann'`, 5000, 50);
      ok(gotCode !== null && /^[A-Z2-9]{5}$/.test(code) && seenA !== null && seenB !== null && Math.max(seenA, seenB) <= 2, `${tagged} join by code ${code}: both see each other in ${f3(Math.max(seenA ?? 99, seenB ?? 99))} s (limit 2)`);
    }

    // ---- walking
    for (const t of [A, B]) await t.ev(`window.__game.goto('crags'); 1`);
    await sleep(600);
    await A.ev(`const g = window.__game, r = g.crags.routes.find(q => q.id === 'c4'); g.hero.teleport(r.marker.x + 4, r.marker.z + 4, 0); 1`);
    await B.ev(`const g = window.__game, r = g.crags.routes.find(q => q.id === 'c4'); g.hero.teleport(r.marker.x + 6, r.marker.z + 6, 0); 1`);
    await sleep(1500);
    await A.ev(hipsOf + ' 1'); await B.ev(hipsSeen + ' 1');
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) { await A.ev(`window.__m1.key('${k}', true); 1`); await sleep(1200); await A.ev(`window.__m1.key('${k}', false); 1`); }
    await sleep(500);
    const wa = await A.ev('window.__m1.log'), wb = await B.ev('window.__m1.log'), we = errors(wa, wb), moved = wa.reduce((s, p, i) => s + (i ? Math.hypot(p[1] - wa[i - 1][1], p[3] - wa[i - 1][3]) : 0), 0);
    ok(moved > 6 && we.length > 100 && Math.max(...we) <= 0.3, `${tagged} walking ${f3(moved)} m: the friend is seen within ${f3(Math.max(...we))} m of where they are (p95 ${f3(pct(we, 0.95))}, limit 0.3, ${we.length} frames)`);
    await A.ev(`const g = window.__game, h = g.state; g.netApi.debug.now(); 1`);
    await sideBySide('two-walk', A, B);

    // ---- A climbs c4, B belays: one bad line for both (150 ms, 5 % lost)
    const onRoute = async (id, climber, belayer) => {
      await climber.ev(`const g = window.__game, r = g.crags.routes.find(q => q.id === '${id}'); g.hero.teleport(r.marker.x, r.marker.z, Math.atan2(-r.front.x, -r.front.z)); 1`);
      await belayer.ev(`localStorage.setItem('peendiwa.v1', JSON.stringify({ ...JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'), belayPrompts: true })); const g = window.__game, r = g.crags.routes.find(q => q.id === '${id}'); g.hero.teleport(r.marker.x + 0.5, r.marker.z + 0.5, 0); 1`);
      await sleep(700);
      await climber.ev(`window.__game.modes.enterClimb('${id}'); 1`);
      const climbing = await until(climber, `window.__game.climb.phase === 'climb'`, 15000);
      await sleep(600);
      const pill = await belayer.ev(`const e = [...document.querySelectorAll('.belaypill')].find(x => x.style.display !== 'none' && x.textContent.includes('Ann')); if (e) { e.click(); 1 } else { window.__game.netApi.ask('${id}'); 0 }`);
      const on = await until(belayer, `window.__game.belay.on`, 5000), mate = await until(climber, `window.__game.netApi.mate`, 5000);
      return { climbing: climbing !== null, pill: pill === 1, on: on !== null, mate: mate !== null };
    };
    const s = await onRoute('c4', A, B);
    ok(s.climbing && s.pill && s.on && s.mate, `${tagged} at the foot of c4: A presses Climb, B presses "Belay Ann" (${s.pill ? 'the pill' : 'no pill shown'}), A has B on the rope, Nok steps back`);
    for (const t of [A, B]) await t.ev(`Object.assign(window.__game.net.sim, ${JSON.stringify(BAD_LINE)}); 1`);
    await A.ev(hipsOf + ' window.__m1.bot = window.__m1.climber(); 1');
    await B.ev(`window.__m1.log = []; window.__m1.rec = () => { const g = window.__game; if (g.belay.on && g.net.there) { const h = g.hero.pose.hips; window.__m1.log.push([g.net.shown, h.x, h.y, h.z, window.__m1.wall()]); } }; window.__m1.bot = window.__m1.belayer(); 1`);
    // B5: on B's screen the friend's name must not sit on their speech bubble ("Clipping!"): each frame, if both are shown, their boxes may not meet
    await B.ev(`window.__b5 = { bubbles: 0, both: 0, overlap: 0, worst: 0 }; (function f() { const b = document.getElementById('nokbubble'), n = document.querySelector('.fr-name'); if (b && n && b.style.display !== 'none') { window.__b5.bubbles++; if (n.style.display !== 'none') { window.__b5.both++; const p = b.getBoundingClientRect(), q = n.getBoundingClientRect(), w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 2 && h > 2) { window.__b5.overlap++; window.__b5.worst = Math.max(window.__b5.worst, Math.round(w * h)); } } } requestAnimationFrame(f); })(); 1`);
    const four = await until(A, `window.__game.climb.leadMode.L?.clipped.length >= 4`, 90000);
    await sideBySide('two-belay', A, B);
    await until(A, `!window.__game.climb.leadMode.L.clip`, 8000, 30);
    const fellAt = await A.ev(`window.__game.climb.leadMode.catchFall() ? window.__m1.wall() : 0`), frames = [];
    for (let i = 0; i < 5; i++) { await sleep(250); frames.push(await A.shot()); }   // A's screen through the catch
    await strip('two-catch-A', frames, 0.5);
    const hung = await until(A, `window.__game.climb.phase === 'climb' && window.__game.climb.leadMode.L.hang`, 8000);
    await sleep(1500);
    const c1 = await B.ev(`({ ...window.__game.belay.B.count, step: window.__game.belay.B.step, run: window.__game.belay.B.run })`), h1 = await A.ev(`const h = window.__game.climb.S.last.hang; ({ ground: h.ground, soft: h.soft, drop: +h.drop.toFixed(2), minHips: +h.minHips.toFixed(2) })`);
    ok(four !== null && fellAt > 0 && hung !== null && c1.soft + c1.hard === 1 && h1.ground === false && h1.minHips > 0.3, `${tagged} a fall after 4 clips: B catches it (${c1.soft ? 'soft' : 'hard'} on B's side, ${h1.soft ? 'soft' : 'hard'} for A), ${h1.drop} m, lowest ${h1.minHips} m over the ground (clips ${four}, fell at ${fellAt}, hung ${hung}, catches soft ${c1.soft} hard ${c1.hard}, ground ${h1.ground})`);
    const info = await B.ev('window.__m1.catchInfo'), late = await A.ev('window.__game.net.late');
    ok(c1.soft + c1.hard === 1 && c1.soft === 1 && h1.soft === true, `${tagged} the soft catch B gives reaches A's rope (B: ${JSON.stringify(info)})`);
    {   const laNow = await A.ev('window.__m1.log');   // how much later than the rope coming tight A gets B's catch, and whether A's body steps at that moment (A's hips, frame to frame)
      const steps = laNow.filter(s => s[0] >= fellAt && s[0] < fellAt + 3000).map((s, i, l) => (i ? Math.hypot(s[1] - l[i - 1][1], s[2] - l[i - 1][2], s[3] - l[i - 1][3]) : 0)), at = late.soft?.at ?? late.run?.at ?? 0;
      const near = laNow.filter(s => Math.abs(s[0] - at) < 150).map(s => laNow.indexOf(s)).map(i => (i ? Math.hypot(laNow[i][1] - laNow[i - 1][1], laNow[i][2] - laNow[i - 1][2], laNow[i][3] - laNow[i - 1][3]) : 0));
      ok(!!late.soft && late.soft.ms !== null, `${tagged} on A's screen B's soft catch comes ${late.soft?.ms} ms after the rope came tight (hard-catch run-out: ${late.run?.ms ?? '-'} ms); A's hips move at most ${f3(Math.max(...near, 0))} m in one frame within 150 ms of it (at most ${f3(Math.max(...steps))} m in any frame of the catch, median ${f3(pct(steps, 0.5))}); pictures: two-catch-A-${size}.png`);
    }
    const top = await until(A, `window.__game.climb.leadMode.L?.sent`, 120000, 250);
    const bolts = await A.ev(`({ n: window.__game.climb.leadMode.L?.bolts.length, c: window.__game.climb.leadMode.L?.clipped.length })`);
    ok(top !== null && bolts.c === bolts.n, `${tagged} A climbs on to the anchor with B on the rope: ${bolts.c} of ${bolts.n} clipped, A waits there to be lowered`);
    { const nb = await B.ev('window.__b5'); ok(nb.bubbles > 0 && nb.both > 0 && nb.overlap === 0, `${tagged} on B's screen the friend's name never covers their bubble: ${nb.bubbles} frames with a bubble, ${nb.both} with the name too, ${nb.overlap} overlapping (B5)`); }
    const lowering = await until(B, `window.__game.belay.B?.step === 'lower'`, 30000);
    await sleep(1500);
    await sideBySide('two-lower', A, B);
    const down = await until(A, `window.__game.modes.mode === 'walk'`, 90000, 250), done = await until(B, `!window.__game.belay.on`, 20000, 250);
    const la = await A.ev('window.__m1.log'), lb = await B.ev('window.__m1.log'), end = await B.ev(`({ rate: window.__game.belay.debug?.last?.rate ?? window.__game.belay.last?.rate, count: window.__game.belay.last.count })`);
    ok(lowering !== null && down !== null && done !== null && !!end.rate, `${tagged} B lowers A to the ground and the belay ends on both sides (rating "${end.rate}", ${JSON.stringify(end.count)})`);
    // the body B sees, against A's own at the moment B shows (every frame from the first clip to the ground: the fall, the hang and the lower too)
    const worst = {}, all = errors(la, lb, worst), age = lb.map(s => s[4] - s[0]);
    ok(all.length > 600 && pct(all, 0.95) <= 0.15, `${tagged} at 150 ms and 5 % loss the hips B sees are within ${f3(pct(all, 0.95))} m (p95) of where A was at that moment (limit 0.15; ${all.length} frames)`);
    ok(all.length > 600 && Math.max(...all) <= 0.5, `${tagged} no jump: at most ${f3(Math.max(...all))} m off in any frame (limit 0.5; the worst while A was in "${worst.phase}", ${f3((worst.t - fellAt) / 1000)} s from the fall)`);
    ok(Math.max(...age) <= 300 && Math.min(...age) >= 0, `${tagged} what B sees is at most ${Math.round(Math.max(...age))} ms old (median ${Math.round(pct(age, 0.5))}, limit 300, line delay 150 ms included)`);
    const stats = await A.ev('({ calls: window.__m1.calls, tris: window.__m1.tris })'), stats2 = await B.ev('({ calls: window.__m1.calls, tris: window.__m1.tris })');
    ok(Math.max(stats.calls, stats2.calls) <= 100 && Math.max(stats.tris, stats2.tris) <= 120000, `${tagged} with the friend drawn: at most ${Math.max(stats.calls, stats2.calls)} draw calls and ${(Math.max(stats.tris, stats2.tris) / 1000).toFixed(1)}k triangles (limits 100 and 120k)`);

    // ---- B's page closes mid-route
    for (const t of [A, B]) await t.ev(`Object.assign(window.__game.net.sim, { delay: 0, loss: 0 }); window.__m1.bot = null; window.__m1.rec = null; window.__m1.release(); 1`);
    await sleep(800);
    const d = await onRoute('c1', A, B);
    await A.ev('window.__m1.bot = window.__m1.climber(); 1'); await B.ev('window.__m1.bot = window.__m1.belayer(); 1');
    await until(A, `window.__game.climb.leadMode.L?.clipped.length >= 1`, 40000);
    const before = await A.ev('window.__m1.frames'), t0 = Date.now(); await B.close();
    const took = await until(A, `!window.__game.netApi.mate && window.__game.npcs.nokSpot.wall === 'c1' && window.__game.npcs.nokSpot.left < 2.5`, 10000);
    await sleep(2000); const after = await A.ev('window.__m1.frames'), more = await A.ev('window.__game.climb.leadMode.L?.clipped.length ?? 0');
    ok(d.on && d.mate && took !== null && (Date.now() - t0) / 1000 <= 14 && after - before > 30, `${tagged} B's page closed mid-route: A does not freeze (${after - before} frames since), Nok has the rope after ${f3(took)} s (limit 10; ${more} clipped now)`);

    // ---- rubbish from the other side
    await A.ev('window.__m1.bot = null; 1');
    const C2 = await br.tab(url);
    if (via === 'p2p') { await A.ev('window.__game.netApi.hangUp(); 1'); await pairP2p(A, C2, 'Ann', 'Cee'); }   // (a room of two: A makes a new one for the third page)
    else { await C2.ev(`localStorage.setItem('peendiwa.friendName', 'Cee'); window.__game.loadFriend().then(f => { f.open('join', ${JSON.stringify(code)}); return 1; })`); }
    await until(C2, `window.__game.net.there`, 8000);
    const sent = await C2.ev(`(async () => {
      const api = window.__game.netApi.debug, big = 'x'.repeat(5000), html = '<img src=x onerror="window.__pwned=1">', good = { k: 's', t: api.now(), n: 1e6, m: 'belay', r: 'c1', p: Array(45).fill(0), c: null, b: null };
      const junk = [null, 5, 'str', [], {}, { k: 's' }, { ...good, t: NaN }, { ...good, n: -1 }, { ...good, m: html }, { ...good, r: html }, { ...good, p: Array(45).fill(1e12) }, { ...good, p: Array(45).fill(NaN) }, { ...good, p: big }, { ...good, c: { cl: html } }, { ...good, b: { st: 'climb', sl: 1e9 } }, { k: 'hi', name: big }, { k: 'hi', name: html }, { k: 'ping', t0: html }, { k: 'pong', t0: Infinity, t1: 0 }, { k: html }];
      let n = 0; for (let i = 0; i < 200; i++) { api.send(junk[i % junk.length]); n++; if (i % 25 === 24) await new Promise(r => setTimeout(r, 400)); } return n;
    })()`);
    await sleep(1500);
    const hurt = await A.ev(`({ imgs: document.querySelectorAll('img[src="x"]').length, pwned: !!window.__pwned, name: window.__game.net.name, frames: window.__m1.frames })`);
    await sleep(500); const still = await A.ev('window.__m1.frames');
    ok(sent === 200 && hurt.imgs === 0 && !hurt.pwned && hurt.name.length <= 16 && still > hurt.frames && A.errors.length === 0, `${tagged} ${sent} bad messages: nothing shown as HTML, the name is at most 16 characters ("${hurt.name}"), the game runs on, ${A.errors.length} errors`);
    ok(A.errors.length === 0 && B.errors.length === 0 && C2.errors.length === 0, `${tagged} no console errors on any page${[...A.errors, ...B.errors, ...C2.errors].slice(0, 3).map(e => ' | ' + e).join('')}`);
    ok(['two-walk', 'two-belay', 'two-lower'].every(k => shots[k]), `${tagged} shots: two pages side by side (walking, belaying, lowering)`);
  } catch (e) { ok(false, `${tagged} two players: ${String(e.message || e).slice(0, 400)}`); } finally { br.close(); }
}
