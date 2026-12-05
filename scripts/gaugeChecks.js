// L4 follow-up: the stamina gauges never lie over the climber (browser, ?debug; after climbDriver, g7Overlap, l1Checks, l1bChecks, l4Checks).
// await __gauge.all()  -> per climb: holds in reach under the gauges, jumps, samples with the gauges shown / hidden, samples where their rect holds a projected foot, hand, hip or rock point below the feet (or the L4 shelf while standing)
(() => {
  const G = () => window.__game, C = () => G().climb, V = () => new (G().THREE.Vector3)(), R = 8;   // px round each point
  function points() {
    const c = C(), pz = c.pose, w = c.S.wall, out = [];
    for (const n of ['lFoot', 'rFoot', 'hips', 'lHand', 'rHand']) out.push([n, pz[n]]);
    for (const n of ['lFoot', 'rFoot']) for (const dy of [0.15, 0.3]) { const p = V().copy(pz[n]); p.y -= dy; out.push(['under ' + n, p]); }
    if (c.leadMode.L?.stand) { const g = w.b.ledge, A = { p: V(), n: V(), t: V() }; for (const u of [-1.1, -0.55, 0, 0.55, 1.1]) { w.surf(g.u + u, g.y, A); out.push(['ledge ' + u, V().copy(A.p).addScaledVector(w.front, 0.3)]); } }
    return out;
  }
  const rect = () => window.__g7.el('rope');
  async function watch(label, go) {
    const g = G(), orig = g.step, res = { label, size: [innerWidth, innerHeight], samples: 0, shown: 0, hidden: 0, over: 0, stand: 0, hang: 0, view: 0, viewShown: 0, small: 0, hits: {}, holdOver: 0, jumps: 0 }; let n = 0, last = null;
    g.step = (m = 1, dt = 1 / 60) => { for (let i = 0; i < m; i++) { orig(1, dt); if (++n % 3 || !['climb', 'dyno'].includes(C().phase)) continue; const L = C().leadMode.L, r = rect();
      if (L?.view) { res.view++; if (r) res.viewShown++; continue; }
      res.samples++; if (L?.stand) res.stand++; else if (L?.hang) res.hang++; if (!r) { res.hidden++; continue; } res.shown++; if (r[2] - r[0] < 150) res.small++;
      const mid = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; if (last && Math.hypot(mid[0] - last[0], mid[1] - last[1]) > 80) res.jumps++; last = mid;   // moved more than 80 px within 3 frames
      if (window.__g7.holdRects().some(h => Math.min(r[2], h.r[2]) - Math.max(r[0], h.r[0]) > 0.7 && Math.min(r[3], h.r[3]) - Math.max(r[1], h.r[1]) > 0.7)) res.holdOver++;
      g.camera.updateMatrixWorld(); const bad = points().filter(([, p]) => { const s = g.worldToScreen(p, g.camera); return s.x > r[0] - R && s.x < r[2] + R && s.y > r[1] - R && s.y < r[3] + R; });
      if (bad.length) { res.over++; for (const [k] of bad) res.hits[k] = (res.hits[k] || 0) + 1; }
    } };
    try { const x = await go(); res.done = x?.done; res.fail = x?.fail; } catch (e) { res.err = e.message; } g.step = orig;
    if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; g.step(30, 1 / 60); } g.journal.hideSent(); g.journal.hide();
    return res;
  }
  const clean = () => { window.__l1.leave(); localStorage.removeItem('peendiwa.v1'); G().climb.refresh(); };
  const climbs = {
    back1: () => window.__l4.drive('average', false, ['back1']).then(r => r.rows[0]),
    back2: () => window.__l4.drive('average', false, ['back2']).then(r => r.rows[0]),
    back2fall: () => window.__l4.fall('back2', -8),
    k50a: () => { clean(); return window.__l1b.climbOnce('k50a', 'practised', {}); },
    lead1: () => { clean(); return window.__l1.climbOnce('practised'); },
    easy: () => { clean(); return window.__climbDriver.run('easy', { preset: 'average' }); },
    mid: () => { clean(); return window.__climbDriver.run('mid', { preset: 'average' }); },
  };
  async function all(list = Object.keys(climbs)) { const out = []; for (const k of list) out.push(await watch(k, climbs[k])); return { over: out.reduce((a, r) => a + r.over, 0), holdOver: out.reduce((a, r) => a + r.holdOver, 0), viewShown: out.reduce((a, r) => a + r.viewShown, 0), rows: out }; }
  window.__gauge = { all, watch, points };
})();
