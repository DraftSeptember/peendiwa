// G15a checks (browser, dev server with ?debug). await import('/scripts/climbDriver.js'); ('/scripts/climbChecks.js'); ('/scripts/g12Checks.js'); ('/scripts/g13Checks.js'); ('/scripts/g14Checks.js'); ('/scripts/g15Checks.js')
// await __g15.xp() | .levels() | .effects() | .tiers() | .daily() | .perks() | .corrupt() | .oldSave() | .hubRun() | .sectorRun() | .overlap() | .journal()
// __g15.profile({finger: 5}) writes a save with those levels (for the screenshots).
(() => {
  const G = () => window.__game, C = () => G().climb, step = n => G().step(n, 1 / 60), r3 = v => +(+v).toFixed(3), KEY = 'peendiwa.v1', SIDES = ['L', 'R'];
  const V = () => new (G().THREE.Vector3)(), q13 = () => window.__g13, q14 = () => window.__g14;
  const data = () => q13().data(), write = o => localStorage.setItem(KEY, JSON.stringify(o));
  const enter = id => window.__climbChecks.enter(id);
  const leave = () => { if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); } G().journal.hideSent(); };
  const off = k => { const h = C().hands[k]; h.state = 'dangle'; h.hold = null; h.src = null; };
  const put = (k, i, s) => q13().put(k, i, s);
  const find = (id, type) => C().walls[id].holds.find(h => h.type === type && h.i > 1)?.i;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const xpFor = n => { let s = 0; for (let k = 2; k <= n; k++) s += 40 * k; return s; };
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  // a save with the given attribute levels; extra = {day: {...}, callus, keys of the save}
  function profile(lv = {}, { day: dd = {}, callus = 0, ...keep } = {}) {
    write({ hintsOver: true, music: false, progress: { xp: Object.fromEntries(['finger', 'endurance', 'flex', 'read'].map(a => [a, xpFor(lv[a] || 1)])), callus, day: { date: day(), pops: 0, grips: 0, sessions: 0, ...dd } }, ...keep });
    C().refresh();
  }
  const P = () => data().progress;
  const xpOf = a => P()?.xp?.[a] || 0;
  async function start(id, lv, extra) { leave(); profile(lv, extra); await enter(id); step(2); }
  // climb part way with the driver (off the ground)
  async function up(id, stop, lv, extra) { await start(id, lv, extra); await window.__climbDriver.run(id, { stop, preset: 'average' }); step(40); C().S.pump = 10; }

  // ---------- XP per event type
  async function xp() {
    const out = {};
    // grips: one driver climb; each new hold taken by a hand = 1, crimp / pinch / pocket 2
    for (const id of ['mid', 'hard']) {
      await start(id); const r = await window.__climbDriver.run(id, { stop: 8, preset: 'average', log: true }); const types = r.log.map(m => C().walls[id].holds[m[1]].type), hard = t => ['crimp', 'pinch', 'pocket'].includes(t);
      out['grips ' + id] = { moves: types, expect: types.reduce((s, t) => s + (hard(t) ? 2 : 1), 0), finger: xpOf('finger'), dayGrips: [P().day.grips, types.filter(t => t === 'crimp' || t === 'pocket').length] };
    }
    // time on the wall: 25 s hanging off the ground, then leave (the rest is flushed): seconds / 10
    await up('easy', 6, {}, {}); leave(); await up('easy', 6); const e0 = xpOf('endurance'), t0 = C().S.wallT; for (let f = 0; f < 1500; f++) { step(1); C().S.pump = 0; }
    const mid = xpOf('endurance'); leave(); out.wall = { hungSec: 25, xpDuring: r3(mid - e0), xpAfterLeaving: r3(xpOf('endurance') - e0), expectAbout: r3((25 + t0) / 10) };
    // standing on the ground at the start: nothing
    await start('easy'); const onG = C().feet.L.pos.y - C().walls.easy.floor(C().feet.L.pos.x, C().feet.L.pos.z); step(600); leave(); out.startStance = { footAboveFloor: r3(onG), endurance: r3(xpOf('endurance')) };
    // flexibility: seconds in a technique / 5
    await up('mid', 5, {}, { mastery: {} }); const f0 = xpOf('flex'), s0 = C().S.techT; const w = C().walls.mid;
    const asSet = k => { const F = C().feet[k]; F.state = 'set'; F.tech = 'edge'; F.t = 1; };
    let n = 0; for (let f = 0; f < 600; f++) { asSet('L'); asSet('R'); step(1); C().S.pump = 0; if (C().cog.hips) n++; } leave(); out.hipsIn = { sec: r3(n / 60), flexXp: r3(xpOf('flex') - f0), expect: r3((n / 60 + s0) / 5) };
    await up('mid', 5); const f1 = xpOf('flex'); for (let f = 0; f < 600; f++) { step(1); C().S.pump = 0; } leave(); out.autoFeet = { flexXp: r3(xpOf('flex') - f1) };
    // a high foot: a real drag of a foot onto a hold at hip height; once per hold per attempt
    const h = await q14().hook('hard'); out.highFoot = { drag: h.drag, flexAfter: null };
    {
      leave(); profile(); await q14().stance('hard', h.stop); const c = C(), wl = c.walls.hard; const hold = wl.holds[h.footHold]; q14().mode(true); step(60); const before = xpOf('flex'), tt = c.S.techT;
      const slot = h.drag.hold === hold.i ? 0 : 0; const a = q14().dragFoot(h.side, () => c.footPt(hold, slot, V()), { after: 20 }); const one = xpOf('flex'); c.feet[h.side].state = 'auto'; c.feet[h.side].tech = null; step(20);
      const b = q14().dragFoot(h.side, () => c.footPt(hold, slot, V()), { after: 20 }); out.highFoot = { first: a, second: b, xpFirst: r3(one - before), xpSecond: r3(xpOf('flex') - one), note: 'second may include seconds/5 only if 5 s passed in the hook' }; leave();
    }
    // route reading: a fall after a move = 3; a fall without any move = 0
    await up('easy', 4, {}, { mastery: {} }); const rd0 = xpOf('read'); off('L'); off('R'); step(40); out.fall = { phase: C().phase, readXp: r3(xpOf('read') - rd0) }; for (let f = 0; f < 400 && C().phase !== 'idle'; f++) step(1);
    await start('easy'); off('L'); off('R'); step(40); out.fallNoMove = { phase: C().phase, readXp: r3(xpOf('read')) }; for (let f = 0; f < 400 && C().phase !== 'idle'; f++) step(1);
    // a hold newly Dialed-in = 2: mastery 2 on every hold, one move (three holds get their third attempt: both starts + the new one)
    const two = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, 2]));
    await start('easy', {}, { mastery: { easy: two } }); await window.__climbDriver.run('easy', { stop: 3, preset: 'average' }); out.dialed = { counts: [0, 1, 2].map(i => data().mastery.easy[i]), readXp: r3(xpOf('read')), expect: 6 };
    leave(); await start('easy', {}, { mastery: { easy: two }, tickMarks: { easy: [{ h: 0 }, { h: 1 }, { h: 2 }] } }); await window.__climbDriver.run('easy', { stop: 3, preset: 'average' }); out.dialedTicked = { readXp: r3(xpOf('read')) }; leave();
    return out;
  }
  // level-up at 40 x n: one XP short stays, the full amount goes up
  async function levels() {
    const out = [];
    for (let n = 2; n <= 10; n++) {
      profile(); const p = P(); p.xp.finger = xpFor(n) - 1; write({ ...data(), progress: p }); C().refresh(); const a = C().mod.lv.finger; p.xp.finger = xpFor(n); write({ ...data(), progress: p }); C().refresh(); out.push({ level: n, step: 40 * n, total: xpFor(n), below: a, at: C().mod.lv.finger });
    }
    profile(); const p = P(); p.xp.finger = 1e6; write({ ...data(), progress: p }); C().refresh(); out.push({ cap: C().mod.lv.finger });
    profile(); return out;
  }

  // ---------- effects at level 1 and 5
  const dial = id => ({ mastery: { [id]: Object.fromEntries(C().walls[id].holds.map(h => [h.i, 3])) } });
  function rate(sec = 1) { const c = C(); c.S.pump = 20; for (const k of SIDES) c.hands[k].crimpT = c.hands[k].slipT = 0; const p = c.pump; step(60 * sec); return (c.pump - p) / sec; }
  // both hands on holds of one type (the second on the same hold), off the ground
  async function onType(id, type, lv, extra) {
    const i = find(id, type); await up(id, Math.min(i + 1, C().walls[id].holds.length - 1), lv, extra); const k = SIDES.find(k => C().hands[k].hold?.i === i) || 'L', o = k === 'L' ? 'R' : 'L';
    put(k, i, 0); off(o); step(2); const h = C().hands[o]; h.state = 'drag'; h.src = 999; h.aim.copy(h.pos); step(20); return { i, k };
  }
  async function pumpFinger() {
    const out = {};
    for (const [id, type] of [['hard', 'crimp'], ['mid', 'pinch'], ['mid', 'tufa']]) {
      const i = find(id, type); if (i === undefined) continue; const r = {};
      for (const n of [1, 5]) { await onType(id, type, { finger: n }, dial(id)); r['L' + n] = r3(rate(1)); }
      out[type] = { ratePerSec: r, ratio: r3(r.L5 / r.L1), expect: type === 'tufa' ? 1 : 0.88 };
    }
    return out;
  }
  async function popTime() {
    const out = {};
    for (const [name, mast] of [['Unknown', false], ['Dialed-in', true]]) for (const n of [1, 5]) {
      const i = find('hard', 'crimp'); await up('hard', i + 1, { finger: n }, mast ? dial('hard') : {}); const c = C(); c.S.tier[i] = mast ? 3 : 0;
      const k = SIDES.find(k => c.hands[k].hold?.i === i) || 'L'; delete c.S.last.pop; put(k, i, 0); c.S.pump = 0; let f = 0; for (; f < 600 && !c.last.pop; f++) { step(1); c.S.pump = 0; }
      out[`${name} L${n}`] = { popSec: r3(f / 60), cause: c.last.pop?.cause };
    }
    leave(); return out;
  }
  async function endurance() {
    const out = {};
    for (const n of [1, 5]) {
      await start('easy', { endurance: n }); const c = C(), r = { coreAtStart: c.core, coreMax: c.coreMax }; off('R'); c.S.core = 50; c.S.pump = 90; step(40); const p = c.pump, q = c.core; step(60); r.shakePerSec = r3(p - c.pump); r.coreGain = r3(c.core - q); c.S.core = c.coreMax - 1; step(60); r.coreCapped = r3(c.core); out['L' + n] = r;
    }
    leave(); return out;
  }
  async function flex() {
    const out = {};
    for (const n of [1, 5]) {
      await up('mid', 5, { flex: n }, dial('mid')); const c = C(), w = c.walls.mid, r = { reach: r3(c.reach) }; c.S.core = 10; step(2); r.lowCoreReach = r3(c.reach); c.S.core = 80; step(2);
      // how far a dragged hand really gets from its shoulder
      const h = c.hands.R; h.state = 'drag'; h.hold = null; h.src = 999; let far = 0; for (let f = 0; f < 90; f++) { h.aim.copy(c.shoulder('R')); h.aim.y += 2; step(1); c.S.pump = 0; far = Math.max(far, h.pos.distanceTo(c.shoulder('R'))); } r.handFarthest = r3(far); h.src = null;
      // hips-in window: both placed feet to the left of the hips, the gap between the hips and the nearer foot swept
      await up('mid', 5, { flex: n }, dial('mid')); const cc = C(); const asSet = k => { const F = cc.feet[k]; F.state = 'set'; F.tech = 'edge'; F.t = 1; };
      asSet('L'); asSet('R'); step(30); let edge = null;
      for (let g = 0.1; g <= 0.26 && edge === null; g += 0.002) {
        for (const k of SIDES) { asSet(k); const F = cc.feet[k], u = cc.S.hu - g - (k === 'L' ? 0.05 : 0); F.pos.addScaledVector(w.right, u - w.uy(F.pos).u); }
        cc.S.pump = 0; step(1); const near = cc.S.hu - Math.max(...SIDES.map(k => w.uy(cc.feet[k].pos).u)); if (!cc.cog.hips) edge = near;
      }
      r.hipsWindowM = edge === null ? null : r3(edge); out['L' + n] = r;
    }
    leave(); return out;
  }
  // route reading: tiers by attempts in which the hold was gripped, at read levels 1, 4, 8
  async function tiers() {
    const out = [];
    for (const n of [1, 3, 4, 5, 8, 10]) {
      await start('easy', { read: n }, { mastery: { easy: { 2: 1, 3: 2, 4: 3 } } }); const t = C().tiers; out.push({ read: n, cut: C().mod.cut, count0: t[5], count1: t[2], count2: t[3], count3: t[4] });
    }
    leave(); return out;
  }
  async function effects() { return { pumpFinger: await pumpFinger(), popTime: await popTime(), endurance: await endurance(), flex: await flex(), tiers: await tiers() }; }

  // ---------- the day: tendons, skin, callus
  const Real = Date;
  function stub(iso) { window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [iso + 'T12:00:00'])); } static now() { return new Real(iso + 'T12:00:00').getTime(); } }; C().refresh(); }
  const unstub = () => { window.Date = Real; C().refresh(); };
  async function daily() {
    const out = {}, M = () => ({ finger: C().mod.finger, tired: C().mod.tired, thin: C().mod.thin, callus: C().mod.callus, sloperDeg: C().mod.sloperDeg });
    try {
      stub('2026-12-10'); profile({ finger: 5 }); out.fresh = M();
      const s = []; for (let i = 0; i < 4; i++) { G().trainSession(); C().refresh(); s.push([P().day.sessions, C().mod.tired, C().mod.finger]); } out.sessions = s;
      stub('2026-12-11'); out.sessionsNextDay = M();
      // pump pops through real climbs: hang and force the pump to 100
      profile({ finger: 5 }); const p = [];
      for (let i = 0; i < 6; i++) { await enter('mid'); step(2); delete C().S.last.pop; C().S.pump = 100; step(2); p.push([C().last.pop?.cause, P().day.pops, C().mod.tired, C().mod.finger]); leave(); }
      out.pumpPops = p;
      // a crimp-timer pop does not count
      const i = find('hard', 'crimp'); await up('hard', i + 1, { finger: 5 }, { day: { date: '2026-12-11' } }); const k = SIDES.find(k => C().hands[k].hold?.i === i) || 'L'; put(k, i, 0); const d0 = P().day.pops; for (let f = 0; f < 600 && C().last.pop?.cause !== 'crimp'; f++) { step(1); C().S.pump = 0; } out.crimpPop = { cause: C().last.pop?.cause, dayPops: [d0, P().day.pops] }; leave();
      // skin: the 61st crimp / pocket grip
      const th = [];
      for (const n of [58, 60]) { await start('hard', {}, { day: { date: '2026-12-11', grips: n } }); const w = C().walls.hard, before = C().mod.thin; const r = await window.__climbDriver.run('hard', { stop: find('hard', 'crimp') + 1, preset: 'average' }); th.push({ startGrips: n, thinBefore: before, grips: P().day.grips, thinAfter: C().mod.thin }); leave(); }
      out.thinTrigger = th;
      // grip radius with thin skin: Dialed-in 0.34 -> 0.32
      const rad = {};
      for (const [name, grips] of [['normal', 0], ['thin', 61]]) { for (const [lab, d] of [['0.33', 0.33], ['0.31', 0.31]]) { await start('easy', {}, { day: { date: '2026-12-11', grips }, ...dial('easy') }); off('L'); const a = q13().aimAt('L', 2, d); a.hover(40); rad[`${name} ${lab}`] = a.up(); leave(); } }
      out.thinRadius = rad;
      // next day: radius back, callus +1; the day after that: still 1
      profile({}, { day: { date: '2026-12-11', grips: 61 } }); out.thinDay = M(); stub('2026-12-12'); out.nextDay = M(); stub('2026-12-14'); out.twoDaysOn = M();
      // callus caps at 10: 15 thin days in a row, each saved by an event
      profile({}, { day: { date: '2026-12-11', grips: 61 } }); const cal = [];
      for (let n = 12; n < 27; n++) { stub('2026-12-' + n); cal.push(C().mod.callus); G().trainSession(); const pr = P(); pr.day.grips = 61; write({ ...data(), progress: pr }); C().refresh(); }
      out.callusByDay = cal.join(','); out.sloperDegAtCap = C().mod.sloperDeg;
      // the sloper angle limit itself: the hold normal is turned until the pull is `deg` off it; does the slip timer run?
      const sl = {};
      for (const cl of [0, 5, 10]) {
        const i2 = find('hard', 'sloper'); await up('hard', i2 + 1, {}, { callus: cl, day: { date: day() }, ...dial('hard') }); const c = C(), k = SIDES.find(k => c.hands[k].hold?.i === i2) || 'L'; put(k, i2, 0); step(30); const h = c.hands[k], T = G().THREE, base = c.walls.hard.holds[i2];
        const bad = deg => { put(k, i2, 0); h.grip.y = Math.max(h.grip.y, c.pose.hips.y - 0.1); delete c.last.pop; for (let f = 0; f < 3; f++) { const pull = c.shoulder(k).clone().sub(h.grip).normalize(), axis = new T.Vector3().crossVectors(pull, c.walls.hard.right).normalize(); h.hold = { ...base, t: pull.clone().applyAxisAngle(axis, deg * Math.PI / 180).negate() }; step(1); c.S.pump = 0; } return h.slipT > 0; };
        const row = { limit: c.mod.sloperDeg, hipsAboveGrip: r3(c.pose.hips.y - h.grip.y) }; for (const d of [69, 69.6, 70.5, 72, 74.5, 75.5, 78, 79.5, 80.5, 82]) row['at ' + d] = bad(d); sl['callus ' + cl] = row; put(k, i2, 0); leave();
      }
      out.sloper = sl;
    } finally { leave(); unstub(); profile(); }
    return out;
  }

  // ---------- perks
  const events = []; addEventListener('perk:unlock', e => events.push(e.detail.key));
  async function perks() {
    const out = { unlock: [] };
    for (const [key, attr, lv] of [['silentFeet', 'flex', 4], ['dropKnee', 'flex', 6], ['microShake', 'endurance', 5]]) {
      profile({ [attr]: lv - 1 }); const a = C().mod.perks[key]; const p = P(); p.xp[attr] = xpFor(lv) - 1; write({ ...data(), progress: p }); C().refresh(); const b = C().mod.perks[key];
      events.length = 0; await enter('mid'); step(2); await window.__climbDriver.run('mid', { stop: 4, preset: 'average' });
      for (let f = 0; f < 900 && !C().mod.perks[key]; f++) { step(1); C().S.pump = 0; if (attr === 'flex') for (const k of SIDES) { const F = C().feet[k]; F.state = 'set'; F.tech = 'edge'; F.t = 1; } }
      out.unlock.push({ key, at: attr + ' ' + lv, levelBelow: a, oneXpShort: b, afterClimbing: C().mod.perks[key], events: [...events] }); leave();
    }
    // Silent Feet: radius, and a real foot snap at 0.17 (Familiar) with flex 3 and 4
    const sf = {};
    for (const n of [3, 4]) { await q14snap(n, 0.17).then(r => (sf['flex ' + n] = r)); }
    out.silentFeet = sf;
    // Drop Knee: overhang with a hooked foot
    const dk = {};
    for (const id of ['hard', 'mid', 'easy']) {
      const a = await hookRate(id, 5), b = await hookRate(id, 6);
      dk[id] = { angle: a.angle, flex5: a, flex6: b, hookedRatio: r3(b.hooked.rate / a.hooked.rate), noHookRatio: r3(b.plain.rate / a.plain.rate) };
    }
    out.dropKnee = dk;
    // Micro-Shake: one hand on a pinch, the other dangling
    const ms = {};
    for (const n of [4, 5]) {
      const i = find('mid', 'pinch'); await up('mid', i + 1, { endurance: n }, dial('mid')); const c = C(), k = SIDES.find(k => c.hands[k].hold?.i === i) || 'L'; put(k, i, 0); off(k === 'L' ? 'R' : 'L'); c.S.pump = 60; c.S.core = 50; step(40); const p = c.pump, q = c.core; step(60); ms['endurance ' + n] = { shaking: c.shake, pumpPerSec: r3(c.pump - p), corePerSec: r3(c.core - q), hold: 'pinch' };
      await start('easy', { endurance: n }); off('R'); C().S.pump = 90; step(40); const p2 = C().pump; step(60); ms['endurance ' + n].onJug = r3(C().pump - p2);
    }
    out.microShake = ms; leave(); profile(); return out;
  }
  async function q14snap(flexLv, d) {
    leave(); profile({ flex: flexLv }); await enter('easy'); const s = data(); s.mastery = { easy: Object.fromEntries(C().walls.easy.holds.map(h => [h.i, 1])) }; write(s); await q14().stance('easy', 7); q14().mode(true); step(60);
    const c = C(), w = c.walls.easy, k = 'L', pts = q14().footPts(), root = c.pose.hips.clone().addScaledVector(w.right, -0.1); let best = null, bc = -1;
    for (const t of pts) { if (t.used || t.h.slots.length > 1 || t.p.distanceTo(root) > 0.8 || t.p.y > c.pose.hips.y - 0.2) continue; for (let a = 0; a < 16; a++) { const Pt = t.p.clone().addScaledVector(t.h.side, Math.cos(a / 8 * Math.PI) * d).addScaledVector(t.h.t, Math.sin(a / 8 * Math.PI) * d); const clear = Math.min(...pts.filter(o => o.h !== t.h).map(o => o.p.distanceTo(Pt))); if (clear > bc) { bc = clear; best = { i: t.h.i, P: Pt }; } } }
    const res = q14().placeAt(k, best.P); const out = { d, radius: r3(c.footRadius(w.holds[best.i])), want: best.i, got: res.hold, tech: res.tech }; leave(); return out;
  }
  // pump/s with the left foot held at hip height as a hook ('hook') or as a plain edge, right foot off
  async function hookRate(id, flexLv) {
    const s = id === 'hard' ? 6 : 5; await up(id, s, { flex: flexLv }, dial(id)); const c = C();
    const O = c.feet.R; O.state = 'loose'; O.hold = null; O.t = 1; O.looseT = 0; c.S.cut = true; q14().mode(true); step(30);
    const set = tech => { const F = c.feet.L; F.state = 'set'; F.tech = tech; F.t = 1; F.pos.y = c.pose.hips.y; };
    const m = tech => { set(tech); step(1); c.S.pump = 20; for (const k of SIDES) c.hands[k].crimpT = 0; const p = c.pump; let f = 0; for (; f < 30; f++) { set(tech); step(1); } return { rate: r3((c.pump - p) * 2), f: { ...c.cog.f }, hips: c.cog.hips, still: c.feet.L.tech }; };
    const hooked = m('hook'), plain = m('edge'); q14().mode(false); leave(); return { hooked, plain, angle: c.walls[id].b.angle };
  }

  // ---------- saves
  async function corrupt() {
    const out = [];
    for (const bad of ['"x"', '5', '[1,2]', 'null', '{"xp":"zz","day":7,"callus":"a"}', '{"xp":{"finger":"900","endurance":-5,"flex":1e999,"read":null},"day":{"date":9,"pops":"9","grips":-1,"sessions":1e99},"callus":99}']) {
      localStorage.setItem(KEY, `{"hintsOver":true,"progress":${bad},"ticks":{"easy":"2026-01-01"}}`); C().refresh(); const m = C().mod; await enter('easy'); const r = { bad, lv: Object.values(m.lv).join(), day: [m.day.pops, m.day.grips, m.day.sessions].join(), callus: m.callus, coreMax: C().coreMax, reach: r3(C().reach) };
      await window.__climbDriver.run('easy', { stop: 4 }); r.savedAfter = JSON.stringify(P()); r.oldTickKept = data().ticks.easy; leave(); out.push(r);
    }
    localStorage.setItem(KEY, '{not json'); C().refresh(); out.push({ bad: 'not json', lv: Object.values(C().mod.lv).join() }); G().journal.show(); document.querySelector('[data-k="me"]').click(); out.push({ journalOnNotJson: document.querySelectorAll('.me .at').length }); G().journal.hide(); profile(); return out;
  }
  // a save written by main (no progress block): loads, keeps everything, plays as level 1
  async function oldSave() {
    const old = { hintsOver: true, music: false, lang: 'en', ticks: { easy: '2026-12-01' }, attempts: { easy: 4, mid: 2 }, mastery: { easy: { 0: 4, 1: 4, 2: 2 } }, tickMarks: { easy: [{ h: 5 }] }, sector: 'hub', genVersion: 1, quest: { daeng: 'done' } };
    write(old); C().refresh(); await enter('easy'); const r = { lv: Object.values(C().mod.lv).join(), coreMax: C().coreMax, reach: r3(C().reach), tiers: C().tiers.join('') }; await window.__climbDriver.run('easy', { preset: 'average' }); step(30); G().journal.hideSent(); const d = data();
    r.done = d.ticks.easy; r.attempts = d.attempts; r.quest = d.quest.daeng; r.tickMarks = JSON.stringify(d.tickMarks); r.progress = JSON.stringify(d.progress); profile(); return r;
  }
  // ---------- the driver from a fresh level-1 profile (as G14): attempts in a row, mastery and progress building up
  async function hubRun(n = 4, freeze = false) { return window.__g13.attempts('hub', n).then(o => ({ rows: o, progress: data().progress })); }
  async function sectorRun(freeze = false) {
    const out = {};
    for (const s of ['garden', 'shell', 'drip']) {
      const o = await window.__g13.attempts(s, s === 'drip' ? 5 : 2); out[s] = o.map(b => [b.id, b.rows.map(r => `${r[1] ? 'ok' : 'x'}:${r[2]}/${r[3]}`).join(' ')]); out[s + ' progress'] = data().progress;
    }
    G().goTo('hub'); step(5); return out;
  }
  // ---------- layout
  const box = e => { const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom] : null; };
  const area = (a, b) => (a && b ? Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) : 0);
  const shown = e => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05; };
  // the toast: against the walk pebbles, the boulder pills and gate labels, in the hub camp and at the three markers; and it stays hidden while climbing
  async function overlap() {
    const g = G(), res = { size: [innerWidth, innerHeight], samples: 0, hits: [] }; leave(); profile();
    const t = () => document.getElementById('perktoast');
    await enter('easy'); dispatchEvent(new CustomEvent('perk:unlock', { detail: { key: 'dropKnee' } })); await sleep(300); res.whileClimbing = getComputedStyle(t()).display; leave(); await sleep(200); res.afterClimb = getComputedStyle(t()).display;
    for (const lang of ['en', 'th']) {
      const b = [...document.querySelectorAll('[data-k="l"]')]; g.journal.show(); await sleep(20); if (document.documentElement.lang !== lang) document.querySelector('[data-k="l"]').click(); g.journal.hide();
      for (const key of ['silentFeet', 'dropKnee', 'microShake']) {
        dispatchEvent(new CustomEvent('perk:unlock', { detail: { key } }));
        for (const [x, z] of [[1.5, 8.5], ...g.boulders.map(q => [q.marker.x, q.marker.z])]) {
          g.teleport(x, z, 0); step(40); await sleep(150); const e = t(); if (!shown(e)) continue; res.samples++; const r = box(e);
          if (r[0] < 0 || r[2] > innerWidth || r[1] < 0) res.hits.push(['offscreen', key, lang, r]);
          for (const o of document.querySelectorAll('#ui .inked, #ui .bub')) { if (o === e || e.contains(o) || !shown(o)) continue; const a = area(r, box(o)); if (a > 0) res.hits.push([o.id || o.className, key, lang, Math.round(a), x]); }
        }
        await sleep(4800);
      }
    }
    await sleep(5000); res.goneAfter = getComputedStyle(t()).display; return res;
  }
  // the Climber page: nothing wider than the page, no two text boxes on top of each other, the close pebble clear of the heading, everything reachable by scrolling
  async function journal() {
    const g = G(), out = [];
    for (const lang of ['en', 'th']) {
      leave(); profile({ finger: 3, endurance: 5, flex: 4, read: 4 }, { day: { pops: 6, grips: 61, sessions: 4 }, callus: 3, lang }); g.journal.show(); if (document.documentElement.lang !== lang) document.querySelector('[data-k="l"]').click();
      const mapBtns = [...document.querySelectorAll('.mfoot .set button')].map(box); let mapHit = 0; mapBtns.forEach((a, i) => mapBtns.forEach((b, j) => { if (i < j) mapHit += area(a, b); }));
      document.querySelector('[data-k="me"]').click(); await sleep(100);
      const jin = document.querySelector('.jin.me'), x = box(document.querySelector('.closex')), items = [...jin.querySelectorAll('h2,.sub,.at,h3,li,button')]; let hit = 0, xhit = 0;
      items.forEach((a, i) => { items.forEach((b, j) => { if (i < j && !a.contains(b) && !b.contains(a)) hit += Math.round(area(box(a), box(b))); }); const r = document.createRange(); r.selectNodeContents(a); for (const q of r.getClientRects()) xhit += Math.round(area([q.left, q.top, q.right, q.bottom], x)); });
      const card = box(document.querySelector('.jc')), wideOut = items.filter(e => { const b = box(e); return b && (b[0] < card[0] - 1 || b[2] > card[2] + 1); }).length;
      out.push({ lang, size: [innerWidth, innerHeight], mapButtonOverlap: Math.round(mapHit), overlap: hit, underClose: xhit, outsideCardX: wideOut, scroll: [jin.scrollWidth - jin.clientWidth, jin.scrollHeight - jin.clientHeight], attrs: [...jin.querySelectorAll('.at .lv')].map(e => e.textContent).join(' '), owned: jin.querySelectorAll('li.own').length });
      document.querySelector('[data-k="back"]').click(); out.at(-1).backToMap = !!document.querySelector('.mapbox'); g.journal.hide();
    }
    profile(); return out;
  }
  window.__g15 = { profile, xpFor, xp, levels, effects, pumpFinger, popTime, endurance, flex, tiers, daily, perks, corrupt, oldSave, hubRun, sectorRun, overlap, journal };
})();
