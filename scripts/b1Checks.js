// B1 / B1b / B1c / B1d checks (browser, ?debug): you belay Nok with the action keys (S pay out, W take in, Space brake, Shift hop, Esc stop). Real key events on the page, game time by __game.step.
// Load by g7Shot.mjs, then e.g.
//   return await __b1.run();                      every pass item
//   return await __b1.watch('wall');              one part
//   return await __b1.shot('reach', 'en');        set up a screenshot
// The "watching" belayer below reads only what a player sees: her joints, how the rope hangs (its belly, drawn about ten times a second), which draws hold it and her bubble. It never reads the belay's own
// state or timers. Rule checks (fallAndMeasure and the like) do read the belay: they test what a mistake costs, not how a player finds out.
// Routes are picked by kind ('wall' = the first line on the karst ring, 'roof' = the first line of the Drip Cave, 'camp' = the camp wall, 'tall' = the first long line), never by id.
(() => {
  const G = () => window.__game, step = n => G().step(n, 1 / 60), B = () => G().belay.B, C = () => G().climb, M = () => C().leadMode;
  const r2 = x => (typeof x === 'number' ? +x.toFixed(2) : x);
  // ---------- your hands: the keyboard (and a mouse, to show it does nothing now)
  const keys = new Set();
  const key = (code, down) => { if (down === keys.has(code)) return; if (down) keys.add(code); else keys.delete(code); dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })); };
  const tap = code => { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
  const hands = ({ S = false, W = false, Space = false }) => { key('KeyS', S); key('KeyW', W); key('Space', Space); };
  const canvas = () => document.querySelector('canvas');
  const mouse = (type, button, buttons, x = 600, y = 400, id = 1) => canvas().dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'mouse', button, buttons, clientX: x, clientY: y, bubbles: true }));
  const release = () => { for (const k of [...keys]) key(k, false); };
  const save = () => JSON.parse(localStorage.getItem('peendiwa.v1') || '{}');
  const untire = () => { const s = save(); delete s.belayTired; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); };
  const setPrompts = on => { const s = save(); s.belayPrompts = on; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); };
  function leave() { release(); if (G().belay.on) { G().belay.stop(); for (let i = 0; i < 60 && G().belay.on; i++) step(1); } step(2); }
  function route(kind) {
    if (typeof kind === 'object') return kind;
    const g = G(), id = kind === 'roof' ? 'drip' : 'hub'; if (g.place.id !== id) { leave(); g.goTo(id); step(5); }
    return kind === 'roof' ? g.place.cave.routes[0] : kind === 'camp' ? g.leads[0] : kind === 'tall' ? g.mount.routes[0] : g.crag.routes[0];
  }
  // walk up to the line and press B. fall: 'force' = she will fall, else she does not
  function start(kind, { fall = false, keep = false, prompts } = {}) {
    leave(); if (!keep) untire(); const g = G(), r = route(kind), yaw = Math.atan2(-r.front.x, -r.front.z);
    g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; step(40);
    const pill = r.pill.belayEl, shown = pill && pill.style.display !== 'none', label = pill?.textContent;
    if (prompts !== undefined) setPrompts(prompts);
    tap('KeyB'); step(1);
    if (!g.belay.on) { if (keep) return { r, refused: true }; throw new Error('belay did not start on ' + r.id); }
    if (!fall) B().willFall = false; else if (fall === 'force') B().willFall = true;
    return { r, shown, label };
  }

  // ---------- what a belayer sees
  // (in Thai the same words are read through this table of what her bubble says, one line per key, built when the language is switched)
  const tr = {};
  const bubble = () => { const e = document.getElementById('nokbubble'), x = e && getComputedStyle(e).display !== 'none' ? e.querySelector('div')?.textContent ?? '' : ''; return tr[x] ?? x; };
  function eyes() {
    const trail = { lHand: [], rHand: [] }; let was = null, drop = 0, armed = 0;
    return () => {
      const p = C().pose, w = M().L?.wall; if (!w) return null;
      const tie = p.hips.clone().lerp(p.chest, 0.12).addScaledVector(w.front, -0.06);
      // a hand down at her tie-in: she is taking rope
      const reach = ['lHand', 'rHand'].some(j => p[j].distanceTo(tie) < 0.22);
      // a hand shaking on its hold: it goes to and fro many times in a sixth of a second
      let shake = false;
      for (const j of ['lHand', 'rHand']) { const l = trail[j]; l.push(p[j].dot(w.right)); if (l.length > 11) l.shift(); let n = 0, d0 = 0; for (let i = 1; i < l.length; i++) { const d = l[i] - l[i - 1]; if (Math.abs(d) < 0.015) continue; if (d0 && Math.sign(d) !== d0) n++; d0 = Math.sign(d); } if (n >= 3) shake = true; }
      // coming off: BOTH hands let go and moving fast (climbing, one hand always stays on its hold; on a roof the hips hardly drop, so this is not about height)
      const now = [p.hips.clone(), p.lHand.clone(), p.rHand.clone()], sp = was ? now.map((q, i) => (was[i].y - q.y) * 60) : [0, 0, 0], vy = was ? (now[0].y - was[0].y) * 60 : 0; was = now;
      armed = shake ? 120 : Math.max(0, armed - 1); drop = armed && sp[1] > 0.35 && sp[2] > 0.35 ? drop + 1 : 0;   // (sp: how fast each goes DOWN, a shake is sideways) she has shown the foot-slip and shake, and now she comes off
      const sg = M().rope.sag;
      return { reach, shake, vy, dropping: drop === 2, draws: M().L.clipped.length, say: bubble(), belly: sg.on ? sg.depth : 0 };
    };
  }
  // ---------- B1d: what the prompts look like on the page (the key cap, the ring) and where she is on the screen
  const capEl = () => { const e = document.getElementById('belaycap'); return e && getComputedStyle(e).display !== 'none' ? { key: e.querySelector('b').textContent, r: e.getBoundingClientRect(), fill: e.querySelector('i').style.display !== 'none' ? e.querySelector('i').style.width : null, ink: e.querySelector('svg path:last-child')?.getAttribute('fill') } : null; };
  const ringEl = () => { const e = document.getElementById('belayring'); return e && getComputedStyle(e).display !== 'none' ? { r: e.getBoundingClientRect(), hit: e.classList.contains('hit') } : null; };
  const JN = ['head', 'chest', 'hips', 'lSh', 'rSh', 'lEl', 'rEl', 'lHand', 'rHand', 'lKnee', 'rKnee', 'lFoot', 'rFoot'];
  function nokBox() { const g = G(), p = C().pose, q = v(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const j of JN) { g.worldToScreen(p[j], g.camera, q); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } return { x0, y0, x1, y1 }; }
  // how far a rect is from her box (0 = touching or over it), and whether they overlap
  const apart = (r, b) => { const dx = Math.max(b.x0 - r.right, r.left - b.x1, 0), dy = Math.max(b.y0 - r.bottom, r.top - b.y1, 0); return { px: Math.hypot(dx, dy), over: r.left < b.x1 && r.right > b.x0 && r.top < b.y1 && r.bottom > b.y0 }; };
  const ringGap = (r, b) => Math.min(b.x0 - r.left, r.right - b.x1, b.y0 - r.top, r.bottom - b.y1);   // how far the ring still is from her (negative: it is crossing her)
  // what the prompts do over a whole belay: where they show, and where they are
  function promptAcc() { return { frames: 0, caps: { S: 0, Space: 0 }, ring: 0, capEps: { S: 0, Space: 0 }, ringEps: 0, wrongMoment: 0, overHer: 0, farPx: 0, ringCrosses: 0, ringFarPx: 0, capOff: 0, overBubble: 0, solidWhenHeld: 0, fills: [], was: { cap: '', ring: false } }; }
  function promptLook(a) {
    const b = B(), c = capEl(), r = ringEl(), cl = b.clip, moment = { S: !!cl && (cl.phase === 'reach' || cl.phase === 'wait'), fall: (b.step === 'climb' && !!b.slip) || (b.step === 'catch' && !b.checked) }; a.frames++;
    const box = nokBox();
    if (c) {
      a.caps[c.key]++; if (c.key !== a.was.cap) a.capEps[c.key]++; if (!(c.key === 'S' ? moment.S : c.key === 'Space' ? moment.fall : false)) a.wrongMoment++;
      const d = apart(c.r, box); if (d.over) a.overHer++; a.farPx = Math.max(a.farPx, d.px); if (c.r.left < 0 || c.r.top < 0 || c.r.right > innerWidth || c.r.bottom > innerHeight) a.capOff++;
      const bb = document.getElementById('nokbubble'); if (bb && getComputedStyle(bb).display !== 'none') { const q = bb.getBoundingClientRect(); if (c.r.left < q.right && c.r.right > q.left && c.r.top < q.bottom && c.r.bottom > q.top) a.overBubble++; }
      if (c.key === 'S' && c.fill) a.fills.push(parseFloat(c.fill.replace(/.*\* /, '')) || 0);
    }
    if (r) { a.ring++; if (!a.was.ring) a.ringEps++; if (!moment.fall) a.wrongMoment++; if (ringGap(r.r, box) < 0) a.ringCrosses++; a.ringFarPx = Math.max(a.ringFarPx, ringGap(r.r, box)); }
    a.was.cap = c ? c.key : ''; a.was.ring = !!r;
  }
  const promptOut = a => ({ frames: a.frames, capFramesS: a.caps.S, capFramesSpace: a.caps.Space, ringFrames: a.ring, capEpisodesS: a.capEps.S, capEpisodesSpace: a.capEps.Space, ringEpisodes: a.ringEps, wrongMoment: a.wrongMoment, capOverHer: a.overHer, capFarthestPx: r2(a.farPx), capOffScreen: a.capOff, capOverBubble: a.overBubble, ringCrossesHer: a.ringCrosses, ringFarthestPx: r2(a.ringFarPx) });
  // the watching belayer. Brake on whenever nothing else is being done. Gives rope while she reaches for a clip, and when the belly is small; takes in when it is big. A hand shaking = hands off the rope, brake on.
  // She is off = hop a beat later. After "Take!": takes in until the rope is straight, brake on until she climbs again. At "Lower me!": brake and S, easing off if she comes down fast.
  // options: idle (no keys at all), missAt [n..] (does not give rope when n draws hold the rope), noBrake, noHop, late (s before the hop), fastLower (S without the brake)
  function watcher(o = {}) {
    const look = eyes(), log = { reach: [], slip: [], fall: [], slack: [], hops: 0 }; let f = 0, giving = false, n = 0, since = 0, hopAt = -1, lowering = false, short = false, wasReach = false, missed = 0, afterFall = false, slipT = -9, belly = 0, skip = false, ringTapped = false;
    const act = () => {
      if (!G().belay.on) return; const s = look(); if (!s) return; f++; const t = f / 60;
      if (f % 6 === 0) { G().draw(); belly = M().rope.sag.on ? M().rope.sag.depth : 0; }
      if (s.say === 'Slack!' && !short) log.slack.push(t); short = s.say === 'Slack!';
      if (B().step === 'catch' && log.catchAt === undefined) log.catchAt = t;   // (measuring only)
      if (s.say === 'Lower me!') lowering = true;
      if (s.say === 'Take!') afterFall = true;
      if (s.say === 'Okay, climbing again.') afterFall = false;
      if (o.idle) return;
      // the ring: Shift as it meets her (its edge within 17 px of her), once per ring
      if (!o.offPrompts) { const rg = ringEl(); if (rg && !ringTapped) { if (ringGap(rg.r, nokBox()) <= (o.ringGap ?? 17)) { ringTapped = true; if (!o.noHop) { tap('ShiftLeft'); log.hops++; } } } if (!rg) ringTapped = false; }
      const brake = true, atFall = !o.noBrake;   // (noBrake: the hand is off the brake from the slip to the catch)
      if (lowering) { hands({ Space: !(o.fastLower && s.vy < -0.3), S: o.fastLower ? true : s.vy > -1.5 }); return; }
      if (s.shake && t - slipT > 2) { slipT = t; log.slip.push(t); giving = false; }
      if (s.dropping && t - (log.fall.at(-1) ?? -9) > 3) { log.fall.push(t); giving = false; afterFall = true; if (o.offPrompts) hopAt = t + (o.late ?? 0.3); }
      if (hopAt >= 0 && t >= hopAt) { hopAt = -1; if (!o.noHop) { tap('ShiftLeft'); log.hops++; } }
      if (t - slipT < 1.2 || hopAt >= 0 || B().step === 'catch') { hands({ Space: atFall }); return; }
      if (afterFall) { hands({ Space: brake, W: belly > 0.04 }); return; }
      if (s.reach && !wasReach) { n = s.draws; if (o.missAt?.includes(s.draws)) { missed++; skip = true; } else { giving = true; since = t; log.reach.push(t); } }
      wasReach = s.reach;
      if (skip && s.draws > n) skip = false;
      if (skip) { hands({ Space: brake }); return; }
      if (giving && (s.draws > n || t - since > 6)) giving = false;
      if (giving) { hands({ S: true }); return; }
      if (belly < 0.45) hands({ S: true }); else if (belly > 1.4) hands({ W: true, Space: brake }); else hands({ Space: brake });
    };
    act.log = log; return act;
  }

  // ---------- what is on the screen while belaying: nothing but her bubble (and the hint, once)
  const v = () => new (G().THREE.Vector2)();
  const shownEls = () => [...document.querySelectorAll('#ui > *, body > div, body > button')].filter(e => { if (['ui', 'dbg', 'load'].includes(e.id) || e.tagName === 'SCRIPT') return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (e.id === 'startrings' && !e.children.length) return false; return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; });
  const on = q => q.x >= 0 && q.y >= 0 && q.x <= innerWidth && q.y <= innerHeight;
  const screenAcc = () => ({ samples: 0, other: new Set(), over: 0, nokOff: 0, clipOff: 0, youOff: 0, ropeOff: 0, nokPx: 999 });
  function lookAtScreen(acc) {
    const g = G(), els = shownEls(), p = C().pose, at = q => g.worldToScreen(q, g.camera, v()), pts = ['head', 'chest', 'hips', 'lHand', 'rHand', 'lFoot', 'rFoot'].map(j => at(p[j]));
    acc.samples++;
    for (const e of els) {
      if (!['nokbubble', 'belayhint', 'belaycap', 'belayring'].includes(e.id)) acc.other.add(e.id || e.className);
      if (e.id === 'belaycap' || e.id === 'belayring') continue;   // (they have their own check: promptLook)
      const r = e.getBoundingClientRect(); if (pts.some(q => q.x >= r.left && q.x <= r.right && q.y >= r.top && q.y <= r.bottom)) acc.over++;
    }
    if (!on(pts[0]) || !on(pts[2])) acc.nokOff++;
    acc.nokPx = Math.min(acc.nokPx, Math.round(Math.max(...pts.map(q => q.y)) - Math.min(...pts.map(q => q.y))));
    const L = M().L, c = L.clipped.length ? L.bolts[L.clipped.at(-1)].pos : null; if (c && !on(at(c))) acc.clipOff++;
    if (!on(at(g.npcs.byId.nok.pose.chest))) acc.youOff++;
    if (M().rope.sag.on && !on(at(M().rope.sag.low))) acc.ropeOff++;
  }
  const screenOut = a => ({ samples: a.samples, other: [...a.other], overNok: a.over, nokOffScreen: a.nokOff, nokLeastPx: a.nokPx, lastClipOffScreen: a.clipOff, belayerOffScreen: a.youOff, ropeLowOffScreen: a.ropeOff });
  function budget(acc) { const g = G(); g.draw(); acc.calls = Math.max(acc.calls, g.stats.calls); acc.tris = Math.max(acc.tris, g.stats.tris); }

  // ---------- run a belay to its end with `act` every frame -> what happened
  function runOut(act, { max = 60 * 900, look = false, draw = false } = {}) {
    const sc = screenAcc(), pa = promptAcc(), bd = { calls: 0, tris: 0 }; let f = 0, quiet = 0, worst = 0, mark = '';
    const rec = { sent: false, lowered: null, pumpMax: 0, minHips: 99, slackMin: 9, slackMax: -9 };
    while (G().belay.on && f < max) {
      act?.(); step(1); f++;
      if (!G().belay.on) break;
      const b = B(), L = M().L, h = C().hands, now = `${b.step}|${h.L.hold?.i}|${h.R.hold?.i}|${L?.clipped.length}|${Math.round(C().pose.hips.y * 2)}`;
      if (now === mark) quiet += 1 / 60; else { quiet = 0; mark = now; } worst = Math.max(worst, quiet);
      if (L?.sent) rec.sent = true;
      promptLook(pa);
      rec.pumpMax = Math.max(rec.pumpMax, C().pump);
      if (b.step === 'untie' && !rec.lowered) { const w = b.w, a = w.surf(b.footU, 0.3, { p: new (G().THREE.Vector3)(), n: new (G().THREE.Vector3)(), t: new (G().THREE.Vector3)() }).p, p = C().pose.hips; rec.lowered = { fromFootM: r2(Math.hypot(p.x - (a.x + w.front.x * 0.62), p.z - (a.z + w.front.z * 0.62))), alongFaceM: r2(Math.abs(w.uy(p).u - b.footU)) }; }
      if (look && f % 20 === 0 && f > 90 && b.step !== 'tie') lookAtScreen(sc);
      if (draw && f % 90 === 0) budget(bd);
    }
    release();
    const b = G().belay.last ?? {};
    return {
      ended: !G().belay.on, seconds: r2(f / 60), longestStillS: r2(worst), sent: rec.sent, count: { ...b.count }, rate: b.rate, run: b.run, deck: b.deck, fast: b.fast, plain: b.plain, alone: b.alone, learnedHolds: b.learned, shortRow: b.shortRow,
      pumpMax: r2(rec.pumpMax), topSpeed: r2(b.top), lowered: rec.lowered, said: [...new Set((b.said || []).map(s => s[1]))], mode: G().modes.mode, perfect: b.perfect, prompts: b.prompts, prompt: promptOut(pa), ...(look ? { screen: screenOut(sc) } : {}), ...(draw ? { budget: bd } : {}),
    };
  }
  const learned = r => { const m = save().mastery?.[r.id] || {}, n = Array.isArray(m) ? m.filter(Boolean).length : Object.values(m).filter(Boolean).length; return { holds: n, of: C().walls[r.id].holds.length, maxCount: Math.max(0, ...Object.values(m)) }; };
  const writes = r => { const s = save(); return { attempts: s.attempts?.[r.id] ?? 0, tick: !!s.ticks?.[r.id], lead: s.lead?.[r.id]?.style ?? null, progress: JSON.stringify(s.progress ?? null), belay: s.belays?.[r.id] ?? null, tired: !!s.belayTired }; };

  // a whole belay by the watching belayer, her fall on
  function watch(kind, o = {}, fall = 'force') {
    const before = JSON.stringify(save().progress ?? null);
    const { r, shown, label } = start(kind, { fall, prompts: o.prompts ?? true }), id = r.id, eye = watcher({ ...o, offPrompts: o.prompts === false }), out = runOut(eye, { look: true, draw: true }), w = writes(r), L = eye.log;
    return { kind, id, grade: r.grade, pill: { shown, label }, ...out, seen: { reaches: L.reach.length, slips: L.slip.length, falls: L.fall.length, hops: L.hops, tellS: L.slip.length && L.catchAt ? r2(L.catchAt - L.slip[0]) : null, slackSaid: L.slack.length }, learned: learned(r), noXpNoTick: w.progress === before && !w.attempts && !w.tick && !w.lead, note: w.belay, tired: w.tired };
  }
  // nobody touches anything: it still ends (safely, Scary); how long after she starts reaching does the short-rope come
  function lazy(kind) {
    const { r } = start(kind, { fall: 'force' }), eye = watcher({ idle: true }), out = runOut(eye, { look: true, max: 60 * 1500 }), L = eye.log;
    return { kind, id: r.id, ...out, reaches: L.reach.length, slacks: L.slack.length, learned: learned(r), tired: writes(r).tired };
  }

  // climb with `eye` on the rope until `when()` says so
  function until(when, eye = watcher(), max = 60 * 400) { for (let f = 0; f < max && G().belay.on; f++) { if (when()) { release(); return true; } eye(); step(1); } release(); return false; }
  const midMove = clips => () => B().step === 'climb' && M().L.clipped.length >= clips && !B().clip && B().move?.going && B().move.t > 0.1;
  // (when the rule tests tap Shift: a wall fall comes tight after a free fall of its length; under a roof the rope comes tight within a quarter of a second, and the window runs on 0.3 s after)
  const tightIn = F => (F.air ? 0.25 : Math.sqrt(2 * Math.max(0.1, F.y0 - F.rest) / 9.8));
  // her fall at once. brake: Space held through it; hop: 'right' (just before the rope comes tight) | 'early' | 'late' | null; slack: set the slack first
  function fallAndMeasure({ brake = true, hop = null, slack } = {}) {
    release(); const b = B(), w = b.w;
    if (slack !== undefined) { b.out = b.need + slack; b.slack = slack; }
    const clip = M().L.clipped.at(-1), before = { clip, slack: r2(b.slack), heightM: r2(C().pose.hips.y - w.floor(C().pose.hips.x, C().pose.hips.z)) };
    if (brake) key('Space', true);
    if (!G().belay.forceFall()) throw new Error('no fall');
    const F = M().L.fall, tT = tightIn(F), meetIn = b.prompts && b.meet !== null ? b.meet - b.time : null;   // (with the ring: the taps are timed on where it meets her; without, on the B1c window)
    const at = (meetIn !== null ? { right: meetIn, early: Math.max(0, meetIn - 0.3), late: meetIn + 0.3 } : { right: F.air ? 0.25 : tT - 0.15, early: 0.05, late: tT + (F.air ? 0.8 : 0.25) })[hop] ?? -1;
    let minHips = 99, t = 0, tapped = false;
    for (let i = 0; i < 60 * 6 && B().step === 'catch'; i++) {
      if (!tapped && at >= 0 && t >= at) { tapped = true; tap('ShiftRight'); }
      step(1); t += 1 / 60; const p = C().pose.hips; minHips = Math.min(minHips, p.y - w.floor(p.x, p.z));
    }
    release(); const h = C().last.hang;
    return { ...before, tightAfterS: r2(tT), meetInS: meetIn === null ? null : r2(meetIn), perfect: b.perfect, soft: h.soft, braked: b.braked, run: b.run, dropM: r2(h.drop), lowestM: r2(h.low), hipsMinM: r2(Math.min(minHips, h.minHips)), ground: h.ground, deck: b.deck, said: b.line, air: !!h.air };
  }
  function falls(kind, clips = 3, prompts = true) {
    const one = (o, slack = 0.5) => { start(kind, { prompts }); if (!until(midMove(clips))) throw new Error('never got there'); return fallAndMeasure({ slack, ...o }); };
    const out = { kind, right: one({ hop: 'right' }), noHop: one({}), noBrake: one({ brake: false, hop: 'right' }), early: kind === 'roof' && !prompts ? null : one({ hop: 'early' }), late: one({ hop: 'late' }), moreSlack: one({ hop: 'right' }, 2.5) };
    // a hop while her foot is still slipping is too early, even if you hop again as she falls
    start(kind, { fall: 'force', prompts }); until(() => !!B().slip); step(6); tap('ShiftLeft'); key('Space', true); for (let i = 0; i < 60 && B().step !== 'catch'; i++) step(1); step(20); tap('ShiftLeft'); for (let i = 0; i < 400 && B().step === 'catch'; i++) step(1);
    out.hopInTell = { soft: C().last.hang.soft, hopEarly: B().hopEarly }; leave(); return out;
  }
  // from every bolt, with all the slack there is and no brake (the worst)
  function ground(kind) {
    const { r } = start(kind), n = M().walls.get(r.id).bolts.length, rows = [];
    for (let k = 1; k < n; k++) {
      for (const o of [{ brake: false }, { brake: true, hop: 'right' }]) {
        if (!until(midMove(k))) break;
        if (M().L.clipped.length > k) break;
        rows.push(fallAndMeasure({ slack: 3.5, ...o }));
        until(() => B().step !== 'hang' && B().step !== 'catch', watcher({ }), 60 * 120);
      }
    }
    const out = runOut(watcher());
    return { kind, id: r.id, bolts: n, falls: rows.length, fromClips: [...new Set(rows.map(x => x.clip))], lowestHipsM: Math.min(...rows.map(x => x.hipsMinM)), longestDropM: Math.max(...rows.map(x => x.dropM)), clamped: rows.filter(x => x.ground).length, then: { ended: out.ended, sent: out.sent } };
  }

  // ---------- the rope: the same stance with the line tight, with its belly, with a loop
  const still = () => B().step === 'climb' && !B().clip && !B().move && B().wait > 0.2 && !M().clippable() && Object.values(C().hands).every(h => h.state === 'grip');
  function pose3(slack) { for (let i = 0; i < 45; i++) { B().wait = 9; B().out = B().need + slack; step(1); } }
  // how far any point of the drawn rope is from the straight line between its ends (the segment), in screen pixels
  function sagPx() {
    const g = G(), s = M().rope.sag, pts = M().rope.pts.slice(s.from, s.to + 1).map(x => g.worldToScreen(x.p, g.camera, v())), a = pts[0], b = pts.at(-1), l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return Math.max(...pts.map(q => { const t = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / (l * l))); return Math.hypot(q.x - (a.x + t * (b.x - a.x)), q.y - (a.y + t * (b.y - a.y))); }));
  }
  function sag(kind, clips) {
    start(kind); if (!until(() => M().L.clipped.length >= clips && still())) throw new Error('no still stance');
    const out = { kind, clips };
    for (const [name, s] of [['tight', -0.5], ['good', 0.45], ['loop', 2.5]]) { pose3(s); G().draw(); out[name] = { depthM: r2(M().rope.sag.depth), px: Math.round(sagPx()) }; }
    leave(); return out;
  }

  // ---------- the rules
  function rules() {
    const out = {};
    const s = save(); delete s.belayHint; localStorage.setItem('peendiwa.v1', JSON.stringify(s));
    const hint = () => { const e = document.getElementById('belayhint'); return getComputedStyle(e).display !== 'none' && +e.style.opacity > 0.05 ? e.textContent : ''; };
    start('wall'); step(30); out.hint = { first: hint() }; step(60 * 7); out.hint.after = hint(); leave(); start('wall'); step(30); out.hint.secondTime = hint();
    // keys: S gives (not with the brake on), W takes in (as far as tight), nothing moves by itself
    until(still); B().wait = 99; let o = B().out; step(60); out.byItself = r2(B().out - o);
    key('KeyS', true); step(60); out.sPerS = r2(B().out - o); key('KeyS', false); o = B().out;
    key('Space', true); key('KeyS', true); step(60); out.brakeBlocksS = r2(B().out - o); release();
    o = B().out; key('KeyW', true); step(60); out.wPerS = r2(o - B().out); key('KeyW', false);
    key('KeyW', true); step(90); out.wStopsAtTight = r2(B().slack); key('KeyW', false);
    // the left mouse button does nothing now
    o = B().out; mouse('pointerdown', 0, 1); step(60); mouse('pointerup', 0, 0); out.mouseMoves = r2(B().out - o);
    // a clip nobody gives rope for: "Slack!" after 1.5 s, pump +15, she pulls it herself after 6 s; the second one in a row, pumped: she comes off if the seed is under 40 %
    B().wait = 0.3;
    const reach = (feed) => until(() => !!B().clip, feed ? () => hands({ S: true }) : () => {}, 60 * 240);
    const shortOne = rand => {
      B().rand = () => rand; if (!reach(false)) throw new Error('no clip'); B().out = B().need - 1;
      const t0 = B().time, pump = C().pump, shorts = B().count.short, selfs = B().self, r = {};
      for (let i = 0; i < 60 * 12 && B().clip && B().clip.phase !== 'going' && !B().slip && B().step === 'climb'; i++) { step(1); if (B().count.short > shorts && r.shortAfterS === undefined) { r.shortAfterS = r2(B().time - t0); r.pumpUp = r2(C().pump - pump); step(1); r.line = bubble(); r.row = B().shortRow; } if (B().self > selfs && r.selfAfterS === undefined) r.selfAfterS = r2(B().time - t0); }
      step(10); r.slipped = !!B().slip || B().step === 'catch'; return r;
    };
    const finish = () => { for (let i = 0; i < 60 * 30 && (B().clip || B().slip || B().step === 'catch' || B().step === 'hang'); i++) { hands({ S: B().step === 'climb', Space: B().step !== 'climb' }); if (B().step === 'hang' && B().slack > 0.02) key('KeyW', true); else key('KeyW', false); step(1); } release(); };
    const goodOne = () => { B().rand = () => 0.99; reach(true); for (let i = 0; i < 60 * 8 && B().clip && B().clip.phase !== 'going'; i++) { hands({ S: true }); step(1); } release(); const r = { row: B().shortRow, good: B().count.good }; finish(); return r; };
    out.shorts = { a: shortOne(0.99) }; finish(); out.shorts.b = shortOne(0.99); finish(); out.shorts.c = goodOne(); out.shorts.d = shortOne(0.2); finish(); out.shorts.e = shortOne(0.2); finish();
    // the camera: left or right drag looks round; let go and it comes back to her
    step(60); const y0 = G().belay.view.yaw; mouse('pointerdown', 0, 1, 600, 400, 5); for (let i = 1; i <= 20; i++) { mouse('pointermove', -1, 1, 600 + i * 12, 400 + i * 3, 5); step(1); } const y1 = G().belay.view.yaw; step(150); const y2 = G().belay.view.yaw; mouse('pointerup', 0, 0, 840, 460, 5); step(60); const y3 = G().belay.view.yaw; step(180);
    out.orbit = { before: r2(y0), dragged: r2(y1), stillHeld: r2(y2), s1AfterLetGo: r2(y3), later: r2(G().belay.view.yaw) };
    leave(); return out;
  }
  // "Take!": W until it is tight, Space and she rests; let the brake go and she sinks and calls again
  function takeRest() {
    start('wall'); if (!until(midMove(3))) throw new Error('never got there'); B().out = B().need + 0.6; G().belay.forceFall(); for (let i = 0; i < 400 && B().step !== 'hang'; i++) step(1);
    const out = { slackAtHang: r2(B().slack) }; for (let i = 0; i < 60 * 3 && B().line !== 'take'; i++) step(1); out.calls = B().line;
    key('Space', true); step(60); out.waitsForW = B().taken < 0;
    key('KeyW', true); for (let i = 0; i < 60 * 3 && B().taken < 0; i++) step(1); key('KeyW', false); out.restsWhenTightAndBraked = B().taken >= 0 && !!M().L.taking; const p0 = C().pump; step(60 * 3); out.pumpDown = r2(p0 - C().pump);
    key('Space', false); step(2); out.sinks = { taken: B().taken, slack: r2(B().slack), calls: B().line, taking: !!M().L.taking };
    leave();
    // not braked: tight but nothing holds her: after a while she sinks and calls
    start('wall'); until(midMove(3)); B().out = B().need + 0.6; G().belay.forceFall(); for (let i = 0; i < 400 && B().step !== 'hang'; i++) step(1); for (let i = 0; i < 60 * 3 && B().line !== 'take'; i++) step(1);
    key('KeyW', true); for (let i = 0; i < 60 * 8 && B().slack > 0.02; i++) step(1); key('KeyW', false); out.tightFirst = B().slack <= 0.02; B().out = B().need; B().looseT = 0; const s0 = B().slack; step(60 * 2); out.unbracedSlipsBack = r2(B().slack - s0);
    leave(); return out;
  }
  // lowering: Space + S slow, S alone fast ("Easy!"), nothing = she stops, Esc
  function lowerRules() {
    start('wall'); until(() => B().step === 'top'); step(20); const out = { asks: bubble() }; step(60 * 3); out.stillAtAnchor = B().step === 'top';
    key('KeyS', true); step(10); out.sAloneDoesNotStart = B().step === 'top'; key('Space', true); step(90); let top = B().speed; out.slowSpeed = r2(top); out.slowOk = B().step === 'lower';
    key('Space', false); step(70); out.fastSpeed = r2(B().speed); out.easy = bubble(); out.fastCount = B().fast; key('KeyS', false); step(80); out.stopped = r2(B().speed);
    const y = C().pose.hips.y; step(60 * 3); out.stayedM = r2(Math.abs(C().pose.hips.y - y));
    hands({ Space: true, S: true }); for (let i = 0; i < 60 * 80 && G().belay.on && B().step !== 'untie'; i++) step(1); release(); for (let i = 0; i < 60 * 8 && G().belay.on; i++) step(1);
    out.ended = !G().belay.on; out.rate = G().belay.last?.rate; leave();
    start('wall'); until(() => M().L.clipped.length >= 1); tap('Escape'); for (let i = 0; i < 60; i++) step(1); const r = route('wall'); const noted = JSON.stringify(save().belays ?? null);
    out.esc = { on: G().belay.on, mode: G().modes.mode, atMarkerM: r2(Math.hypot(G().state.x - r.marker.x, G().state.z - r.marker.z)), noteUnchanged: JSON.stringify(save().belays ?? null) === noted };
    return out;
  }
  function chance() { const f = G().belay.fallChance; return { c6a: r2(f('6a (5.10a)')), c6c: r2(f('6c (5.11a)')), c7b: r2(f('7b (5.12b)')), c5c: r2(f('5c (5.9)')) }; }
  // the rating table, on the same wall: clean (soft catch) = Great; a missed clip = OK; no brake and a missed clip = Scary; nothing touched = Scary (and she will not belay again this slot, until it moves on)
  function rating() {
    const fresh = () => { const s = save(); delete s.mastery; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); };
    const row = (o, kind = 'wall') => { fresh(); const g = watch(kind, o); return { rate: g.rate, count: g.count, run: g.run, deck: g.deck, fast: g.fast, plain: g.plain, alone: g.alone, held: g.learnedHolds, tired: g.tired }; };
    const out = { great: row({}), ok: row({ missAt: [2] }), fastLower: row({ fastLower: true }), scary: row({ noBrake: true, missAt: [1, 3] }) };
    const tiredBefore = save().belayTired; const t = start('wall', { keep: true }); out.refusedWhenTired = !!t.refused && !!tiredBefore; leave();
    untire(); return out;
  }
  function nearDeck() { start('wall'); if (!until(midMove(1))) throw new Error('never got there'); const out = fallAndMeasure({ brake: true, hop: 'right', slack: 0.4 }); out.countedDeck = B().deck; leave(); return out; }

  // ---------- B1d: the setting row, the star, the resting pill
  function settingRow() {
    const g = G(), out = {}; g.journal.show(); const row = () => g.journal.el.querySelector('[data-k="bp"]');
    out.text = row()?.textContent; out.default = save().belayPrompts !== false;
    row()?.click(); out.afterClick = row()?.textContent; out.saved = save().belayPrompts; row()?.click(); out.back = row()?.textContent; out.savedBack = save().belayPrompts;
    g.journal.hide(); return out;
  }
  // a Great belay with the prompts on, and one with them off: the note of the second has the star
  function starNotes() {
    const out = {}; const r = route('wall');
    const on = watch('wall', { prompts: true }); out.on = { rate: on.rate, star: !!on.note?.star, text: journalAt(r) }; G().journal.hide();
    const off = watch('wall', { prompts: false }); out.off = { rate: off.rate, star: !!off.note?.star, text: journalAt(r), shown: off.prompt }; G().journal.hide();
    const scary = watch('wall', { prompts: false, noBrake: true, missAt: [1, 3] }); out.offScary = { rate: scary.rate, star: !!scary.note?.star }; untire();
    setPrompts(true); return out;
  }
  // a Scary belay: the pill by the line says Nok is resting (greyed) until the next slot, and the belay will not start
  function tiredPill(stay = false) {
    const out = {}, s0 = save(); s0.cond = { day: 3, slot: 0 }; delete s0.belayTired; localStorage.setItem('peendiwa.v1', JSON.stringify(s0));
    const g = G(), r = route('wall'), yaw = Math.atan2(-r.front.x, -r.front.z), pill = r.pill.belayEl, look = () => ({ text: pill.textContent, rest: pill.classList.contains('rest'), opacity: +getComputedStyle(pill).opacity, shown: getComputedStyle(pill).display !== 'none', aria: pill.getAttribute('aria-disabled') });
    const at = () => { leave(); g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; step(70); };
    at(); out.before = look(); const was = JSON.stringify(look()); out.scary = watch('wall', { noBrake: true, missAt: [1, 3] }).rate;
    at(); out.rested = look(); if (stay) return out; const t = start('wall', { keep: true }); out.refused = !!t.refused; leave();
    const s1 = save(); s1.cond = { day: 3, slot: 1 }; localStorage.setItem('peendiwa.v1', JSON.stringify(s1)); at(); out.next = look();
    const t2 = start('wall', { keep: true }); out.startsAgain = !t2.refused && G().belay.on; leave(); untire(); return out;
  }

  // every lead line there is, belayed by the watching belayer with her fall on
  function sweep(from = 0, to = 99) {
    const g = G(); leave(); if (g.place.id !== 'hub') { g.goTo('hub'); step(5); }
    const hub = [...g.leads, ...g.crag.routes, ...g.mount.routes], rows = [];
    const one = r => { try { start(r, { fall: 'force' }); const eye = watcher(), o = runOut(eye, { max: 60 * 1200, look: true }), L = eye.log; rows.push({ id: r.id, ok: o.ended && o.sent, s: o.seconds, short: o.count.short, soft: o.count.soft, hard: o.count.hard, run: o.run, deck: o.deck, rate: o.rate, tellS: L.slip.length && L.catchAt ? r2(L.catchAt - L.slip[0]) : null, reaches: L.reach.length, clips: o.count.good, along: o.lowered?.alongFaceM, off: o.screen.nokOffScreen, nokPx: o.screen.nokLeastPx, ropeOff: o.screen.ropeLowOffScreen, other: o.screen.other.length, over: o.screen.overNok, perfect: o.perfect, pr: o.prompt }); } catch (e) { rows.push({ id: r.id, ok: false, err: String(e.message || e) }); leave(); } };
    hub.slice(from, to).forEach(one);
    if (to > hub.length) { leave(); g.goTo('drip'); step(5); g.place.cave.routes.slice(Math.max(0, from - hub.length), to - hub.length).forEach(one); }
    const bad = rows.filter(x => !x.ok || x.short || x.run || x.rate === 'scary' || !(x.tellS >= 0.4) || x.off || x.other || !x.perfect || x.pr.wrongMoment || x.pr.capOverHer || x.pr.capFarthestPx > 120 || x.pr.capOffScreen || x.pr.ringCrossesHer || x.pr.ringFarthestPx > 120 || x.pr.capOverBubble);
    return { lines: rows.length, of: hub.length + 2, ok: rows.filter(x => x.ok).length, bad, ratings: rows.reduce((m, x) => (m[x.rate] = (m[x.rate] || 0) + 1, m), {}), tellS: [Math.min(...rows.map(x => x.tellS ?? 0)), Math.max(...rows.map(x => x.tellS ?? 0))], longestS: Math.max(...rows.map(x => x.s || 0)), maxAlong: Math.max(...rows.map(x => x.along || 0)), leastNokPx: Math.min(...rows.map(x => x.nokPx ?? 999)), overNok: rows.reduce((s, x) => s + (x.over || 0), 0), prompts: { perfect: rows.filter(x => x.perfect).length, capFarthestPx: Math.max(...rows.map(x => x.pr?.capFarthestPx ?? 0)), ringFarthestPx: Math.max(...rows.map(x => x.pr?.ringFarthestPx ?? 0)), overHer: rows.reduce((s, x) => s + (x.pr?.capOverHer ?? 0) + (x.pr?.ringCrossesHer ?? 0), 0), capOverBubble: rows.reduce((s, x) => s + (x.pr?.capOverBubble ?? 0), 0) }, rows };
  }

  // ---------- screenshots
  // the language of the page: the game's own lang.js (Vite serves it with a ?t= stamp once it has been edited, so take its URL from the page, not a bare path)
  async function language(l) {
    const at = re => performance.getEntriesByType('resource').map(e => e.name).find(n => re.test(n)), lg = await import(at(/data\/lang\.js/) || '/src/data/lang.js'), dl = await import(at(/data\/dialogue\.js/) || '/src/data/dialogue.js');
    const keys = ['ready', 'clip', 'slack', 'sigh', 'fall', 'nice', 'hard', 'scared', 'take', 'again', 'lower', 'easy', 'down', 'thanks', 'watch', 'perfect', 'rateGreat', 'rateOk', 'rateScary'], was = lg.lang;
    lg.setLang('en'); const en = keys.map(k => dl.clientLine(k)); lg.setLang('th'); keys.forEach((k, i) => { tr[dl.clientLine(k)] = en[i]; }); lg.setLang(l === 'th' ? 'th' : 'en'); step(2); return was;
  }
  function journalAt(r) {
    const g = G(), j = () => g.journal.el; g.journal.show(); j().querySelector(`[data-k="p-${g.place.id}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true })) ?? j().querySelector(`.mp-${g.place.id}`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    for (let i = 0; i < 60; i++) { const row = j().querySelector(`[data-k="r${i}"]`); if (!row) break; row.click(); if (j().querySelector('.bnote')) { j().querySelector(`[data-k="r${i}"]`).scrollIntoView({ block: 'center' }); return j().querySelector('.bnote').innerText; } }
    return null;
  }
  async function shot(what, lang, kind = 'wall') {
    if (lang) await language(lang); let extra = null; const eye = watcher();
    const climbTo = clips => until(() => M().L.clipped.length >= clips && still(), eye);
    if (what === 'hint') { const s = save(); delete s.belayHint; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); start(kind); step(90); }
    else if (what === 'reach') { start(kind); climbTo(2); until(() => !!B().clip, eye); for (let i = 0; i < 30; i++) step(1); }
    else if (what === 'tell') { start(kind, { fall: 'force' }); until(() => !!B().slip, eye); for (let i = 0; i < 24; i++) step(1); }
    else if (what === 'tight' || what === 'good' || what === 'loop') { start(kind); climbTo(3); pose3({ tight: -0.5, good: 0.45, loop: 2.5 }[what]); }
    else if (what === 'hop') { start(kind); climbTo(2); until(midMove(3), eye); key('Space', true); B().out = B().need + 0.6; G().belay.forceFall(); const F = M().L.fall, tT = tightIn(F); let t = 0, tapped = false; for (let i = 0; i < 200 && B().step === 'catch'; i++) { if (!tapped && t >= tT - 0.15) { tapped = true; tap('ShiftRight'); } if (tapped && t >= tT - 0.15 + 0.27) break; step(1); t += 1 / 60; } }
    else if (what === 'take') { start(kind); climbTo(2); until(midMove(3), eye); key('Space', true); B().out = B().need + 0.4; G().belay.forceFall(); for (let i = 0; i < 400 && B().step !== 'hang'; i++) step(1); key('KeyW', true); for (let i = 0; i < 60 * 4 && B().taken < 0; i++) step(1); key('KeyW', false); step(30); }
    else if (what === 'cap') { start(kind); climbTo(2); until(() => !!B().clip, eye); for (let i = 0; i < 30; i++) step(1); }
    else if (what === 'space') { start(kind, { fall: 'force' }); until(() => !!B().slip, eye); key('Space', true); for (let i = 0; i < 20; i++) step(1); }
    else if (what === 'ring') { start(kind, { fall: 'force' }); until(() => !!B().slip, eye); key('Space', true); for (let i = 0; i < 200; i++) { step(1); const rg = ringEl(); if (rg && ringGap(rg.r, nokBox()) <= 46) break; } }
    else if (what === 'perfect') { start(kind, { fall: 'force' }); until(() => bubble() === 'Perfect!', eye); step(8); }
    else if (what === 'pill') { tiredPill(true); }
    else if (what === 'setting') { const g = G(); g.journal.show(); g.journal.el.querySelector('[data-k="bp"]')?.scrollIntoView({ block: 'center' }); step(2); }
    else if (what === 'lower') { start(kind); until(() => B().step === 'lower', eye); hands({ Space: true, S: true }); step(110); }
    else if (what === 'rate' || what === 'note') { const { r } = start(kind, { fall: 'force' }); const e2 = watcher(); while (G().belay.on && B().step !== 'untie') { e2(); step(1); } if (what === 'rate') { step(30); } else { runOut(e2); step(30); extra = journalAt(r); } }
    G().draw(); return { what, kind, lang: document.documentElement.lang, line: B()?.line, step: B()?.step, belly: r2(M().rope?.sag.depth), calls: G().stats.calls, tris: G().stats.tris, extra };
  }

  async function run() {
    const out = { size: [innerWidth, innerHeight] };
    out.watchWall = watch('wall'); out.watchRoof = watch('roof');
    out.lazyWall = lazy('wall'); out.lazyRoof = lazy('roof');
    out.falls = falls('wall'); out.fallsRoof = falls('roof', 5);
    out.groundWall = ground('wall'); out.groundRoof = ground('roof');
    out.sagWall = sag('wall', 3); out.sagRoof = sag('roof', 3);
    out.prompt = { wall: out.watchWall.prompt, roof: out.watchRoof.prompt };
    out.rules = rules(); out.take = takeRest(); out.lower = lowerRules(); out.rating = rating(); out.deck = nearDeck(); out.chance = chance();
    out.offWall = watch('wall', { prompts: false }); out.offRoof = watch('roof', { prompts: false }); out.fallsOff = falls('wall', 3, false); out.fallsOffRoof = falls('roof', 5, false); setPrompts(true);
    out.setting = settingRow(); out.stars = starNotes(); out.pill = tiredPill();
    const W = [out.watchWall, out.watchRoof], Z = [out.lazyWall, out.lazyRoof], R = out.rules, T = out.take, Lw = out.lower, RT = out.rating, screens = [...W, ...Z].map(x => x.screen);
    const reads = q => q.tight.px < 3 && q.good.px > 8 && q.loop.px > q.good.px * 1.8 && q.tight.depthM < 0.08 && q.good.depthM > 0.25 && q.loop.depthM > q.good.depthM + 0.5;
    const F = out.falls, FR = out.fallsRoof;
    const PR = [out.watchWall.prompt, out.watchRoof.prompt, out.lazyWall.prompt, out.lazyRoof.prompt], OF = [out.offWall, out.offRoof], FO = out.fallsOff, FOR = out.fallsOffRoof, ST = out.stars, PL = out.pill, SR = out.setting;
    out.pass = {
      promptMoments: PR.every(p => p.wrongMoment === 0) && out.watchWall.prompt.capEpisodesS === out.watchWall.count.good && out.watchRoof.prompt.capEpisodesS === out.watchRoof.count.good && [out.watchWall.prompt, out.watchRoof.prompt].every(p => p.capEpisodesSpace === 1 && p.ringEpisodes === 1) && out.lazyWall.prompt.capEpisodesS >= 5,
      promptPlace: PR.every(p => p.capOverHer === 0 && p.capFarthestPx <= 120 && p.capOffScreen === 0 && p.ringCrossesHer === 0 && p.ringFarthestPx <= 120 && p.capOverBubble === 0),
      perfectRule: W.every(x => x.perfect && x.count.soft === 1 && x.said.includes('perfect')) && F.right.perfect && F.right.soft && !F.noHop.perfect && !F.early.perfect && !F.late.perfect && !F.hopInTell.soft && FR.right.perfect && FR.right.soft && !FR.noHop.perfect && !FR.early.soft && !FR.late.soft && !FR.hopInTell.soft && !F.noBrake.soft,
      promptsOff: OF.every(x => x.ended && x.sent && x.rate === 'great' && x.count.soft === 1 && !x.perfect && !x.said.includes('perfect') && x.prompt.capFramesS + x.prompt.capFramesSpace + x.prompt.ringFrames === 0 && !x.prompts) && FO.right.soft && !FO.noHop.soft && !FO.early.soft && !FO.late.soft && !FO.hopInTell.soft && FO.hopInTell.hopEarly && FOR.right.soft && !FOR.noHop.soft && !FOR.late.soft && !FOR.hopInTell.soft && FO.noBrake.run === 1 && FOR.noBrake.run === 1 && FO.right.dropM === F.right.dropM && FO.noHop.dropM === F.noHop.dropM && FO.noBrake.dropM === F.noBrake.dropM && FOR.right.dropM === FR.right.dropM && FOR.noBrake.dropM === FR.noBrake.dropM,
      settingRow: SR.text === 'Belay prompts: on' && SR.default && SR.afterClick === 'Belay prompts: off' && SR.saved === false && SR.back === 'Belay prompts: on' && SR.savedBack === true,
      starRule: ST.on.rate === 'great' && !ST.on.star && !ST.on.text.includes('★') && ST.off.rate === 'great' && ST.off.star && ST.off.text.includes('★') && !ST.offScary.star,
      tiredPill: PL.before.text.startsWith('Belay Nok') && !PL.before.rest && PL.scary === 'scary' && PL.rested.text === 'Nok is resting' && PL.rested.rest && PL.rested.opacity < 1 && PL.refused && PL.next.text.startsWith('Belay Nok') && !PL.next.rest && PL.next.opacity === 1 && PL.startsAgain,
      hudOnlyBubble: screens.every(s => !s.other.length) && !!R.hint.first && !R.hint.after && !R.hint.secondTime,
      bubbleNotOverNok: screens.every(s => s.overNok <= s.samples * 0.02),
      nokInFrame: screens.every(s => s.nokOffScreen === 0),
      goodBelayGreatWall: out.watchWall.ended && out.watchWall.sent && out.watchWall.rate === 'great' && out.watchWall.count.short === 0 && out.watchWall.count.soft === 1 && out.watchWall.run === 0,
      goodBelayGreatCave: out.watchRoof.ended && out.watchRoof.sent && out.watchRoof.rate === 'great' && out.watchRoof.count.short === 0 && out.watchRoof.count.soft === 1 && out.watchRoof.run === 0,
      tellBeforeDrop: W.every(x => x.seen.tellS >= 0.4),
      reachBeforeNeed: W.every(x => x.seen.reaches >= 3),
      noInputEnds: Z.every(x => x.ended && x.sent && x.rate === 'scary' && x.alone && x.longestStillS < 40 && x.mode === 'walk'),
      ropeReads: reads(out.sagWall) && reads(out.sagRoof),
      keysRule: R.byItself === 0 && Math.abs(R.sPerS - 1.2) < 0.1 && R.brakeBlocksS === 0 && Math.abs(R.wPerS - 1.2) < 0.1 && R.wStopsAtTight <= 0.02 && R.mouseMoves === 0,
      shortRopeRule: R.shorts.a.shortAfterS >= 1.4 && R.shorts.a.pumpUp >= 14 && R.shorts.a.line === 'Slack!' && R.shorts.a.selfAfterS >= 5.5 && !R.shorts.a.slipped && R.shorts.b.row === 2 && !R.shorts.b.slipped && R.shorts.c.row === 0 && R.shorts.d.row === 1 && !R.shorts.d.slipped && R.shorts.e.row === 2 && R.shorts.e.slipped,
      noBrakeRule: F.noBrake.run === 1 && F.noHop.run === 0 && F.noBrake.lowestM > F.noHop.lowestM + 1.0 && FR.noBrake.run === 1 && FR.noBrake.lowestM > FR.noHop.lowestM + 1.0,
      hopRule: F.right.soft && !F.noHop.soft && !F.early.soft && !F.late.soft && !F.hopInTell.soft && F.hopInTell.hopEarly && FR.right.soft && !FR.noHop.soft && !FR.early.soft && !FR.late.soft && !FR.hopInTell.soft && F.right.dropM > F.noHop.dropM - 0.01 && F.noHop.dropM > 0,
      slackRule: F.moreSlack.lowestM > F.right.lowestM + 0.5 && FR.moreSlack.lowestM > FR.right.lowestM + 0.5,
      nearDeckRule: out.deck.hipsMinM < 2 && out.deck.countedDeck >= 1 && out.deck.said === 'scared',
      noGroundFall: [out.groundWall, out.groundRoof].every(x => x.lowestHipsM >= 1 && x.falls >= 5 && x.then.sent),
      takeRule: T.waitsForW && T.restsWhenTightAndBraked && T.pumpDown > 0 && T.sinks.taken < 0 && T.sinks.calls === 'take' && !T.sinks.taking && T.unbracedSlipsBack > 0.2,
      lowerRule: Lw.asks === 'Lower me!' && Lw.stillAtAnchor && Lw.sAloneDoesNotStart && Lw.slowOk && Math.abs(Lw.slowSpeed - 0.8) < 0.1 && Lw.fastSpeed > 2 && Lw.easy === 'Easy!' && Lw.fastCount >= 1 && Lw.stopped === 0 && Lw.stayedM < 0.1 && Lw.ended && !Lw.esc.on && Lw.esc.noteUnchanged,
      orbitRule: Math.abs(R.orbit.dragged) > 0.5 && Math.abs(R.orbit.stillHeld - R.orbit.dragged) < 0.05 && Math.abs(R.orbit.later) < 0.05,
      ratingTable: RT.great.rate === 'great' && RT.ok.rate === 'ok' && RT.scary.rate === 'scary' && RT.fastLower.fast >= 1 && RT.refusedWhenTired,
      learnShare: RT.great.held.got === RT.great.held.of && RT.ok.held.got === Math.round(RT.ok.held.of * 2 / 3) && RT.scary.held.got === Math.round(RT.scary.held.of / 3) && RT.great.held.of >= 10,
      lowerOnSpot: W.every(x => x.lowered && x.lowered.alongFaceM < 0.3),
      learned: W.every(x => x.learned.maxCount === 1 && x.noXpNoTick && x.note?.rate === 'great'),
      budgetHub: out.watchWall.budget.calls <= 100 && out.watchWall.budget.tris <= 120000,
      budgetSector: out.watchRoof.budget.calls <= 70 && out.watchRoof.budget.tris <= 110000,
    };
    return out;
  }
  window.__b1 = { run, settingRow, starNotes, tiredPill, journalAt, promptLook, promptAcc, promptOut, capEl, ringEl, nokBox, apart, ringGap, setPrompts, watch, lazy, falls, ground, sag, rules, takeRest, lowerRules, rating, nearDeck, chance, sweep, shot, start, leave, until, watcher, eyes, runOut, fallAndMeasure, route, key, tap, hands, release };
})();
