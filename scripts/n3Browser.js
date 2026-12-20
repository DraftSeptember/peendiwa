// N3 / N5 browser checks (headless Edge through scripts/g7Shot.mjs; scripts/n3Checks.mjs picks CASE and the size). Body of an async function with `g = __game`; it returns JSON.
// N3: match (jug = rest, crimp = cost), chalk (dip, puff, white hand, badge), shake (swing, trail, green tick). N5: Nok belays on the island (c1, lead1), the free camera, falls, the old B1 rules on the island.
// CASE is put in front of this file by n3Checks.mjs. Shot cases leave the scene as it is for the screenshot.
const CV = () => document.getElementById('c'), C = g.climb, S = C.S, step = n => g.step(n, 1 / 60), r2 = x => +x.toFixed(2), r3 = x => +x.toFixed(3);
const { C: CFG } = await import('/src/config.js'), DLG = await import('/src/data/dialogue.js'), drv = window.__climbDriver;
const keys = new Set();
const key = (c, d) => { if (d === keys.has(c)) return; d ? keys.add(c) : keys.delete(c); dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })); };
const tap = c => { dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })); };
const releaseAll = () => { for (const k of [...keys]) key(k, false); };
const save = () => JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'), put = o => localStorage.setItem('peendiwa.v1', JSON.stringify({ ...save(), ...o }));
const shown = sel => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0; };
const mouse = (type, button, buttons, x, y, id = 1) => CV().dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'mouse', button, buttons, clientX: x, clientY: y, bubbles: true }));

// ---------- climbing a boulder in the woods (match, chalk, shake)
function goBoulder(id) {
  put({ belayTired: undefined });
  for (const z of g.zones.keys()) { g.goto(z); step(2); if (g.active.some(b => b.id === id)) break; }
  const b = g.active.find(q => q.id === id); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(30);
  g.modes.enterClimb(id); for (let i = 0; i < 300 && C.phase !== 'climb'; i++) step(1);
  return C.phase === 'climb';
}
function leaveBoulder() { S.phase = 'exit'; S.t = 0; step(40); }
const holdBy = (type, wide) => C.holds.find(h => h.type === type && (wide === undefined || (h.slots.length > 1) === wide));
function grip(k, hold, slot = 0) { const h = C.hands[k]; h.state = 'grip'; h.hold = hold; h.slot = slot; S.wall.gripPos(hold, slot, h.grip); h.pos.copy(h.grip); h.aim.copy(h.grip); h.lastHold = hold.i; h.src = null; }
function dangle(k) { const h = C.hands[k]; h.state = 'dangle'; h.hold = null; h.src = null; h.chalking = -1; }
function pumpRate(frames = 45) { S.pump = 40; for (const k of ['L', 'R']) C.hands[k].crimpT = 0; const p0 = S.pump; step(frames); return (S.pump - p0) / (frames / 60); }
const hs = (i, slot) => { const v = C.holdScreen(i, slot); return [v.x, v.y]; };

async function matchOn(hold, other) {   // L grips the hold; R is dragged onto the same spot; returns what happened
  dangle('L'); dangle('R'); step(5); grip('L', hold, 0); step(40);
  const [x, y] = hs(hold.i, 0), ok = await drv.dragTo('R', x, y, { mouse: false, pxPerFrame: 10, settle: 8 }); step(20);
  const R = C.hands.R, L = C.hands.L;
  return { ok, sameHold: !!R.hold && R.hold === L.hold, slots: [L.slot, R.slot], matched: C.matched, state: [L.state, R.state] };
}

