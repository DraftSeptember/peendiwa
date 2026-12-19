// B5 browser cases (one per headless Edge run through scripts/g7Shot.mjs, which gives `g = __game`; scripts/b5Checks.mjs puts `const CASE = '...'` in front and turns the JSON into PASS / FAIL lines).
const step = n => g.step(n, 1 / 60), r2 = v => +v.toFixed(2), r3 = v => +v.toFixed(3), key = c => dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
const hero = () => g.hero.s, P = () => g.hero.pose.hips, drv = window.__climbDriver;
// the largest one-frame move of the hero's position and of its hips, and the camera's, over a stretch of frames: stepOne() runs one frame; stop() says when to end
// `first` is the act that starts it (board, land): its own jump is counted too
function watch(stop, maxF = 60 * 40, first = null) {
  const R = { frames: 0, maxPos: 0, maxHips: 0, maxCam: 0 }; let a = [hero().x, hero().y, hero().z], h = P().clone(), c = g.camera.position.clone();
  if (first) { R.did = first(); const b = [hero().x, hero().y, hero().z], h2 = P().clone(); R.maxPos = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); R.maxHips = h2.distanceTo(h); a = b; h = h2; }
  for (; R.frames < maxF && !stop(); R.frames++) {
    step(1); const b = [hero().x, hero().y, hero().z], h2 = P().clone(), c2 = g.camera.position.clone();
    R.maxPos = Math.max(R.maxPos, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); R.maxHips = Math.max(R.maxHips, h2.distanceTo(h)); R.maxCam = Math.max(R.maxCam, c2.distanceTo(c)); a = b; h = h2; c = c2;
  }
  R.sec = r2(R.frames / 60); R.maxPos = r3(R.maxPos); R.maxHips = r3(R.maxHips); R.maxCam = r3(R.maxCam); return R;
}
const azure = () => { g.goto('azure'); step(30); g.flushExtras(true); step(10); };

if (CASE === 'load') {
  // the first load (navigation to the first frame, ?debug: the Azure chunk and the island files in it); the marks say where the time goes
  const m = Object.fromEntries(performance.getEntriesByType('mark').filter(e => e.name.startsWith('boot:')).map(e => [e.name, Math.round(e.startTime)]));
  return { first: g.firstLoadMs, data: g.dataMs, marks: m };
}

if (CASE === 'nok') {
  // she slips at the earliest place the game allows (Math.random near 0: willFall, the lowest fallAt): how high up is she by then?
  azure(); const D = g.dws, C = g.climb; g.teleport(250, 142, 0); step(5); D.board(); for (let i = 0; i < 60 * 60 && D.mode !== 'out'; i++) step(1);
  const rnd = Math.random; Math.random = () => 0.001; D.watchStart(); let n = 0, y0 = null, maxY = -9, holds = 0, route = null;
  for (; n < 60 * 240 && !(D.npc.tops + D.npc.falls); n++) { step(1); if (C.phase === 'climb' && D.npcOn) { const y = g.hero.pose.hips.y; if (y0 === null) { y0 = y; route = D.npc.route; } maxY = Math.max(maxY, y); holds = Math.max(holds, C.hands.L.hold?.i ?? 0, C.hands.R.hold?.i ?? 0); } }
  Math.random = rnd; return { route, falls: D.npc.falls, tops: D.npc.tops, gain: r2(maxY - y0), holds, sec: r2(n / 60), n: g.climb.walls[route]?.holds.length };
}

if (CASE === 'rowboat') {
  azure(); const D = g.dws, out = {};
  g.teleport(250, 146, 0); step(5); const d0 = Math.hypot(hero().x - D.boat.S.x, hero().z - D.boat.S.z);
  out.far = r2(d0); out.on = watch(() => D.mode === 'out', 60 * 40, () => D.board()); out.board = out.on.did;
  out.mode = D.mode; out.seatErr = r2(Math.hypot(hero().x - D.boat.S.x, hero().z - D.boat.S.z)); out.boatLeft = out.on.frames > 20;
  out.back = watch(() => D.mode === 'none', 60 * 80, () => D.rowBack()); out.backMode = D.mode; out.ledge = r2(g.ground(hero().x, hero().z) - (-0.12)); out.at = [r2(hero().x), r2(hero().z)];
  return out;
}

if (CASE === 'kayak') {
  azure(); const P_ = g.paddle, out = {}; g.teleport(248, 146.6, Math.PI); step(10);
  out.near = P_.nearBoat() ? r2(P_.nearBoat().d) : null; out.on = watch(() => P_.on && !P_.st.boarding, 60 * 10, () => P_.board(1)); out.board = out.on.did; out.state = { on: P_.on, boarding: !!P_.st.boarding };
  step(90); out.canLand = P_.canLand(); out.off = watch(() => !P_.on, 60 * 10, () => P_.land()); out.land = out.off.did; out.landed = !P_.on; out.at = [r2(hero().x), r2(hero().z)];
  return out;
}

if (CASE === 'look') {
  azure(); const D = g.dws, r = g.azSet.routes.find(q => q.id === 'd3'); D.startSwim(r.marker.x + 1.6, r.marker.z, -Math.PI / 2, 'exit'); g.cam.st.yaw = -Math.PI / 2; step(60);
  const vis = () => [...document.querySelectorAll('.lookpill')].filter(b => b.style.display !== 'none' && b.offsetWidth > 0).length, out = { route: D.st.route, tag: D.tags.get('d3').visible, pills: vis() };
  const at = [hero().x, hero().z]; key('KeyL'); step(40); out.mode = g.modes.mode; out.swimming = D.mode; step(30); out.moved0 = r2(Math.hypot(hero().x - at[0], hero().z - at[1]));
  key('KeyL'); step(40); out.back = g.modes.mode; out.swimBack = D.mode; out.moved = r2(Math.hypot(hero().x - at[0], hero().z - at[1])); return out;
}

if (CASE === 'tight') {
  // a friend on the rope with no slack to give (a stand-in for net/friend.js's `mate`): the climber's hands may not go above the hold they are on; give slack and they go on
  g.goto('crags'); step(60); const C = g.climb, r = g.crags.routes.find(q => q.id === 'c4'); g.hero.teleport(r.marker.x, r.marker.z, Math.atan2(-r.front.x, -r.front.z)); step(30);
  g.modes.enterClimb('c4'); for (let i = 0; i < 300 && C.phase !== 'climb'; i++) step(1);
  const L = C.leadMode.L, start = L.wall.holds[0], fake = { slack: 0, speed: 0, footU: 0, anchored() {}, bump() {}, ask() {}, ropeEnd(out) { out[0].copy(start.pos ?? g.hero.pose.hips); out[1].copy(out[0]); return 2; } };
  L.mate = fake; const top = () => Math.max(C.hands.L.hold?.i ?? -1, C.hands.R.hold?.i ?? -1);
  const a = await drv.run('c4', { preset: 'fast', stop: 14 }); const tight = { fail: a.fail ?? null, top: top(), stopped: a.stopped ?? null, flag: C.leadMode.ropeTight };
  fake.slack = 2; const b = await drv.run('c4', { preset: 'fast', stop: 14 }); const open = { fail: b.fail ?? null, top: top(), stopped: b.stopped ?? null, flag: C.leadMode.ropeTight };
  return { tight, open, phase: C.phase };
}
return { error: 'no case ' + CASE };
