// L1 lead checks (browser, ?debug; after climbDriver). await __l1.attempts(3) | .catchFall() | .ground() | .skip() | .preclip() | .clipEasy() | .manual() | .anchor() | .takeLower() | .ticks() | .corrupt() | .budget()
(() => {
  const G = () => window.__game, C = () => G().climb, M = () => C().leadMode, L = () => M().L, step = n => G().step(n, 1 / 60), r3 = v => (v == null ? v : +v.toFixed(3)), KEY = 'peendiwa.v1', ID = 'lead1', SIDES = ['L', 'R'];
  const V = () => new (G().THREE.Vector3)();
  const fresh = (extra = {}) => { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of ['ticks', 'attempts', 'mastery', 'tickMarks', 'beta', 'progress', 'lead']) delete s[k]; localStorage.setItem(KEY, JSON.stringify({ ...s, clipMode: 'easy', ...extra })); };
  const saved = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const leave = () => { if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); } G().journal.hideSent(); G().journal.hide(); };
  const wall = () => C().walls[ID], bolts = () => M().walls.get(ID).bolts;
  async function enter() { leave(); const g = G(), b = g.leads[0]; g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(30); g.modes.enterClimb(ID); for (let i = 0; i < 240 && C().phase !== 'climb'; i++) step(1); delete C().last.complete; delete C().last.hang; }
  const grips = () => SIDES.filter(k => ['grip', 'snap'].includes(C().hands[k].state));
  const hipsUp = () => C().pose.hips.y - wall().floor(C().pose.hips.x, C().pose.hips.z);
  // put both hands on holds i-1 and i (the lower index on its own side) and let the body settle; clips = bolts already clipped
  function stance(i, clips = [], settle = 90) {
    const w = wall(), c = C(), hs = [w.holds[i - 1], w.holds[i]].sort((a, b) => a.u - b.u);
    L().clipped.splice(0, 9, ...clips); L().hang = false; c.S.pump = 0; c.S.core = 100;
    const set = () => SIDES.forEach((k, n) => { const h = c.hands[k]; h.state = 'grip'; h.hold = hs[n]; h.slot = 0; h.src = null; h.lastHold = hs[n].i; w.gripPos(hs[n], 0, h.grip); h.pos.copy(h.grip); h.aim.copy(h.grip); h.crimpT = h.slipT = 0; });
    set(); c.S.fu = (hs[0].u + hs[1].u) / 2; c.S.fy = (hs[0].y + hs[1].y) / 2 - 0.75;
    for (let f = 0; f < settle; f++) { set(); c.S.pump = 0; step(1); }
  }
  const dropHands = () => { for (const k of SIDES) { const h = C().hands[k]; h.state = 'dangle'; h.hold = null; h.src = null; } };
  // let go and watch the catch: {above, drop (rest), low (deepest), minUp (lowest hips over the floor)}
  function fallNow() {
    const y0 = C().pose.hips.y; dropHands(); let minY = 9e9, minUp = 9, n = 0, caught = false;
    for (; n < 400; n++) { step(1); const ph = C().phase; if (ph === 'catch') { caught = true; minY = Math.min(minY, C().pose.hips.y); minUp = Math.min(minUp, hipsUp()); } else if (caught || ph !== 'climb') break; }
    const h = C().last.hang; if (!h) return { caught, phase: C().phase };
    return { caught, above: r3(h.above), rest: r3(h.drop), deepest: r3(h.low), poseDeepest: r3(y0 - minY), restUp: r3(h.y - h.floor), minHipsUp: r3(minUp), atCatchS: r3(h.caughtAt), phase: C().phase, hang: !!C().lead?.hang };
  }
  // fall with the last clip put exactly `d` m under the hips (the bolt is moved for this one fall)
  async function catchFall(d = 1.0, i = 24) {
    fresh(); await enter(); stance(i, [0, 1, 2, 3]); const b = bolts()[3], was = b.pos.clone(); b.pos.y = C().pose.hips.y - d; const out = fallNow(); step(60); const settled = r3(C().pose.hips.y); b.pos.copy(was); return { asked: d, ...out, settledHipsY: settled, ok: Math.abs(out.rest - 2.4) <= 0.2 };
  }
  // the same fall point with a draw skipped
  async function skip(i = 24) {
    const out = {};
    for (const [name, clips] of [['all clipped (0-3)', [0, 1, 2, 3]], ['bolt 3 skipped (0-2)', [0, 1, 2]], ['bolts 2,3 skipped (0-1)', [0, 1]]]) { fresh(); await enter(); stance(i, clips); out[name] = fallNow(); }
    return out;
  }
  // every stance of the route x every set of clips that could be below it (all, and one or more skipped): never the ground after the first clip
  async function ground() {
    let worst = 9, worstAt = null, n = 0, missed = 0; fresh(); const rows = [];
    for (let i = 6; i < 35; i += 2) {
      await enter(); stance(i, [], 60); const hy = C().pose.hips.y, base = wall().base.y, below = bolts().filter(b => !b.anchor && b.pos.y < hy + 0.9).map(b => b.i);
      for (let k = 1; k <= below.length; k++) { await enter(); stance(i, below.slice(0, k), 60); const r = fallNow(); n++; if (!r.caught) { missed++; continue; } rows.push([i, k, r.above, r.rest, r.minHipsUp]); if (r.minHipsUp < worst) { worst = r.minHipsUp; worstAt = [i, k]; } }
    }
    return { falls: n, notCaught: missed, lowestHipsOverFloorM: worst, at: worstAt, sample: rows.filter((_, j) => j % 6 === 0) };
  }
  // before the first clip: the boulder fall, onto the pad
  async function preclip() {
    const out = [];
    for (const i of [2, 3, 4, 5, 6, 7]) {
      fresh(); await enter(); stance(i, []); const w = wall(), p = w.pad, h0 = r3(hipsUp()); dropHands(); let last = null, f = 0;
      for (; f < 900 && G().modes.mode !== 'walk'; f++) { step(1); if (C().phase === 'fall' || C().phase === 'fallend') last = [C().pose.hips.x, C().pose.hips.z]; }
      const dx = last[0] - p.x, dz = last[1] - p.z, lu = Math.abs(dx * w.right.x + dz * w.right.z) - p.hw, lf = Math.abs(dx * w.front.x + dz * w.front.z) - p.hd; out.push({ stance: i, h0, offPad: r3(Math.max(lu, lf)), onPad: Math.max(lu, lf) <= 0, endedMode: G().modes.mode });
    }
    return out;
  }
  const pumpRate = i => { const c = C(), k = grips()[0], h = c.hands[k].hold; return { type: h.type }; };
  async function clipEasy() {
    fresh(); await enter(); stance(6); const c = C(), can = c.lead.can, btn = document.getElementById('climbclip'); step(2);
    const shown = btn.style.display !== 'none'; c.S.pump = 10; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyK' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyK' }));
    const started = !!L().clip, k = L().clip?.k, other = k === 'L' ? 'R' : 'L', hold = c.hands[other].hold, p0 = c.pump; let f = 0; while (!L().clipped.length && f < 200) { step(1); f++; }
    const rate = (c.pump - p0) / (f / 60), P = { jug: 1, tufa: 2, pocket: 2.6, sloper: 3.2, pinch: 3.6, crimp: 4.5 }, angle = 1 + 3 / 35, tier = c.tierOf(hold.i), want = P[hold.type] * [1.4, 1.4, 1.15, 1][tier] * angle * 1.3;
    step(20); const back = c.hands[k].state, backHold = c.hands[k].hold?.i;
    return { can, pebbleShown: shown, started, seconds: r3(f / 60), keeperHold: hold.type, pumpPerS: r3(rate), oneHandRate: r3(want), shake: c.shake, clipped: [...L().clipped], handAfter: [back, backHold] };
  }
  // a hand dragged by its aim: over the tie-in (rope in hand), then to `d` m beside draw `bolt`, release
  let pid = 5000;
  async function manualTry(d, viaHarness = true) {
    fresh({ clipMode: 'manual' }); await enter(); stance(6); const c = C(), k = 'L', h = c.hands[k], id = ++pid, w = wall(), b = bolts()[0];
    const send = (type, x, y) => document.getElementById('c').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    const x = innerWidth * 0.25; send('pointerdown', x, 400); step(1);
    const tie = () => c.pose.hips.clone().lerp(c.pose.chest, 0.12).addScaledVector(w.front, -0.06);
    if (viaHarness) for (let f = 0; f < 30; f++) { h.aim.copy(tie()); step(1); }
    const rope = !!h.rope, pump0 = c.pump; const P = b.pos.clone().addScaledVector(w.right, d); for (let f = 0; f < 45; f++) { h.aim.copy(P); step(1); } h.aim.copy(P);
    const pebble = document.getElementById('climbclip').style.display !== 'none'; send('pointerup', x, 400); step(5);
    return { d, viaHarness, ropeInHand: rope, onOneHand: r3(c.pump - pump0), easyPebbleShown: pebble, clipped: [...L().clipped], offAtRelease: r3(L().lastDrop?.d), state: h.state };
  }
  async function manual() { return [await manualTry(0), await manualTry(0.11), await manualTry(0.13), await manualTry(0.25), await manualTry(0.0, false)]; }
  async function anchor() {
    fresh(); await enter(); stance(34, [0, 1, 2, 3, 4]); const c = C(); const can = c.lead.can; M().startClip(); let f = 0; while (c.phase === 'climb' && f < 200) { step(1); f++; }
    const ph = c.phase, last = c.last.complete; let minUp = 9, n = 0; while (c.phase === 'lower' && n < 900) { step(1); n++; minUp = Math.min(minUp, hipsUp()); }
    step(40); return { can, clipSeconds: r3(f / 60), phaseAfter: ph, complete: last, lowerSeconds: r3(n / 60), lowestHipsUp: r3(minUp), end: c.phase, mode: G().modes.mode, sentCard: G().journal.sent, ticks: saved().ticks, lead: saved().lead };
  }
  async function takeLower() {
    fresh(); await enter(); stance(18, [0, 1, 2]); const fall = fallNow(); const c = C(); c.S.pump = 60; c.S.core = 40; step(60); const idle = r3(c.pump - 60);
    c.S.pump = 60; c.S.core = 40; document.getElementById('climbtake').click(); step(180); const rate = r3((60 - c.pump) / 3), core = r3((c.core - 40) / 3);
    // grab again, with the feel rule: a release without a feel does not hold, a felt one does
    c.S.core = 100; const w = wall(), cands = w.holds.filter(h => w.gripPos(h, 0, V()).distanceTo(c.shoulder('R')) < c.reach - 0.05).sort((a, b) => b.y - a.y);
    const D = window.__climbDriver, aim = i => () => { const v = c.holdScreen(i, 0); return [v.x, v.y]; }; let nofeel = null, got = null;
    if (cands.length) { await D.dragTo('R', aim(cands[0].i), 0, { pxPerFrame: 60, settle: 2, feel: false }); nofeel = c.hands.R.state; step(30); c.S.pump = 20; got = await D.dragTo('R', aim(cands[0].i), 0, { pxPerFrame: 5, settle: 12 }); }
    step(40); const regrab = { reachableHolds: cands.length, releasedUnfelt: nofeel, feltGrab: got, hang: c.lead.hang, phase: c.phase, grips: grips() };
    // hang again and lower
    dropHands(); let n = 0; while (!c.lead?.hang && n++ < 400) step(1); step(10); const y0 = r3(hipsUp()); document.getElementById('climblower').click(); let low = 9, m = 0; while (c.phase === 'lower' && m < 900) { step(1); m++; low = Math.min(low, hipsUp()); } step(40);
    return { fall, pumpPerSecNoTake: idle, takePumpPerS: rate, takeCorePerS: core, regrab, lower: { fromUp: y0, seconds: r3(m / 60), lowestHipsUp: r3(low), end: c.phase, mode: G().modes.mode } };
  }
  // the whole route by real drags; clips at every draw from a stance whose keeping hand is on a jug, tufa or pocket
  async function climbOnce(preset = 'average') {
    await enter(); const c = C(), log = []; let n = 0;
    const clipNow = () => { for (let t = 0; t < 2; t++) { const q = c.lead?.can; if (!q || c.phase !== 'climb') return; const keep = c.hands[q.k === 'L' ? 'R' : 'L'].hold?.type; if (!['jug', 'tufa', 'pocket'].includes(keep) && !L().bolts[q.i].anchor) return; log.push([q.i, keep, r3(q.d), Math.round(c.pump)]); M().startClip(); for (let f = 0; f < 90 && L()?.clip; f++) step(1); step(20); } };
    const res = await window.__climbDriver.run(ID, { preset, before: i => { n = i; clipNow(); }, atTop: () => { step(20); clipNow(); } });
    const done = !!c.last.complete; const out = { done, fail: res.fail, atMove: done ? undefined : n, peak: res.peak, pops: res.pops, core: res.core, clips: log.map(l => l[0]).join(''), clipLog: log, style: c.last.complete?.style, falls: c.last.complete?.falls };
    for (let f = 0; f < 900 && c.phase !== 'idle'; f++) { if (c.phase === 'catch') { step(1); } else if (c.phase === 'climb' && c.lead?.hang) M().lower(); else if (c.phase === 'climb') dropHands(), step(1); else step(1); }
    leave(); return out;
  }
  async function attempts(n = 3, preset = 'average') { fresh(); const out = []; for (let i = 0; i < n; i++) { const r = await climbOnce(preset); out.push({ attempt: i + 1, ...r }); } return { rows: out, saved: saved().lead }; }
  async function topOut(rest) { await enter(); if (rest) { stance(12, [0, 1]); L().falls = 1; } stance(34, [0, 1, 2, 3, 4]); C().S.attempted || (C().S.attempted = true, (await import('/src/core/save.js')).recordAttempt(ID)); M().startClip(); for (let f = 0; f < 900 && C().phase !== 'idle'; f++) step(1); return { style: C().last.complete?.style ?? null, saved: saved().lead?.[ID] ?? null, ticked: !!saved().ticks?.[ID] }; }
  async function ticks() {
    const out = {}, S = await import('/src/core/save.js');
    fresh(); out.firstTryClean = await topOut(false);
    fresh(); S.recordLook(ID); out.firstTryAfterLook = await topOut(false);
    fresh(); S.recordAttempt(ID); out.afterEarlierTry = await topOut(false);
    fresh(); out.withRests = await topOut(true); out.thenClean = await topOut(false);
    fresh(); out.onsightKept = [await topOut(false), await topOut(false)].map(r => r.saved?.style);
    return out;
  }
  async function corrupt() {
    const out = [];
    for (const lead of [5, 'x', [], { lead1: 3 }, { lead1: { style: 'best', date: 4, looked: 'yes' } }, { lead1: null }]) { fresh({ lead, clipMode: 7 }); const r = await topOut(false); G().journal.show(); const jb = G().journal.el; jb.querySelector('.mp-hub').click(); const ok = !!jb.querySelector('.row'); G().journal.hide(); out.push({ in: JSON.stringify(lead), style: r.style, saved: r.saved?.style, journal: ok }); }
    return out;
  }
  // L3: hub views with the lead marker and Nok added, and the lead climb itself
  async function budget(n = 20) {
    fresh(); leave(); const g = G(), B = window.__budget, camp = await B.camp(n), r = g.renderer, shot = () => { r.info.reset(); r.render(g.scene, g.camera); return [r.info.render.triangles + 2, r.info.render.calls]; };
    let max = 0, calls = 0; const lb = g.leads[0];
    for (const [x, z] of [[lb.marker.x, lb.marker.z], [(lb.marker.x + 0) / 2, (lb.marker.z + 1) / 2], [lb.marker.x - 6, lb.marker.z - 5], [lb.marker.x + 3, lb.marker.z - 9]]) for (let i = 0; i < n; i++) { const yaw = i / n * Math.PI * 2; g.teleport(x, z, 0); g.cam.st.yaw = yaw; g.step(40); g.step(1); const [t, c] = shot(); max = Math.max(max, t); calls = Math.max(calls, c); }
    // climbing: sample while the driver climbs, then through a catch and a lower
    let cm = 0, cc = 0, k = 0; const orig = g.step; g.step = (m = 1, dt = 1 / 60) => { for (let i = 0; i < m; i++) { orig(1, dt); if (++k % 10 === 0 && g.modes.mode === 'climb') { const [t, c] = shot(); cm = Math.max(cm, t); cc = Math.max(cc, c); } } };
    await climbOnce(); await enter(); stance(18, [0, 1, 2]); fallNow(); step(60); M().lower(); step(300); g.step = orig; leave();
    return { camp, aroundLead: { max, calls }, climbingLead: { max: cm, calls: cc, samples: k / 10 } };
  }
  window.__l1 = { fresh, enter, leave, stance, fallNow, dropHands, catchFall, skip, ground, preclip, clipEasy, manual, manualTry, anchor, takeLower, climbOnce, attempts, ticks, corrupt, budget };
})();