const CASES = {
  async match() {
    if (!goBoulder('mid')) throw new Error('could not climb mid');
    const out = {}, jug = holdBy('jug', true), crimp = holdBy('crimp', false);
    put({ matchTags: 0 }); const before = JSON.stringify(save().matchTags);
    out.jug = { id: jug.i, wide: jug.slots.length, ...(await matchOn(jug)) };
    out.jug.rate = r2(pumpRate()); out.jug.drain = r2(C.drain); out.jug.drainKind = C.drainKind;
    out.tag = { tagFlag: C.matchTag, saved: save().matchTags, before, shown: shown('#matchtag'), badge: shown('#matchbadge'), badgeText: document.querySelector('#matchbadge')?.textContent };
    // the same jug with one hand only, for the pump rate a single hand costs
    dangle('R'); step(30); out.jug.oneHandRate = r2(pumpRate());
    out.crimp = { id: crimp.i, wide: crimp.slots.length, ...(await matchOn(crimp)) };
    // the same grip with and without the extra, frame by frame in turn (the pose is still settling, so two long runs would not be the same state)
    const k = CFG.climb.match.smallMul, withX = [], without = [];
    step(30); for (let i = 0; i < 20; i++) { for (const [mul, arr] of [[k, withX], [1, without]]) { CFG.climb.match.smallMul = mul; S.pump = 40; for (const q of ['L', 'R']) C.hands[q].crimpT = 0; step(1); arr.push((S.pump - 40) * 60); } }
    CFG.climb.match.smallMul = k; const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    out.crimp.rate = r2(avg(withX)); out.crimp.rateWithoutExtra = r2(avg(without));
    out.crimp.ratio = r2(out.crimp.rate / out.crimp.rateWithoutExtra); out.crimp.badgeText = document.querySelector('#matchbadge')?.textContent;
    out.crimp.apart = r3(C.pose.lHand.distanceTo(C.pose.rHand));
    // a second hand on a big hold goes to the free half even when it is aimed at the occupied half
    dangle('R'); step(5); grip('L', jug, 1); step(30); const [x, y] = hs(jug.i, 1); await drv.dragTo('R', x, y, { mouse: false, pxPerFrame: 10, settle: 8 }); step(10);
    out.freeHalf = { slots: [C.hands.L.slot, C.hands.R.slot], onJugBoth: C.hands.R.hold === jug && C.hands.L.hold === jug };
    leaveBoulder();
    // the tag: once per climb, the first three climbs only (saved)
    const tags = [];
    for (let n = 0; n < 4; n++) { put({ matchTags: n < 3 ? n : 3 }); goBoulder('mid'); grip('L', holdBy('jug', true), 0); grip('R', holdBy('jug', true), 1); step(30); tags.push({ flag: C.matchTag, saved: save().matchTags, shown: shown('#matchtag') }); if (n === 0) { step(200); tags[0].goneAfter = !shown('#matchtag'); } leaveBoulder(); }
    out.tags = tags;
    return out;
  },
  async matchShot() {
    goBoulder('mid'); put({ matchTags: 0 }); const jug = holdBy('jug', true); dangle('L'); dangle('R'); step(5);
    if (CASE_ARG === 'crimp') { const c = holdBy('crimp', false); await matchOn(c); step(20); return { matched: C.matched }; }
    await matchOn(jug); step(12); return { matched: C.matched, tag: shown('#matchtag') };
  },
  async chalk() {
    goBoulder('mid'); const jug = holdBy('jug', true); dangle('L'); dangle('R'); step(5); grip('L', jug, 0); step(40);
    const h = C.hands.R, rest = h.pos.clone(), pts = [], bag = C.pose.tail.clone();
    C.chalkUp(); let done = null, max = 0, tintMax = 0, atBag = 9;
    for (let i = 0; i < 90; i++) { step(1); const d = h.pos.distanceTo(rest); max = Math.max(max, d); atBag = Math.min(atBag, h.pos.distanceTo(C.pose.tail)); if (done === null && h.chalking < 0 && h.chalked > 0) done = i + 1; tintMax = Math.max(tintMax, h.tint); }
    const out = { chalkT: CFG.climb.pump.chalkT, frames: done, seconds: done && r2(done / 60), maxDipM: r2(max), nearestToBagM: r2(atBag), tint: r2(h.tint), chalkedLeft: r2(h.chalked), moves: C.chalkMoves, badge: shown('#chalkbadge'), badgeText: document.querySelector('#chalkbadge')?.textContent.trim() };
    // three grips later the hand is plain again
    // HM2: the model's arms are shorter (0.72 of the old reach), so no longer three holds lie in reach of both shoulders at once: each grip takes the lowest hold the moving hand's own shoulder reaches
    out.movesLog = []; let reachable = 0;
    for (let n = 0; n < 3; n++) {
      const hand = out.movesLog.length % 2 ? 'L' : 'R', used = new Set([jug.i, ...out.movesLog.map(m => m.hold)]);
      const near = C.holds.filter(q => !used.has(q.i) && C.shoulder(hand).distanceTo(S.wall.gripPos(q, 0, bag.clone())) < C.reach - 0.05).sort((a, b) => a.y - b.y); if (n === 0) reachable = near.length;
      const q = near[0]; if (!q) break;
      const [x, y] = hs(q.i, 0); const ok = await drv.dragTo(hand, x, y, { mouse: false, pxPerFrame: 10, settle: 8 }); out.movesLog.push({ hand, hold: q.i, ok, chalkMoves: C.chalkMoves, tint: r2(C.hands.R.tint), chalked: r2(C.hands.R.chalked) });
    }
    out.reachable = reachable;
    step(40); out.after = { chalkMoves: C.chalkMoves, tintR: r2(C.hands.R.tint), tintL: r2(C.hands.L.tint), chalkedR: r2(C.hands.R.chalked), badge: shown('#chalkbadge') };
    return out;
  },
  async chalkShot() {   // CASE_ARG: dip (0.3 s) | puff (0.68 s) | white (1.6 s)
    goBoulder('mid'); const jug = holdBy('jug', true); dangle('L'); dangle('R'); step(5); grip('L', jug, 0); step(40);
    C.chalkUp(); const at = { dip: 18, puff: 41, white: 100 }[CASE_ARG]; step(at);
    return { arg: CASE_ARG, chalking: r2(C.hands.R.chalking), tint: r2(C.hands.R.tint), badge: shown('#chalkbadge') };
  },
  async shake() {
    goBoulder('mid'); const jug = holdBy('jug', true); dangle('L'); dangle('R'); step(5); grip('L', jug, 0); step(40);
    const idle = []; for (let i = 0; i < 90; i++) { step(1); idle.push(C.hands.R.pos.clone()); }
    const range = pts => ({ x: r2(Math.max(...pts.map(p => p.x)) - Math.min(...pts.map(p => p.x))), y: r2(Math.max(...pts.map(p => p.y)) - Math.min(...pts.map(p => p.y))), z: r2(Math.max(...pts.map(p => p.z)) - Math.min(...pts.map(p => p.z))) });
    const out = { idleRange: range(idle) };
    S.pump = 70; const p0 = S.pump; C.shakePress(); const sw = []; for (let i = 0; i < 90; i++) { step(1); if (i > 10) sw.push(C.shakeAt.clone()); }
    out.shakeRange = range(sw); out.pumpBefore = p0; out.pumpAfter = r2(S.pump); out.drainPerS = r2((p0 - S.pump) / 1.5); out.drain = r2(C.drain); out.kind = C.drainKind;
    out.tick = !!document.querySelector('.rope .tk') && getComputedStyle(document.querySelector('.rope .tk')).display !== 'none'; out.trailLines = [...document.querySelectorAll('#climbov line')].filter(l => l.style.display !== 'none').length; out.barColour = document.querySelector('.rope .rf')?.getAttribute('stroke');
    return out;
  },
  async shakeShot() {
    goBoulder('mid'); const jug = holdBy('jug', true); dangle('L'); dangle('R'); step(5); grip('L', jug, 0); step(40);
    if (CASE_ARG === 'idle') { step(40); return { arg: 'idle' }; }
    S.pump = 70; C.shakePress(); step(70); return { arg: 'shake', shake: C.shake, drain: C.drain };
  },
};

