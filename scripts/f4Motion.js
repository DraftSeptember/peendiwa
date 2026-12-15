// F4 page side, motion (scripts/f4Checks.mjs runs it on a dev server with the game's own loop stopped: only g.step moves time, so nothing here depends on how fast the machine is).
// window.__f4 = { part: 'climb' | 'travel' | 'walk' | 'dt', hz }. Returns a JSON object.
// Camera: a step (metres moved in one frame) is a jump when it is over FLOOR and over 3 x the mean of the 10 frames before. Hips: a step over 0.15 m, outside a fall.
// A warp the harness makes (goto, teleport) starts the record again. A move under a full fade (#climbfade / #gatefade at 1 in this frame or one of the two before: the body is moved the frame
// after the game is back in walk mode, while the fade has only just begun to lift) is counted apart for the hips (she is moved while nothing is seen).
const part = window.__f4.part, hz = window.__f4.hz || 60;
const FLOORS = [0.05, 0.1], HIP = 0.15, V = g.THREE.Vector3;
await import('/scripts/climbDriver.js'); const D = window.__climbDriver;
const C = g.climb, raw = g.step, r3 = x => +(+x).toFixed(3);
const veil = () => ['climbfade', 'gatefade'].some(id => document.getElementById(id)?.style.opacity === '1');
let veiled = 0;   // frames left that a full fade still covers
const falling = p => p === 'fall' || p === 'catch' || p === 'fallend';
const state = () => ({
  mode: g.modes.mode, phase: C.phase, dws: !!g.dws.on, paddle: !!g.dws.paddle?.on, rap: !!g.rappel.active, look: !!g.hike?.poi?.S?.look, photo: !!g.photo?.on,
  L: C.hands.L.state, R: C.hands.R.state, m: !!C.matched,
});
const who = s => (s.photo ? 'photo' : s.look ? 'look' : s.rap ? 'rappel' : s.paddle ? 'kayak' : s.dws ? 'rowboat' : s.mode);
const T = { frames: 0, transitions: {}, events: {}, cam: [], camWorst: 0, camUnderFade: 0, hips: [], hipsUnderFade: 0, hipsAtSwap: 0, hipWorst: 0, notes: [] };
let prev = null, hist = [], rec = false, label = '', last = { e: '', age: 999 };
const count = (o, k) => { o[k] = (o[k] || 0) + 1; };
function record() {
  const s = state(), cam = g.camera.position.clone(), hips = g.hero.pose.hips.clone(); if (veil()) veiled = 3; const v = veiled-- > 0;
  if (prev) {
    T.frames++;
    const dc = cam.distanceTo(prev.cam), dh = hips.distanceTo(prev.hips), p = prev.s, ev = [];
    if (who(s) !== who(p)) { count(T.transitions, who(p) + '>' + who(s)); ev.push(who(p) + '>' + who(s)); }
    if (!falling(p.phase) && falling(s.phase)) { count(T.transitions, 'fall'); ev.push('fall'); }
    if (falling(p.phase) && !falling(s.phase)) { count(T.transitions, 'landed/caught'); count(T.events, 'land'); ev.push('land'); }
    if (p.phase !== 'top' && s.phase === 'top') { count(T.transitions, 'top'); count(T.events, 'top'); ev.push('top'); }
    if (p.phase === 'idle' && s.phase !== 'idle') { count(T.events, 'start'); ev.push('start'); }
    if (p.phase === 'exit' && s.phase !== 'exit') { count(T.events, 'land'); ev.push('off the wall'); }
    if (s.phase === 'climb') for (const k of ['L', 'R']) {
      if (s[k] === 'snap' && p[k] !== 'snap') { count(T.events, 'grab'); ev.push('grab ' + k); }
      if ((p[k] === 'grip' || p[k] === 'snap') && (s[k] === 'drag' || s[k] === 'dangle')) { count(T.events, 'release'); ev.push('release ' + k); }
    }
    if (s.m && !p.m) { count(T.events, 'match'); ev.push('match'); }
    if (ev.length) last = { e: ev[0], age: 0 }; else last.age++;
    if (hist.length) {
      const avg = hist.reduce((a, b) => a + b, 0) / hist.length;
      if (dc > 3 * avg && dc > FLOORS[0]) { if (v) T.camUnderFade++; else { if (dc > T.camWorst) T.camWorst = dc; T.cam.push({ at: label, after: last.e, age: last.age, who: who(s), phase: s.phase, step: r3(dc), mean: r3(avg) }); } }
    }
    hist.push(dc); if (hist.length > 10) hist.shift();
    if (!falling(s.phase) && !falling(p.phase)) {
      // another body from this frame on (Nok's at the bottom of a belay, or yours put in a boat's seat): not a move of the one before. Counted apart and reported
      const swap = who(s) !== who(p) && [who(s), who(p)].some(w => w === 'belay' || w === 'kayak' || w === 'rowboat');
      if (v) { if (dh > HIP) T.hipsUnderFade++; }
      else if (swap) { if (dh > HIP) T.hipsAtSwap++; }
      else { if (dh > T.hipWorst) T.hipWorst = dh; if (dh > HIP) T.hips.push({ at: label, after: last.e, age: last.age, who: who(s), phase: s.phase, step: r3(dh), from: prev.hips.toArray().map(r3), to: hips.toArray().map(r3) }); }
    }
  }
  prev = { s, cam, hips };
}
g.step = (k = 1, dt = 1 / 60) => { for (let i = 0; i < k; i++) { raw(1, dt); if (rec) record(); } };
const step = (n = 1) => g.step(n, 1 / hz), sec = s => step(Math.round(s * hz));
const warp = () => { prev = null; hist = []; last = { e: '', age: 999 }; };
const key = code => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); };
const stick = (H, mag = 1) => { const d = H - g.cam.st.yaw; Object.assign(g.input.stick, { active: true, id: -7, x: -Math.sin(d) * mag, y: Math.cos(d) * mag, mag }); };
const free = () => Object.assign(g.input.stick, { active: false, id: -1, x: 0, y: 0, mag: 0 });
const out = () => ({ ...T, camWorst: r3(T.camWorst), hipWorst: r3(T.hipWorst), camCounts: Object.fromEntries(FLOORS.map(f => [f, T.cam.filter(j => j.step > f).length])), cam: T.cam.sort((a, b) => b.step - a.step).slice(0, 300), hipCount: T.hips.length, hips: T.hips.sort((a, b) => b.step - a.step).slice(0, 30) });
// anything left over from the case before is put away (a swim after a fall into the sea, a card over the rock)
async function clear() {
  (await import('/src/ui/panels.js')).panels.claim('f4');
  if (C.phase !== 'idle') { C.S.phase = 'exit'; C.S.t = 0; step(40); }
  if (g.dws.on) { g.dws.paddle.reset(); g.dws.st.mode = 'none'; }
  free(); step(2);
}
async function stand(zone, x, z, yaw, settle = 1.5) { await clear(); g.goto(zone); g.flushExtras(true); step(2); g.teleport(x, z, yaw); g.hero.s.speed = 0; g.cam.st.yaw = yaw; g.cam.st.pitch = 0; sec(settle); warp(); }
const toWall = (zone, b) => stand(zone, b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z));
const untilPhase = (want, n = 600) => { for (let i = 0; i < n && C.phase !== want; i++) step(1); return C.phase === want; };
// back to walking after a drop, a top-out or a rope catch
function down() {
  for (let i = 0; i < 60 * 40 && C.phase !== 'idle'; i++) {
    if (C.phase === 'climb' && C.lead && i % 90 === 45) key('KeyX');
    if (C.phase === 'climb' && !C.lead && i % 120 === 60) key('Escape');
    if (g.dws.on) break;
    step(1);
  }
  sec(1.6);
}

