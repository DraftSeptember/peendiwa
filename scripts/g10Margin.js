// G10 item 4 measurement (browser, ?debug): during a whole driver climb, the smallest distance (px) from the climber (joints padded 0.09-0.3 m: hat, sleeves, hands, shoes, trousers) and every hold within reach to the four screen edges.
// Also counts rope samples with its top above the head joint (ropeAboveHead), rope rect over a hold in reach (ropeOverlap), and upward jumps > 40 px between samples (ropeJumpUp).
// await import('/scripts/climbDriver.js'); await import('/scripts/g7Overlap.js'); await import('/scripts/g10Margin.js'); await __g10.run('mid')  -> {minAll, minClimber, minHold, ...}
(() => {
  const G = () => window.__game, C = () => G().climb, V = () => new (G().THREE.Vector3)();
  const J = { head: 0.19, lSh: 0.15, rSh: 0.15, lHand: 0.09, rHand: 0.09, lFoot: 0.14, rFoot: 0.14, hips: 0.3 };   // joint -> padding in metres (hat brim, sleeves, hand, shoe, trousers)
  function climberBox() {
    const g = G(), p = C().pose, v = V(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const j of Object.keys(J)) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      v.copy(p[j]).addScaledVector(C().S.wall.right, dx * J[j]); v.y += dy * J[j];
      const s = g.worldToScreen(v, g.camera); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
    }
    return [x0, y0, x1, y1];
  }
  const marg = r => Math.min(r[0], r[1], innerWidth - r[2], innerHeight - r[3]);
  async function run(id, opts = {}) {
    const g = G(), D = window.__climbDriver, c = C();
    if (c.phase !== 'idle') { c.S.phase = 'exit'; c.S.t = 1; g.step(30); }
    const sec = /^(easy|mid|hard)$/.test(id) ? 'hub' : id.split('-')[0];
    if (g.place.id !== sec) { g.goTo(sec); g.step(60); await new Promise(r => setTimeout(r, 400)); }
    const res = { id, size: [innerWidth, innerHeight], samples: 0, minClimber: 1e9, minHold: 1e9, worstFrame: null, ropeShown: 0, ropeAboveHead: 0, ropeOverlap: 0, ropeJumpUp: 0 }, orig = g.step; let n = 0;
    g.step = (k = 1, dt = 1 / 60) => { for (let i = 0; i < k; i++) { orig(1, dt); if (++n % 3 === 0 && c.phase === 'climb' && c.camSwung !== false) {
      const cb = marg(climberBox()); let hm = 1e9; for (const h of __g7.holdRects()) hm = Math.min(hm, marg(h.r));
      res.samples++; const rr = __g7.el('rope'); if (rr) { res.ropeShown++; const hs = g.worldToScreen(c.pose.head, g.camera); if (rr[1] < hs.y) res.ropeAboveHead++; for (const h of __g7.holdRects()) if (Math.min(rr[2], h.r[2]) > Math.max(rr[0], h.r[0]) && Math.min(rr[3], h.r[3]) > Math.max(rr[1], h.r[1])) { res.ropeOverlap++; res.firstOv ??= { rope: rr.map(Math.round), hold: h.r.map(Math.round), type: h.type, i: h.i, head: Math.round(hs.y), frame: n }; break; } if (res.lastRopeY !== undefined && rr[1] < res.lastRopeY - 40) res.ropeJumpUp++; res.lastRopeY = rr[1]; } if (cb < res.minClimber) res.minClimber = cb; if (hm < res.minHold) { res.minHold = hm; res.worstFrame = n; }
    } } };
    let r = {}; try { r = await D.run(id, { preset: opts.preset || 'average', stop: opts.stop }); } catch (e) { g.step = orig; throw e; } g.step = orig;
    res.minClimber = Math.round(res.minClimber); res.minHold = Math.round(res.minHold); res.minAll = Math.min(res.minClimber, res.minHold); res.done = r.done; res.moves = r.moves;
    return res;
  }
  window.__g10 = { run };
})();