// ---------- belaying Nok on the island
const B = () => g.belay.B, cue = () => g.belay.cue;
function startBelay(id) {
  put({ belayTired: undefined }); g.goto('crags'); step(5); const r = id === 'lead1' ? g.leads[0] : g.crags.routes.find(q => q.id === id);
  g.hero.teleport(r.marker.x + 1.2, r.marker.z + 1.2, 0); step(5); const ok = g.belay.start(id); step(2); return { ok, r };
}
// a lazy but attentive belayer: does nothing until the screen asks (key cap S at a clip, Space as she comes off, the ring = tap Shift), takes in once for a Take, brakes and lowers at the top
function bot(o = {}) {
  const b = B(), c = cue(), cap = c && c.cap && c.cap.key, ring = c && c.ring;
  key('KeyS', !o.idle && (cap === 'S' || b.step === 'lower' || b.step === 'top'));
  key('KeyW', !o.idle && b.step === 'hang' && b.taken < 0 && b.slack > 0.02);
  key('Space', !o.idle && (cap === 'Space' || (b.step === 'hang' && b.slack <= 0.02) || b.step === 'top' || b.step === 'lower') && !(o.noBrake && b.step === 'catch'));
  if (ring && ring.p > 0.9 && !bot.tapped && !o.noHop) { tap('ShiftLeft'); bot.tapped = true; } if (!ring) bot.tapped = false;
}
function runBelay(o = {}) {
  const log = { clips: 0, frames: 0, maxZone: {}, ropeColours: new Set() }; let f = 0, lastClips = 0;
  for (; g.belay.on && f < (o.max ?? 60 * 420); f++) {
    const b = B(); if (!b) break; if (o.onFrame && o.onFrame(f, b)) break; bot(o);
    const z = g.belay.zone; log.maxZone[z] = (log.maxZone[z] || 0) + 1; step(1);
  }
  log.frames = f; return log;
}
const summary = () => { const L = g.belay.last; return L && { id: L.id, rate: L.rate, count: L.count, short: L.count.short, run: L.run, deck: L.deck, alone: L.alone, fell: L.fell, willFall: L.willFall, learned: L.learned, said: L.said.map(s => s[1]) }; };
const lowestFloor = () => { const w = B()?.w; return w ? C.pose.hips.y - w.floor(C.pose.hips.x, C.pose.hips.z) : null; };

