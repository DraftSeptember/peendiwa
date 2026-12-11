// O3 browser cases (falls, fist bump, speech bubbles, no guiding wind): the body that scripts/o3Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug, FREEZE=1).
// Has `g = __game` and `CASE` (a string); returns one JSON object, the node side turns it into PASS / FAIL lines.
const r2 = v => +(+v).toFixed(2), r3 = v => +(+v).toFixed(3), R = { case: CASE };
const step = n => g.step(n, 1 / 60), key = (c, up = true) => { window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); if (up) window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })); };
const V = g.THREE.Vector3;
let seed = 11; const rnd = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646;

// ---- falls: the ragdoll dropped from 1, 2 and 4 m, 20 times each, onto the ground (clear of the rock) and down a boulder's face (against the rock).
// Penetration each 60 Hz frame: how deep the drawn body (each joint's drawn radius, char/rig.js) is under the floor or inside the face. Rebound: how far the
// centre of mass rises again after the first touch, over the drop height.
if (CASE === 'falls') {
  const { createRagdoll } = await import('/src/climb/ragdoll.js'), { JOINTS } = await import('/src/char/rig.js');
  const RV = { head: 0.165, neck: 0.08, chest: 0.12, hips: 0.15, tail: 0.12, lSh: 0.09, rSh: 0.09, lEl: 0.065, rEl: 0.065, lHand: 0.055, rHand: 0.055, lKnee: 0.125, rKnee: 0.125, lFoot: 0.08, rFoot: 0.08 };
  g.goto('woods'); step(5); g.flushExtras(true); step(2);
  // walls with a face at least 4.6 m tall (a 4 m drop down the face), plain walls first; one of each lean if there is one
  const all = Object.entries(g.climb.walls).map(([id, w]) => ({ id, w })).filter(o => o.w.h >= 2.4 && !o.w.b.dws && !o.w.b.lead);
  const pick = []; for (const f of [a => a < -3, a => Math.abs(a) <= 3, a => a > 3]) { const o = all.find(q => f(q.w.b.angle ?? 0) && !pick.includes(q)); if (o) pick.push(o); }
  if (!pick.length) pick.push(all[0]);
  R.walls = pick.map(o => [o.id, r2(o.w.h), o.w.b.angle ?? 0]);
  const o = { p: new V(), n: new V(), t: new V() }, pose = {}, prev = {}; for (const j of JOINTS) { pose[j] = new V(); prev[j] = new V(); }
  g.teleport(g.state.x, g.state.z, 0); step(2); const stand = {}; for (const j of JOINTS) stand[j] = g.hero.pose[j].clone();
  const hipsY = stand.hips.y - Math.min(stand.lFoot.y, stand.rFoot.y);
  function pen(w, j, p) {
    let d = w.floor(p.x, p.z) + RV[j] - p.y; pen.src = 'floor';
    const q = w.uy(p); if (Math.abs(q.u) <= w.b.w / 2 && q.y > -0.3 && q.y < w.h + 0.3) { const c = w.clearance(p, o); if (c > -1.2 && RV[j] - c > d) { d = RV[j] - c; pen.src = `face u${r2(q.u)} y${r2(q.y)}`; } }
    return d;
  }
  function one(wall, kind, h) {
    const w = wall.w, yaw = rnd() * Math.PI * 2, tilt = rnd() * 1.3, tAx = new V(Math.cos(yaw), 0, Math.sin(yaw)), hipsAt = new V();
    if (kind === 'ground') {   // 3-5 m out from the face, anywhere along it
      const out = 3 + rnd() * 2, along = (rnd() - 0.5) * w.b.w * 0.8; hipsAt.copy(w.base).addScaledVector(w.front, out).addScaledVector(w.right, along);
    } else {   // against the rock: the face at a height, the body 0.3 m out, leaning on it
      const along = (rnd() - 0.5) * w.b.w * 0.6; w.surf(along, Math.min(w.h - 0.3, h + hipsY), o); hipsAt.copy(o.p).addScaledVector(o.n, 0.3);
    }
    const fl = w.floor(hipsAt.x, hipsAt.z);
    // the standing pose, turned and tipped round the hips, then lifted so its lowest joint (less its drawn radius) is h over the floor
    const qy = new g.THREE.Quaternion().setFromAxisAngle(new V(0, 1, 0), kind === 'rock' ? Math.atan2(-w.front.x, -w.front.z) : yaw), qt = new g.THREE.Quaternion().setFromAxisAngle(tAx, kind === 'rock' ? tilt * 0.3 : tilt);
    for (const j of JOINTS) pose[j].copy(stand[j]).sub(stand.hips).applyQuaternion(qy).applyQuaternion(qt);
    let lo = 1e9; for (const j of JOINTS) { pose[j].add(hipsAt); lo = Math.min(lo, pose[j].y - RV[j]); }
    for (const j of JOINTS) pose[j].y += fl + h - lo;
    // a small push (as a let-go has): sideways, into the rock on the rock runs
    const v = new V((rnd() - 0.5) * 0.6, 0, (rnd() - 0.5) * 0.6); if (kind === 'rock') v.addScaledVector(w.front, -0.4 - rnd() * 0.6);
    for (const j of JOINTS) prev[j].copy(pose[j]).addScaledVector(v, -1 / 60);
    const rd = createRagdoll(pose, prev, 1 / 60, { wall: w }), out = {}; for (const j of JOINTS) out[j] = new V();
    const com = () => { let y = 0; for (const x of rd.pts) y += x.p.y; return y / rd.pts.length; };
    let worst = 0, worstJ = '', src = '', wf = 0, touched = false, minY = 1e9, rise = 0, frames = 0;
    for (let f = 0; f < 60 * 3.2; f++) {
      rd.update(1 / 60, out); frames++;
      for (const j of JOINTS) { const d = pen(w, j, out[j]); if (d > worst) { worst = d; worstJ = j; src = pen.src; wf = f; } }
      const y = com(); if (rd.touched) touched = true;
      if (touched) { if (y < minY) minY = y; else rise = Math.max(rise, y - minY); }
    }
    return { pen: worst, j: worstJ, src, wf, wall: wall.id, reb: rise / h, settled: rd.settled };
  }
  R.rows = {};
  // (speed: the test keeps only the walk circles within 40 m of its walls while it runs; the 4000 others are far off and never touched)
  const keep = g.colliders.slice(), nearW = c => pick.some(q => Math.hypot(c.x - q.w.base.x, c.z - q.w.base.z) < 40); g.colliders.splice(0, g.colliders.length, ...keep.filter(nearW)); R.colliders = [keep.length, g.colliders.length];
  for (const kind of ['ground', 'rock']) for (const h of [1, 2, 4]) {
    const rows = []; for (let i = 0; i < 20; i++) rows.push(one(pick[i % pick.length], kind, h));
    const wp = rows.reduce((a, b) => (b.pen > a.pen ? b : a)), wr = rows.reduce((a, b) => (b.reb > a.reb ? b : a));
    R.rows[`${kind}-${h}`] = { n: rows.length, maxPenCm: r2(wp.pen * 100), penJoint: wp.j, at: [wp.wall, wp.src, wp.wf], maxRebound: r3(wr.reb), meanRebound: r3(rows.reduce((s, x) => s + x.reb, 0) / rows.length), settled: rows.filter(x => x.settled).length };
  }
  g.colliders.splice(0, g.colliders.length, ...keep);
}

