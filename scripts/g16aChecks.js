// G16a dyno checks (browser, ?debug; after climbDriver, climbChecks, l1Checks). Everything goes through dispatched PointerEvents / KeyboardEvents + __game.step.
// await __g16a.charge() | .reach('easy') | .window() | .core() | .cut() | .gap() | .lead() | .space() | .twoThumbs() | .all()
(() => {
  const G = () => window.__game, C = () => G().climb, S = () => C().S, step = (n = 1) => G().step(n, 1 / 60), r3 = v => (v == null ? v : +(+v).toFixed(3)), SIDES = ['L', 'R'], KEY = 'peendiwa.v1';
  const V = () => new (G().THREE.Vector3)();
  const fresh = () => { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of ['ticks', 'attempts', 'mastery', 'tickMarks', 'beta', 'progress', 'lead']) delete s[k]; localStorage.setItem(KEY, JSON.stringify({ ...s, clipMode: 'easy' })); };
  const send = (type, id, x, y, o = {}) => document.getElementById('c').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, ...o }));
  const kd = code => dispatchEvent(new KeyboardEvent('keydown', { code })), ku = code => dispatchEvent(new KeyboardEvent('keyup', { code }));
  const wall = () => C().walls[C().id];
  const leave = () => { if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); } G().journal.hideSent(); G().journal.hide(); };
  const enter = async id => { leave(); if (id === 'lead1') await window.__l1.enter(); else await window.__climbChecks.enter(id); };
  const grip = (k, hold) => { const h = C().hands[k]; h.state = 'grip'; h.hold = hold; h.slot = hold.slots.length > 1 ? (k === 'L' ? 0 : 1) : 0; h.src = null; h.lastHold = hold.i; wall().gripPos(hold, h.slot, h.grip); h.pos.copy(h.grip); h.aim.copy(h.grip); h.crimpT = h.slipT = 0; };
  // both hands on holds i-1 and i, body settled, gauges reset
  async function stance(id, i, o = {}) {
    await enter(id); const w = wall(), hs = [w.holds[i - 1], w.holds[i]].sort((a, b) => a.u - b.u);
    const set = () => SIDES.forEach((k, n) => grip(k, hs[n]));
    set(); S().fu = (hs[0].u + hs[1].u) / 2; S().fy = (hs[0].y + hs[1].y) / 2 - 0.75;
    for (let f = 0; f < (o.settle ?? 90); f++) { set(); S().pump = 0; step(1); }
    S().pump = o.pump ?? 20; S().core = o.core ?? 100; delete S().last.dyno; delete S().last.cut;
  }
  let pid = 7000;
  const X = k => innerWidth * (k === 'L' ? 0.2 : 0.8), Y = 560;
  // both thumbs down and still until the charge reaches `charge`
  function press(charge = 1) {
    const id = { L: ++pid, R: ++pid }; for (const k of SIDES) send('pointerdown', id[k], X(k), Y);
    let n = 0; while (n++ < 90) { step(1); const d = C().dyno; if (d?.state === 'charge' && d.charge >= charge - 1e-6) break; }
    return id;
  }
  // drag thumb k so that the aim lands on world point P (screen delta from the lead hand's grip / aimGain)
  function aimThumb(id, k, P, frames = 8) {
    const g = G(), o = g.worldToScreen(C().hands[k].grip, g.camera).clone(), t = g.worldToScreen(P(), g.camera).clone(), dx = (t.x - o.x) / 1.5, dy = (t.y - o.y) / 1.5;
    for (let i = 1; i <= frames; i++) { send('pointermove', id[k], X(k) + dx * i / frames, Y + dy * i / frames); step(1); }
    step(2); return { dx, dy, px: r3(Math.hypot(dx, dy)) };
  }
  const lift = (id, gap = 0) => { send('pointerup', id.L, X('L'), Y); if (gap) step(gap); send('pointerup', id.R, X('R'), Y); step(1); };
  const tapNow = () => { const id = ++pid; send('pointerdown', id, innerWidth / 2, 300); send('pointerup', id, innerWidth / 2, 300); };
  // after launch: tap at flight time `at` (s), run to the end of the flight; returns the record + the farthest the lead hand got at the top
  function fly(at, tapper = tapNow) {
    const k = S().last.dyno.k, from = C().hands[k].pos.clone(); let atApex = null, tapped = false, prev = from.clone();
    const d0 = S().last.dyno;
    for (let f = 0; f < 60 && C().phase === 'dyno'; f++) {
      const t = C().dyno.t; if (at != null && !tapped && t >= at - 0.008) { tapper(); tapped = true; }
      step(1); const tt = C().dyno?.t ?? S().last.dyno.at; if (atApex === null && tt >= 0.4 - 1e-3) atApex = { t: r3(tt), moved: r3(C().hands[k].pos.distanceTo(from)) };
    }
    const d = S().last.dyno;
    return { ...d, charge: r3(d.charge), range: r3(d.range), aimed: r3(d.aimed), core: r3(d.core), pump: r3(d.pump), tap: r3(d.tap), at: r3(d.at), reached: r3(d.reached), offHold: r3(d.offHold), pumpAfter: r3(d.pumpAfter), coreAfter: r3(d.coreAfter), apex: atApex, phase: C().phase };
  }
  const handsNow = () => SIDES.map(k => `${C().hands[k].state}:${C().hands[k].hold?.i ?? '-'}`).join(' ');
  // a reachable jump from the stance: the farthest hold above, within `max` of either grip -> {k, j, d}
  function pickTarget(max = 1.12, min = 0.5) {
    const w = wall(); let best = null;
    for (const k of SIDES) for (const h of w.holds) { const d = w.gripPos(h, 0, V()).distanceTo(C().hands[k].grip); if (h.y > C().hands[k].hold.y + 0.3 && d >= min && d <= max && (!best || d > best.d)) best = { k, j: h.i, d }; }
    return best;
  }
  const gripOf = j => () => wall().gripPos(wall().holds[j], 0, V());
  // wait with both thumbs down until the charge reaches `c`
  const upTo = c => { for (let n = 0; n < 90 && !(C().dyno?.charge >= c - 1e-6); n++) step(1); };
  // full dyno at hold j: thumbs down, aim at once, let go at `charge`
  function jump(k, j, charge, at) { const id = press(0.18); aimThumb(id, k, gripOf(j)); upTo(charge); const seen = { ok: C().dyno?.ok, cand: C().dyno?.cand?.hold.i ?? null }; lift(id); if (C().phase !== 'dyno') return { launched: false, seen, hands: handsNow(), phase: C().phase }; return { seen, ...fly(at) }; }

  async function charge() {
    fresh(); await stance('easy', 5); const hips0 = C().pose.hips.y, id = { L: ++pid, R: ++pid }, rows = [];
    for (const k of SIDES) send('pointerdown', id[k], X(k), Y);
    for (let f = 1; f <= 66; f++) { step(1); if ([6, 8, 9, 10, 12, 24, 36, 48, 54, 66].includes(f)) { const d = C().dyno; rows.push({ t: r3(f / 60), state: d?.state ?? null, charge: r3(d?.charge), range: r3(d?.range), hips: r3(C().pose.hips.y - hips0), hands: handsNow() }); } }
    const arc = document.querySelector('#ovdyno .fl')?.getAttribute('d')?.length > 0, core = C().core;
    lift(id); step(30); const noAim = { phase: C().phase, hands: handsNow(), core: r3(C().core), coreHeld: r3(core), hipsBack: r3(C().pose.hips.y - hips0) };
    // one thumb lifts and the other stays: called off
    await stance('easy', 5); const id2 = press(0.5); send('pointerup', id2.L, X('L'), Y); step(24); const oneLift = { state: C().dyno?.state ?? null, hands: handsNow(), phase: C().phase }; send('pointerup', id2.R, X('R'), Y); step(10);
    return { rows, arcDrawn: arc, releaseWithoutAim: noAim, oneThumbLifted: oneLift };
  }
  // reach: drag far past the jump, read the aim length and how far the leading hand actually travelled by the top
  async function reach(id = 'easy', i = 5, charges = [0.45, 0.6, 0.8, 1]) {
    const out = [];
    for (const c of charges) {
      fresh(); await stance(id, i); const p = press(0.18), k = 'R';
      aimThumb(p, k, () => { const w = wall(), q = w.uy(C().hands[k].grip), A = { p: V(), n: V(), t: V() }; w.surf(q.u, q.y + 1.6, A); return A.p.addScaledVector(A.n, 0.13); }); upTo(c); const d = C().dyno, ch = d.charge; lift(p, 6);
      const f = C().phase === 'dyno' ? fly(null) : null; out.push({ charge: r3(ch), want: r3(0.78 + 0.42 * ch), range: f?.range, aimed: f?.aimed, handTravelAtTop: f?.apex?.moved, result: f?.result }); step(200); leave();
    }
    return out;
  }
  async function window_() {
    const out = [];
    for (const at of [0.2333, 0.2667, 0.35, 0.4, 0.5, 0.55, 0.5667, 0.2, null]) {
      fresh(); await stance('easy', 5); const t = pickTarget(1.05), r = jump(t.k, t.j, 1, at); const caught = r.result === 'catch';
      const inside = at != null && Math.abs(at - 0.4) <= 0.1501;
      out.push({ tapAt: at, target: t.j, gap: r3(t.d), result: r.result, tap: r.tap, caughtAt: r.at, offHold: r.offHold, holdNow: caught ? C().hands[t.k].hold?.i : null, phaseAfter: r.phase, ok: caught === inside });
      if (!caught) { step(10); out.at(-1).mode = G().modes.mode; for (let f = 0; f < 600 && C().phase !== 'idle'; f++) step(1); out.at(-1).end = C().phase; }
    }
    // an early tap spends the one chance: a second tap at the top does not save it
    fresh(); await stance('easy', 5); const t = pickTarget(1.05), id = press(1); aimThumb(id, t.k, gripOf(t.j)); lift(id); tapNow(); const r = fly(0.4);
    out.push({ tapAt: 'at launch, again at the top', result: r.result, tap: r.tap, ok: r.result === 'miss' });
    return out;
  }
  async function core() {
    const out = {};
    for (const c of [31, 30, 20]) {
      fresh(); await stance('easy', 5, { core: c }); const t = pickTarget(1.05), m0 = C().moves, p0 = C().pump, id = press(c > 30 ? 1 : 0.1); step(20);
      const d = C().dyno, blocked = d?.blocked ?? null, said = document.querySelector('#ovdyno .tx')?.textContent, coreCharge = C().core; if (c > 30) aimThumb(id, t.k, gripOf(t.j)); lift(id);
      const launched = C().phase === 'dyno', coreAfterLaunch = C().core, r = launched ? fly(0.4) : null; step(1);
      out['core' + c] = { blocked, said, launched, coreBefore: c, coreHeld: r3(coreCharge), coreAfterLaunch: r3(coreAfterLaunch), cost: r3(coreCharge - coreAfterLaunch), pumpBeforeLaunch: r?.pump, pumpAtCatch: r?.pumpAfter, pumpAdded: r && r3(r.pumpAfter - r.pump), result: r?.result ?? null, moves: C().moves - m0, hands: handsNow(), phase: C().phase, pumpP0: p0 };
    }
    return out;
  }
  async function cut() {
    const out = {};
    for (const [id, i] of [['easy', 5], ['mid', 5], ['hard', 5]]) {
      fresh(); await stance(id, i); const t = pickTarget(1.12); const r = jump(t.k, t.j, 1, 0.4); const loose = SIDES.map(k => C().feet[k].state), cuts = C().cuts; const pump = C().pump; step(90);
      out[id] = { angle: wall().b.angle, target: t.j, gap: r3(t.d), result: r.result, pumpAdded: r3(r.pumpAfter - r.pump), coreSpent: r3(100 - r.coreAfter), feetAtCatch: loose, cuts, cutsLater: C().cuts, feetLater: SIDES.map(k => C().feet[k].state), hands: handsNow(), phase: C().phase, pumpAtCatch: r3(pump), hipsUp: r3(C().pose.hips.y - wall().floor(C().pose.hips.x, C().pose.hips.z)) };
    }
    return out;
  }
  // a test pair: one hold is moved straight up the wall so that its grip is exactly `d` m from the right hand's grip
  function movePair(from, j, d) {
    const w = wall(), h = w.holds[j], keep = { u: h.u, y: h.y, pos: h.pos.clone(), n: h.n.clone(), t: h.t.clone() }, A = { p: V(), n: V(), t: V() };
    let lo = from.y, hi = from.y + 2;
    for (let it = 0; it < 30; it++) { const y = (lo + hi) / 2; w.surf(from.u, y, A); h.u = from.u; h.y = y; h.pos.copy(A.p); h.n.copy(A.n); h.t.copy(A.t); if (w.gripPos(h, 0, V()).distanceTo(C().hands.R.grip) < d) lo = y; else hi = y; }
    return () => { h.u = keep.u; h.y = keep.y; h.pos.copy(keep.pos); h.n.copy(keep.n); h.t.copy(keep.t); };
  }
  async function gap(d = 1.1) {
    const out = {};
    for (const [name, c] of [['full charge', 1], ['charge 0.8', 0.8], ['charge 0.55 (too short)', 0.55]]) {
      fresh(); await stance('easy', 3); const w = wall(), from = C().hands.R.hold, j = 7, undo = movePair(from, j, d), real = w.gripPos(w.holds[j], 0, V()).distanceTo(C().hands.R.grip);
      const r = jump('R', j, c, 0.4); step(40); out[name] = { gap: r3(real), fromHold: from.i, toHold: j, seen: r.seen, charge: r.charge, range: r.range, handTravel: r.apex?.moved, result: r.result, offHold: r.offHold, hands: handsNow(), phase: C().phase }; undo(); leave();
    }
    return out;
  }
  async function lead() {
    const out = {};
    fresh(); await stance('lead1', 18); window.__l1.stance(18, [0, 1, 2]); S().pump = 20; S().core = 100;
    let t = pickTarget(1.1), r = jump(t.k, t.j, 1, null), n = 0, minUp = 9, caughtPhase = r.phase; while (C().phase === 'catch' && n++ < 400) { step(1); minUp = Math.min(minUp, C().pose.hips.y - wall().floor(C().pose.hips.x, C().pose.hips.z)); }
    step(20); out.missAfterClips = { result: r.result, phaseAfterMiss: caughtPhase, hang: C().lead?.hang, falls: C().lead?.falls, catch: S().last.hang && { drop: r3(S().last.hang.drop), above: r3(S().last.hang.above), clip: S().last.hang.clip }, lowestHipsUp: r3(minUp), mode: G().modes.mode };
    fresh(); await enter('lead1'); window.__l1.stance(18, [0, 1, 2]); S().pump = 20; S().core = 100; t = pickTarget(1.1); r = jump(t.k, t.j, 1, 0.4); step(30);
    out.catchOnLead = { target: t.j, gap: r3(t.d), result: r.result, pumpAdded: r3(r.pumpAfter - r.pump), hands: handsNow(), phase: C().phase, clips: C().lead?.clips };
    fresh(); await enter('lead1'); window.__l1.stance(4, []); S().core = 100; t = pickTarget(1.1); r = jump(t.k, t.j, 1, null); let f = 0; while (G().modes.mode !== 'walk' && f++ < 900) step(1);
    out.missBeforeFirstClip = { result: r.result, phaseAfterMiss: r.phase, end: C().phase, mode: G().modes.mode };
    leave(); return out;
  }
  // desktop: Space charges, the mouse aims (no button), Space released jumps; a click or Space at the top catches. Mouse buttons never drag a hand meanwhile.
  async function space() {
    const out = {};
    for (const how of ['click', 'space', 'late click']) {
      fresh(); await stance('easy', 5); const g = G(), t = pickTarget(1.05), mouse = (type, x, y, o = {}) => send(type, 1, x, y, { pointerType: 'mouse', buttons: 0, button: -1, ...o });
      const s = g.worldToScreen(gripOf(t.j)(), g.camera).clone(); mouse('pointermove', s.x, s.y); kd('Space'); step(54); const d = C().dyno, seen = { state: d?.state, charge: r3(d?.charge), lead: d?.k, cand: d?.cand?.hold.i ?? null };
      mouse('pointerdown', s.x, s.y, { buttons: 1, button: 0 }); step(2); seen.handsWithButton = handsNow(); mouse('pointerup', s.x, s.y, { button: 0 }); step(1);
      ku('Space'); step(1); const launched = C().phase === 'dyno';
      const click = () => { mouse('pointerdown', s.x, s.y, { buttons: 1, button: 0 }); };
      const r = launched ? fly(how === 'late click' ? 0.6 : 0.4, how === 'space' ? () => { kd('Space'); ku('Space'); } : click) : null;
      if (how === 'click' && r?.result === 'catch') { mouse('pointermove', s.x + 30, s.y, { buttons: 1 }); step(4); seen.moveAfterCatchStillHeld = handsNow(); mouse('pointerup', s.x + 30, s.y, { button: 0 }); step(10); }
      out[how] = { ...seen, target: t.j, launched, result: r?.result, hands: handsNow(), phase: C().phase };
    }
    return out;
  }
  // two thumbs that move at once are still two dragged hands (G2); one thumb alone never charges
  async function twoThumbs() {
    const out = {};
    fresh(); await stance('easy', 5); const id = { L: ++pid, R: ++pid }; for (const k of SIDES) send('pointerdown', id[k], X(k), Y); step(2);
    for (let i = 1; i <= 8; i++) { send('pointermove', id.L, X('L') - 6 * i, Y); send('pointermove', id.R, X('R') + 6 * i, Y); step(1); } out.movedAtOnce = { dyno: C().dyno?.state ?? null, hands: handsNow() }; step(40); out.movedAtOnce.later = C().phase;
    lift(id); for (let f = 0; f < 600 && C().phase !== 'idle'; f++) step(1);
    fresh(); await stance('easy', 5); const one = ++pid; send('pointerdown', one, X('L'), Y); step(60); out.oneThumbStill = { dyno: C().dyno?.state ?? null, hands: handsNow() }; const two = ++pid; send('pointerdown', two, X('R'), Y); step(20); out.thenSecond = { dyno: C().dyno?.state ?? null, hands: handsNow() };
    lift({ L: one, R: two }); step(10); out.after = { phase: C().phase, hands: handsNow() };
    return out;
  }
  async function all() { return { charge: await charge(), reachEasy: await reach('easy', 5), reachHard: await reach('hard', 5, [0.5, 1]), window: await window_(), core: await core(), cut: await cut(), gap: await gap(), lead: await lead(), space: await space(), twoThumbs: await twoThumbs() }; }
  window.__g16a = { fresh, stance, press, aimThumb, lift, fly, jump, pickTarget, gripOf, movePair, tapNow, charge, reach, window: window_, core, cut, gap, lead, space, twoThumbs, all, leave };
})();
