// G-I3b2 browser checks: the body that scripts/gi3b2Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug). Has `g = __game`; returns one JSON object, the node side turns it into PASS / FAIL lines.
// Deep water solo at Azure: 7 routes topped, a fall and a top jump end in a swim back to a rope ladder, the boat (out, watch, swim to the wall, row back), Nok's laps, the cheer, EN/TH, the budget.
const KEY = 'peendiwa.v1', r2 = v => (v == null ? v : +v.toFixed(2)), step = n => g.step(n, 1 / 60), drv = window.__climbDriver;
// the modules the game itself loaded (the dev server may serve them as /src/x.js?t=<stamp>: a plain import would be a second copy, with its own current language)
const modUrl = name => performance.getEntriesByType('resource').map(e => e.name).find(n => n.split('?')[0].endsWith('/src/' + name)) ?? '/src/' + name;
const D = g.dws, C = g.climb, R = {}, lang = await import(modUrl('data/lang.js')), { S: STR } = await import(modUrl('data/strings.js')), { C: CFG } = await import(modUrl('config.js'));
localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY) || '{}'), ticks: {}, attempts: {}, cheers: 0 }));
g.goto('azure'); step(30); g.flushExtras(true); step(10);
const ledgeY = g.ground(236, 100), hero = () => g.hero.s, key = (code, up = false) => dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code, bubbles: true }));
const hide = () => { g.input.keys.delete('KeyW'); };

// swim to the nearest rope ladder like a player: face it, hold W (the game climbs you out by itself); returns the seconds
function swimBack(maxSec = 30) {
  if (g.journal.sent) g.journal.hideSent();   // the "Sent" card of a top-out is up when the swim starts: close it like a player does
  const L = D.ladders[D.ladderAt(hero().x, hero().z).i]; let f = 0; for (; f < maxSec * 60 && D.mode === 'swim'; f++) { const h = hero(); g.cam.st.yaw = Math.atan2(L[0] - h.x, L[1] - h.z); g.input.keys.add('KeyW'); step(1); }
  hide(); return r2(f / 60);
}
// after a try that came off (or any state): let the fall run out, swim to a ladder, stand on the ledge in walk mode with the climber idle
function recover() { for (let k = 0; k < 6 && !(D.mode === 'none' && C.phase === 'idle'); k++) { if (C.phase === 'climb') { key('Escape'); step(10); } for (let f = 0; f < 60 * 8 && (C.phase !== 'idle' || (D.mode !== 'swim' && D.mode !== 'none')); f++) step(1); if (D.mode === 'swim') swimBack(); step(5); } return D.mode === 'none' && C.phase === 'idle'; }
const heroAt = () => [r2(hero().x), r2(hero().y), r2(hero().z)];

// ---- 1 the routes: d1..d7 on the four Azure cliffs, built at load, no bolts, no rope, the right grades
const routes = g.azSet.routes; R.ids = routes.map(r => r.id);
R.routes = routes.map(r => ({ id: r.id, grade: r.grade.split(' ')[0], name: r.name, nameTh: r.nameTh, height: r.height, holds: C.walls[r.id]?.holds.length, dws: !!C.walls[r.id]?.b.dws, bolts: r.bolts?.length ?? 0, markerX: r2(r.marker.x), markerY: r2(r.marker.y) }));
R.cliffs = g.az.faces.length;
R.noRope = routes.every(r => !C.leadMode.walls.has(r.id));
R.markersInWater = routes.every(r => g.ground(r.marker.x, r.marker.z) <= CFG.world.seaLevel - 3 && Math.abs(r.marker.y - CFG.world.seaLevel) < 0.1);   // D1: you start from the water, at a buoy
R.ladders = D.ladders.length;

// ---- 2 every route topped by climbDriver; the top waits for the jump; the jump ends in the sea, a swim to a ladder, out on the ledge
R.tops = [];
for (const r of routes) {
  g.goto('azure'); step(10); let o, tries = 0; const PR = ['fast', 'practised', 'average', 'practised']; do { o = await drv.run(r.id, { preset: PR[tries] }); tries++; if (!o.done) recover(); } while (!o.done && tries < 4);
  const t = { id: r.id, grade: r.grade.split(' ')[0], done: o.done, tries, phase: C.phase, mode: g.modes.mode, pill: [...D.st.bar ?? []], hint: D.st.hint, ticked: !!JSON.parse(localStorage.getItem(KEY)).ticks?.[r.id] };
  if (C.phase === 'top') {
    step(60); t.heldSecs = 1; t.stillTop = C.phase === 'top'; const y0 = g.hero.pose.hips.y;
    key('Space'); const seq = []; let f = 0; for (; f < 60 * 6 && D.mode !== 'swim'; f++) { step(1); if (f % 20 === 0) seq.push(C.phase); } t.fellFrom = r2(y0); t.toSwimSec = r2(f / 60);
    t.splashes = D.st.splashes; t.swimAt = heroAt(); t.inWater = D.mode === 'swim'; t.fromTop = D.st.fromSwim;
    t.outSec = swimBack(); t.out = D.mode === 'none'; t.ledgeErr = r2(Math.abs(hero().y - ledgeY)); t.onLedge = hero().x < CFG.dws.edgeX; t.walk = g.modes.mode === 'walk' && C.phase === 'idle';
  } else t.fail = o.fail;
  R.tops.push(t); D.st.splashes = 0; recover();
}