// ---- the game's own fall: climb a little way up a woods problem, let go with both hands; the climber's pose (what is drawn) each frame
if (CASE === 'gamefall') {
  const RV = { head: 0.165, neck: 0.08, chest: 0.12, hips: 0.15, tail: 0.12, lSh: 0.09, rSh: 0.09, lEl: 0.065, rEl: 0.065, lHand: 0.055, rHand: 0.055, lKnee: 0.125, rKnee: 0.125, lFoot: 0.08, rFoot: 0.08 };
  g.goto('woods'); step(5); g.flushExtras(true); step(2);
  const ids = Object.keys(g.climb.walls).filter(id => /^woods/.test(id)).slice(0, 3), C = g.climb, o = { p: new V(), n: new V(), t: new V() }; R.game = [];
  for (const id of ids) for (const stop of [2, 3, 4, 5]) {
    const r = await window.__climbDriver.run(id, { stop, preset: 'average' }); if (C.phase !== 'climb' || r.fail) { R.game.push({ id, stop, err: r.fail || C.phase }); if (C.phase === 'climb') { C.S.phase = 'exit'; C.S.t = 1; } step(300); continue; }
    const w = C.walls[id], h0 = C.pose.hips.y - w.floor(C.pose.hips.x, C.pose.hips.z); for (const k of ['L', 'R']) { C.hands[k].state = 'dangle'; C.hands[k].hold = null; }
    let worst = 0, wj = '';
    for (let f = 0; f < 600 && g.modes.mode !== 'walk'; f++) { step(1); if (C.phase !== 'fall' && C.phase !== 'fallend') continue; for (const j in RV) { const p = C.pose[j]; let d = w.floor(p.x, p.z) + RV[j] - p.y; const q = w.uy(p); if (Math.abs(q.u) <= w.b.w / 2 && q.y > -0.3 && q.y < w.h + 0.3) { const c = w.clearance(p, o); if (c > -1.2) d = Math.max(d, RV[j] - c); } if (d > worst) { worst = d; wj = j; } } }
    step(30); R.game.push({ id, stop, h0: r2(h0), penCm: r2(worst * 100), j: wj });
  }
}
// ---- fist bump: 10 bumps, 5 from near (1.0 m) and 5 from far (2.3 m): sitting, chatting and Nok. The arm length (shoulder-elbow + elbow-hand) of both right arms each frame
// against the same arm the frame before F; where the fists are at the meet
if (CASE === 'bump') {
  const So = await g.loadSocial(), P = So.plaza, arm = p => p.rSh.distanceTo(p.rEl) + p.rEl.distanceTo(p.rHand); R.bumps = [];
  const setup = async (id, act) => {
    if (id === 'nok') { g.goto('crags'); step(30); for (let i = 0; i < 60 * 30 && g.npcs.nokSpot.left > 0.05; i++) step(1); return g.npcs.byId.nok; }
    if (g.here !== 'camp') { g.goto('camp'); step(5); } g.teleport(9, 168, 0); step(2);
    P.force(id, act); const n = P.byId[id]; for (let i = 0; i < 60 * 40 && n.phase2 !== 'there'; i++) step(1); step(5); return n;
  };
  const plan = [['mali', 'sit'], ['tong', 'chat'], ['ken', 'chat'], ['ploy', 'chat'], ['nok']];
  for (const [id, act] of plan) for (const from of [1.0, 2.3]) {
    const n = await setup(id, act); if (!n || (act && n.act !== act)) { R.bumps.push({ who: id, from, err: 'no ' + act }); continue; }
    const f = { x: Math.sin(n.yaw), z: Math.cos(n.yaw) }; g.teleport(n.x + f.x * from, n.z + f.z * from, n.yaw + Math.PI); step(4);
    const h0 = arm(g.hero.pose), o0 = arm(n.pose), x0 = [g.state.x, g.state.z], n0 = [n.x, n.z];
    const who = So.bumpables().find(q => q.id === id); if (!who) { R.bumps.push({ who: id, from, err: 'not bumpable' }); continue; }
    if (from <= 2 && So.S.near?.id === id) key('KeyF'); else So.bump(who);   // (F when the pill is theirs; from 2.3 m someone else may stand nearer: bump them by name, as the pill would)
    let dev = 0, met = null;
    for (let i = 0; i < 60 * 4 && So.S.bump; i++) {
      step(1); dev = Math.max(dev, Math.abs(arm(g.hero.pose) - h0) / h0, Math.abs(arm(n.pose) - o0) / o0);
      if (!met && So.S.bump?.met) { const b = So.S.bump, hm = g.hero.pose.rHand.clone().add(n.pose.rHand).multiplyScalar(0.5); met = { meet: g.hero.pose.rHand.distanceTo(n.pose.rHand), mid: hm.distanceTo(b.at), gap: Math.hypot(g.state.x - n.x, g.state.z - n.z) }; }
    }
    R.bumps.push({ who: id + (act ? ':' + act : ''), from, armDev: r3(dev), heroArm: r3(h0), otherArm: r3(o0), meet: r3(met?.meet ?? 9), mid: r3(met?.mid ?? 9), gap: r2(met?.gap ?? 9), walked: r2(Math.hypot(g.state.x - x0[0], g.state.z - x0[1])), theyWalked: r2(Math.hypot(n.x - n0[0], n.z - n0[1])) });
    step(60 * 2);
  }
}

