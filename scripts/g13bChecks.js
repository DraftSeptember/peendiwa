// G13b checks (browser, ?debug; loaded after climbDriver, climbChecks, g13Checks). await __g13b.counts() | .ease() | .tick() | .feel() | .topo() | .still() | .tris()
(() => {
  const G = () => window.__game, C = () => G().climb, step = n => G().step(n, 1 / 60), r3 = v => +v.toFixed(3), q = () => window.__g13;
  const leave = () => { if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); } };
  const enter = id => window.__climbChecks.enter(id);
  const m = id => q().data().mastery?.[id] || {};
  const pop = (k, cause) => { const h = C().hands[k]; if (cause === 'crimp') { C().S.pump = 100; } else C().S.pump = 100; step(1); return C().last.pop; };
  // learning counts of one scripted attempt each: plain grip +1; popped off +2; popped twice still +2; Drop while holding +2; start holds
  async function counts() {
    const out = {};
    q().fresh(); await enter('easy'); await window.__climbDriver.run('easy', { preset: 'average', stop: 6 });
    const held = () => ['L', 'R'].map(k => C().hands[k].hold?.i);
    out.beforePop = { counts: { ...m('easy') }, hands: held() };
    const h = C().hands.L.hold.i; const p1 = pop('L'); const i = p1.i; out.afterPop = { popped: i, cause: p1.cause, count: m('easy')[i] };
    C().S.pump = 10; q().put('L', i); step(5); const p2 = pop(p1.k); C().S.pump = 10; out.secondPop = { popped: p2.i, count: m('easy')[p2.i] };
    q().put('L', i); step(5); const on = held(); document.getElementById('climbback').click(); step(2); out.drop = { phase: C().phase, held: on, counts: { ...m('easy') } };
    out.max = Math.max(...Object.values(m('easy')));
    step(400); leave();
    // second attempt adds at most 2 more
    await enter('easy'); const c0 = { ...m('easy') }; await window.__climbDriver.run('easy', { preset: 'average', stop: 6 }); const p3 = pop('L'); out.attempt2 = { popped: p3.i, before: c0[p3.i], after: m('easy')[p3.i], others: Object.fromEntries(Object.entries(m('easy')).map(([k, v]) => [k, v - (c0[k] || 0)])) }; leave();
    // Drop in the air on holds not yet popped: +1 more each (the fall bonus)
    q().fresh(); await enter('easy'); await window.__climbDriver.run('easy', { preset: 'average', stop: 6 }); const on2 = held().filter(x => x !== undefined), before = { ...m('easy') }; document.getElementById('climbback').click(); step(60); out.dropOnly = { held: on2, before: on2.map(x => before[x]), after: on2.map(x => m('easy')[x]), phase: C().phase }; step(400); leave();
    // sloper slip and crimp timer count the same way (open() is the one path); a clean attempt gives +1 each
    q().fresh(); await enter('easy'); await window.__climbDriver.run('easy', { preset: 'average' }); step(30); G().journal.hideSent(); out.clean = { pops: C().last.complete.pops, values: [...new Set(Object.values(m('easy')))] }; leave();
    return out;
  }
  // saved tiers change -> the wall keeps its old look through approach + blend, then eases over revealT once the climb begins
  async function ease() {
    const out = [];
    for (const [from, to] of [[0, 1], [1, 3], [0, 3]]) {
      q().fresh(); q().dial('mid', from); const w = C().walls.mid; w.learn(true); q().dial('mid', to); const h = w.holds[4], start = h.rv; leave(); G().journal.hideSent();
      const g = G(), b = g.boulders.find(x => x.id === 'mid'); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(30); const walk = h.rv; g.modes.enterClimb('mid'); let n = 0; while (C().phase !== 'climb' && n++ < 300) step(1); const atClimb = h.rv;
      const geo = w.holdMesh.geometry.attributes.rv; let f = 0, mid = null; while (h.rv !== h.rvTo && f < 200) { step(1); f++; if (f === 36) mid = r3(h.rv); }
      out.push({ counts: from + ' -> ' + to, walk: [start, walk], atClimbStart: atClimb, at0_6s: mid, end: h.rv, seconds: r3(f / 60), attr: r3(geo.array[h.vr[0]]), allSame: w.holds.every(x => x.rv === h.rv) }); leave();
    }
    return out;
  }
  async function tick() {
    q().fresh(); q().dial('easy', 1); C().walls.easy.learn(true); const w = q().openLook('easy'), g = G(), hd = w.holds[3], p = () => g.worldToScreen(w.gripPos(hd, 0, new g.THREE.Vector3()), g.camera);
    const out = { before: hd.rv }; g.inspect.tap(p().x, p().y); out.mark = JSON.stringify(g.inspect.S.marks); let f = 0; while (hd.rv !== 1 && f < 200) { step(1); f++; } Object.assign(out, { ticked: hd.rv, seconds: r3(f / 60), others: [...new Set(w.holds.filter(x => x !== hd).map(x => x.rv))], attr: w.holdMesh.geometry.attributes.rv.array[hd.vr[0]] });
    g.inspect.exit(); step(5); await enter('easy'); out.tierInClimb = C().tiers[3]; out.lookInClimb = hd.rv; leave(); q().openLook('easy'); g.inspect.tap(p().x, p().y); step(90); out.wiped = hd.rv; g.inspect.exit(); step(5); return out;
  }
  // the feel's vibrate pattern and rub per type: climb routes with the driver, catch every feel
  async function feel() {
    const out = {}, calls = []; navigator.vibrate = ms => (calls.push(ms), true); Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: true }, configurable: true });
    const g = G(), orig = g.step; let seen = null;
    const grab = () => { const f = C().last.feel; if (f && f !== seen) { seen = f; if (!out[f.type]) { const c = [...calls].reverse().find(x => Array.isArray(x)); out[f.type] = { hold: f.i, vibrate: c, rubType: g.audioInfo().rubType, rub: g.audioInfo().rubKind, after: r3(f.after) }; } } };
    g.step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { orig(1, dt); grab(); } };
    for (const place of ['hub', 'garden', 'shell', 'drip']) { if (Object.keys(out).length === 6) break; if (g.place.id !== place) { g.goTo(place); g.step(30); } for (const b of [...g.active]) { if (Object.keys(out).length === 6) break; q().fresh(); leave(); g.journal.hideSent(); await enter(b.id); await window.__climbDriver.run(b.id, { preset: 'average' }); leave(); g.step(300); g.journal.hideSent(); } }
    g.step = orig; return out;
  }
  // topo glyphs by tier on the hub page: hold i gets i % 3 -> 0, 1, 3 attempts
  function topo(lang = 'en') {
    q().fresh({ lang }); const s = q().data(); s.mastery = { easy: Object.fromEntries(C().walls.easy.holds.map(h => [h.i, [0, 1, 3][h.i % 3]])) }; localStorage.setItem('peendiwa.v1', JSON.stringify(s));
    const g = G(); g.journal.show(); document.querySelector('[data-k="p-hub"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const gl = [...document.querySelectorAll('.jt .gl')]; return { n: gl.length, t0: gl.filter(e => e.matches('.t0')).length, t1: gl.filter(e => e.matches('.t1')).map(e => e.getAttribute('opacity')), t2: gl.filter(e => e.matches('.t2')).map(e => e.getAttribute('opacity')) };
  }
  // reduced motion (walls built while the query matches): the new look is a step
  async function still() {
    const real = window.matchMedia; window.matchMedia = s => (s.includes('reduced-motion') ? { matches: true, addEventListener() {} } : real.call(window, s));
    const g = G(); q().fresh(); g.goTo('garden'); step(30); window.matchMedia = real; const b = g.active[0], id = b.id, w = C().walls[id], before = w.holds[3].rv; q().dial(id, 3); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(30); g.modes.enterClimb(id); const out = { id, before, atClimbStart: w.holds[3].rv, easing: w.holds.some(h => h.ease) }; leave(); return out;
  }
  // holds mesh size per hub face and sector face (the morph adds attributes only)
  function tris() { return Object.values(C().walls).map(w => [w.id, w.holds.length, w.holdMesh.geometry.index.count / 3]); }
  window.__g13b = { counts, ease, tick, feel, topo, still, tris };
})();