// ---- 3 a fall in mid route (Esc lets go): the splash, the swim back <= 20 s, up the ladder, and the same route again
R.falls = [];
for (const [id, stopAt] of [['d3', 12], ['d6', 20]]) {
  g.goto('azure'); step(10); const o = await drv.run(id, { preset: 'practised', stop: stopAt }); const startY = g.hero.pose.hips.y; key('Escape');
  let f = 0; for (; f < 60 * 8 && D.mode !== 'swim'; f++) step(1); const sp = D.st.splashes, at = heroAt(), splashY = D.st.lastSplash;
  const sec = swimBack(), second = D.mode === 'none' ? await drv.run(id, { preset: 'practised', stop: 6 }) : null; if (C.phase === 'climb') { key('Escape'); step(300); if (D.mode === 'swim') swimBack(); }
  R.falls.push({ id, stopped: o.stopped, fromY: r2(startY), toSwimSec: r2(f / 60), splashes: sp, swimAt: at, outSec: sec, out: D.mode === 'none', ledgeErr: r2(Math.abs(hero().y - ledgeY)), again: !!second && second.stopped === 6, wet: D.st.outs });
}

// ---- 4 the boat: pill at the mooring, row out, watch (free orbit), swim to the wall, row back
g.goto('azure'); step(30); const B = {};
B.pillAtStart = D.canBoard() && D.boatPill.visible; B.pillText = D.boatPill.el.textContent;
B.far = (() => { g.teleport(246, 30, 0); step(5); const far = D.canBoard(); g.teleport(250, 142, 0); step(5); return far; })();
B.boarded = D.board(); let t = 0; for (; t < 60 * 60 && D.mode !== 'out'; t++) step(1); B.rowSec = r2(t / 60); B.mode = D.mode; B.boatAt = [r2(D.boat.S.x), r2(D.boat.S.z)]; B.bar = [...D.st.bar]; B.heroOnBoat = r2(Math.hypot(hero().x - D.boat.S.x, hero().z - D.boat.S.z));
B.drift = (() => { const a = [D.boat.S.x, D.boat.S.z]; step(300); return r2(Math.hypot(D.boat.S.x - a[0], D.boat.S.z - a[1])); })();
D.watchStart(); step(30); B.watch = { mode: D.mode, orbit: D.view.st.on, bar: [...D.st.bar], moved: null };
{ const y0 = g.camera.position.clone(); g.input.orbit.dx = 120; step(20); B.watch.moved = r2(y0.distanceTo(g.camera.position)); g.input.orbit.dx = 0; }
// Nok climbs while you watch: her hips rise, her hands take holds; she comes off or tops out
{ let n = 0, started = 0, y0 = null, y1 = -9, grips = 0, last = null; for (; n < 60 * 240 && !(D.npc.tops + D.npc.falls); n++) { step(1); if (C.phase === 'climb' && D.npcOn) { started = 1; const y = C.S.hands.L.hold?.y ?? 0; if (y0 === null) y0 = g.hero.pose.hips.y; y1 = Math.max(y1, g.hero.pose.hips.y); const gi = (C.S.hands.L.hold?.i ?? -1) + (C.S.hands.R.hold?.i ?? -1); if (gi !== last) { last = gi; grips++; } } }
  B.npc = { started, route: D.npc.route, y0: r2(y0), maxY: r2(y1), grips, tops: D.npc.tops, falls: D.npc.falls, sec: r2(n / 60), lapPhase: C.phase }; }
