// F4 page side, frame times (scripts/f4Checks.mjs runs it on the built game, the game's own loop running): window.__f4 = { scene }.
// Six scenes: walk (round the island on foot), boulder, lead (a Crags line), mono (pitch 1 and a rappel), boat (kayak and rowboat), book (journal and map).
// Each scene is played once first (warm-up: shaders, lazy chunks, textures) and then measured. Returns { warm: stats, p50, p99, max, over33, over50, n }.
const scene = window.__f4.scene, V = g.THREE.Vector3, C = g.climb;
const raf = () => new Promise(r => requestAnimationFrame(r)), frames = async n => { for (let i = 0; i < n; i++) await raf(); };
const sec = async s => { const t = performance.now(); while (performance.now() - t < s * 1000) await raf(); };
const stats = ms => { const a = [...ms].sort((x, y) => x - y), q = p => +(a[Math.min(a.length - 1, Math.floor(p * a.length))] ?? 0).toFixed(1); return { n: a.length, p50: q(0.5), p99: q(0.99), max: q(1), over33: a.filter(x => x > 33.4).length, over50: a.filter(x => x > 50).length }; };
let spikes = [], at = '';
function meter() {
  const ms = []; let last = null, on = true;
  const f = t => { if (!on) return; if (last !== null) { ms.push(t - last); if (t - last > 33.4) spikes.push({ at, ms: +(t - last).toFixed(1), frame: ms.length, t: +performance.now().toFixed(1) }); } last = t; requestAnimationFrame(f); };
  requestAnimationFrame(f); return () => { on = false; return stats(ms); };
}
const key = code => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); };
const stick = (H, mag = 1) => { const d = H - g.cam.st.yaw; Object.assign(g.input.stick, { active: true, id: -7, x: -Math.sin(d) * mag, y: Math.cos(d) * mag, mag }); };
const free = () => Object.assign(g.input.stick, { active: false, id: -1, x: 0, y: 0, mag: 0 });
const cv = () => document.getElementById('c');
const send = (type, id, x, y) => cv().dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1 }));
let pid = 500;
async function drag(k, i) {
  if (C.phase !== 'climb' || !C.holds[i]) return;
  const p = g.worldToScreen(C.grab.point('hand', k), g.camera), id = pid++; let x = p.x, y = p.y; send('pointerdown', id, x, y); await raf();
  for (let f = 0; f < 120; f++) { const a = g.worldToScreen(C.hands[k].aim, g.camera), t = C.holdScreen(i, C.holds[i].slots.length > 1 && k === 'R' ? 1 : 0), dx = t.x - a.x, dy = t.y - a.y, d = Math.hypot(dx, dy); if (d < 3) break; const m = Math.min(d, 8); x += dx / d * m; y += dy / d * m; send('pointermove', id, x, y); await raf(); }
  for (let f = 0; f < 50; f++) { const h = C.hands[k]; if (f > 6 && (!h.cand || h.felt === h.cand.hold.i)) break; await raf(); }
  send('pointerup', id, x, y); await frames(20);
}
async function climbSome(moves) {
  for (let i = 2; i < 2 + moves && C.phase === 'climb'; i++) {
    const l = C.hands.L.hold?.y ?? -1, r = C.hands.R.hold?.y ?? -1; at = 'move ' + i; await drag(l < r ? 'L' : 'R', Math.min(i, C.holds.length - 1));
    const q = C.lead?.can; if (q && C.phase === 'climb') { C.leadMode.startClip(); await sec(1); }
  }
}
async function getDown() {
  at = 'down';
  for (let i = 0; i < 1200 && C.phase !== 'idle'; i++) { if (C.phase === 'climb' && C.lead && i % 90 === 45) key('KeyX'); if (C.phase === 'climb' && !C.lead && i % 120 === 60) key('Escape'); if (g.dws.on) break; await raf(); }
  await sec(1.5);
}
async function stand(zone, b) {
  if (g.dws.on) { g.dws.paddle.reset(); g.dws.st.mode = 'none'; }
  g.goto(zone); g.flushExtras(true); await frames(10); const yaw = Math.atan2(-b.front.x, -b.front.z); g.teleport(b.marker.x, b.marker.z, yaw); g.cam.st.yaw = yaw; await sec(1);
}
const trail = id => (window.__f4.trails.find(t => t.id === id)?.points ?? []);
const play = {
  async walk(long) {
    const way = [...trail('camp-woods'), ...trail('woods-crags')];
    g.goto('camp'); await frames(5); g.teleport(way[0][0], way[0][1], 0); await sec(0.5);
    const t0 = performance.now(); let w = 1, chk = performance.now(), from = [g.state.x, g.state.z];
    while (w < way.length && performance.now() - t0 < (long ? 40000 : 15000)) {
      const [tx, tz] = way[w], dx = tx - g.state.x, dz = tz - g.state.z; if (Math.hypot(dx, dz) < 1.5) { w++; continue; }
      at = 'walk wp ' + w + ' ' + g.here; stick(Math.atan2(dx, dz)); g.input.orbit.dx = Math.sin(performance.now() / 900) * 3; await raf();
      if (performance.now() - chk > 2500) { if (Math.hypot(g.state.x - from[0], g.state.z - from[1]) < 0.6) { g.teleport(tx, tz, 0); w++; } chk = performance.now(); from = [g.state.x, g.state.z]; }
    }
    free(); g.input.orbit.dx = 0;
  },
  async boulder() {
    g.goto('woods'); const b = g.zones.get('woods').walls.find(q => q.id === 'easy'); await stand('woods', b);
    at = 'enter'; g.modes.enterClimb(b.id); await sec(2.5); await climbSome(C.holds.length - 2); await sec(0.5); if (C.phase === 'climb') { key('Escape'); await sec(0.5); } await getDown();
  },
  async lead() {
    g.goto('crags'); g.flushExtras(true); const b = g.routeSet.faces[0].routes[0]; await stand('crags', b);
    at = 'enter'; g.modes.enterClimb(b.id); await sec(2.5); await climbSome(10); if (C.phase === 'climb') { at = 'drop'; key('Escape'); await sec(3); } await getDown();
  },
  async mono() {
    g.goto('wallbase'); await g.loadPitch(); await sec(1.5);
    const d = g.pitch.debug; d.unjoin(); d.groupBase(); const r = d.routes[0]; g.teleport(r.marker.x, r.marker.z + 1.2, Math.PI); g.cam.st.yaw = Math.PI; await sec(1);
    at = 'join'; d.join(); for (let i = 0; i < 600 && C.phase !== 'climb'; i++) await raf(); await sec(1); await climbSome(8);
    at = 'rappel'; C.S.phase = 'exit'; C.S.t = 0; await sec(1.5);
    g.rappel.start({ wall: d.rapWall(1), top: d.byId[d.routes[0].id].top ?? d.stance(1).y, bottom: g.hero.s.y + 0.95, onEnd: () => {} });
    g.rappel.held.fast = true; for (let i = 0; i < 900 && g.rappel.active; i++) await raf(); g.rappel.held.fast = false; await sec(1); d.unjoin();
  },
  async boat(long) {
    g.dws.paddle.reset(); g.goto('camp'); await frames(5); g.teleport(61.5, 235, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; await sec(0.5);
    at = 'board'; g.dws.paddle.board(); await sec(1);
    at = 'paddle'; const t0 = performance.now(); while (performance.now() - t0 < (long ? 14000 : 6000)) { const P = g.dws.paddle, b = P.boat; if (!b) break; stick(Math.atan2(70 - b.x + Math.sin(performance.now() / 3000) * 40, 262 - b.z)); await raf(); }
    free(); at = 'land'; g.dws.paddle.reset(); await sec(0.5);
    at = 'azure'; g.goto('azure'); await sec(2); g.dws.board(); await sec(long ? 10 : 5); at = 'row back'; g.dws.rowBack?.(); await sec(long ? 8 : 4); g.dws.st.mode = 'none'; g.goto('camp'); await sec(0.5);
  },
  async book() {
    g.goto('camp'); await sec(0.5);
    for (let i = 0; i < 3; i++) {
      at = 'journal open'; key('KeyJ'); await sec(1.2);
      for (const t of [...g.journal.el?.querySelectorAll('[role=tab], .tab, button[data-page]') ?? []].slice(0, 5)) { at = 'journal tab ' + t.textContent.trim(); t.click(); await sec(0.7); }
      at = 'journal close'; g.journal.hide(); await sec(0.6);
      at = 'map open'; g.journal.show(); await sec(0.3); g.journal.hide(); g.journal.toggle(null); await sec(1.2); g.journal.hide(); await sec(0.6);
    }
  },
};
await play[scene](false); await sec(1);
const warm = spikes; spikes = [];
let stop = meter(); await play[scene](true); const res = stop();
return { ...res, calls: g.stats.calls, tris: g.stats.tris, spikes: spikes.sort((a, b) => b.ms - a.ms).slice(0, 12), warmSpikes: warm.sort((a, b) => b.ms - a.ms).slice(0, 8) };