if (part === 'climb') {
  const list = [];
  for (const zone of ['woods', 'crags', 'azure']) { g.goto(zone); g.flushExtras(true); step(30); for (const b of zone === 'azure' ? g.azSet.routes : g.zones.get(zone).walls) list.push([zone, b]); }   // (D1: the sea lines are not zone walls)
  const pick = z => list.filter(q => q[0] === z);
  const walls = [...pick('woods').slice(0, 8), ...pick('crags').slice(0, 8), ...pick('azure').slice(0, 6)];
  let n = 0;
  for (const [zone, b] of walls) {
    // D1: a sea line is started from the water, at its buoy; the rest from the ground below
    if (b.dws) { await clear(); g.goto(zone); g.flushExtras(true); step(2); g.dws.startSwim(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z), 'exit'); sec(1.5); warp(); } else await toWall(zone, b);
    rec = true; label = zone + '/' + b.id; sec(0.3);
    if (b.dws) g.dws.climbFrom(b.id); else g.modes.enterClimb(b.id); if (!untilPhase('climb')) { T.notes.push(label + ' did not start: ' + C.phase); rec = false; continue; }
    sec(0.8);
    const kind = n++ % 3, N = C.holds.length;
    const res = await D.run(b.id, { stop: kind === 0 ? undefined : Math.min(N - 1, kind === 1 ? 6 : 4) });
    if (kind !== 0 && C.phase === 'climb') {
      const other = C.hands.L.hold && C.hands.R.hold && C.hands.L.hold.y > C.hands.R.hold.y ? 'R' : 'L', to = C.hands[other === 'L' ? 'R' : 'L'].hold;
      if (to && kind === 1) { const sl = to.slots.length > 1 ? 1 - C.hands[other === 'L' ? 'R' : 'L'].slot : 0; await D.dragTo(other, () => { const v = C.holdScreen(to.i, sl); return [v.x, v.y]; }, 0, { mouse: false, pxPerFrame: 14, settle: 8 }); sec(1); }
      else if (to) { await D.dragTo(other, innerWidth * (other === 'L' ? 0.1 : 0.9), innerHeight * 0.45, { mouse: false, pxPerFrame: 14, settle: 8, feel: false }); sec(1); }
      if (C.phase === 'climb') { key('Escape'); sec(0.2); }
    }
    down(); rec = false;
    T.notes.push(`${label} kind ${kind}: moves ${res.moves}${res.done ? ' sent' : ''}${res.fail ? ' ' + res.fail : ''} -> ${C.phase}`);
  }
}

