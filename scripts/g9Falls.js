// G9 fall table (browser, ?debug): await import('/scripts/climbDriver.js'); await import('/scripts/g9Falls.js');
// await __g9.all(5) -> {rows, by, T}. Each fall: climb to a stop, then both hands off, or a pumped-out pop (one hand off, pump at 100); hips at rest vs the pad rectangles (wall.pads or wall.pad).
(() => {
  const G = () => window.__game, step = n => G().step(n, 1 / 60);
  const pads = w => w.pads || [w.pad];
  // distance of (x,z) outside the nearest pad rectangle (0 or negative = on a pad, negative = margin inside)
  function off(w, x, z) {
    let best = 9;
    for (const p of pads(w)) { const dx = x - p.x, dz = z - p.z, lu = dx * w.right.x + dz * w.right.z, lf = dx * w.front.x + dz * w.front.z, ou = Math.abs(lu) - p.hw, of = Math.abs(lf) - p.hd; const d = ou > 0 || of > 0 ? Math.hypot(Math.max(ou, 0), Math.max(of, 0)) : Math.max(ou, of); best = Math.min(best, d); }
    return best;
  }
  async function one(id, stop, mode) {
    const g = G(), C = g.climb, r = await window.__climbDriver.run(id, { stop, preset: 'average' });
    const w = C.walls[id]; if (C.phase !== 'climb' || r.fail) { const ph = C.phase; if (C.phase === 'climb') { C.S.phase = 'exit'; C.S.t = 1; } step(300); return { id, stop, mode, err: r.fail || 'phase ' + ph, off: 9, on: false, h0: 0 }; }
    const hip = C.pose.hips, h0 = hip.y - w.floor(hip.x, hip.z);
    if (mode === 'pump') { C.hands.L.state = 'dangle'; C.hands.L.hold = null; C.S.pump = 100; } else for (const k of ['L', 'R']) { C.hands[k].state = 'dangle'; C.hands[k].hold = null; }
    let last = null, f = 0, minAbove = 9, fin = true;
    for (; f < 900 && g.modes.mode !== 'walk'; f++) { step(1); if (C.phase === 'fall' || C.phase === 'fallend') { const h = C.pose.hips; fin &&= Number.isFinite(h.x + h.y + h.z); last = [h.x, h.z]; for (const k of ['hips', 'head', 'lFoot', 'rFoot', 'chest']) { const p = C.pose[k]; minAbove = Math.min(minAbove, p.y - w.floor(p.x, p.z)); } } }
    step(20);
    const d = last ? off(w, last[0], last[1]) : 9;
    return { id, stop, mode, h0: +h0.toFixed(2), off: +d.toFixed(2), on: d <= 0, minAbove: +minAbove.toFixed(3), sec: +(f / 60).toFixed(2), fin };
  }
  async function sweep(ids, n = 5) {
    const out = [];
    for (const id of ids) {
      const N = G().climb.walls[id].holds.length, stops = [];
      for (let k = 0; k < n; k++) { const s = Math.min(N - 1, Math.round(3 + (N - 4) * k / (n - 1))); if (!stops.includes(s)) stops.push(s); }
      for (const s of stops) for (const m of ['hands', 'pump']) out.push(await one(id, s, m));
    }
    return out;
  }
  const sum = rows => { const by = {}; for (const r of rows) { const b = by[r.id] ||= { falls: 0, on: 0, worstOff: 0, hi: 0, hiOn: 0, bad: [] }; b.falls++; if (r.on) b.on++; else b.bad.push([r.stop, r.mode, r.off, r.h0]); b.worstOff = Math.max(b.worstOff, r.off); if (r.h0 > 1.5) { b.hi++; if (r.on) b.hiOn++; } }
    const T = { falls: 0, on: 0, hi: 0, hiOn: 0 }; for (const b of Object.values(by)) { b.pct = +(100 * b.on / b.falls).toFixed(0); T.falls += b.falls; T.on += b.on; T.hi += b.hi; T.hiOn += b.hiOn; } return { by, T: { ...T, pct: +(100 * T.on / T.falls).toFixed(1) } }; };
  async function all(n = 5) {
    const g = G(), rows = []; g.goTo('hub'); step(5); rows.push(...await sweep(['easy', 'mid', 'hard'], n));
    for (const s of ['garden', 'shell', 'drip']) { g.goTo(s); step(10); rows.push(...await sweep(g.active.map(b => b.id), n)); }
    g.goTo('hub'); step(5); return { rows, ...sum(rows) };
  }
  window.__g9 = { one, sweep, all, sum, off };
})();
