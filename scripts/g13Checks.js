// G13 checks (browser, dev server with ?debug). await import('/scripts/climbDriver.js'); await import('/scripts/climbChecks.js'); await import('/scripts/g13Checks.js');
// await __g13.fresh() | .radius() | .tiers() | .pumpMul() | .feel() | .unfelt() | .ticks() | .corrupt() | .routes() | .ring() | .wheel() | .look() | .grips()
(() => {
  const G = () => window.__game, C = () => G().climb, step = n => G().step(n, 1 / 60), r2 = v => +v.toFixed(3), KEY = 'peendiwa.v1';
  const data = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const fresh = (keep = {}) => localStorage.setItem(KEY, JSON.stringify({ hintsOver: true, music: false, ...keep }));
  const dial = (id, n) => { const s = data(), w = C().walls[id]; (s.mastery ||= {})[id] = Object.fromEntries(w.holds.map(h => [h.i, n])); localStorage.setItem(KEY, JSON.stringify(s)); };
  const enter = id => window.__climbChecks.enter(id);
  const leave = () => { if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); } };
  const V = () => new (G().THREE.Vector3)();
  const off = k => { const h = C().hands[k]; h.state = 'dangle'; h.hold = null; h.src = null; };
  const put = (k, i, slot = 0) => { const c = C(), h = c.hands[k], w = c.walls[c.id]; h.state = 'grip'; h.hold = w.holds[i]; h.slot = slot; w.gripPos(w.holds[i], slot, h.grip); h.pos.copy(h.grip); h.crimpT = h.slipT = 0; };
  // drag hand k, then pin its aim `d` metres from the grip point of hold i, sideways in the hold's depth plane (the game's own metric), away from every other hold
  let pid = 900;
  const send = (type, id, x, y) => document.getElementById('c').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
  function aimAt(k, i, d, frames = 30) {
    const c = C(), w = c.walls[c.id], h = c.hands[k], hold = w.holds[i], gp = w.gripPos(hold, 0, V()), id = ++pid;
    send('pointerdown', id, innerWidth * (k === 'L' ? 0.25 : 0.75), 400);
    const sh = c.shoulder(k); let P = null, best = -1;
    for (let a = 0; a < 16; a++) { const q = gp.clone().addScaledVector(hold.side, Math.cos(a / 8 * Math.PI) * d).addScaledVector(hold.t, Math.sin(a / 8 * Math.PI) * d); if (q.distanceTo(sh) > c.reach) continue; const clear = Math.min(...w.holds.filter(o => o !== hold).map(o => w.gripPos(o, 0, V()).distanceTo(q))); if (clear > best) { best = clear; P = q; } }
    if (!P) throw new Error('no point at ' + d + ' of hold ' + i);
    const hover = n => { for (let f = 0; f < n; f++) { h.aim.copy(P); step(1); h.aim.copy(P); } };
    return { h, hover, up: () => { h.aim.copy(P); send('pointerup', id, innerWidth * 0.25, 400); return h.state === 'snap' || h.state === 'grip' ? h.hold.i : -1; } , clear: best };
  }
  async function radius() {
    const out = [];
    for (const [n, name] of [[0, 'never found'], [1, 'found'], [2, 'Familiar'], [3, 'Dialed-in']]) {
      fresh(); await enter('easy'); leave(); dial('easy', n);
      const R = [0.18, 0.22, 0.28, 0.34][n], row = { tier: name };
      for (const [lab, d] of [['inside', R - 0.01], ['outside', R + 0.01]]) { fresh(); await enter('easy'); leave(); dial('easy', n); await enter('easy'); off('L'); const a = aimAt('L', 2, d); a.hover(40); const got = a.up(); row[lab] = { d: r2(d), got, tier: C().tierOf(2) }; }
      row.ok = row.inside.got === 2 && row.outside.got !== 2; out.push(row);
    }
    return out;
  }
  // one real climb with the driver, then read the tiers of the next attempt; and after 3 attempts
  async function tiers(id = 'easy') {
    fresh(); const out = [];
    for (let n = 1; n <= 3; n++) { await enter(id); const before = [...new Set(C().tiers)]; await window.__climbDriver.run(id, { preset: 'average' }); step(30); G().journal.hideSent?.(); const m = data().mastery[id]; await enter(id); out.push({ attempt: n, tiersDuring: before, countsAfter: [...new Set(Object.values(m))], holdsCounted: Object.keys(m).length, tiersNext: [...new Set(C().tiers)] }); leave(); }
    return out;
  }
  function measure(sec = 1) { const c = C(); c.S.pump = 20; const p = c.pump; step(60 * sec); return (c.pump - p) / sec; }
  async function pumpMul() {
    const r = {};
    for (const [n, name] of [[0, 'Unknown'], [2, 'Familiar'], [3, 'Dialed-in']]) { fresh(); await enter('mid'); leave(); dial('mid', n); await enter('mid'); step(60); r[name] = measure(2); }
    return { ratePerSec: Object.fromEntries(Object.entries(r).map(([k, v]) => [k, r2(v)])), xUnknown: r2(r.Unknown / r['Dialed-in']), xFamiliar: r2(r.Familiar / r['Dialed-in']) };
  }
  async function feel() {
    fresh(); await enter('easy'); off('L'); const calls = []; const had = navigator.vibrate; navigator.vibrate = ms => (calls.push(ms), true); Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: true }, configurable: true });
    const rubs = G().audioInfo().rubs; const a = aimAt('L', 2, 0.05); let f = 0, at = null, fingers = 0, n0 = G().rig.mesh.count;
    for (; f < 40 && at === null; f++) { a.hover(1); if (a.h.felt === 2) at = (f + 1) / 60; }
    a.hover(3); fingers = G().rig.mesh.count - n0; const hover = r2(C().last.feel.after), p = C().pump, got = a.up();
    navigator.vibrate = had;
    return { feltAtSec: at && r2(at), hoverTimerAtFeel: hover, vibrate: calls, rubs: G().audioInfo().rubs - rubs, rubKind: G().audioInfo().rubKind, fingerInstances: fingers, gripped: got, pumpAdd: r2(C().pump - p), unfelt: C().unfelt };
  }
  async function unfelt() {
    const out = {};
    for (const [lab, n, hold] of [['unknownBlind', 0, 6], ['unknownFelt', 0, 30], ['familiarBlind', 1, 6]]) {
      fresh(); await enter('easy'); leave(); dial('easy', n); await enter('easy'); off('L'); const a = aimAt('L', 2, 0.05); a.hover(hold); C().S.pump = 20; const got = a.up(); const p = C().pump; out[lab] = { hoverFrames: hold, penalised: C().unfelt > 0, gripped: got, pumpAdd: r2(p - 20) };
    }
    return out;
  }
  // inspect: real taps on the canvas
  function tapAt(x, y) { const id = ++pid; send('pointerdown', id, x, y); step(2); send('pointerup', id, x, y); step(2); }
  const holdPt = (w, i) => G().worldToScreen(w.gripPos(w.holds[i], 0, V()), G().camera);
  function openLook(id) { leave(); const g = G(); g.journal.hideSent(); g.journal.hide(); if (g.modes.mode === 'inspect') g.inspect.exit(); const b = g.active.find(q => q.id === id); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(40); const pill = [...document.querySelectorAll('.lookpill')].find(e => e.style.display !== 'none'); pill.click(); step(90); return C().walls[id]; }
  function tapHold(w, i) { const v = holdPt(w, i); tapAt(v.x, v.y); return data().tickMarks?.[w.id]?.length ?? 0; }
  function footPoint(w) { for (let y = 0.5; y < 1.6; y += 0.07) for (let u = -0.6; u < 0.6; u += 0.07) { if (w.holds.some(h => Math.hypot(h.u - u, h.y - y) < 0.5)) continue; const o = { p: V(), n: V(), t: V() }; w.surf(u, y, o); const v = G().worldToScreen(o.p, G().camera); if (v.x > 20 && v.x < innerWidth - 20 && v.y > 90 && v.y < innerHeight - 110 && G().inspect.pick(v.x, v.y)?.u !== undefined) return v; } return null; }
  // G13c: only a hold that has been found can be ticked by tapping it, so this check starts with every hold found once
  const dial0 = () => { const s = data(); (s.mastery ||= {}).easy = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i, 1])); localStorage.setItem(KEY, JSON.stringify(s)); };
  async function ticks() {
    fresh(); dial0(); const w = openLook('easy'), g = G(), r = { mode: g.modes.mode }; const tri = () => w.holdMesh.geometry.index.count / 3, t0 = tri(), meshes = w.group.children.length;
    r.counts = [2, 3, 4].map(i => tapHold(w, i)); const f = footPoint(w); tapAt(f.x, f.y); r.counts.push(data().tickMarks.easy.length); r.foot = data().tickMarks.easy.at(-1);
    r.fifth = tapHold(w, 5); r.fifthText = document.getElementById('inspectchip').textContent; r.trisAdded = tri() - t0; r.meshes = [meshes, w.group.children.length];
    r.saved = JSON.stringify(data().tickMarks.easy); g.inspect.exit(); step(5); r.afterBack = g.modes.mode;
    await enter('easy'); r.tiers = C().tiers.join(''); r.trisInClimb = tri() - t0; leave();
    openLook('easy'); r.reloaded = g.inspect.S.marks.length; r.wipeHold = tapHold(w, 3); const f2 = footPoint(w); tapAt(f2.x, f2.y); r.wipeFoot = data().tickMarks.easy.length; r.addAgain = tapHold(w, 5); r.left = JSON.stringify(data().tickMarks.easy); g.inspect.exit(); step(5); return r;
  }
  // after a page reload with the saved ticks: they are back on the wall
  function reloaded() { const w = openLook('easy'); const r = { marks: G().inspect.S.marks.length, tris: w.holdMesh.geometry.index.count / 3 }; G().inspect.exit(); step(5); return r; }
  // camera distance to the rock over the whole orbit and zoom range
  function orbit() {
    const g = G(), out = [];
    for (const b of g.active) {
      const w = openLook(b.id), S = g.inspect.S; let near = 9, far = 0, under = 9; const o = { p: V(), n: V(), t: V() };
      for (const yaw of [-1.1, -0.55, 0, 0.55, 1.1]) for (const y of [0.5, 1.8, w.h - 0.3]) for (const dist of [0.6, 1.5, 2.5]) {
        Object.assign(S, { yaw, y, dist }); step(80); const p = g.camera.position; let d = 9; for (let u = -w.hw; u <= w.hw; u += 0.08) for (let yy = 0.15; yy <= w.y1; yy += 0.08) { w.surf(u, yy, o); d = Math.min(d, o.p.distanceTo(p)); } near = Math.min(near, d); far = Math.max(far, d); under = Math.min(under, p.y - g.groundHeight(p.x, p.z));
      }
      out.push({ id: b.id, nearestRockMin: r2(near), nearestRockMax: r2(far), aboveGround: r2(under) }); g.inspect.exit(); step(5);
    }
    return out;
  }
  async function corrupt() {
    const out = [];
    for (const bad of ['"x"', '5', '[1,2]', 'null', '{"easy":"zz"}', '{"easy":{"2":"9","3":-4,"4":1e99,"x":3,"5":null}}']) {
      localStorage.setItem(KEY, `{"hintsOver":true,"mastery":${bad},"tickMarks":${bad},"ticks":{"easy":"2026-01-01"}}`); await enter('easy'); const t = C().tiers.join(''); await window.__climbDriver.run('easy', { stop: 4 }); const m = data().mastery.easy; leave(); openLook('easy'); const n = G().inspect.S.marks.length; G().inspect.exit(); step(5);
      out.push({ bad, tiers: t, marks: n, savedAfter: JSON.stringify(m), oldTickKept: data().ticks?.easy });
    }
    localStorage.setItem(KEY, '{not json'); await enter('easy'); out.push({ bad: 'not json', tiers: C().tiers.join('') }); leave(); return out;
  }
  async function routes(n = 1) {
    const out = [];
    for (const id of ['easy', 'mid', 'hard']) {
      fresh();
      for (let a = 1; a <= 4; a++) { await enter(id); const t = [...new Set(C().tiers)].join(''); const r = await window.__climbDriver.run(id, { preset: 'average' }); step(30); G().journal.hideSent?.(); if (a === 1 || a === 4) out.push({ id, attempt: a, tiers: t, done: r.done, peak: r.peak, pops: r.pops, unfelt: r.unfelt, retries: r.retries, fail: r.fail }); leave(); }
    }
    return out;
  }
  async function ring() {
    fresh(); await enter('mid'); step(30); const q = () => ['L', 'R'].map(k => { const g = document.getElementById('gr' + k), c = g.querySelector('.c'); return g.style.display === 'none' ? null : [+c.getAttribute('r'), c.getAttribute('stroke')]; });
    const r = {}; C().S.pump = 0; step(2); r.pump0 = q(); C().S.pump = 50; step(2); r.pump50 = q(); C().S.pump = 95; step(2); r.pump95 = q(); off('R'); step(2); r.oneHand = q();
    leave(); dial('mid', 1); await enter('mid'); step(10); r.familiar = q(); leave(); step(2); r.afterClimb = document.getElementById('gripring').style.display; return r;
  }
  async function wheel() {
    fresh(); await enter('easy'); const c = C(), w = c.walls.easy, wide = w.holds.find(h => h.slots.length > 1); c.S.core = 100;
    put('L', wide.i, 0); c.S.lastGrip = 'L'; off('R'); step(2); const out = { hold: wide.i, type: wide.type, slots: wide.slots.length, from: c.hands.L.slot };
    const roll = () => { dispatchEvent(new WheelEvent('wheel', { deltaY: 100 })); step(20); return [c.hands.L.slot, c.hands.L.state, r2(c.hands.L.pos.distanceTo(w.gripPos(wide, c.hands.L.slot, V())))]; };
    const core = c.core; out.first = roll(); await new Promise(r => setTimeout(r, 150)); out.second = roll(); out.coreCost = r2(core - c.core); put('R', wide.i, 1); c.S.lastGrip = 'L'; step(2); await new Promise(r => setTimeout(r, 150)); out.otherSlotTaken = roll(); leave(); return out;
  }
  // Dialed-in snaps to the hand's own slot even when the finger is over the other one
  async function snapSlot() {
    const r = {};
    for (const n of [0, 3]) { fresh(); await enter('easy'); leave(); dial('easy', n); await enter('easy'); const c = C(), w = c.walls.easy, wide = w.holds.find(h => h.slots.length > 1 && h.slots[0][0] !== h.slots[1][0]); await window.__climbDriver.run('easy', { stop: wide.i }); off('L'); off('R'); put('R', wide.i - 1); step(30);
      const a = aimAt('L', wide.i, 0.01); a.h.aim.copy(w.gripPos(wide, 1, V())); const P = a.h.aim.clone(); for (let f = 0; f < 30; f++) { a.h.aim.copy(P); step(1); } const cand = a.h.cand && [a.h.cand.hold.i, a.h.cand.slot]; r[n ? 'dialed' : 'unknown'] = { hold: wide.i, overSlot: 1, takes: cand }; a.up(); leave(); }
    return r;
  }
  // `n` attempts in a row on each problem of a place from a fresh save (mastery builds up), at average pace
  async function attempts(place = 'hub', n = 4) {
    const g = G(), out = []; fresh(); if (g.place.id !== place) { g.goTo(place); step(30); }
    for (const b of [...g.active]) {
      const rows = [];
      for (let a = 1; a <= n; a++) {
        leave(); g.journal.hideSent(); step(5); await enter2(b.id); const known = C().tiers.filter(t => t > 0).length;
        const r = await window.__climbDriver.run(b.id, { preset: 'average' }); if (C().phase === 'climb') leave(); step(300); g.journal.hideSent(); step(5);
        rows.push([a, r.done, r.peak, r.pops, known, r.fail || '']);
      }
      out.push({ id: b.id, rows });
    }
    return out;
  }
  async function enter2(id) { const g = G(), b = g.active.find(q => q.id === id); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(30); g.modes.enterClimb(id); for (let i = 0; i < 240 && C().phase !== 'climb'; i++) step(1); }
  window.__g13 = { attempts, fresh, dial, data, radius, tiers, pumpMul, feel, unfelt, ticks, reloaded, orbit, corrupt, routes, ring, wheel, snapSlot, openLook, aimAt, off, put };
})();