if (part === 'travel') {
  // look at a line and back
  const woods = () => g.zones.get('woods').walls;
  g.goto('woods'); g.flushExtras(true); step(30);
  for (const b of woods().slice(0, 5)) { await toWall('woods', b); rec = true; label = 'inspect ' + b.id; sec(0.3); g.inspect.enter(b.id); sec(1.6); g.inspect.exit(); sec(1.6); rec = false; }
  // the kayak: board and get out, at Basecamp's pier and at Azure
  for (const [zone, x, z, yaw] of [['camp', 61.5, 235, Math.PI / 2], ['camp', 61.5, 235, -Math.PI / 2], ['azure', 247.5, 147, 0], ['camp', 61.5, 235, 0]]) {
    await stand(zone, x, z, yaw); rec = true; label = 'kayak ' + zone; sec(0.3);
    if (!g.dws.paddle.board()) { T.notes.push('no kayak at ' + zone + ' ' + x + ',' + z); rec = false; continue; }
    sec(1.5); stick(g.cam.st.yaw, 0.4); sec(0.5); free(); sec(1);
    for (let i = 0; i < hz * 4 && !g.dws.paddle.land(); i++) step(1);
    sec(1.6); rec = false;
  }
  // the rappel down the Azure cliff
  await clear(); g.goto('crags'); step(30);
  { const [px, pz] = g.azWall.rim; await stand('crags', px - 0.5, pz, Math.PI / 2); rec = true; label = 'rappel azure'; sec(0.3);
    let done = false; const gv = document.getElementById('gatefade'); gv.style.opacity = '1';   // as the rope link does it (islandMain.js gates): onto the rope under the full veil
    g.rappel.start({ wall: g.azWall, top: g.azWall.topY, bottom: g.azWall.ledgeY + 0.95, onEnd: () => { done = true; } });
    sec(0.1); gv.style.opacity = '0'; sec(2.4); g.rappel.held.fast = true; for (let i = 0; i < hz * 90 && !done; i++) step(1); g.rappel.held.fast = false; sec(2); rec = false; T.notes.push('rappel done ' + done); }
  // belay Nok on three lines of the Crags
  g.goto('crags'); g.flushExtras(true); step(30);
  for (const b of g.routeSet.faces.flatMap(f => f.routes).slice(0, 3)) {
    await toWall('crags', b); rec = true; label = 'belay ' + b.id; sec(0.3);
    if (!g.belay.start(b.id)) { T.notes.push('no belay on ' + b.id); rec = false; continue; }
    sec(4); g.belay.stop(); down(); sec(1.5); rec = false;
  }
  // a place to see
  await g.loadHike?.();
  for (const id of (g.hike?.poi?.list ?? []).slice(0, 5).map(p => p.id)) {
    const p = g.hike.poi.list.find(q => q.id === id), at = p.at ?? [p.x, p.z]; await stand(p.zone ?? 'camp', at[0], at[1], 0); rec = true; label = 'look ' + id; sec(0.3);
    if (!g.hike.poi.look(id)) T.notes.push('no look ' + id);
    for (let i = 0; i < hz * 12 && g.hike.poi.S.look; i++) step(1);
    sec(1.5); rec = false;
  }
  // photo mode and back
  await g.loadPhoto?.();
  for (const [x, z] of [[-10, 172], [-4, 160], [2, 180]]) {
    await stand('camp', x, z, 1); rec = true; label = 'photo'; sec(0.3); await g.openPhoto(); sec(0.5); g.photo.set?.('pro'); g.photo.setMode?.('pro'); g.input.orbit.dx = 120; sec(0.6); g.photo.close(); sec(1.6); rec = false;
  }
  // the Monolith: join, lead pitch 1, bring Nok up, one rappel back down
  await clear(); g.goto('wallbase'); await g.loadPitch(); sec(2);
  { const d = g.pitch.debug; d.groupBase(); const r = d.routes[0]; g.teleport(r.marker.x, r.marker.z + 1.2, Math.PI); g.cam.st.yaw = Math.PI; sec(1); warp(); rec = true; label = 'monolith join';
    d.join(); untilPhase('climb'); sec(1); label = 'monolith pitch 1';
    const M = C.leadMode, clipNow = () => { const q = C.lead?.can; if (!q || C.phase !== 'climb') return; M.startClip(); for (let f = 0; f < 120 && C.lead?.clip; f++) step(1); step(20); };
    const res = await D.run(r.id, { preset: 'practised', before: () => clipNow(), atTop: () => { step(20); clipNow(); } });
    for (let f = 0; f < hz * 20 && d.st.mode === 'arrive'; f++) step(1); sec(1.5); T.notes.push('pitch 1 moves ' + res.moves + ' st ' + d.st.mode);
    if (d.st.mode === 'ledge') { label = 'monolith bring'; d.bring(); sec(3); const take = document.getElementById('takeinpeb'); take?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); for (let f = 0; f < hz * 300 && d.st.mode === 'bring'; f++) step(1); take?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); sec(1.5); }
    if (d.st.mode === 'ready') { label = 'monolith rappel'; const s = d.stance(1); g.teleport(s.x, s.z, 0); sec(0.5); warp(); d.down(); sec(3); g.rappel.held.fast = true; for (let f = 0; f < hz * 200 && d.st.mode === 'down'; f++) step(1); g.rappel.held.fast = false; sec(2); }
    T.notes.push('monolith ends ' + d.st.mode + ' / ' + g.modes.mode); rec = false; }
}

