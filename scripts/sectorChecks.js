// G6b checks (browser, dev server with ?debug): await import('/scripts/sectorChecks.js'), then __g6b.tour('garden'), .roundTrips(10), .budget(), .climbAll().
// Movement is on foot (held W key + camera yaw, __game.step frames); renders are forced so renderer.info.memory counts uploads.
(() => {
  const G = () => window.__game, step = (n = 1) => G().step(n, 1 / 60);
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const shot = () => { const g = G(); g.renderer.info.reset(); g.renderer.render(g.scene, g.camera); return [g.renderer.info.render.calls, g.renderer.info.render.triangles + 2]; };
  function sweep(n = 8) { const g = G(); let calls = 0, tris = 0; const y0 = g.cam.st.yaw; for (let i = 0; i < n; i++) { g.cam.st.yaw = i / n * Math.PI * 2; step(20); const [c, t] = shot(); calls = Math.max(calls, c); tris = Math.max(tris, t); } g.cam.st.yaw = y0; step(2); return { calls, tris }; }
  const mem = () => ({ ...G().renderer.info.memory });
  // walk a polyline; stops early when a gate takes over. returns true when the end (or a gate) was reached
  function walk(pts) {
    const g = G(); key('keydown', 'KeyW');
    try {
      for (let i = 0; i < pts.length; i++) {
        const [x, z] = pts[i]; let best = 1e9, stuck = 0;
        for (;;) {
          if (g.trip.phase !== 'idle') return true;
          const dx = x - g.state.x, dz = z - g.state.z, d = Math.hypot(dx, dz); if (d < (i === pts.length - 1 ? 0.35 : 0.7)) break;
          if (d < best - 0.05) { best = d; stuck = 0; } else if (++stuck > 150) return false;
          g.cam.st.yaw = Math.atan2(dx, dz); g.input.lastOrbitT = 1e9; step(1);
        }
      }
      return true;
    } finally { key('keyup', 'KeyW'); }
  }
  function settle() { for (let i = 0; i < 300 && G().trip.phase !== 'idle'; i++) step(1); step(20); return G().place.id; }
  const hubGate = id => G().hubGates().find(g => g.to === id);
  function enter(id) { // from the hub camp, along the dirt trail
    if (G().place.id !== 'hub') throw new Error('not in hub');
    const g = hubGate(id), ok = walk([...g.path, [g.pos[0], g.pos[1]]]); return { ok, at: settle() };
  }
  function leave() { // from anywhere on the sector gate trail back through the gate
    const L = G().place.sector.layout, g = L.gate; const ok = walk([g.spawn, g.pos]); return { ok, at: settle() };
  }
  function backToCamp() { const from = G().hubGates().find(g => Math.hypot(g.spawn[0] - G().state.x, g.spawn[1] - G().state.z) < 1.5); if (!from) return false; const ok = walk([...from.path.slice(1).reverse(), [2.2, 3.6] /* beside the fire, the camp point itself is the fire ring */].filter(p => Math.hypot(p[0] - from.pos[0], p[1] - from.pos[1]) > 3)); settle(); return ok && G().place.id === 'hub'; }
  function route(L, node) { // polyline from the gate (node 0) to a node along the trail tree
    const parent = new Map(L.edges.map(e => [e.to, e])); let pts = []; for (let n = node; n !== 0;) { const e = parent.get(n); pts = e.pts.concat(pts); n = e.from; } return pts.filter(p => Math.hypot(p[0] - L.gate.pos[0], p[1] - L.gate.pos[1]) > 3); // never back through the gate ring
  }
  function tour(id) {
    const e = enter(id); if (!e.ok || e.at !== id) return { fail: 'enter', e };
    const g = G(), L = g.place.sector.layout, out = { arrival: [+g.state.x.toFixed(2), +g.state.z.toFixed(2), +g.state.yaw.toFixed(2)], markers: [] };
    L.boulders.forEach((b, i) => {
      const r = route(L, i + 1), ok = walk(r); step(5); out.markers.push([b.id, ok, g.nearMarker(), +Math.hypot(g.state.x - g.active[i].marker.x, g.state.z - g.active[i].marker.z).toFixed(2)]);
      const back = walk([...r].reverse().slice(0, -1).concat([L.gate.spawn])); out.markers[i].push(back, g.place.id);
    });
    out.sweep = sweep(); out.leave = leave(); out.arrivedHub = [+g.state.x.toFixed(2), +g.state.z.toFixed(2)]; out.matching = Math.hypot(g.state.x - hubGate(id).spawn[0], g.state.z - hubGate(id).spawn[1]) < 1.5; out.camp = backToCamp(); return out;
  }
  function roundTrips(n = 10) {
    const g = G(), ids = ['garden', 'shell', 'drip'], rows = [];
    for (let i = 0; i < n; i++) {
      const id = ids[i % 3], e = enter(id); if (e.at !== id) return { fail: 'enter ' + id, rows };
      sweep(); const inside = mem(), l = leave(); if (l.at !== 'hub') return { fail: 'leave ' + id, rows };
      sweep(); const hub = mem(), camp = backToCamp(); rows.push({ trip: i + 1, id, inside: [inside.geometries, inside.textures], hub: [hub.geometries, hub.textures], camp, programs: g.renderer.info.programs.length, dom: document.querySelectorAll('#ui *').length, colliders: g.colliders.length });
    }
    return rows;
  }
  function budget(n = 16) {
    const g = G(), out = {};
    for (const id of ['garden', 'shell', 'drip']) {
      g.goTo(id); step(5); const L = g.place.sector.layout, spots = [['gate', ...L.gate.spawn], ['centre', 0, 0], ['north', 0, -12], ...g.active.map(b => [b.id, b.marker.x, b.marker.z])];
      let calls = 0, tris = 0, at = ['', ''];
      for (const [l, x, z] of spots) { g.teleport(x, z, 0); const s = sweep(n); if (s.calls > calls) { calls = s.calls; at[0] = l; } if (s.tris > tris) { tris = s.tris; at[1] = l; } }
      out[id] = { calls, tris, worstAt: at, buildMs: g.buildMs[id] };
    }
    g.goTo('hub'); step(5); return out;
  }
  async function climbAll(opts = { preset: 'average' }) {
    if (!window.__climbDriver) await import('/scripts/climbDriver.js');
    const g = G(), out = [];
    for (const id of ['garden', 'shell', 'drip']) {
      g.goTo(id); step(10);
      for (const b of [...g.active]) {
        const orig = g.step; let n = 0, calls = 0, tris = 0;
        g.step = (k = 1, dt = 1 / 60) => { for (let i = 0; i < k; i++) { orig(1, dt); if (++n % 40 === 0 && g.climb.phase === 'climb') { const [c, t] = shot(); calls = Math.max(calls, c); tris = Math.max(tris, t); } } };
        const r = await window.__climbDriver.run(b.id, opts); g.step = orig; step(5);
        const s = JSON.parse(localStorage.getItem('peendiwa.v1'));
        out.push({ id: b.id, grade: b.grade, holds: r.N, done: r.done, moves: r.moves, retries: r.retries, end: Math.round(r.pump), peak: r.peak, pops: r.pops, fail: r.fail, tick: s.ticks?.[b.id], tries: s.attempts?.[b.id], calls, tris, sentCard: g.journal.sent });
        g.journal.hideSent(); step(2);
      }
    }
    g.goTo('hub'); step(5); return out;
  }
  // start a problem, make n moves, then let both hands go (or pump the last hand out) and watch the ragdoll
  async function fallOn(id, mode = 'hands', moves = 4) {
    if (!window.__climbDriver) await import('/scripts/climbDriver.js');
    const g = G(), C = g.climb; await window.__climbDriver.run(id, { stop: 2 + moves });
    const wall = C.walls[id], s0 = C.pump; if (mode === 'pump') { C.hands.L.state = 'dangle'; C.hands.L.hold = null; C.S.pump = 100; } else for (const k of ['L', 'R']) { C.hands[k].state = 'dangle'; C.hands[k].hold = null; }
    let rest = null, landed = null, frames = 0, onPad = false, minAbove = 9, finite = true;
    for (; frames < 600 && g.modes.mode !== 'walk'; frames++) {
      step(1);
      if (C.phase === 'fall') { const h = C.pose.hips; finite &&= Number.isFinite(h.x + h.y + h.z); onPad = wall.onPad(h.x, h.z); const dx = h.x - wall.pad.x, dz = h.z - wall.pad.z; rest = [+(dx * wall.right.x + dz * wall.right.z).toFixed(2), +(dx * wall.front.x + dz * wall.front.z).toFixed(2), +(h.y - wall.floor(h.x, h.z)).toFixed(2)]; landed ??= wall.floor(h.x, h.z) && h.y - wall.floor(h.x, h.z) < 0.25 ? [...rest, onPad] : null; for (const k of ['hips', 'head', 'lFoot', 'rFoot']) { const p = C.pose[k]; minAbove = Math.min(minAbove, p.y - wall.floor(p.x, p.z)); } }
    }
    return { id, mode, pumpBefore: Math.round(s0), finite, hipsRestOnPad: onPad, rest /* [along face, out from pad centre, height above floor] */, landed, minAbove: +minAbove.toFixed(2), seconds: +(frames / 60).toFixed(2), mode_after: g.modes.mode };
  }
  window.__g6b = { walk, enter, leave, tour, roundTrips, budget, climbAll, fallOn, sweep, shot, mem, settle, route, backToCamp };
})();