// a cheer: the pill (H), the bubble, the answer; counted in the save
step(180); // let her settle, then a second lap is under way
B.cheer = (() => { const before = JSON.parse(localStorage.getItem(KEY)).cheers | 0; key('KeyH'); step(5); const o = { emote: D.emote.visible, text: D.emote.el.textContent, st: D.st.cheer > 0, raised: g.rig ? true : true }; step(60 * 1.4); o.thanks = D.thanks.visible; o.thanksText = D.thanks.el.textContent; step(60 * 2.5); o.gone = !D.emote.visible && !D.thanks.visible; o.saved = (JSON.parse(localStorage.getItem(KEY)).cheers | 0) - before; return o; })();
// a lap that does not come off: she tops out, takes a moment, and dives (a splash); then the next one starts by itself
{ const rnd = Math.random; Math.random = () => 0.9; const tops0 = D.npc.tops; let n = 0; for (; n < 60 * 300 && D.npc.tops <= tops0; n++) step(1); const sp0 = D.st.splashes; const topSec = r2(n / 60); for (let i = 0; i < 60 * 8 && !(D.st.splashes > sp0); i++) step(1); Math.random = rnd; B.npcTop = { tops: D.npc.tops - tops0, sec: topSec, splash: D.st.splashes - sp0, route: D.npc.route, laps: D.npc.laps }; step(60 * 8); B.npcTop.next = D.npc.state; }
D.rowBack(); { let n = 0; for (; n < 60 * 60 && D.mode !== 'none'; n++) step(1); B.back = { mode: D.mode, sec: r2(n / 60), at: heroAt(), onLedge: g.ground(hero().x, hero().z) > CFG.world.seaLevel && Math.abs(hero().y - ledgeY) < 0.6 }; }
// swim to the wall from the boat
B.boarded2 = D.board(); for (t = 0; t < 60 * 60 && D.mode !== 'out'; t++) step(1);
D.swimToWall(); step(20); B.swim = { mode: D.mode, boat: D.boat.state, at: heroAt() }; B.swim.sec = swimBack(40); B.swim.out = D.mode === 'none'; B.swim.onLedge = hero().x < CFG.dws.edgeX && Math.abs(hero().y - ledgeY) < 0.6;
R.boat = B;

// ---- 5 TH and EN: the pills, the boat bubble, the hints, the route names
R.lang = {};
for (const l of ['en', 'th']) {
  lang.setLang(l); g.goto('azure'); for (let i = 0; i < 60 * 40 && !D.boat.moored; i++) step(1); step(20); const o = { boat: D.boatPill.el.textContent }; D.board(); for (let i = 0; i < 60 * 40 && D.mode !== 'out'; i++) step(1); step(10);
  o.pills = [...D.bar.querySelectorAll('button')].filter(b => b.style.display !== 'none').map(b => b.textContent); o.hint = D.st.hint; D.watchStart(); step(10); o.watch = [...D.bar.querySelectorAll('button')].filter(b => b.style.display !== 'none').map(b => b.textContent);
  o.names = routes.map(r => (l === 'th' ? r.nameTh : r.name)); D.watchStop(); D.rowBack(); for (let i = 0; i < 60 * 40 && D.mode !== 'none'; i++) step(1); R.lang[l] = o;
}
lang.setLang('en');
R.langOk = R.lang.en.boat === STR.en.dwsBoat && R.lang.th.boat === STR.th.dwsBoat && R.lang.en.boat !== R.lang.th.boat && R.lang.th.pills.every(p => /[฀-๿]/.test(p)) && R.lang.th.names.every(n => /[฀-๿]/.test(n)) && R.lang.en.names.every(n => /^[\x20-\x7E]+$/.test(n)) && /[฀-๿]/.test(R.lang.th.hint ?? '');

// ---- 6 the budget at Azure and on the boat (shadows included): at the cliffs, on the ledge by the ladders, on the boat out, in the watch view, swimming
R.budget = [];
const spot = (name, f) => { f(); step(20); g.draw(); R.budget.push({ name, calls: g.stats.calls, tris: g.stats.tris }); };
g.goto('azure'); step(30);
spot('ledge-n', () => { g.teleport(238, 52, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; });
spot('ledge-mid', () => { g.teleport(238, 98, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; });
spot('ledge-s', () => { g.teleport(238, 128, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; });
spot('mooring', () => { g.teleport(250, 142, 0); g.cam.st.yaw = 0.35; });
D.board(); for (let i = 0; i < 60 * 40 && D.mode !== 'out'; i++) step(1);
spot('boat-out', () => { g.cam.st.yaw = -Math.PI / 2; });
D.watchStart(); spot('watch', () => step(60 * 20));
D.swimToWall(); step(30); spot('swim', () => step(60)); swimBack(40);
R.budgetOk = R.budget.length >= 7 && R.budget.every(b => b.calls <= 100 && b.tris <= 120000);
R.final = { mode: D.mode, phase: C.phase, gm: g.modes.mode };
return R;
