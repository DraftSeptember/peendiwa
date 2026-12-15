// Reusable completion driver for G2 (browser, dev server with ?debug). Uses ONLY dispatched PointerEvents on the canvas + __game.step frames.
// Load:  await import('/scripts/climbDriver.js')   then   await __climbDriver.run('easy')   ->  {done, moves, pump, peak, pops, core, ...}
// Options: { mouse: false, pxPerFrame: 14, settle: 8, restPump: 15, log: false, verbose }
(() => {
  const cv = () => document.getElementById('c'), G = () => window.__game, step = (n = 1) => G().step(n, 1 / 60);
  let nextId = 100;
  const send = (type, id, x, y, o) => cv().dispatchEvent(new PointerEvent(type, {
    pointerId: o.mouse ? 1 : id, pointerType: o.mouse ? 'mouse' : 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true,
    button: type === 'pointermove' ? -1 : (o.mouse ? o.btn : 0), buttons: type === 'pointerup' ? 0 : (o.mouse ? (o.btn === 2 ? 2 : 1) : 1),
  }));
  const aimScreen = k => { const g = G(), v = g.worldToScreen(g.climb.hands[k].aim, g.camera); return [v.x, v.y]; };

  // G14c: where to put a finger. grabPt = on the limb itself ('hand' | 'foot', 'L' | 'R'; 'hips', 'H'); clearPt = on side k with no limb in pick range (the old half-screen hand rule)
  const grabPt = (kind, k) => { const g = G(), v = g.worldToScreen(g.climb.grab.point(kind, k), g.camera); return [v.x, v.y]; };
  const clearPt = (k, mouse) => { const x = innerWidth * (k === 'L' ? 0.06 : 0.94); for (const f of [0.5, 0.25, 0.75, 0.12, 0.9, 0.04, 0.97]) if (!G().climb.grab.limbAt(x, innerHeight * f, mouse)) return [x, innerHeight * f]; throw new Error('no clear spot on side ' + k); };
  const handPt = (k, mouse) => { const p = grabPt('hand', k), q = G().climb.grab.limbAt(p[0], p[1], mouse); return q && q.kind === 'hand' && q.k === k ? p : clearPt(k, mouse); };
  // drag hand k so that its aim reaches screen point (tx,ty); release. returns true if gripped afterwards
  async function dragTo(k, tx, ty, o) {
    const id = nextId++, tgt = typeof tx === "function" ? tx : () => [tx, ty], [sx, sy] = handPt(k, o.mouse); let px = sx, py = sy;
    o.btn = k === 'L' ? 0 : 2;
    send('pointerdown', id, px, py, o); step(1);
    for (let i = 0; i < 160; i++) {
      const [ax, ay] = aimScreen(k), [tx_, ty_] = tgt(), ex = tx_ - ax, ey = ty_ - ay, d = Math.hypot(ex, ey);
      if (d < 2) break;
      const m = Math.min(d, o.pxPerFrame), dx = ex / d * m, dy = ey / d * m; px += dx; py += dy; send('pointermove', id, px, py, o); step(1);
    }
    step(o.settle);   // let the hand catch the aim
    if (o.feel !== false) for (let i = 0; i < 40; i++) { const h = G().climb.hands[k]; if (!h.cand || h.felt === h.cand.hold.i) break; step(1); }   // G13: a player waits for the feel (buzz + rub) before letting go
    send('pointerup', id, px, py, o); step(o.settle);
    const h = G().climb.hands[k]; return h.state === 'grip' || h.state === 'snap';
  }
  // pace presets: wait = frames with both hands on before each move, pxPerFrame = drag speed, settle = frames before release / after it
  const PRESETS = { default: { wait: 0, pxPerFrame: 14, settle: 8 }, fast: { wait: 24, pxPerFrame: 14, settle: 4 }, practised: { wait: 36, pxPerFrame: 8, settle: 8 }, average: { wait: 60, pxPerFrame: 5, settle: 12 }, new: { wait: 90, pxPerFrame: 3, settle: 18 } };
  async function run(id, opts = {}) {
    const o = { mouse: false, pxPerFrame: 14, settle: 8, restPump: 15, wait: 0, log: false, ...PRESETS[opts.preset], ...opts }, g = G(), C = g.climb;
    if (C.phase !== 'idle' && C.phase !== 'climb') throw new Error('climb phase ' + C.phase);
    if (C.phase === 'idle') {
      const w = g.climb.walls[id];
      if (w?.b.dws) {   // D1: a deep water solo line is started from the water, at its buoy (climb/dws.js climbFrom)
        const b = w.b, yaw = Math.atan2(-b.front.x, -b.front.z); g.dws.startSwim(b.marker.x, b.marker.z, yaw, 'exit'); g.step(30, 1 / 60); g.dws.climbFrom(id);
      } else {
        const b = (g.active ?? g.boulders).find(q => q.id === id) /* the location you stand in */; g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); g.step(30, 1 / 60);
        g.modes.enterClimb(id);
      }
      for (let i = 0; i < 240 && C.phase !== 'climb'; i++) step(1);
    }
    const t0 = performance.now(), holds = C.holds, N = holds.length, res = { id, N, moves: 0, retries: 0, log: [] }; let frames = 0;
    const hy = k => C.hands[k].hold ? C.hands[k].hold.y : -1, slotOf = (i, k) => { const sl = holds[i].slots; if (sl.length < 2) return 0; if (sl[0][0] !== sl[1][0]) return k === 'L' ? 0 : 1; const o = C.hands[k === 'L' ? 'R' : 'L']; return o.hold && o.hold.i === i && o.slot === 0 ? 1 : 0; };
    const go = async (k, i) => {
      if (o.wait) step(o.wait);
      for (let tr = 0; tr < 4; tr++) {
        if (C.phase !== 'climb') return false;
        const sl = slotOf(i, k), ok = await dragTo(k, () => { const v = C.holdScreen(i, sl); return [v.x, v.y]; }, 0, o);   // target re-read every step: the camera may still be easing
        if (ok && C.hands[k].hold.i === i) { res.moves++; if (o.log) res.log.push([k, i, +C.pump.toFixed(1), +C.core.toFixed(1)]); return true; }
        res.retries++; { const h = C.hands[k], gp = new (G().THREE.Vector3)(); (res.retryLog ||= []).push([k, i, h.state, h.hold?.i, +h.pos.distanceTo(h.grip.lengthSq() ? C.walls[id].gripPos(holds[i], slotOf(i, k), gp) : gp).toFixed(2), +C.pump.toFixed(0)]); }
      }
      return false;
    };
    for (let i = 2; i < N && C.phase === 'climb'; i++) {
      if (o.stop === i) { res.stopped = i; return res; }
      o.before?.(i);   // G14: a check may work the feet before the next hand move
      // lower hand moves (tie: hand on the side the next hold is on)
      let k = hy('L') < hy('R') - 0.01 ? 'L' : hy('R') < hy('L') - 0.01 ? 'R' : (holds[i].u < ((C.hands.L.hold ? holds[C.hands.L.hold.i].u : holds[i].u) + (C.hands.R.hold ? holds[C.hands.R.hold.i].u : holds[i].u)) / 2 ? 'L' : 'R');
      if (!await go(k, i)) { res.fail = 'move ' + i; break; }
      if (holds[i].rest) {   // rest: second hand joins, wait for the pump to drain
        const k2 = k === 'L' ? 'R' : 'L'; if (!await go(k2, i)) { res.fail = 'rest ' + i; break; }
        for (let f = 0; f < 600 && C.pump > o.restPump && C.phase === 'climb'; f++) step(2);
      }
      if (i === N - 1 && C.phase === 'climb') { const k2 = k === 'L' ? 'R' : 'L'; await go(k2, i); }
    }
    if (!res.fail && C.phase === 'climb') o.atTop?.();   // L1: a lead route ends at its anchor
    for (let f = 0; f < 200 && C.phase === 'climb'; f++) step(2);   // top hold: second hand / 1 s hold
    for (let f = 0; f < 120 && C.phase !== 'idle'; f++) step(2);
    res.done = (C.last.complete?.id === id); const e = res.done ? C.last.complete : C; res.pump = e.pump; res.peak = +e.peak.toFixed(1); res.pops = e.pops; res.core = +e.core.toFixed(1); res.slides = C.slides; res.feels = C.feels; res.coreMin = +e.coreMin.toFixed(1); res.phase = C.phase; res.ms = Math.round(performance.now() - t0);
    return res;
  }
  window.__climbDriver = { run, PRESETS, dragTo, send, step, aimScreen, grabPt, clearPt };
})();