Object.assign(CASES, {
  async belay() {   // CASE_ARG = route id
    const { ok } = startBelay(CASE_ARG); const open = { pill: null }; let minFloor = 9, hud = 0;
    const log = runBelay({ onFrame: f => { const q = lowestFloor(); if (q !== null) minFloor = Math.min(minFloor, q); if (f % 120 === 0) hud = Math.max(hud, [...document.querySelectorAll('#ui .inked, #ui .chip')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0 && !e.classList.contains('wpeb')).length); return false; } });
    releaseAll(); const s = summary();
    return { started: ok, ended: !g.belay.on, mode: g.modes.mode, ...s, frames: log.frames, zones: log.maxZone, minHipsOverFloor: r2(minFloor), hudItemsMax: hud, nokHere: DLG.nokHere, line: DLG.belayLine('ready') };
  },
  async belayShot() {   // CASE_ARG: ' view' | ' orbit' | ' fall' | ' rope-tight' ...
    const { ok } = startBelay('c1'); const arg = CASE_ARG;
    if (arg === 'view') { runBelay({ max: 700 }); return { ok, step: B().step, slack: r2(B().slack) }; }
    if (arg === 'orbit') { runBelay({ max: 500 }); const x0 = innerWidth / 2, y0 = innerHeight / 2; mouse('pointerdown', 0, 1, x0, y0); for (let i = 1; i <= 40; i++) { mouse('pointermove', -1, 1, x0 - i * 8, y0 - i * 2); step(1); } mouse('pointerup', 0, 0, x0 - 320, y0 - 80); dispatchEvent(new WheelEvent('wheel', { deltaY: 420 })); step(90); runBelay({ max: 30 }); return { yaw: r2(g.belay.view.yaw), pitch: r2(g.belay.view.pitch), dist: r2(g.belay.view.dist) }; }
    if (arg === 'fall') { runBelay({ max: 600 }); let f = 0; g.belay.forceFall(); for (; f < 70 && g.belay.on; f++) { bot({ noBrake: true, noHop: true }); step(1); } return { step: B().step, frame: r2(g.belay.view.frame) }; }
    if (arg === 'tight' || arg === 'loose') { runBelay({ max: 400, idle: true }); B().wait = 99; const want = arg === 'tight' ? -0.2 : 1.8; for (let i = 0; i < 40; i++) { B().out = B().need + want; step(1); } return { slack: r2(B().slack), zone: g.belay.zone }; }
    return {};
  },
  async belayCam() {
    const { ok } = startBelay('c1'); runBelay({ max: 600 }); const v = g.belay.view, cam = g.camera, out = { ok, start: { yaw: r2(v.yaw), pitch: r2(v.pitch), dist: r2(v.dist) } };
    const x0 = 600, y0 = 400, angleToHips = () => { const fw = new g.THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), to = C.pose.hips.clone().sub(cam.position).normalize(); return Math.round(Math.acos(Math.min(1, fw.dot(to))) * 180 / Math.PI); };
    out.nokOffCentreDeg0 = angleToHips(); const p0 = cam.position.clone();
    mouse('pointerdown', 0, 1, x0, y0); for (let i = 1; i <= 100; i++) { mouse('pointermove', -1, 1, x0 + i * 10, y0 + (i % 20)); step(1); } mouse('pointerup', 0, 0, x0 + 1000, y0); step(10);
    out.afterDrag = { yaw: r2(v.yaw), turned: r2(v.yaw - out.start.yaw), camMovedM: r2(cam.position.distanceTo(p0)), nokOffCentreDeg: angleToHips(), limitOld: CFG.belay.cam.yaw ?? null };
    const y1 = v.yaw; runBelay({ max: 60 * 4 }); out.heldAfter4s = { yawChange: r2(v.yaw - y1), pitch: r2(v.pitch) };
    const d0 = v.dist; dispatchEvent(new WheelEvent('wheel', { deltaY: 300 })); step(5); const d1 = v.dist; dispatchEvent(new WheelEvent('wheel', { deltaY: -900 })); step(5); out.zoom = { in: [r2(d0), r2(d1)], out: [r2(d1), r2(v.dist)], min: CFG.belay.cam.min, max: CFG.belay.cam.max };
    const eff = () => cam.position.distanceTo(v.centre); step(60); out.effective = r2(eff()); const gy = g.groundHeight(cam.position.x, cam.position.z); out.aboveGround = r2(cam.position.y - gy);
    // the fall: the soft frame only then
    const f0 = v.frame; v.pitch = 0.3; g.belay.forceFall(); let fMax = 0; for (let i = 0; i < 90 && g.belay.on; i++) { bot({}); step(1); fMax = Math.max(fMax, v.frame); } out.fallFrame = { before: r2(f0), during: r2(fMax) };
    runBelay({ max: 60 * 12 }); out.after = { frame: r2(v.frame), assist: r2(v.assist) };
    runBelay({}); releaseAll(); out.rate = summary()?.rate; return out;
  },
  async belayRules() {
    const out = {};
    // a pure lazy belayer (no input at all) ends safely and Nok sets herself down
    startBelay('c2'); put({ belayPrompts: true }); const lz = runBelay({ idle: true, max: 60 * 520 }); releaseAll(); out.lazy = { ended: !g.belay.on, ...summary(), frames: lz.frames };
    // forced falls: on-time brake + hop (soft) against no brake (the rope runs) at two bolts
    const fall = o => { startBelay('c1'); B().willFall = true; runBelay({ max: 60 * 420, onFrame: (f, b) => b.step === 'climb' && g.climb.leadMode.L.clipped.length >= o.clips && b.time > 3 && !b.slip && !b.clip && !b.move, }); const t0 = g.climb.pose.hips.y; g.belay.forceFall(); let minFloor = 9; const run = runBelay({ ...o, max: 60 * 60, onFrame: (f, b) => { const q = lowestFloor(); if (q !== null) minFloor = Math.min(minFloor, q); return b.step === 'hang' && f > 30; } }); const s = { soft: B()?.soft, run: B()?.run, perfect: B()?.perfect, braked: B()?.braked, drop: r2(t0 - g.climb.pose.hips.y), minHipsOverFloor: r2(minFloor), ground: !!g.climb.S.last?.hang?.ground }; g.belay.stop(); releaseAll(); step(200); return s; };
    out.fallSoft = fall({ clips: 2 }); out.fallNoBrake = fall({ clips: 2, noBrake: true, noHop: true }); out.fallHard = fall({ clips: 2, noHop: true });
    return out;
  },
  async pill() {   // the second pill on the route's marker, key B, and talking to Nok
    g.goto('crags'); step(5); put({ belayTired: undefined }); const r = g.crags.routes[0]; g.hero.teleport(r.marker.x + 0.8, r.marker.z + 0.8, 0); step(30);
    const pill = document.querySelector('.belaypill'), pillShown = shown('.belaypill'), txt = pill?.textContent;
    tap('KeyB'); step(3); const startedByKey = g.belay.on && g.modes.mode === 'belay'; g.belay.stop(); step(200); releaseAll();
    g.goto('woods'); step(3); const woodsNokHere = DLG.nokHere; g.goto('crags'); step(3);
    return { pill: !!pill, pillShown, txt, startedByKey, backToWalk: g.modes.mode === 'walk', nokHereCrags: DLG.nokHere, nokHereWoods: woodsNokHere, nokName: DLG.belayLine('ready'), nokSpot: g.npcs.nokSpot.wall, spots: g.crags.routes.map(q => q.belay && q.belay.wall) };
  },
});

let CASE_ARG = '', CASE_NAME = typeof CASE === 'string' ? CASE : '';
{ const m = CASE_NAME.split(':'); CASE_NAME = m[0]; CASE_ARG = m[1] || ''; }
if (!CASES[CASE_NAME]) throw new Error('no case ' + CASE_NAME);
return await CASES[CASE_NAME]();