if (part === 'walk') {
  // the trails of the island on foot (the camera's own avoidance of trunks and cliffs happens on the way), then past 30 trunks close by
  const trail = id => (window.__f4.trails.find(t => t.id === id)?.points ?? []), rev = a => [...a].reverse();
  const way = [...rev(trail('coast-camp')), ...trail('coast-camp'), ...trail('camp-woods'), ...trail('woods-wallbase'), ...rev(trail('woods-wallbase')), ...trail('woods-crags')];
  await stand('camp', way[0][0], way[0][1], 0); rec = true; label = 'trail';
  let stuck = 0, at = [g.state.x, g.state.z], skipped = 0;
  for (let i = 0, w = 1; i < hz * 300 && w < way.length; i++) {
    const [tx, tz] = way[w], dx = tx - g.state.x, dz = tz - g.state.z;
    if (Math.hypot(dx, dz) < 1.5) { w++; continue; }
    stick(Math.atan2(dx, dz)); label = 'trail wp ' + w; step(1);
    if (i % (hz * 2) === 0) { if (Math.hypot(g.state.x - at[0], g.state.z - at[1]) < 0.6) stuck++; else stuck = 0; at = [g.state.x, g.state.z]; if (stuck >= 2) { g.teleport(tx, tz, g.state.yaw); warp(); w++; skipped++; stuck = 0; } }
  }
  T.notes.push('waypoints skipped ' + skipped + ' of ' + way.length); free(); rec = false;
  let k = 0;
  for (const zone of ['woods', 'camp', 'crags']) {
    g.goto(zone); step(10); const c0 = [g.state.x, g.state.z];
    const trunks = g.colliders.filter(c => c.r > 0.12 && c.r < 0.6 && Math.hypot(c.x - c0[0], c.z - c0[1]) < 30).slice(0, 10);
    for (const c of trunks) {
      const H = (k++ % 8) * Math.PI / 4, fx = Math.sin(H), fz = Math.cos(H), off = c.r + 0.55;
      await stand(zone, c.x - fx * 6 + fz * off, c.z - fz * 6 - fx * off, H, 1); rec = true; label = 'past trunk ' + c.x.toFixed(1) + ',' + c.z.toFixed(1) + ' ' + zone;
      for (let i = 0; i < hz * 3; i++) { stick(H); step(1); }
      free(); sec(1); rec = false;
    }
  }
}

