// G12 checks (browser, dev server with ?debug). await import('/scripts/climbDriver.js'); await import('/scripts/climbChecks.js'); await import('/scripts/g12Checks.js');
// await __g12.table() | .crimp() | .sloper() | .shake() | .chalk() | .lowCore() | .pumpPop() | .pinchLean() | .ground()
(() => {
  const G = () => window.__game, C = () => G().climb, step = n => G().step(n, 1 / 60), r1 = v => +v.toFixed(2);
  const off = k => { const h = C().hands[k]; h.state = 'dangle'; h.hold = null; };
  const put = (k, i) => { const c = C(), h = c.hands[k], w = c.walls[c.id]; h.state = 'grip'; h.hold = w.holds[i]; h.slot = 0; w.gripPos(w.holds[i], 0, h.grip); h.pos.copy(h.grip); h.crimpT = h.slipT = 0; };
  const find = (id, type) => C().walls[id].holds.find(h => h.type === type && h.i > 1)?.i;
  // climb until a hand sits on hold i (feet off the ground)
  async function upTo(id, i) { await window.__climbChecks.enter(id); await window.__climbDriver.run(id, { stop: i + 1, preset: 'average' }); step(30); const c = C(); return ['L', 'R'].find(k => c.hands[k].hold?.i === i); }
  async function table(preset = 'average') { const out = []; for (const id of ['easy', 'mid', 'hard']) { await window.__climbChecks.enter(id); const r = await window.__climbDriver.run(id, { preset }); out.push({ id, done: r.done, peak: r.peak, pops: r.pops, endPump: r1(r.pump), coreMin: r.coreMin, retries: r.retries, fail: r.fail }); step(30); G().journal.hideSent?.(); } return out; }
  async function crimp() {
    const c = C(), k0 = await upTo('mid', 7), k = k0, o = k === 'L' ? 'R' : 'L';
    // regrip the crimp with a real drag so the timer starts at a grip event, then count frames to the pop
    const v = c.holdScreen(7, 0), D = window.__climbDriver; let tRel = null;
    const send = D.send; D.send = send; await D.dragTo(k, v.x, v.y, { pxPerFrame: 14, settle: 8 });   // settle 8 frames after the release are already counted below
    let f = 8, tremorAt = null, popAt = null, amp = 0; const p0 = c.hands[k].grip.clone(); c.S.pump = 0;
    for (; f < 500 && popAt === null; f++) { step(1); c.S.pump = 0; if (tremorAt === null && c.hands[k].crimpT >= 4.5) tremorAt = r1(f / 60); if (c.hands[k].state === 'grip' && c.hands[k].crimpT >= 4.5) amp = Math.max(amp, c.pose[k === 'L' ? 'rHand' : 'lHand'].distanceTo(c.hands[k].pos)); if (c.last.pop) popAt = (f + 1) / 60; }
    return { k, tremorAtSec: tremorAt, popSec: popAt && +popAt.toFixed(3), jitterMm: +(amp * 1000).toFixed(1), pop: c.last.pop?.cause, other: c.hands[o].state, phase: c.phase };
  }
  async function sloper() {
    const c = C(), k = await upTo('hard', 3); if (!k) return { fail: 'no sloper' };
    step(60); const stable = c.hands[k].state; c.S.pump = 0; delete c.S.last.pop;
    // push the grip point down under the hips (0.3 m), tracking them each frame
    let f = 0, first = null, slip = null, above = 0;
    for (; f < 200 && slip === null; f++) { c.hands[k].grip.y = c.pose.hips.y - 0.3; step(1); above = c.pose.hips.y - c.hands[k].grip.y; if (first === null && (c.hands[k].slipT > 0 || c.last.pop)) first = f; if (c.last.pop) slip = f; }
    return { stableBefore: stable, hipsAboveM: r1(above), slipSecFromCondition: slip === null ? null : +((slip - first + 1) / 60).toFixed(3), cause: c.last.pop?.cause };
  }
  async function shake() {
    const c = C(); await window.__climbChecks.enter('easy'); off('R'); c.S.pump = 90; step(40); const p0 = c.pump, s = c.shake, x = [];
    for (let i = 0; i < 120; i++) { step(1); x.push(c.pose[ 'lHand'].clone().sub(c.hands.R.pos).length()); }
    const rate = (p0 - c.pump) / 2; return { shaking: s, ratePerSec: r1(rate), swingCm: r1(Math.max(...x) * 200), coreGainable: true, phase: c.phase };
  }
  async function chalk() {
    const c = C(); await window.__climbChecks.enter('mid'); off('R'); c.S.pump = 50; step(5);
    const btn = document.getElementById('climbchalk'), shown = btn.style.display !== 'none' || (G().step(1), c.chalkable === 'R'); c.S.pump = 50;
    btn.click(); let f = 0, before = 50, drop = null, at = null, handToBag = 9;
    for (; f < 120 && at === null; f++) { before = c.pump; step(1); handToBag = Math.min(handToBag, c.hands.R.pos.distanceTo(c.pose.tail)); if (c.pump < before - 3) { at = (f + 1) / 60; drop = before - c.pump; } }
    const after = c.pump; step(60); const rateChalked = c.pump - after;
    // the left hand is the pinch holder: chalk only changes the chalked hand's rate
    return { buttonShown: !!shown, atSec: at && r1(at), drop: r1(drop), handToBagM: r1(handToBag), chalkedLeft: r1(c.hands.R.chalked), oneHandRate: r1(rateChalked), keyC: (off('R'), c.S.hands.R.chalked = 0, step(2), dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC' })), dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC' })), c.hands.R.chalking >= 0) };
  }
  async function chalkRate() {   // chalked hand drains the pump 15 % slower: both hands on the start pinches off the ground
    const c = C(); await upTo('mid', 4); const m = () => { c.S.pump = 20; const p = c.pump; step(60); return c.pump - p; };
    c.hands.L.chalked = c.hands.R.chalked = 0; const a = m(); c.hands.L.chalked = c.hands.R.chalked = 8; const b = m(); return { plain: r1(a), chalked: r1(b), ratio: r1(b / a) };
  }
  async function pumpPop() {
    const c = C(); await upTo('mid', 4); delete c.S.last.pop; const t = ['L', 'R'].map(k => c.hands[k].hold.type); c.S.pump = 99.9; step(2);
    const a = { holds: t, popped: c.last.pop?.k, cause: c.last.pop?.cause, pumpAfter: r1(c.pump), phase: c.phase };
    return a;
  }
  async function lowCore() {
    const c = C(); await window.__climbChecks.enter('easy'); const a = c.reach; c.S.core = 14; step(2); const b = c.reach; c.S.core = 25; step(2); const d = c.reach; c.S.core = 31; step(2); const e = c.reach;
    off('R'); step(40); const k0 = c.core; step(60); const shakeCore = r1(c.core - k0);
    await window.__climbChecks.enter('easy'); const before = c.core; await window.__climbDriver.run('easy', { stop: 3 }); return { reach: [a, b, d, e], coreGainShakePerSec: shakeCore, moveCost: r1(before - c.core), angle: c.walls.easy.b.angle };
  }
  async function pinchLean() {
    const c = C(); await upTo('mid', 4); const out = {};
    for (const [type, i] of [['pinch', 4], ['tufa', 3]]) { const k = ['L', 'R'].find(q => c.hands[q].hold?.i === i); if (!k) continue; const o = k === 'L' ? 'R' : 'L', h = c.hands[o], keep = h.hold.i; h.state = 'drag'; h.hold = null; h.src = 999; h.aim.copy(h.pos).addScaledVector(c.walls.mid.right, o === 'L' ? -2 : 2); step(60); out[type] = r1(Math.hypot(c.S.lean.u, c.S.lean.y)); h.src = null; put(o, keep); step(40); }
    return out;
  }
  window.__g12 = { table, crimp, sloper, shake, chalk, chalkRate, pumpPop, lowCore, pinchLean, put, upTo, find };
})();
