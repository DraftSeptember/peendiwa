// F3 page side (scripts/f3Checks.mjs puts this in the page): set a stance up, read the hands and feet, find screen points, look at the pixels of a screenshot.
// Everything is read through window.__game; the pointer itself is the real mouse, sent by the .mjs through DevTools.
(() => {
  const G = () => window.__game, C = () => G().climb, step = (n = 1) => G().step(n, 1 / 60), SIDES = ['L', 'R'], r3 = x => +(+x).toFixed(3);
  const V = () => new (G().THREE.Vector3)(), JK = { L: 'r', R: 'l' };
  const scr = v => { const p = G().worldToScreen(v, G().camera); return [p.x, p.y]; };
  const onCanvas = (x, y) => document.elementFromPoint(x, y)?.id === 'c';
  // freeze: the game's own frames are skipped, only step() moves time (window.__frozen is read by the rAF wrapper the .mjs installs before the page loads)
  const freeze = v => { window.__frozen = v; };
  const frames = (n = 2) => new Promise(res => { const f = k => (k ? requestAnimationFrame(() => f(k - 1)) : res()); f(n); });
  async function climb(zone, id) {
    freeze(true); const c = C(); (await import('/src/ui/panels.js')).panels.claim('f3');   // no card left open over the rock (a topped climb shows one)
    if (c.phase !== 'idle') { c.S.phase = 'exit'; c.S.t = 0; step(40); }
    if (G().dws.on) G().dws.st.mode = 'none';   // an earlier case fell into the sea: the swim would keep posing the body while the next climb runs (no player can start a climb from the water)
    G().goto(zone); step(2);
    const w = c.walls[id];
    if (w?.b.dws) {   // D1: a deep water solo line is started from the water, at its buoy (climb/dws.js climbFrom), as scripts/climbDriver.js does
      const d = w.b; G().dws.startSwim(d.marker.x, d.marker.z, Math.atan2(-d.front.x, -d.front.z), 'exit'); step(30); G().dws.climbFrom(id);
    } else {
      const d = G().active.find(q => q.id === id); if (!d) return false;
      G().teleport(d.marker.x, d.marker.z, Math.atan2(-d.front.x, -d.front.z)); step(30); G().modes.enterClimb(id);
    }
    for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1);
    step(60); return C().phase === 'climb';
  }
  function grip(k, i, slot = 0) {
    const c = C(), h = c.hands[k], hold = c.holds[i];
    h.state = 'grip'; h.hold = hold; h.slot = slot; c.S.wall.gripPos(hold, slot, h.grip); h.pos.copy(h.grip); h.aim.copy(h.grip); h.lastHold = i; h.src = null; h.cand = null; h.slideT = 0; h.chalking = -1; h.crimpT = h.slipT = h.dangT = 0;
  }
  // both hands on holds i and j (the one further left takes L); the body settles under them. true = both still hold on
  function stance(i, j, pump = 10) {
    const c = C(), S = c.S, a = c.holds[i], b = c.holds[j]; if (!a || !b || c.phase !== 'climb') return false;
    const [l, r] = a.u <= b.u ? [a, b] : [b, a];
    grip('L', l.i, 0); grip('R', r.i, i === j && r.slots.length > 1 ? 1 : 0); S.pump = pump; S.core = c.coreMax;
    for (const k of SIDES) { const F = c.feet[k]; F.state = 'auto'; F.src = null; F.tech = null; }
    S.shift.u = S.shift.y = 0; S.lean.u = S.lean.y = 0; S.fu = (l.u + r.u) / 2; S.fy = (l.y + r.y) / 2 - 0.7; S.cut = false;
    for (let n = 0; n < 45; n++) { S.pump = pump; step(2); }
    return c.phase === 'climb' && SIDES.every(k => c.hands[k].state === 'grip');
  }
  const hand = k => scr(C().pose[JK[k] + 'Hand']), foot = k => scr(C().grab.point('foot', k)), hips = () => scr(C().grab.point('hips', 'H'));
  const state = () => {
    const c = C();
    return { phase: c.phase, offT: r3(c.S.offT), shift: [r3(c.S.shift.u), r3(c.S.shift.y)], grab: c.S.last.grab ? { kind: c.S.last.grab.kind, k: c.S.last.grab.k } : null,
      hands: Object.fromEntries(SIDES.map(k => { const h = c.hands[k]; return [k, { state: h.state, hold: h.hold?.i ?? null, slot: h.slot, src: h.src, cand: h.cand?.hold.i ?? null, felt: h.felt, aim: scr(h.aim), world: h.pos.toArray().map(r3) }]; })),
      feet: Object.fromEntries(SIDES.map(k => { const F = c.feet[k]; return [k, { state: F.state, src: F.src, at: scr(F.pos), world: F.pos.toArray().map(r3) }]; })) };
  };
  // a point near hand k (up to `reach` px off) whose nearest free limb is that hand, clear of the HUD
  function nearHand(k, n = 0) {
    const [x, y] = hand(k), ring = [[0, 0], [9, 6], [-8, 10], [12, -9], [-14, -4], [3, 18], [-3, -17], [20, 4], [-20, 6], [5, 28], [-28, -2], [2, -30]];
    for (let t = 0; t < ring.length; t++) { const [dx, dy] = ring[(t + n) % ring.length], p = [x + dx, y + dy], q = C().grab.limbAt(p[0], p[1], true); if (q && q.kind === 'hand' && q.k === k && onCanvas(...p)) return p; }
    return null;
  }
  // start holds (i, j) and two other holds (ti, tj) that one screen move d reaches from both, within the reach of the still shoulders: the two-buttons-at-once case
  function parallel() {
    const c = C(), H = c.holds, out = [], n = Math.min(H.length, 24), tmp = V();
    for (let i = 0; i < n; i++) for (let j = i + 1; j < Math.min(n, i + 4); j++) {
      if (!stance(i, j)) continue;
      const at = Object.fromEntries(SIDES.map(k => [k, scr(c.hands[k].grip)])), has = Object.fromEntries(SIDES.map(k => [k, c.hands[k].hold.i]));
      const cands = k => H.slice(0, n + 4).filter(h => h.i !== has.L && h.i !== has.R && h.type !== 'sloper' && c.S.wall.gripPos(h, 0, tmp).distanceTo(c.shoulder(k)) <= c.reach - 0.05)
        .map(h => { const p = scr(c.S.wall.gripPos(h, 0, tmp)); return { i: h.i, d: [p[0] - at[k][0], p[1] - at[k][1]] }; }).filter(q => Math.hypot(...q.d) > 30);
      const R = cands('R');
      for (const a of cands('L')) for (const b of R) { const miss = Math.hypot(a.d[0] - b.d[0], a.d[1] - b.d[1]); if (a.i !== b.i && miss < 16) out.push({ i, j, from: has, to: { L: a.i, R: b.i }, d: [(a.d[0] + b.d[0]) / 2, (a.d[1] + b.d[1]) / 2], miss: r3(miss) }); }
      if (out.length >= 8) break;
    }
    return out.sort((a, b) => a.miss - b.miss);
  }
  // does the drawn body hide hand k from the camera? five rays (centre and round it) against the character's own meshes
  function hidden(k) {
    const T = G().THREE, cam = G().camera, mesh = G().rig.mesh, rc = new T.Raycaster(), eye = V(), right = V(), up = V(), p = V(), d = V(), at = C().pose[JK[k] + 'Hand'];
    eye.setFromMatrixPosition(cam.matrixWorld); right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1); let n = 0;
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      p.copy(at).addScaledVector(right, a * 0.035).addScaledVector(up, b * 0.035); d.subVectors(p, eye); const len = d.length(); rc.set(eye, d.normalize()); rc.near = 0.1; rc.far = len - 0.07;
      mesh.boundingSphere = null; for (const q of mesh.children) q.boundingSphere = null;   // instances move every frame
      if (rc.intersectObject(mesh, true).length) n++;
    }
    return n >= 3;
  }
  // round each held hand's ring on the screenshot, against one taken with the rings hidden (both PNG as base64): of 48 points, the share where the ring shows (the hand's colour
  // on the line, and the pixel there or on its ink edge is not what was there without it: the shirt is teal too)
  async function pixels(png) {
    const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), cv = new OffscreenCanvas(bmp.width, bmp.height), g = cv.getContext('2d'); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, bmp.width, bmp.height).data;
    return (x, y) => { const i = (Math.round(y) * bmp.width + Math.round(x)) * 4; return [d[i], d[i + 1], d[i + 2]]; };
  }
  async function look(png, png0, rings) {
    const on = await pixels(png), off = await pixels(png0), { C: CFG } = await import('/src/config.js'), rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    const col = { L: rgb(CFG.pal.teal), R: rgb(CFG.pal.terracotta) }, far = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]), is = (x, y, c) => far(on(x, y), c) < 75, drawn = (x, y) => far(on(x, y), off(x, y)) > 25;
    const out = {};
    for (const k of SIDES) {
      const o = rings[k]; if (!o || o.state !== 'held') continue;
      let ring = 0; for (let a = 0; a < 48; a++) { const c = Math.cos(a / 24 * Math.PI), s = Math.sin(a / 24 * Math.PI), at = r => [o.x + r * c, o.y + r * s]; if (is(...at(o.r), col[k]) && (drawn(...at(o.r)) || drawn(...at(o.r + 2.5)) || drawn(...at(o.r - 2.5)))) ring++; }
      out[k] = { ring: r3(ring / 48), tag: is(o.tag[0], o.tag[1] - 8, col[k]) && drawn(o.tag[0], o.tag[1] - 11) };
    }
    return out;
  }
  window.__f3 = { climb, grip, stance, hand, foot, hips, state, nearHand, parallel, hidden, look, freeze, frames, onCanvas, scr, step };
})();