// ---- speech bubbles: 5 zone changes with a bubble up (a word over the hero, a plaza line), each clears them at once; one 20 m off shows, 30 m off not; behind the camera not
if (CASE === 'bubbles') {
  const So = await g.loadSocial(), P = So.plaza;
  // the speech bubbles up on the page (the said lines: the cheer word / thanks / reply, the plaza's people, Nok, Fah, Nok on belay). Counted in the DOM: an import of ui/bubble.js
  // here can be a second copy of the module (the dev server serves the game's own copy as bubble.js?t=... after an edit)
  const shown = () => [...document.querySelectorAll('.bub.socsay, .bub.plazab, .bub.npcb, #nokbubble')].filter(e => e.style.display !== 'none' && e.style.visibility !== 'hidden').length;
  const say = (who) => { if (who) P.say(who, 'Hello there', 10); else { So.word.set(`<div class="t1">Go go ${Math.random().toFixed(3)}</div>`); So.S.wordT = 10; } };
  R.zones = [];
  for (const [a, b] of [['camp', 'coast'], ['coast', 'woods'], ['woods', 'crags'], ['crags', 'home'], ['home', 'camp'], ['camp', 'woods']]) {
    g.goto(a); step(5); let who = null;
    if (a === 'camp') { g.teleport(9, 168, 0); step(2); who = P.byId.mali; P.force('mali', 'sit'); for (let i = 0; i < 60 * 40 && who.phase2 !== 'there'; i++) step(1); g.teleport(who.x + Math.sin(who.yaw) * 4, who.z + Math.cos(who.yaw) * 4, who.yaw + Math.PI); g.cam.st.yaw = who.yaw + Math.PI; step(20); }
    say(who); say(null); step(3); const before = shown();
    g.goto(b); step(1); const after = shown(); step(30); const later = shown();
    R.zones.push({ from: a, to: b, before, after, later, here: g.here });
  }
  // the 25 m limit and the screen, in one zone (camp): Mali on her bench, the hero 20 m then 30 m off facing her, then turned away
  g.goto('camp'); step(5); g.teleport(9, 168, 0); step(2); const m = P.byId.mali; P.force('mali', 'sit'); for (let i = 0; i < 60 * 40 && m.phase2 !== 'there'; i++) step(1);
  const at = d => { const yaw = m.yaw; g.teleport(m.x + Math.sin(yaw) * d, m.z + Math.cos(yaw) * d, yaw + Math.PI); g.cam.st.yaw = yaw + Math.PI; g.cam.st.pitch = 0.05; step(30); P.say(m, 'Over here', 10); step(3); return { here: g.here, d: r2(Math.hypot(g.state.x - m.x, g.state.z - m.z)), up: m.bubble.visible && m.bubble.el.style.visibility !== 'hidden' }; };
  const n20 = at(20), n30 = at(30); R.far = { shownNear: n20.up && n20.here === 'camp', shownFar: n30.up, n20, n30 };
  const n8 = at(8); g.cam.st.yaw += Math.PI; step(40); P.say(m, 'Behind you', 10); step(3); R.offscreen = { on: n8.up, off: m.bubble.visible && m.bubble.el.style.visibility !== 'hidden' };
}