if (part === 'dt') {
  // the same things by the clock at 30, 60 and 144 Hz: where everything ends up
  const at = () => ({ hero: g.hero.pose.hips.toArray().map(r3), cam: g.camera.position.toArray().map(r3), L: g.climb.hands.L.pos.toArray().map(r3), R: g.climb.hands.R.pos.toArray().map(r3) });
  const res = {};
  await clear(); g.goto('camp'); sec(2);
  { const H = g.state.yaw; for (let i = 0; i < hz * 2; i++) { stick(H); step(1); } res.walkOn = at(); for (let i = 0; i < hz * 1.5; i++) { stick(H + 1.4); step(1); } free(); sec(2); res.walk = at(); }
  g.goto('woods'); g.flushExtras(true); sec(1);
  const b = g.zones.get('woods').walls.find(q => q.id === 'easy');
  await toWall('woods', b); g.modes.enterClimb('easy'); sec(0.5); res.walkUp = at(); sec(3); res.stance = at();
  const move = async (k, i, name) => {
    const p = g.worldToScreen(C.grab.point('hand', k), g.camera), o = { mouse: false, btn: k === 'L' ? 0 : 2 }, sx = p.x, sy = p.y, q = C.holdScreen(i, 0), tx = q.x, ty = q.y, id = 300 + i;
    D.send('pointerdown', id, sx, sy, o);
    const n = Math.round(0.6 * hz); for (let f = 1; f <= n; f++) { D.send('pointermove', id, sx + (tx - sx) * f / n, sy + (ty - sy) * f / n, o); step(1); if (f === Math.round(n / 2)) res[name + 'Half'] = at(); }
    sec(0.9); res[name + 'Held'] = at(); D.send('pointerup', id, tx, ty, o); sec(0.05); res[name + 'Snap'] = at(); sec(2); res[name] = at();
  };
  await move('L', 2, 'moveL'); await move('R', 3, 'moveR');
  key('Escape'); sec(0.5); res.drop = at(); down(); sec(2); res.after = at();
  return res;
}
return out();
