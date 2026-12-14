// G14c checks (browser, ?debug; after climbDriver, climbChecks, g13Checks, g14Checks). Touches are dispatched PointerEvents.
// await __g14c.radius() | .touch() | .fallback() | .feet() | .keep() | .hips() | .flag() | .gone() | .rings() | .dyno() | .all()
(() => {
  const G = () => window.__game, C = () => G().climb, step = (n = 1) => G().step(n, 1 / 60), r3 = v => (v == null ? v : +(+v).toFixed(3)), SIDES = ['L', 'R'], KEY = 'peendiwa.v1';
  const V = () => new (G().THREE.Vector3)(), D = () => window.__climbDriver, F14 = () => window.__g14, q13 = () => window.__g13;
  const LIMBS = [['hand', 'L'], ['hand', 'R'], ['foot', 'L'], ['foot', 'R'], ['hips', 'H']];
  let pid = 9000;
  const send = (type, id, x, y, o = {}) => document.getElementById('c').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, ...o }));
  const mouse = (type, x, y, buttons, button = -1, shiftKey = false) => send(type, 1, x, y, { pointerType: 'mouse', buttons, button, shiftKey });
  const key = code => { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
  const pt = (kind, k) => D().grabPt(kind, k);
  const taken = src => { const c = C(); for (const k of SIDES) { if (c.hands[k].src === src) return 'hand ' + k; if (c.feet[k].src === src) return 'foot ' + k; } return c.grab.hipsHeld ? 'hips H' : null; };
  const stance = (id = 'easy', stop = 5) => F14().stance(id, stop);
  const rate = (sec = 1) => { const c = C(); c.S.pump = 20; for (const k of SIDES) c.hands[k].crimpT = 0; const p = c.pump; step(60 * sec); return (c.pump - p) / sec; };
  // a clean mid-wall stance with the body at rest
  async function ready(id = 'easy', stop = 5) { q13().fresh(); await window.__climbChecks.enter(id); q13().dial(id, 3); await stance(id, stop); step(60); return C(); }

  // the pick radius, each limb on its own (the others held aside): inside / outside by 1 px, finger 110, mouse 80
  async function radius() {
    const c = await ready(), out = [];
    for (const [kind, k] of LIMBS) {
      const others = [...SIDES.map(q => c.hands[q]), ...SIDES.map(q => c.feet[q])].filter(o => o !== (kind === 'hand' ? c.hands[k] : kind === 'foot' ? c.feet[k] : null));
      for (const o of others) o.src = 'aside';
      // the hips cannot be set aside this way, so the probe goes straight away from them
      const [x, y] = pt(kind, k), h = pt('hips', 'H'), l = Math.hypot(x - h[0], y - h[1]), ux = l ? (x - h[0]) / l : 0.6, uy = l ? (y - h[1]) / l : -0.8, q = (d, m) => { const r = c.grab.limbAt(x + d * ux, y + d * uy, m); return r ? r.kind + ' ' + r.k : null; };
      const row = { limb: kind + ' ' + k, touch109: q(109, false), touch111: q(111, false), mouse79: q(79, true), mouse81: q(81, true) };
      for (const o of others) o.src = null;
      out.push(row);
    }
    return out.map(r => { const me = r.limb; return { ...r, ok: r.touch109 === me && r.mouse79 === me && r.touch111 !== me && r.mouse81 !== me }; });
  }
  // a real touch on / near each limb takes that limb: at its own point and 20 px off it away from the nearest other limb (the mouse: with Shift held, F3)
  async function touch() {
    const c = await ready(), out = [];
    for (const mode of ['touch', 'mouse']) for (const [kind, k] of LIMBS) {
      await ready(); const [x0, y0] = pt(kind, k), others = LIMBS.filter(l => l[0] + l[1] !== kind + k).map(l => pt(...l));
      let best = [x0, y0], bc = -1; for (let a = 0; a < 16; a++) { const p = [x0 + 20 * Math.cos(a * Math.PI / 8), y0 + 20 * Math.sin(a * Math.PI / 8)], m = Math.min(...others.map(o => Math.hypot(o[0] - p[0], o[1] - p[1]))); if (m > bc) { bc = m; best = p; } }
      for (const [x, y] of [[x0, y0], best]) {
        const id = mode === 'mouse' ? 'mouseL' : ++pid;
        if (mode === 'mouse') mouse('pointerdown', x, y, 1, 0, true); else send('pointerdown', id, x, y);
        const g = C().S.last.grab; step(2);
        if (mode === 'mouse') mouse('pointermove', x + 9, y + 3, 1); else send('pointermove', id, x + 9, y + 3);
        step(2); const got = taken(id);
        if (mode === 'mouse') mouse('pointerup', x + 9, y + 3, 0, 0); else send('pointerup', id, x + 9, y + 3);
        step(20); out.push({ mode, want: kind + ' ' + k, off: r3(Math.hypot(x - x0, y - y0)), picked: g.kind + ' ' + g.k, dragged: got, released: taken(id) === null, ok: g.kind === kind && g.k === k && got === kind + ' ' + k });
      }
    }
    return { n: out.length, ok: out.filter(r => r.ok && r.released).length, bad: out.filter(r => !r.ok || !r.released) };
  }
  // nothing in range: left half / LMB = left hand, right half / RMB = right hand; a limb already held is not taken twice; a tap on a foot or the hips changes nothing
  async function fallback() {
    const c = await ready(), out = {}, L = D().clearPt('L'), R = D().clearPt('R'), a = ++pid, b = ++pid;
    send('pointerdown', a, ...L); out.farLeft = taken(a); send('pointerdown', b, ...R); out.farRight = taken(b); const d = ++pid; send('pointerdown', d, L[0] + 10, L[1]); out.secondLeftThumb = taken(d); send('pointerup', d, ...L); send('pointerup', a, ...L); send('pointerup', b, ...R); step(20);
    await ready(); const ml = D().clearPt('L', true), mr = D().clearPt('R', true);
    mouse('pointerdown', ...mr, 1, 0); out.lmbOnTheRightSideFar = taken('mouseL'); mouse('pointerup', ...mr, 0, 0); step(20);
    await ready(); mouse('pointerdown', ...ml, 2, 2); out.rmbOnTheLeftSideFar = taken('mouseR'); mouse('pointerup', ...ml, 0, 2); step(20);
    // two fingers on one foot: the second takes the next nearest free limb
    await ready(); const f = pt('foot', 'L'), p = ++pid, q = ++pid; send('pointerdown', p, ...f); const g1 = { ...C().S.last.grab }; send('pointerdown', q, ...f); const g2 = { ...C().S.last.grab }; out.twoFingersOnOneFoot = [g1.kind + ' ' + g1.k, g2.kind + ' ' + g2.k]; send('pointerup', q, ...f); send('pointerup', p, ...f); step(20);
    // taps
    const c2 = await ready(), before = () => JSON.stringify([SIDES.map(k => [c2.feet[k].state, c2.feet[k].tech, c2.feet[k].hold?.i]), r3(c2.S.shift.u), r3(c2.S.shift.y), c2.cuts]), s0 = before();
    for (const l of [['foot', 'L'], ['foot', 'R'], ['hips', 'H']]) { const id = ++pid, p0 = pt(...l); send('pointerdown', id, ...p0); step(12); send('pointermove', id, p0[0] + 3, p0[1] + 2); step(3); send('pointerup', id, p0[0] + 3, p0[1] + 2); step(10); }
    out.tapsChangeNothing = before() === s0;
    return out;
  }
  // a foot dragged onto a foothold edges, onto blank rock smears, onto a hold at hip height hooks; the camera looks down 8 deg meanwhile
  async function feet() {
    const out = {};
    let c = await ready('easy', 7); let t = F14().beside('L', 0); const pitch = () => { const f = V(); G().camera.getWorldDirection(f); return Math.asin(f.y) * 180 / Math.PI; };
    const w = () => C().walls[C().id], p0 = pitch(); const p = F14().lift('L'); step(90); const tilt = r3(p0 - pitch()); send('pointerup', p.id, p.x, p.y); step(90); out.camera = { downWhileDragged: tilt, back: r3(p0 - pitch()) };
    c = await ready('easy', 7); t = F14().beside('L', 0); const hold = w().holds[t.i]; out.edge = { want: t.i, ...F14().dragFoot('L', () => c.footPt(hold, 0, V())) };
    c = await ready('easy', 4); const s = F14().blanks('L')[0]; out.smear = F14().dragFoot('L', () => s.p);
    q13().fresh(); const h = await F14().hookStance('hard'); c = C(); step(60); out.hook = { want: h.i, side: h.k, ...F14().dragFoot(h.k, () => c.footPt(c.walls.hard.holds[h.i], h.s, V()), { after: 40 }) };
    return out;
  }
  // move hand k to hold i with a real drag
  async function moveHand(k, i) { const c = C(); c.S.pump = 10; c.S.core = 100; const ok = await D().dragTo(k, () => { const v = c.holdScreen(i, 0); return [v.x, v.y]; }, 0, { pxPerFrame: 10, settle: 12 }); step(20); return ok && c.hands[k].hold.i === i; }
  // a foot the player set stays put for 2 hand moves; the third gives it back to auto-feet
  async function keep() {
    const out = [];
    for (const [id, stop, how] of [['easy', 7, 'edge'], ['easy', 4, 'smear']]) {
      const c = await ready(id, stop), k = 'L', w = c.walls[id];
      if (how === 'edge') { const t = F14().beside(k, 0); F14().dragFoot(k, () => c.footPt(w.holds[t.i], 0, V())); } else { const s = F14().blanks(k)[0]; F14().dragFoot(k, () => s.p); }
      const F = c.feet[k], at = F.pos.clone(), row = { how, placed: [F.state, F.tech, F.hold?.i ?? null], moves: [] };
      // the right hand goes back and forth between two holds it can reach: every grip is a new hold, so a hand move
      const R = c.hands.R, here = R.hold.i, sh = c.shoulder('R');
      const alt = w.holds.filter(o => o.i !== here && o.i !== c.hands.L.hold.i && w.gripPos(o, 0, V()).distanceTo(sh) < 0.72).sort((a, b) => Math.abs(a.y - w.holds[here].y) - Math.abs(b.y - w.holds[here].y))[0];
      if (!alt) { out.push({ ...row, fail: 'no second hold in reach' }); continue; }
      for (let n = 1; n <= 3; n++) { const ok = await moveHand('R', n % 2 ? alt.i : here); row.moves.push({ n, gripped: ok, foot: [F.state, F.tech, F.hold?.i ?? null], movedCm: r3(F.pos.distanceTo(at) * 100) }); }
      row.ok = row.moves[0].foot[0] === 'set' && row.moves[1].foot[0] === 'set' && row.moves[1].movedCm < 0.5 && row.moves[2].foot[0] === 'auto' && row.moves.every(m => m.gripped);
      out.push(row);
    }
    return out;
  }
  // drag the hips by (dx, dy) px, hold, optionally let go
  function dragHips(dx, dy, o = {}) {
    const id = ++pid; let [x, y] = pt('hips', 'H'); send('pointerdown', id, x, y); if (C().S.last.grab.kind !== 'hips') throw new Error('did not take the hips');
    const n = Math.ceil(Math.hypot(dx, dy) / 4) || 1; for (let i = 1; i <= n; i++) { send('pointermove', id, x + dx * i / n, y + dy * i / n); step(1); } step(o.settle ?? 20);
    if (!o.hold) { send('pointerup', id, x + dx, y + dy); step(4); }
    return id;
  }
  // hips drag: 1:1 within the arms' room, never past the lean range; hips-in over the placed feet (pump x0.5) and off beside them; stays after release; the next hand move takes the hips back to the stance without a jump
  async function hips() {
    const out = {};
    let c = await ready('mid', 5); const w = c.walls.mid, hipsS = () => { const p = pt('hips', 'H'); return { x: p[0], y: p[1] }; };
    const hands = () => SIDES.map(k => [c.hands[k].state, c.hands[k].hold?.i].join()).join('|'), h0 = hands();
    const a = hipsS(); const id = dragHips(18, 6, { hold: true }); const b = hipsS(); out.oneToOne = { pointer: [18, 6], hipsMoved: [r3(b.x - a.x), r3(b.y - a.y)], shift: [r3(c.S.shift.u), r3(c.S.shift.y)] }; send('pointerup', id, 0, 0); step(60); const d = hipsS(); out.staysAfterRelease = [r3(d.x - b.x), r3(d.y - b.y)];
    c = await ready('mid', 5); const far = []; for (const [dx, dy] of [[400, 0], [-800, 0], [0, 600], [0, -900]]) { const i2 = dragHips(dx, dy, { hold: true }); const arms = SIDES.map(k => r3(c.shoulder(k).distanceTo(c.hands[k].grip))); far.push({ dx, dy, shift: r3(Math.hypot(c.S.shift.u, c.S.shift.y)), arms }); send('pointerup', i2, 0, 0); step(4); } out.farDrags = far; out.handsStay = hands() === h0;
    c = await ready('mid', 5); out.tracking = []; for (const [dx, dy] of [[10, 0], [-10, 0], [0, 6], [0, -12]]) { const c1 = await ready('mid', 7), s0 = hipsS(), i3 = dragHips(dx, dy, { hold: true }), s1 = hipsS(); out.tracking.push({ pointer: [dx, dy], hips: [r3(s1.x - s0.x), r3(s1.y - s0.y)] }); send('pointerup', i3, 0, 0); step(4); void c1; }
    // hips-in: left foot placed by a drag, hips dragged until they are over the feet, then well beside them
    c = await ready('mid', 7); const t = F14().beside('L', 0); F14().dragFoot('L', () => c.footPt(c.walls.mid.holds[t.i], 0, V())); step(40);
    const span = () => { const u = SIDES.map(k => w.uy(c.feet[k].pos).u); return [Math.min(...u), Math.max(...u)]; };
    const pxPerM = () => { const g = G(), p = c.pose.hips.clone(), q = p.clone().addScaledVector(w.right, 0.1); return (g.worldToScreen(q, g.camera).x - g.worldToScreen(p, g.camera).x) * 10; };
    const to = u => { for (let n = 0; n < 2; n++) { dragHips((u - c.S.hu) * pxPerM(), 0, { settle: 20 }); step(20); } };
    for (const k of SIDES) c.hands[k].hold = { ...c.hands[k].hold, type: 'tufa' };   // the pump rate is read off a hold that does not rest or shake
    const [lo, hi] = span(); to((lo + hi) / 2); const inR = rate(); const inside = { hips: c.cog.hips, hu: r3(c.S.hu), feet: span().map(r3), states: SIDES.map(k => [c.feet[k].state, r3(w.uy(c.feet[k].pos).u)].join(' ')), phase: c.phase, f: { ...c.cog.f }, word: c.tech.join('+') };
    const [l2] = span(); to(l2 - 0.24); /* past the 0.15 window, not so far that the placed leg lets go */ const outR = rate(); const beside = { hips: c.cog.hips, hu: r3(c.S.hu), feet: span().map(r3), states: SIDES.map(k => [c.feet[k].state, r3(w.uy(c.feet[k].pos).u)].join(' ')), phase: c.phase, f: { ...c.cog.f } };
    out.hipsIn = { inside, beside, ratePerSec: [r3(outR), r3(inR)], ratio: r3(inR / outR) };
    // the next hand move
    c = await ready('mid', 5); dragHips(-30, 0, { settle: 30 }); const shifted = r3(Math.hypot(c.S.shift.u, c.S.shift.y)); const here = c.hands.R.hold.i, sh = c.shoulder('R'), alt = c.walls.mid.holds.filter(o => o.i !== here && o.i !== c.hands.L.hold.i && c.walls.mid.gripPos(o, 0, V()).distanceTo(sh) < 0.7)[0];
    let prev = c.pose.hips.clone(), jump = 0; const orig = G().step; G().step = (n = 1, dt = 1 / 60) => { for (let i = 0; i < n; i++) { orig(1, dt); jump = Math.max(jump, c.pose.hips.distanceTo(prev)); prev.copy(c.pose.hips); } }; const moved = await moveHand('R', alt.i); G().step = orig;
    out.nextHandMove = { shiftedBefore: shifted, gripped: moved, shiftAfter: r3(Math.hypot(c.S.shift.u, c.S.shift.y)), maxHipStepCm: r3(jump * 100) };
    return out;
  }
  // flag: drag the right foot out to its side, drag the hips: the flag counts for the opposite hand (pump x0.6)
  async function flag() {
    const c = await ready('mid', 5), w = c.walls.mid, o = { p: V(), n: V(), t: V() }; const P = () => { w.surf(c.S.hu + 0.5, c.S.hy - 0.5, o); return o.p.clone().addScaledVector(o.n, 0.2); };
    const drag = F14().dragFoot('R', P, { after: 40 }); c.S.lastGrip = 'L'; dragHips(-14, 0, { settle: 30 }); step(30);
    const on = { flag: c.cog.flag, hips: c.cog.hips, f: { ...c.cog.f }, word: c.tech.join('+') }, flagged = rate();
    const F = c.feet.R; F.state = 'auto'; F.tech = null; F.t = 1; F.cool = 5; c.feet.L.state = 'auto'; c.feet.L.tech = null; step(2); const plain = rate();
    return { drag, on, ratePerSec: [r3(plain), r3(flagged)], ratio: r3(flagged / plain) };
  }
  async function gone() {
    const c = await ready('mid', 5), s = () => JSON.stringify([SIDES.map(k => [c.hands[k].state, c.hands[k].hold?.i, c.feet[k].state]), c.phase]), s0 = s(); key('KeyF'); step(60);
    return { pebble: !!document.getElementById('climbfeet'), anyFeetPebble: [...document.querySelectorAll('button')].some(b => /^(Feet|วางเท้า)$/.test(b.getAttribute('aria-label') || '')), keyF: s() === s0 ? 'nothing' : 'changed', modeApi: ['footMode', 'setFootMode'].filter(k => k in c) };
  }
  const shown = e => !!e && e.style.display !== 'none';
  const ringsNow = () => { const ov = document.getElementById('grabrings'); return shown(ov) ? ['gpL', 'gpR', 'gpH'].filter(i => shown(document.getElementById(i))) : []; };
  const ringErr = () => [['gpL', 'foot', 'L'], ['gpR', 'foot', 'R'], ['gpH', 'hips', 'H']].map(([i, kind, k]) => { const m = document.getElementById(i).getAttribute('transform').match(/translate\(([-\d.]+) ([-\d.]+)/), p = pt(kind, k); return r3(Math.hypot(m[1] - p[0], m[2] - p[1])); });
  const store = f => { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); f(s); localStorage.setItem(KEY, JSON.stringify(s)); };
  // rings: both feet and the hips on the first 3 climbs, none after; the journal setting keeps them; a dragged foot hides its ring, the hips ring stays while the hips are dragged
  async function rings() {
    const out = { climbs: [] }; store(s => { delete s.ringClimbs; delete s.keepRings; });
    for (let n = 1; n <= 5; n++) { await window.__climbChecks.enter('easy'); step(30); out.climbs.push({ n, rings: ringsNow(), offPx: n === 1 ? ringErr() : undefined }); }
    await window.__climbChecks.enter('easy'); await stance('easy', 4); step(30);
    let id = dragHips(10, 4, { hold: true }); out.after3_hipsDragged = ringsNow(); send('pointerup', id, 0, 0); step(4); out.after3_released = ringsNow();
    // the setting, from the journal
    C().S.phase = 'exit'; C().S.t = 1; step(30); const J = G().journal; J.hideSent(); J.show(); const btn = () => J.el.querySelector('[data-k="r"]'); const label = [btn().textContent]; btn().click(); label.push(btn().textContent); J.hide(); out.setting = { label, saved: JSON.parse(localStorage.getItem(KEY)).keepRings };
    await window.__climbChecks.enter('easy'); step(30); out.keptRings = ringsNow(); await stance('easy', 4); step(30);
    const p = F14().lift('L'); step(3); out.footDragged = ringsNow(); send('pointerup', p.id, p.x, p.y); step(20);
    store(s => { s.keepRings = false; s.ringClimbs = 0; }); await window.__climbChecks.enter('easy'); step(30); C().S.phase = 'exit'; C().S.t = 1; step(30); out.goneWhenWalking = ringsNow();
    return out;
  }
  // two still thumbs ON the two hands charge the dyno; far from every limb they do too; on two feet they do not
  async function dyno() {
    const out = {};
    for (const [name, pts] of [['onHands', () => [pt('hand', 'L'), pt('hand', 'R')]], ['farFromLimbs', () => [D().clearPt('L'), D().clearPt('R')]], ['onFeet', () => [pt('foot', 'L'), pt('foot', 'R')]]]) {
      await ready('easy', 5); const q = pts(), ids = [++pid, ++pid]; q.forEach((p, i) => send('pointerdown', ids[i], ...p)); step(40);
      out[name] = { dyno: C().dyno?.state ?? null, charge: r3(C().dyno?.charge), hands: SIDES.map(k => C().hands[k].state), feet: SIDES.map(k => C().feet[k].state) }; q.forEach((p, i) => send('pointerup', ids[i], ...p)); step(30); out[name].after = C().phase;
    }
    // with the hips shifted the jump still launches from where the body is
    await ready('easy', 5); dragHips(20, 0, { settle: 30 }); const q = [pt('hand', 'L'), pt('hand', 'R')], ids = [++pid, ++pid]; q.forEach((p, i) => send('pointerdown', ids[i], ...p)); step(30);
    const before = C().pose.hips.clone(); send('pointermove', ids[1], q[1][0], q[1][1] - 60); step(1); send('pointerup', ids[0], ...q[0]); send('pointerup', ids[1], q[1][0], q[1][1] - 60); step(1);
    out.afterHipsDrag = { phase: C().phase, firstFrameHipStepCm: r3(C().pose.hips.distanceTo(before) * 100), shift: r3(Math.hypot(C().S.shift.u, C().S.shift.y)) }; step(200);
    return out;
  }
  async function all() { const out = {}; for (const f of [radius, touch, fallback, feet, keep, hips, flag, gone, rings, dyno]) { try { out[f.name] = await f(); } catch (e) { out[f.name] = { error: String(e.stack || e) }; } } return out; }
  window.__g14c = { radius, touch, fallback, feet, keep, hips, flag, gone, rings, dyno, all, dragHips, ready };
})();
