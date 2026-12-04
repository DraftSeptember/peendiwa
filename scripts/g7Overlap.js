// G7 item 6 measurement (browser, ?debug): do the climb hint card / stamina rope / name chip cover any hold within reach?
// await import('/scripts/climbDriver.js'); await import('/scripts/g7Overlap.js'); await __g7.run('mid')  -> {samples, overlaps, worst, ...}
// Reach = grip point within the reach (0.78 m) of either shoulder (the same test the game uses for a grab). Hold rect = projected bounding box of the drawn hold (half sizes below, metres).
// Element rects come from getBoundingClientRect of #climbhint, #rope, #climbchip while they are displayed and not fully transparent. Samples every 3 frames through a whole driver climb.
(() => {
  const G = () => window.__game, C = () => G().climb;
  const EXT = { jug: [0.17, 0.13], tufa: [0.085, 0.3], pocket: [0.165, 0.15], pinch: [0.075, 0.22], sloper: [0.26, 0.2], crimp: [0.21, 0.07] };
  const V = () => new (G().THREE.Vector3)();
  function holdRects() {
    const g = G(), c = C(), w = c.S.wall, out = [], gp = V(), c4 = V(), sh = ['L', 'R'].map(k => c.shoulder(k)), R = c.reach;
    for (const h of w.holds) {
      w.gripPos(h, 0, gp); if (!sh.some(s => s.distanceTo(gp) <= R)) continue;
      const k = h.rest ? 1.75 : 1, [ex, ey] = EXT[h.type]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c4.copy(h.pos).addScaledVector(h.side, a * ex * (h.type === 'jug' ? k : 1)).addScaledVector(h.t, b * ey); const v = g.worldToScreen(c4, g.camera); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      out.push({ i: h.i, type: h.type, r: [x0, y0, x1, y1] });
    }
    return out;
  }
  const el = id => { const e = document.getElementById(id); if (!e || e.style.display === 'none') return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom] : null; };
  const ov = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  async function run(id, opts = {}) {
    const g = G(), D = window.__climbDriver, c = C();
    if (c.phase !== 'idle') { c.S.phase = 'exit'; c.S.t = 1; g.step(30); }
    const sec = /^(easy|mid|hard)$/.test(id) ? 'hub' : id.split('-')[0];
    if (g.place.id !== sec) { g.goTo(sec); g.step(60); await new Promise(r => setTimeout(r, 400)); }
    const b = g.active.find(q => q.id === id); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); g.step(30); g.modes.enterClimb(id); for (let i = 0; i < 240 && c.phase !== 'climb'; i++) g.step(1);
    const res = { id, size: [innerWidth, innerHeight], samples: 0, hintShown: 0, overlaps: { hint: 0, rope: 0, chip: 0, feet: 0 }, worst: { hint: 0, rope: 0, chip: 0, feet: 0 }, wordShown: 0, first: {}, hintPos: new Set(), hintHidden: 0, ropeShown: 0 };
    const orig = g.step; let n = 0;
    g.step = (k = 1, dt = 1 / 60) => { for (let i = 0; i < k; i++) { orig(1, dt); if (++n % 3 === 0 && c.phase === 'climb') {
      const hr = holdRects(), E = { hint: el('climbhint'), rope: el('rope'), chip: el('climbchip'), feet: el('climbfeet') }; if (document.querySelector('#rope .tw')?.textContent) res.wordShown++; res.samples++;
      if (E.hint) { res.hintShown++; res.hintPos.add(Math.round(E.hint[0] / 40) + ',' + Math.round(E.hint[1] / 40)); } else if (document.getElementById('climbhint')?.style.display !== 'none') res.hintHidden++;
      if (E.rope) res.ropeShown++;
      for (const k2 of Object.keys(E)) { if (!E[k2]) continue; let a = 0; for (const h of hr) a = Math.max(a, ov(E[k2], h.r)); if (a > 0) { res.overlaps[k2]++; res.worst[k2] = Math.max(res.worst[k2], Math.round(a)); res.first[k2] ??= { sample: res.samples, frame: n, rect: E[k2].map(Math.round), hold: hr.find(h => ov(E[k2], h.r) > 0).type }; } }
      if (opts.stopOnHit && Object.values(res.overlaps).some(x => x)) throw new Error('G7STOP'); if (opts.stopAt && n >= opts.stopAt) throw new Error('G7STOP');
    } } };
    let r = {}; try { r = await D.run(id, { preset: opts.preset || 'average', before: opts.before }); } catch (e) { if (e.message !== 'G7STOP') { g.step = orig; throw e; } res.stopped = n; } g.step = orig; res.hintPos = res.hintPos.size; res.done = r.done; res.moves = r.moves; res.stamina = +(r.stamina ?? 0).toFixed(1);
    return res;
  }
  window.__g7 = { run, holdRects, el };
})();
