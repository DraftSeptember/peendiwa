// G14 checks (browser, dev server with ?debug). await import('/scripts/climbDriver.js'); ('/scripts/climbChecks.js'); ('/scripts/g13Checks.js'); ('/scripts/g14Checks.js')
// G14c: there is no foot mode any more; every foot move below is a drag that starts on the foot.
// await __g14.drag() | .snap() | .smear() | .hook() | .cog() | .cut() | .footRun('mid') | .autoSame()
(() => {
  const G = () => window.__game, C = () => G().climb, step = n => G().step(n, 1 / 60), r3 = v => +(+v).toFixed(3);
  const V = () => new (G().THREE.Vector3)(), q13 = () => window.__g13, SIDES = ['L', 'R'];
  const enter = id => window.__climbChecks.enter(id), put = (k, i, s) => q13().put(k, i, s);
  const off = k => { const h = C().hands[k]; h.state = 'dangle'; h.hold = null; h.src = null; };
  const key = code => { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
  let pid = 2000;
  const send = (type, id, x, y, o = {}) => document.getElementById('c').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, ...o }));
  const at = k => window.__climbDriver.grabPt('foot', k);
  const hipRoot = k => C().pose.hips.clone().addScaledVector(C().walls[C().id].right, k === 'R' ? 0.1 : -0.1);
  // put a finger on foot k and nudge it past the slop so the foot comes off; -> {id, x, y}
  function lift(k) { const id = ++pid; let [x, y] = at(k); send('pointerdown', id, x, y); if (C().S.last.grab?.kind !== 'foot' || C().S.last.grab.k !== k) throw new Error('the touch did not take foot ' + k + ': ' + JSON.stringify(C().S.last.grab)); y += 8; send('pointermove', id, x, y); return { id, x, y }; }
  // pick foot k up, pin its aim at world point P, hold, let go
  function placeAt(k, P, frames = 20) {
    const c = C(), F = c.feet[k], p = lift(k);
    for (let f = 0; f < frames; f++) { F.aim.copy(P); step(1); }
    const preview = { cand: F.cand && [F.cand.hold.i, r3(F.cand.d)], word: c.tech.join('+') };
    F.aim.copy(P); send('pointerup', p.id, p.x, p.y); return { ...preview, state: F.state, tech: F.tech, hold: F.hold?.i ?? null };
  }
  // drag foot k with real pointer moves until its aim is at the screen point of P(), then let go
  function dragFoot(k, P, o = {}) {
    const c = C(), g = G(), F = c.feet[k], p = lift(k); let { id, x, y } = p; step(o.settle ?? 8);
    const aimS = () => g.worldToScreen(F.state === 'drag' ? F.aim : F.pos, g.camera), errOf = () => { const a = aimS().clone(), t = g.worldToScreen(P(), g.camera); return [t.x - a.x, t.y - a.y]; };
    for (let i = 0; i < 160; i++) { const [ex, ey] = errOf(), d = Math.hypot(ex, ey); if (d < 2) break; const m = Math.min(d, o.px || 6); x += ex / d * m; y += ey / d * m; send('pointermove', id, x, y); step(1); }
    step(o.settle ?? 10); const word = c.tech.join('+'), err = Math.hypot(...errOf()); send('pointerup', id, x, y); step(o.after || 12); return { state: F.state, tech: F.tech, hold: F.hold?.i ?? null, word, aimErrPx: r3(err) };
  }
  const footPts = () => { const c = C(), w = c.walls[c.id], out = []; for (const h of w.holds) for (let s = 0; s < h.slots.length; s++) out.push({ h, s, p: c.footPt(h, s, V()), used: SIDES.some(k => c.hands[k].hold === h && c.hands[k].slot === s) }); return out; };
  // climb part way (off the ground), settle
  async function stance(id, stop) { await enter(id); await window.__climbDriver.run(id, { stop, preset: 'average' }); step(40); C().S.pump = 10; C().S.core = 100; return C(); }
  const pitch = () => { const f = V(); G().camera.getWorldDirection(f); return Math.asin(f.y) * 180 / Math.PI; };
  async function drag() {
    const c = await stance('easy', 4), g = G(), r = { noPebble: !document.getElementById('climbfeet'), noModeApi: c.setFootMode === undefined };
    const snap = () => JSON.stringify([SIDES.map(k => [c.hands[k].state, c.hands[k].hold?.i, c.feet[k].state])]);
    step(60); const s0 = snap(); key('KeyF'); step(60); r.keyFDoesNothing = snap() === s0;
    const hands = () => SIDES.map(k => [c.hands[k].state, c.hands[k].hold?.i].join()).join('|'), h0 = hands();
    const p0 = pitch(), p = SIDES.map(lift); step(90); r.twoThumbs = SIDES.map(k => c.feet[k].state); r.tiltDeg = r3(p0 - pitch());
    const aim0 = SIDES.map(k => g.worldToScreen(c.feet[k].aim, g.camera).clone());
    for (let i = 1; i <= 8; i++) { SIDES.forEach((k, n) => send('pointermove', p[n].id, p[n].x + (n ? 5 : -5) * i, p[n].y - 4 * i)); step(1); }
    step(8); r.aimMoved = SIDES.map((k, i) => { const v = g.worldToScreen(c.feet[k].aim, g.camera); return [r3(v.x - aim0[i].x), r3(v.y - aim0[i].y)]; }); r.expect = [[-40, -32], [40, -32]]; r.handsStay = hands() === h0;
    SIDES.forEach((k, n) => send('pointerup', p[n].id, p[n].x + (n ? 40 : -40), p[n].y - 32)); step(90); r.after = SIDES.map(k => [c.feet[k].state, c.feet[k].tech].join()); r.tiltBack = r3(p0 - pitch());
    await stance('easy', 4); step(60); const m = (type, buttons, q, button) => send(type, 1, q[0], q[1], { pointerType: 'mouse', buttons, button, shiftKey: true });   // F3: a mouse takes a foot with Shift held (a plain click is the button's hand)
    const C2 = C(); m('pointerdown', 1, at('L'), 0); step(1); m('pointermove', 1, [at('L')[0], at('L')[1] + 8], -1); step(2); const left = SIDES.map(k => C2.feet[k].state);
    const q = at('R'); m('pointermove', 3, q, 2); step(1); m('pointermove', 3, [q[0], q[1] + 8], -1); step(2); r.mouse = { lmbOnLeftFoot: left, thenRmbOnRightFoot: SIDES.map(k => C2.feet[k].state), hands: SIDES.map(k => C2.hands[k].state) }; m('pointerup', 0, q, 0); step(10);
    return r;
  }
  // a hold below the hips to snap to, and a point d metres beside its foot point in the hold's depth plane, clear of other holds
  function beside(k, d) {
    const c = C(), pts = footPts(), root = hipRoot(k); let best = null, bc = -1;
    for (const t of pts) { if (t.used || t.h.slots.length > 1 || t.p.distanceTo(root) > 0.8 || t.p.y > c.pose.hips.y - 0.2) continue; for (let a = 0; a < 16; a++) { const P = t.p.clone().addScaledVector(t.h.side, Math.cos(a / 8 * Math.PI) * d).addScaledVector(t.h.t, Math.sin(a / 8 * Math.PI) * d); const clear = Math.min(...pts.filter(o => o.h !== t.h).map(o => o.p.distanceTo(P))); if (clear > bc) { bc = clear; best = { i: t.h.i, P }; } } }
    if (!best) throw new Error('no foothold below the hips'); return best;
  }
  async function snap(id = 'easy', stop = 7) {
    const out = [];
    for (const [name, n, d, want] of [['Familiar', 1, 0.14, true], ['Familiar', 1, 0.16, false], ['Dialed-in', 3, 0.14, true], ['Unknown', 0, 0.09, true], ['Unknown', 0, 0.11, false], ['Unknown ticked spot', -1, 0.14, true]]) {
      q13().fresh(); await enter(id); q13().dial(id, 3); await stance(id, stop); step(60); const k = 'L', t = beside(k, d), c = C(); c.S.tier[t.i] = Math.max(0, n);
      if (n < 0) { const h = c.walls[id].holds[t.i]; c.S.marks = [{ u: h.u, y: h.y - 0.24 }]; }
      const res = placeAt(k, t.P); out.push({ name, d, hold: t.i, radius: c.footRadius(c.walls[id].holds[t.i]), got: res.hold, tech: res.tech, ok: (res.hold === t.i) === want });
    }
    q13().fresh(); return out;
  }
  // blank spots in reach of foot k: no foot point within 0.2, not out to the flag side; off = how far the rock there is turned from the face
  function blanks(k) {
    const c = C(), w = c.walls[c.id], pts = footPts(), root = hipRoot(k), out = [], o = { p: V(), n: V(), t: V() }, sd = k === 'L' ? -1 : 1;
    for (let du = -0.25; du <= 0.35; du += 0.05) for (let dy = -0.8; dy <= -0.4; dy += 0.05) { w.surf(c.S.hu + sd * du, c.S.hy + dy, o); const p = o.p.clone().addScaledVector(o.n, 0.2); if (p.distanceTo(root) > 0.85 || p.y < w.floor(p.x, p.z) + 0.25 || pts.some(t => t.p.distanceTo(p) < 0.22)) continue; out.push({ p, off: c.offNormal(p) }); }
    return out.sort((a, b) => a.off - b.off);
  }
  async function smearOn(id, stop, steep) {
    q13().fresh(); await stance(id, stop); const c = C(), k = 'L'; step(60); delete c.last.slip; const list = blanks(k), s = steep ? list[list.length - 1] : list[0]; if (!s) return { id, fail: 'no blank spot' };
    const r = placeAt(k, s.p), t0 = c.S.clock; let at = null; for (let f = 0; f < 150; f++) { step(1); c.S.pump = 10; if (at === null && c.feet[k].state === 'loose') at = r3(c.S.clock - t0); }
    return { id, angle: c.walls[id].b.angle, rockOffFaceDeg: r3(s.off), placed: r.tech, word: r.word, slippedAfterSec: at, state: c.feet[k].state, cuts: c.cuts };
  }
  async function smear() {
    const out = [await smearOn('hard', 5), await smearOn('easy', 4), await smearOn('mid', 5)];
    const st = await smearOn('easy', 4, true); out.push({ steepestSpotOnEasy: st }); const st2 = await smearOn('easy', 6, true); out.push({ steepestSpotOnEasy2: st2 }); return out;
  }
  // pump per second with the given hands, from 20
  function rate(sec = 1) { const c = C(); c.S.pump = 20; for (const k of SIDES) c.hands[k].crimpT = 0; const p = c.pump; step(60 * sec); return (c.pump - p) / sec; }
  // find a stance on `id` where foot k can reach a hold at or above hip height
  async function hookStance(id) {
    for (let stop = 4; stop < 11; stop++) {
      if (stop >= C().walls[id].holds.length) break; q13().fresh(); await enter(id); q13().dial(id, 3); await stance(id, stop); if (C().phase !== 'climb') continue;
      for (const k of SIDES) { const c = C(), root = hipRoot(k), sd = k === 'L' ? -1 : 1; const t = footPts().filter(t => !t.used && t.p.y >= c.pose.hips.y - 0.01 && t.p.distanceTo(root) < 0.8).sort((a, b) => (b.h.u - a.h.u) * sd)[0]; if (t) return { stop, k, i: t.h.i, s: t.s }; }
    }
    return null;
  }
  async function hook(id = 'hard') {
    const s = await hookStance(id); if (!s) return { id, fail: 'no hold at hip height in reach' };
    const c = C(), k = s.k, o = k === 'L' ? 'R' : 'L', w = c.walls[id]; step(60);
    const res = dragFoot(k, () => c.footPt(w.holds[s.i], s.s, V()), { after: 40 });
    // one hand on the hook side, the other foot off, so no other bonus can apply
    if (!c.hands[k].hold || ['jug', 'sloper'].includes(c.hands[k].hold.type)) { const h = w.holds.find(h => ['pinch', 'pocket', 'tufa', 'crimp'].includes(h.type) && Math.abs(h.i - (c.hands[k].hold?.i ?? s.i + 2)) <= 3 && h.i !== s.i); if (h) put(k, h.i); }
    off(o); const O = c.feet[o]; O.state = 'loose'; O.hold = null; O.t = 1; O.looseT = -100; /* stays off for the whole measure */ c.S.cut = true; step(20);
    const F = c.feet[k]; F.state = 'set'; F.tech = 'hook'; step(2); const f = { ...c.cog.f }, hooked = rate(), still = F.tech;
    F.tech = 'edge'; step(2); const plain = rate();
    return { id, stop: s.stop, side: k, footHold: s.i, drag: res, handType: c.hands[k].hold?.type, factors: f, stillHook: still, ratePerSec: [r3(plain), r3(hooked)], ratio: r3(hooked / plain) };
  }
  const asSet = k => { const F = C().feet[k]; F.state = 'set'; F.tech = 'edge'; F.t = 1; };
  const asAuto = () => { for (const k of SIDES) { const F = C().feet[k]; F.state = 'auto'; F.tech = null; F.t = 1; F.cool = 5; } };
  async function cog() {
    const out = {};
    q13().fresh(); await enter('mid'); q13().dial('mid', 3); await stance('mid', 5); let c = C(); const w = c.walls.mid;
    asAuto(); step(40); asAuto(); step(2); const autoCog = { hips: c.cog.hips, flag: c.cog.flag, f: { ...c.cog.f } }, base = rate();
    asSet('L'); asSet('R'); step(2); const hi = { hips: c.cog.hips, f: { ...c.cog.f } }, hips = rate();
    out.hipsIn = { autoFeetOnly: autoCog, placed: hi, ratePerSec: [r3(base), r3(hips)], ratio: r3(hips / base), hipsU: r3(c.S.hu), feetU: SIDES.map(k => r3(w.uy(c.feet[k].pos).u)), word: c.tech.join('+') };
    // hips outside the span: both placed feet to one side of the hips
    const keep = SIDES.map(k => c.feet[k].pos.clone()); for (const k of SIDES) c.feet[k].pos.addScaledVector(w.right, w.uy(c.pose.hips).u - Math.max(...SIDES.map(q => w.uy(keep[q === 'L' ? 0 : 1]).u)) + (k === 'L' ? -0.3 : -0.17)); step(1); out.hipsOutsideSpan = { hips: c.cog.hips, hipsU: r3(c.S.hu), feetU: SIDES.map(k => r3(w.uy(c.feet[k].pos).u)) };
    // flag: a real drag of the right foot out to the side; the moving hand is the left one
    await stance('mid', 5); c = C(); step(60);
    for (const k of ['R']) { const o = { p: V(), n: V(), t: V() }; const P = () => { w.surf(c.S.hu + 0.62, c.S.hy - 0.5, o); return o.p.clone().addScaledVector(o.n, 0.2); }; out.flagDrag = dragFoot(k, P, { after: 40 }); }
    c.S.lastGrip = 'L'; step(2); const fl = { flag: c.cog.flag, hips: c.cog.hips, f: { ...c.cog.f }, word: c.tech.join('+') }, flagged = rate();
    c.S.lastGrip = 'R'; step(2); const same = { flag: c.cog.flag, f: { ...c.cog.f } }, sameRate = rate();
    asAuto(); step(40); asAuto(); step(2); const plain = rate();
    out.flag = { oppositeHand: fl, sameSideHand: same, ratePerSec: [r3(plain), r3(flagged), r3(sameRate)], ratio: r3(flagged / plain), sameSideRatio: r3(sameRate / plain) };
    q13().fresh(); return out;
  }
  async function cut() {
    const out = {};
    for (const [id, stop] of [['hard', 5], ['mid', 5], ['easy', 4]]) {
      q13().fresh(); await stance(id, stop); const c = C(); step(60); const lose = () => { for (const k of SIDES) { const F = c.feet[k]; F.state = 'loose'; F.hold = null; F.looseT = 0; F.t = 1; } };
      c.S.pump = 20; c.S.core = 80; const p = c.pump, q = c.core; lose(); step(1); const r = { angle: c.walls[id].b.angle, cuts: c.cuts, pumpAdd: r3(c.pump - p), coreAdd: r3(c.core - q) };
      const calm = () => { c.S.pump = Math.min(c.S.pump, 60); for (const k of SIDES) c.hands[k].crimpT = 0; }; const x = []; const q1 = c.core; for (let f = 0; f < 150; f++) { step(1); calm(); x.push(c.walls[id].uy(c.feet.L.pos).u); } r.cutsAfter2s = c.cuts; r.coreAfter = r3(c.core - q1); r.swingCm = r3((Math.max(...x) - Math.min(...x)) * 100); r.backByThemselves = SIDES.map(k => c.feet[k].state);
      for (let f = 0; f < 150; f++) { step(1); calm(); } r.autoBack = SIDES.map(k => c.feet[k].state); step(5); calm(); c.S.pump = 20; lose(); step(1); r.cutsSecondLoss = c.cuts; r.phase = c.phase; out[id] = r;
    }
    // by hand: both thumbs drag both feet off on the roof
    q13().fresh(); await stance('hard', 5); const c = C(); step(60); c.S.pump = 20; c.S.core = 80; const p = c.pump, q = c.core;
    const a = lift('L'); step(1); const one = c.cuts; const b = lift('R'); step(1); out.twoThumbs = { afterOne: one, afterBoth: c.cuts, pumpAdd: r3(c.pump - p), coreAdd: r3(c.core - q) };
    send('pointerup', a.id, a.x, a.y); send('pointerup', b.id, b.x, b.y); step(90); out.twoThumbs.afterRelease = { cuts: c.cuts, feet: SIDES.map(k => [c.feet[k].state, c.feet[k].tech].join()) };
    // both let go on blank rock: two smears slide off = one more loss at most per loss of contact
    await stance('hard', 5); step(60); const s = blanks('L')[0], s2 = blanks('R')[0]; const a1 = placeAt('L', s.p, 10), a2 = placeAt('R', s2.p, 10); const seen = []; for (let f = 0; f < 120; f++) { step(1); for (const k of SIDES) C().hands[k].crimpT = 0; C().S.pump = 10; } out.twoSmears = { placed: [a1.tech, a2.tech], cuts: C().cuts, feet: SIDES.map(k => C().feet[k].state) };
    return out;
  }
  // before every hand move: drag each foot not yet placed to the best foothold below the hips (never blank rock)
  function footBefore(log) {
    return () => {
      const c = C(); if (c.phase !== 'climb') return; delete log.pop; const t0 = c.S.clock;
      for (const k of SIDES) {
        if (c.feet[k].state === 'set') continue;
        const w = c.walls[c.id], root = hipRoot(k), sd = k === 'L' ? -1 : 1, o = c.feet[k === 'L' ? 'R' : 'L'];
        const t = footPts().filter(t => !t.used && o.hold !== t.h && t.p.y < c.pose.hips.y - 0.35 && t.p.distanceTo(root) < 0.82 && sd * (t.h.u - c.S.hu) > -0.15).sort((a, b) => Math.abs(c.pose.hips.y - a.p.y - 0.7) - Math.abs(c.pose.hips.y - b.p.y - 0.7))[0];
        if (!t) continue; step(10); const r = dragFoot(k, () => c.footPt(t.h, t.s, V()), { px: 10, settle: 4, after: 4 }); log.tries++; if (r.hold === t.h.i) log.placed++; (log.tech[r.tech] ||= 0); log.tech[r.tech]++;
        if (c.cog.hips) log.hipsIn++; if (!log.words.includes(r.word)) log.words.push(r.word);
      }
      log.sec = +((log.sec || 0) + c.S.clock - t0).toFixed(2);
    };
  }
  async function footRun(id = 'mid', preset = 'average') {
    q13().fresh(); await enter(id); const log = { tries: 0, placed: 0, tech: {}, hipsIn: 0, words: [] }; const r = await window.__climbDriver.run(id, { preset, before: footBefore(log) });
    return { id, done: r.done, popped: C().last.pop && [C().last.pop.cause, C().last.pop.i], peak: r.peak, pops: r.pops, coreMin: r.coreMin, moves: r.moves, retries: r.retries, fail: r.fail, cuts: C().cuts, foot: log };
  }
  window.__g14 = { drag, snap, smear, hook, cog, cut, footRun, footBefore, dragFoot, placeAt, lift, stance, footPts, blanks, beside, hookStance };
})();