// ---- no guiding wind: hold G 2 s; the wind is the ambient one (world/wind.js's formula at the same time), no streak, no G line, no string; it still sways
if (CASE === 'nowind') {
  const L = g.life, lang = await import('/src/data/lang.js'), amb = t => 0.55 + 0.35 * Math.sin(t * 0.045) + 0.18 * Math.sin(t * 0.13 + 1);
  g.goto('woods'); g.teleport(60, 70, 0); step(30); const ang0 = L.WIND.ang, gust0 = L.WIND.gust;
  key('KeyG', false); step(120); const ang1 = L.WIND.ang, gust1 = L.WIND.gust, t1 = L.WIND.t.value; window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', bubbles: true }));
  const hint = lang.t('gustHint');
  Object.assign(R, { hasSetGuide: typeof L.setGuide === 'function', streak: L.leaves.filter(l => l.g).length, windTurn: r3(Math.abs(Math.atan2(Math.sin(ang1 - amb(t1)), Math.cos(ang1 - amb(t1))))), grassSway: ang0 !== ang1 && gust0 !== gust1,
    ang0: r3(ang0), ang1: r3(ang1), gust0: r3(gust0), gust1: r3(gust1), hintEl: !!document.querySelector('#placecard .kh'), hintText: typeof hint === 'string' && hint !== 'gustHint' && hint !== '' ? hint : null });
}
// ---- shots (scripts/o3Checks.mjs photographs the page after these return)
if (CASE === 'shot-bump') {   // Tong chatting, the hero 2.2 m off: they walk in and the fists meet in the middle
  const So = await g.loadSocial(), P = So.plaza; g.goto('camp'); step(5); g.teleport(9, 168, 0); step(2); P.force('tong', 'chat'); const n = P.byId.tong; for (let i = 0; i < 60 * 40 && n.phase2 !== 'there'; i++) step(1); step(5);
  g.teleport(n.x + Math.sin(n.yaw) * 2.2, n.z + Math.cos(n.yaw) * 2.2, n.yaw + Math.PI); step(4); So.bump(So.bumpables().find(q => q.id === 'tong')); for (let i = 0; i < 200 && !So.S.bump?.met; i++) step(1); step(2);
  g.cam.st.yaw = n.yaw + Math.PI + 1.35; g.cam.st.pitch = 0.08; g.cam.st.dist = 3.0; step(1); g.draw(); R.meet = r3(g.hero.pose.rHand.distanceTo(n.pose.rHand));
}
if (CASE === 'shot-fall') {   // a let-go from about 2 m on a woods problem: the body lying at the foot of the rock, 2 s later
  g.goto('woods'); step(5); g.flushExtras(true); step(2); const C = g.climb, id = Object.keys(C.walls).find(k => /^woods/.test(k));
  const r = await window.__climbDriver.run(id, { stop: 4, preset: 'average' }); R.id = id; R.climbed = C.phase === 'climb' && !r.fail;
  if (R.climbed) { for (const k of ['L', 'R']) { C.hands[k].state = 'dangle'; C.hands[k].hold = null; } step(100); const w = C.walls[id], h = C.pose.hips; R.hipsUp = r2(h.y - w.floor(h.x, h.z)); g.cam.st.yaw = Math.atan2(w.right.x, w.right.z) + 0.5; g.draw(); }
}
return R;
