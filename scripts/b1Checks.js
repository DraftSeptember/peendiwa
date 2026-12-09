// B1 / B1b checks (browser, ?debug): you belay Nok by watching her. Real mouse and key events on the page, game time by __game.step. Load by g7Shot.mjs, then e.g.
//   return await __b1.run();                      every pass item
//   return await __b1.watch('wall');              one part
//   return await __b1.shot('reach', 'en');        set up a screenshot
// The "watching" belayer below reads only what a player sees: her joints, where the rope hangs, which draws hold it and her bubble. It never reads the belay's own state or timers.
// Routes are picked by kind ('wall' = the first line on the karst ring, 'roof' = the first line of the Drip Cave, 'camp' = the camp wall, 'tall' = the first long line), never by id.
(() => {
  const G = () => window.__game, step = n => G().step(n, 1 / 60), B = () => G().belay.B, C = () => G().climb, M = () => C().leadMode;
  const r2 = x => (typeof x === 'number' ? +x.toFixed(2) : x);
  // ---------- your hands: the keyboard and the mouse
  const keys = new Set();
  const key = (code, down) => { if (down === keys.has(code)) return; if (down) keys.add(code); else keys.delete(code); dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })); };
  const tap = code => { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
  const canvas = () => document.querySelector('canvas');
  const mouse = (type, button, buttons, x = 600, y = 400, id = 1) => canvas().dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'mouse', button, buttons, clientX: x, clientY: y, bubbles: true }));
  let down = false;
  const hold = on => { if (on === down) return; down = on; mouse(on ? 'pointerdown' : 'pointerup', 0, on ? 1 : 0); };
  const click = () => { hold(false); hold(true); hold(false); };
  const release = () => { hold(false); for (const k of [...keys]) key(k, false); };
  const save = () => JSON.parse(localStorage.getItem('peendiwa.v1') || '{}');
  function leave() { release(); if (G().belay.on) { G().belay.stop(); for (let i = 0; i < 60 && G().belay.on; i++) step(1); } step(2); }
  function route(kind) {
    if (typeof kind === 'object') return kind;
    const g = G(), id = kind === 'roof' ? 'drip' : 'hub'; if (g.place.id !== id) { leave(); g.goTo(id); step(5); }
    return kind === 'roof' ? g.place.cave.routes[0] : kind === 'camp' ? g.leads[0] : kind === 'tall' ? g.mount.routes[0] : g.crag.routes[0];
  }
  // walk up to the line and press B. fall: true = leave her fall to the seed, 'force' = she will fall, else none
  function start(kind, { fall = false } = {}) {
    leave(); const g = G(), r = route(kind), yaw = Math.atan2(-r.front.x, -r.front.z);
    g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; step(40);
    const pill = r.pill.belayEl, shown = pill && pill.style.display !== 'none', label = pill?.textContent;
    tap('KeyB'); step(1);
    if (!g.belay.on) throw new Error('belay did not start on ' + r.id);
    if (!fall) B().willFall = false; else if (fall === 'force') B().willFall = true;
    return { r, shown, label };
  }

  // ---------- what a belayer sees
  const bubble = () => { const e = document.getElementById('nokbubble'); return e && getComputedStyle(e).display !== 'none' ? e.querySelector('div')?.textContent ?? '' : ''; };
  function eyes() {
    const trail = { lHand: [], rHand: [] }; let was = null, drop = 0, armed = 0;
    return () => {
      const p = C().pose, w = M().L?.wall; if (!w) return null;
      const tie = p.hips.clone().lerp(p.chest, 0.12).addScaledVector(w.front, -0.06);
      // a hand down at her tie-in: she is taking rope
      const reach = ['lHand', 'rHand'].some(j => p[j].distanceTo(tie) < 0.22);
      // a hand shaking on its hold: it goes to and fro many times in a sixth of a second
      let shake = false;
      for (const j of ['lHand', 'rHand']) { const l = trail[j]; l.push(p[j].dot(w.right)); if (l.length > 11) l.shift(); let n = 0, was = 0; for (let i = 1; i < l.length; i++) { const d = l[i] - l[i - 1]; if (Math.abs(d) < 0.015) continue; if (was && Math.sign(d) !== was) n++; was = Math.sign(d); } if (n >= 3) shake = true; }
      // coming off: BOTH hands let go and moving fast (climbing, one hand always stays on its hold; on a roof the hips hardly drop, so this is not about height)
      const now = [p.hips.clone(), p.lHand.clone(), p.rHand.clone()], sp = was ? now.map((q, i) => (was[i].y - q.y) * 60) : [0, 0, 0], vy = was ? (now[0].y - was[0].y) * 60 : 0; was = now; armed = shake ? 120 : Math.max(0, armed - 1); drop = armed && sp[1] > 0.35 && sp[2] > 0.35 ? drop + 1 : 0;   // (sp: how fast each goes DOWN, a shake is sideways) she has shown the foot-slip and shake, and now she comes off
      return { reach, shake, vy, dropping: drop === 2, draws: M().L.clipped.length, say: bubble() };
    };
  }
  // the watching belayer: gives rope when she takes it, until the next draw has it; lets go when a hand shakes, clicks as she comes off; holds to lower when she asks, easing off if she comes down fast
  function watcher(o = {}) {
    const look = eyes(), log = { reach: [], slip: [], fall: [], slack: [], clicks: 0 }; let f = 0, giving = false, n = 0, since = 0, press = -1, lowering = false, short = false;
    const act = () => {
      if (!G().belay.on) return; const s = look(); if (!s) return; f++; const t = f / 60;
      if (s.say === 'Slack!' && !short) log.slack.push(t); short = s.say === 'Slack!';
      if (B().step === 'catch' && log.catchAt === undefined) log.catchAt = t;
      if (s.say === 'Lower me!' && !lowering) { lowering = true; giving = false; hold(false); return; }   // press afresh
      if (!lowering) {
        if (s.reach && !giving) { giving = true; n = s.draws; since = t; if (t - (log.reach.at(-1) ?? -9) > 0.5) log.reach.push(t); }
        if (giving && (s.draws > n || t - since > 6)) giving = false;
        if (s.shake && t - (log.slip.at(-1) ?? -9) > 2) { log.slip.push(t); giving = false; hold(false); }
        if (s.dropping && t - (log.fall.at(-1) ?? -9) > 3) { log.fall.push(t); giving = false; press = t + (o.late ?? 0.1); }
      }
      if (o.idle) return;
      if (press >= 0 && t >= press) { press = -1; log.clicks++; click(); return; }
      hold(lowering ? s.vy > -1.9 : giving);
    };
    act.log = log; return act;
  }
  // for set-ups only (screenshots in either language, measurements): reads the belay's state
  const blind = () => { const b = B(); if (b) hold(b.step === 'climb' && !!b.clip); };

  // ---------- what is on the screen while belaying: nothing but her bubble (and the hint, once)
  const v = () => new (G().THREE.Vector2)();
  const shownEls = () => [...document.querySelectorAll('#ui > *, body > div, body > button')].filter(e => { if (['ui', 'dbg', 'load'].includes(e.id) || e.tagName === 'SCRIPT') return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (e.id === 'startrings' && !e.children.length) return false; return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; });
  const on = q => q.x >= 0 && q.y >= 0 && q.x <= innerWidth && q.y <= innerHeight;
  const screenAcc = () => ({ samples: 0, other: new Set(), over: 0, nokOff: 0, clipOff: 0, youOff: 0, ropeOff: 0, nokPx: 999 });
  function lookAtScreen(acc) {
    const g = G(), els = shownEls(), p = C().pose, at = q => g.worldToScreen(q, g.camera, v()), pts = ['head', 'chest', 'hips', 'lHand', 'rHand', 'lFoot', 'rFoot'].map(j => at(p[j]));
    acc.samples++;
    for (const e of els) {
      if (e.id !== 'nokbubble' && e.id !== 'belayhint') acc.other.add(e.id || e.className);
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

  // ---------- run a belay to its end with `hands` every frame -> what happened
  function runOut(hands, { max = 60 * 600, look = false, draw = false } = {}) {
    const sc = screenAcc(), bd = { calls: 0, tris: 0 }, band = { frames: 0, out: 0, min: 9, max: -9 }; let f = 0, quiet = 0, worst = 0, mark = '', calm = 0;
    const rec = { sent: false, lowered: null };
    while (G().belay.on && f < max) {
      hands?.(); step(1); f++;
      if (!G().belay.on) break;
      const b = B(), L = M().L, h = C().hands, now = `${b.step}|${h.L.hold?.i}|${h.R.hold?.i}|${L?.clipped.length}|${Math.round(C().pose.hips.y * 2)}`;
      if (now === mark) quiet += 1 / 60; else { quiet = 0; mark = now; } worst = Math.max(worst, quiet);
      if (L?.sent) rec.sent = true;
      // the belly the belayer keeps by itself: while she climbs, away from clips (and the 2.5 s after one)
      calm = b.step !== 'climb' || b.clip || b.slip ? 0 : calm + 1 / 60;
      if (calm > 2.5) { band.frames++; if (b.slack < 0.1 || b.slack > 1.1) band.out++; band.min = Math.min(band.min, b.slack); band.max = Math.max(band.max, b.slack); }
      if (b.step === 'untie' && !rec.lowered) { const w = b.w, a = w.surf(b.footU, 0.3, { p: new (G().THREE.Vector3)(), n: new (G().THREE.Vector3)(), t: new (G().THREE.Vector3)() }).p, p = C().pose.hips; rec.lowered = { fromFootM: r2(Math.hypot(p.x - (a.x + w.front.x * 0.62), p.z - (a.z + w.front.z * 0.62))), alongFaceM: r2(Math.abs(w.uy(p).u - b.footU)) }; }
      if (look && f % 20 === 0 && f > 90 && b.step !== 'tie') lookAtScreen(sc);
      if (draw && f % 90 === 0) budget(bd);
    }
    release();
    const b = G().belay.last ?? {};
    return {
      ended: !G().belay.on, seconds: r2(f / 60), longestStillS: r2(worst), sent: rec.sent, count: { ...b.count }, selfPulls: b.self, easy: b.easy, fell: b.fell, topSpeed: r2(b.top), lowered: rec.lowered,
      belly: band.frames ? { frames: band.frames, outOfBand: band.out, min: r2(band.min), max: r2(band.max) } : null,
      said: [...new Set((b.said || []).map(s => s[1]))], mode: G().modes.mode, ...(look ? { screen: screenOut(sc) } : {}), ...(draw ? { budget: bd } : {}),
    };
  }
  const learned = r => { const m = save().mastery?.[r.id] || {}, n = Array.isArray(m) ? m.filter(Boolean).length : Object.values(m).filter(Boolean).length; return { holds: n, of: C().walls[r.id].holds.length, maxCount: Math.max(0, ...Object.values(m)) }; };
  const writes = r => { const s = save(); return { attempts: s.attempts?.[r.id] ?? 0, tick: !!s.ticks?.[r.id], lead: s.lead?.[r.id]?.style ?? null, progress: JSON.stringify(s.progress ?? null), belay: s.belays?.[r.id] ?? null }; };

  // a whole belay by the watching belayer, her fall on
  function watch(kind) {
    const before = JSON.stringify(save().progress ?? null);
    const { r, shown, label } = start(kind, { fall: 'force' }), id = r.id, eye = watcher(), out = runOut(eye, { look: true, draw: true }), w = writes(r), L = eye.log;
    return { kind, id, grade: r.grade, pill: { shown, label }, ...out, seen: { reaches: L.reach.length, slips: L.slip.length, falls: L.fall.length, clicks: L.clicks, tellS: L.slip.length && L.catchAt ? r2(L.catchAt - L.slip[0]) : null }, learned: learned(r), noXpNoTick: w.progress === before && !w.attempts && !w.tick && !w.lead, note: w.belay };
  }
  // nobody touches anything: it still ends; how long after she starts reaching does the short-rope come
  function lazy(kind) {
    const { r } = start(kind, { fall: 'force' }), eye = watcher({ idle: true }), out = runOut(eye, { look: true }), L = eye.log;
    const gaps = L.slack.map(t => t - Math.max(...L.reach.filter(q => q < t)));
    return { kind, id: r.id, ...out, reachToShortS: gaps.length ? [r2(Math.min(...gaps)), r2(Math.max(...gaps))] : null, shorts: gaps.length, learned: learned(r) };
  }

  // climb with `eye` on the rope until `when()` says so
  function until(when, eye = watcher(), max = 60 * 300) { for (let f = 0; f < max && G().belay.on; f++) { if (when()) { release(); return true; } eye(); step(1); } release(); return false; }
  const midMove = clips => () => B().step === 'climb' && M().L.clipped.length >= clips && !B().clip && B().move?.going && B().move.t > 0.1;
  // her fall at once. how: seconds after it that you click; 'held' = button already down; 'space' = Space instead; null = never
  function fallAndMeasure(how, slack) {
    release(); const b = B(), w = b.w;
    if (slack !== undefined) { b.out = b.need + slack; b.slack = slack; }
    if (how === 'held') hold(true);
    const clip = M().L.clipped.at(-1), before = { clip, slack: r2(b.slack), heightM: r2(C().pose.hips.y - w.floor(C().pose.hips.x, C().pose.hips.z)) };
    if (!G().belay.forceFall()) throw new Error('no fall');
    let minHips = 99, t = 0, hop = 0, done = false; const youY = G().npcs.byId.nok.pose.hips.y;
    for (let i = 0; i < 60 * 6 && B().step === 'catch'; i++) {
      if (!done && (typeof how === 'number' && t >= how || how === 'space' && t >= 0.1)) { done = true; if (how === 'space') tap('Space'); else click(); }
      step(1); t += 1 / 60; const p = C().pose.hips; minHips = Math.min(minHips, p.y - w.floor(p.x, p.z)); hop = Math.max(hop, G().npcs.byId.nok.pose.hips.y - youY);
    }
    release(); const h = C().last.hang;
    return { ...before, soft: h.soft, dropM: r2(h.drop), lowestM: r2(h.low), wallSpeed: r2(h.wallV), hipsMinM: r2(Math.min(minHips, h.minHips)), ground: h.ground, belayerHopM: r2(hop), said: b.line, air: !!h.air };
  }
  function falls(kind, clips = 3) {
    const one = (how, slack = 0.5) => { start(kind); if (!until(midMove(clips))) throw new Error('never got there'); return fallAndMeasure(how, slack); };
    const out = { kind, onTime: one(0.1), late: one(0.7), held: one('held'), space: one('space'), moreSlack: one(0.1, 2.5) };
    // a click while her foot is still slipping is too early, even if you click again as she falls
    start(kind, { fall: 'force' }); until(() => !!B().slip); step(6); click(); for (let i = 0; i < 60 && B().step !== 'catch'; i++) step(1); step(6); click(); for (let i = 0; i < 400 && B().step === 'catch'; i++) step(1);
    out.clickedInTell = { soft: C().last.hang.soft, said: B().line }; leave(); return out;
  }
  // from every bolt, with all the slack there is
  function ground(kind) {
    const { r } = start(kind), n = M().walls.get(r.id).bolts.length, rows = [];
    for (let k = 1; k < n; k++) {
      for (const how of [0.1, null]) {
        if (!until(midMove(k))) break;
        if (M().L.clipped.length > k) break;
        rows.push(fallAndMeasure(how, 3.5));
        until(() => B().step !== 'hang');
      }
    }
    const out = runOut(watcher());
    return { kind, id: r.id, bolts: n, falls: rows.length, fromClips: [...new Set(rows.map(x => x.clip))], lowestHipsM: Math.min(...rows.map(x => x.hipsMinM)), longestDropM: Math.max(...rows.map(x => x.dropM)), clamped: rows.filter(x => x.ground).length, then: { ended: out.ended, sent: out.sent } };
  }

  // ---------- the rope: the same stance with the line tight, with its belly, with a loop
  const still = () => B().step === 'climb' && !B().clip && !B().move && B().wait > 0.2 && !M().clippable() && Object.values(C().hands).every(h => h.state === 'grip');
  function pose3(slack) { for (let i = 0; i < 45; i++) { B().wait = 9; B().out = B().need + slack; step(1); } }
  // how far the drawn rope falls from the straight line between its ends, in screen pixels
  function sagPx() {
    const g = G(), s = M().rope.sag, pts = M().rope.pts.slice(s.from, s.to + 1).map(x => g.worldToScreen(x.p, g.camera, v())), a = pts[0], b = pts.at(-1), l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // (how far any point of it is from the straight line between its ends: the segment, so a belly that hangs below the lower end counts)
    return Math.max(...pts.map(q => { const t = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / (l * l))); return Math.hypot(q.x - (a.x + t * (b.x - a.x)), q.y - (a.y + t * (b.y - a.y))); }));
  }
  function sag(kind, clips) {
    start(kind); if (!until(() => M().L.clipped.length >= clips && still())) throw new Error('no still stance');
    const out = { kind, clips };
    for (const [name, s] of [['tight', -0.5], ['good', 0.45], ['loop', 2.5]]) { pose3(s); G().draw(); const low = M().rope.sag.low, w = B().w; out[name] = { depthM: r2(M().rope.sag.depth), px: Math.round(sagPx()), lowOverGroundM: r2(low.y - w.floor(low.x, low.z)) }; }
    leave(); return out;
  }

  // ---------- the rules, the hint, the camera drag
  function rules() {
    const out = {};
    const s = save(); delete s.belayHint; localStorage.setItem('peendiwa.v1', JSON.stringify(s));
    const hint = () => { const e = document.getElementById('belayhint'); return getComputedStyle(e).display !== 'none' && +e.style.opacity > 0.05 ? e.textContent : ''; };
    start('wall'); step(30); out.hint = { first: hint() }; step(60 * 4); out.hint.after4s = hint(); leave(); start('wall'); step(30); out.hint.secondTime = hint();
    // holding the button gives rope; let go and the belayer takes the spare back
    until(still); B().wait = 99; let o = B().out; hold(true); step(60); out.givePerS = r2(B().out - o); hold(false); step(30); out.keptAfterRelease = r2(B().out - o); step(60 * 4); out.slackBack = r2(B().slack);
    o = B().out; key('KeyS', true); step(60); out.givePerSKey = r2(B().out - o); key('KeyS', false); B().wait = 0.3;
    // a clip nobody gives rope for: "Slack!", pump, then she pulls it herself
    until(() => !!B().clip); const t0 = B().time, pump = C().pump, short = B().count.short, self = B().self;
    for (let i = 0; i < 60 * 10 && B().clip && B().clip.phase !== 'going'; i++) { step(1); if (B().count.short > short && out.shortAfterS === undefined) { out.shortAfterS = r2(B().time - t0); out.pumpUp = r2(C().pump - pump); step(1); out.line = bubble(); } if (B().self > self && out.selfAfterS === undefined) { out.selfAfterS = r2(B().time - t0); step(1); out.selfLine = bubble(); } }
    // the camera: a right drag looks round; let go and it comes back to her
    step(60); const y0 = G().belay.view.yaw; mouse('pointerdown', 2, 2, 600, 400, 5); for (let i = 1; i <= 20; i++) { mouse('pointermove', -1, 2, 600 + i * 12, 400 + i * 3, 5); step(1); } const y1 = G().belay.view.yaw; step(150); const y2 = G().belay.view.yaw; mouse('pointerup', 2, 0, 840, 460, 5); step(60); const y3 = G().belay.view.yaw; step(180);
    out.orbit = { before: r2(y0), dragged: r2(y1), stillHeld: r2(y2), s1AfterLetGo: r2(y3), later: r2(G().belay.view.yaw) };
    // the left button while the right one is held arrives as a move: it must still count
    mouse('pointerdown', 2, 2); mouse('pointermove', 0, 3); step(1); out.leftWhileRight = G().belay.held; mouse('pointermove', 0, 2); step(1); out.leftLetGo = !G().belay.held; mouse('pointerup', 2, 0);
    // lowering: held it speeds up ("Easy!"), let go it stops and stays
    until(() => B().step === 'top'); step(20); out.asks = bubble(); hold(true); let top = 0, easy = null; for (let i = 0; i < 150 && B().step !== 'untie'; i++) { step(1); top = Math.max(top, B().speed); if (bubble() === 'Easy!' && !easy) easy = r2(B().speed); } out.lowerTop = r2(top); out.easyAtSpeed = easy; hold(false); step(2); const y = C().pose.hips.y; step(60 * 6); out.stopped = { speed: B().speed, movedM: r2(Math.abs(C().pose.hips.y - y)) };
    step(60 * 6); out.byItselfLater = r2(B()?.speed ?? 0);
    // Esc: stop, back at the marker, nothing noted
    leave(); const noted = JSON.stringify(save().belays ?? null); start('wall'); until(() => M().L.clipped.length >= 1); tap('Escape'); for (let i = 0; i < 60; i++) step(1); const r = route('wall'); out.esc = { on: G().belay.on, mode: G().modes.mode, atMarkerM: r2(Math.hypot(G().state.x - r.marker.x, G().state.z - r.marker.z)), noteUnchanged: JSON.stringify(save().belays ?? null) === noted };
    return out;
  }
  function chance() { const f = G().belay.fallChance; return { c6a: r2(f('6a (5.10a)')), c6c: r2(f('6c (5.11a)')), c7b: r2(f('7b (5.12b)')), c5c: r2(f('5c (5.9)')) }; }

  // every lead line there is, belayed by the watching belayer with her fall on
  function sweep(from = 0, to = 99) {
    const g = G(); leave(); if (g.place.id !== 'hub') { g.goTo('hub'); step(5); }
    const hub = [...g.leads, ...g.crag.routes, ...g.mount.routes], rows = [];
    const one = r => { try { start(r, { fall: 'force' }); const eye = watcher(), o = runOut(eye, { max: 60 * 900, look: true }), L = eye.log; rows.push({ id: r.id, ok: o.ended && o.sent, s: o.seconds, short: o.count.short, soft: o.count.soft, hard: o.count.hard, tellS: L.slip.length && L.catchAt ? r2(L.catchAt - L.slip[0]) : null, reaches: L.reach.length, clips: o.count.good, self: o.selfPulls, belly: o.belly?.outOfBand, along: o.lowered?.alongFaceM, off: o.screen.nokOffScreen, nokPx: o.screen.nokLeastPx, ropeOff: o.screen.ropeLowOffScreen, other: o.screen.other.length, over: o.screen.overNok }); } catch (e) { rows.push({ id: r.id, ok: false, err: String(e.message || e) }); leave(); } };
    hub.slice(from, to).forEach(one);
    if (to > hub.length) { leave(); g.goTo('drip'); step(5); g.place.cave.routes.slice(Math.max(0, from - hub.length), to - hub.length).forEach(one); }
    const bad = rows.filter(x => !x.ok || x.short || x.hard || x.soft !== 1 || !(x.tellS >= 0.4) || x.off || x.other);
    return { lines: rows.length, of: hub.length + 2, ok: rows.filter(x => x.ok).length, bad, tellS: [Math.min(...rows.map(x => x.tellS ?? 0)), Math.max(...rows.map(x => x.tellS ?? 0))], longestS: Math.max(...rows.map(x => x.s || 0)), maxAlong: Math.max(...rows.map(x => x.along || 0)), leastNokPx: Math.min(...rows.map(x => x.nokPx ?? 999)), overNok: rows.reduce((s, x) => s + (x.over || 0), 0), rows };
  }

  // ---------- screenshots
  function language(l) { const g = G(); if (!l || document.documentElement.lang === l) return; g.journal.show(); g.journal.el.querySelector('[data-k="l"]').click(); g.journal.hide(); step(2); }
  function journalAt(r) {
    const g = G(), j = () => g.journal.el; g.journal.show(); j().querySelector(`[data-k="p-${g.place.id}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true })) ?? j().querySelector(`.mp-${g.place.id}`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    for (let i = 0; i < 60; i++) { const row = j().querySelector(`[data-k="r${i}"]`); if (!row) break; row.click(); if (j().querySelector('.bnote')) { j().querySelector(`[data-k="r${i}"]`).scrollIntoView({ block: 'center' }); return j().querySelector('.bnote').innerText; } }
    return null;
  }
  function shot(what, lang, kind = 'wall') {
    language(lang); let extra = null;
    const climbTo = clips => until(() => M().L.clipped.length >= clips && still(), blind);
    if (what === 'pill') { leave(); const g = G(), r = route(kind), yaw = Math.atan2(-r.front.x, -r.front.z); g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; step(60); }
    else if (what === 'hint') { const s = save(); delete s.belayHint; localStorage.setItem('peendiwa.v1', JSON.stringify(s)); start(kind); step(90); }
    else if (what === 'reach') { start(kind); climbTo(2); until(() => !!B().clip, blind); for (let i = 0; i < 30; i++) step(1); }
    else if (what === 'tell') { start(kind, { fall: 'force' }); until(() => !!B().slip, blind); for (let i = 0; i < 24; i++) step(1); }
    else if (what === 'tight' || what === 'good' || what === 'loop') { start(kind); climbTo(3); pose3({ tight: -0.5, good: 0.45, loop: 2.5 }[what]); }
    else if (what === 'catch') { start(kind); climbTo(2); until(midMove(3), blind); B().out = B().need + 0.6; G().belay.forceFall(); step(8); click(); for (let i = 0; i < 90 && B().line !== 'nice'; i++) step(1); step(4); }
    else if (what === 'lower') { start(kind); until(() => B().step === 'lower', blind); hold(true); step(110); }
    else if (what === 'high') { start(kind); climbTo(8); until(() => !!B().clip, blind); for (let i = 0; i < 30; i++) step(1); }
    else if (what === 'note') { const { r } = start(kind); runOut(blind); step(30); extra = journalAt(r); }
    G().draw(); return { what, kind, lang: document.documentElement.lang, line: B()?.line, step: B()?.step, sag: r2(M().rope?.sag.depth), calls: G().stats.calls, tris: G().stats.tris, extra };
  }

  async function run() {
    const out = { size: [innerWidth, innerHeight] };
    out.watchWall = watch('wall'); out.watchRoof = watch('roof');
    out.lazyWall = lazy('wall'); out.lazyRoof = lazy('roof');
    out.falls = falls('wall'); out.fallsRoof = falls('roof', 5);
    out.groundWall = ground('wall'); out.groundRoof = ground('roof');
    out.sagWall = sag('wall', 3); out.sagRoof = sag('roof', 3); out.sagFirst = sag('wall', 1);
    out.rules = rules(); out.chance = chance();
    const W = [out.watchWall, out.watchRoof], Z = [out.lazyWall, out.lazyRoof], R = out.rules, screens = [...W, ...Z].map(x => x.screen);
    const clean = g => g.ended && g.sent && g.count.short === 0 && g.count.soft === 1 && g.count.hard === 0;
    const reads = q => q.tight.depthM < 0.08 && q.good.depthM > 0.25 && q.loop.depthM > q.good.depthM + 0.5 && q.tight.px < 3 && q.good.px > 8 && q.loop.px > q.good.px * 1.8;
    out.pass = {
      hudOnlyBubble: screens.every(s => !s.other.length) && !!R.hint.first && !R.hint.after4s && !R.hint.secondTime,
      bubbleNotOverNok: screens.every(s => s.overNok <= s.samples * 0.02),   // (a hand or a foot is under the bubble in a few samples of a long climb)
      nokInFrame: screens.every(s => s.nokOffScreen === 0),
      reachBeforeShort: Z.every(x => x.reachToShortS && x.reachToShortS[0] >= 0.5),
      tellBeforeDrop: W.every(x => x.seen.tellS >= 0.4),
      watchingWall: clean(out.watchWall), watchingRoof: clean(out.watchRoof),
      ropeReads: reads(out.sagWall) && reads(out.sagRoof),
      autoBelly: [...W, ...Z].every(x => x.belly && x.belly.outOfBand <= x.belly.frames * 0.01),
      lazyEnds: Z.every(x => x.ended && x.sent && x.longestStillS < 15),
      catchWall: out.falls.onTime.soft && out.falls.space.soft && !out.falls.late.soft && !out.falls.held.soft && !out.falls.clickedInTell.soft && out.falls.onTime.dropM > out.falls.late.dropM + 0.2 && out.falls.late.wallSpeed > out.falls.onTime.wallSpeed + 0.8 && out.falls.moreSlack.dropM > out.falls.onTime.dropM + 0.5,
      catchRoof: out.fallsRoof.onTime.soft && !out.fallsRoof.late.soft && !out.fallsRoof.held.soft && out.fallsRoof.onTime.lowestM > out.fallsRoof.late.lowestM + 0.2 && out.fallsRoof.moreSlack.lowestM > out.fallsRoof.onTime.lowestM + 0.5,
      noGroundFall: [out.groundWall, out.groundRoof].every(x => x.lowestHipsM >= 1 && x.falls >= 5 && x.then.sent),
      rules: Math.abs(R.givePerS - 1.2) < 0.1 && Math.abs(R.givePerSKey - 1.2) < 0.1 && R.slackBack > 0.1 && R.slackBack < 1.1 && R.shortAfterS >= 2 && R.selfAfterS > R.shortAfterS && R.easyAtSpeed > 2 && R.stopped.speed === 0 && R.stopped.movedM < 0.1 && R.byItselfLater > 0 && Math.abs(R.orbit.dragged) > 0.5 && Math.abs(R.orbit.stillHeld - R.orbit.dragged) < 0.05 && Math.abs(R.orbit.s1AfterLetGo - R.orbit.dragged) < 0.05 && Math.abs(R.orbit.later) < 0.05 && R.leftWhileRight && R.leftLetGo && !R.esc.on && R.esc.noteUnchanged,
      lowerOnSpot: W.every(x => x.lowered && x.lowered.alongFaceM < 0.3),
      learned: W.every(x => x.learned.holds >= x.learned.of * 0.85 && x.learned.maxCount === 1 && x.noXpNoTick && x.note?.soft === 1),
      budgetHub: out.watchWall.budget.calls <= 100 && out.watchWall.budget.tris <= 120000,
      budgetSector: out.watchRoof.budget.calls <= 70 && out.watchRoof.budget.tris <= 110000,
    };
    return out;
  }
  window.__b1 = { run, watch, lazy, falls, ground, sag, rules, chance, sweep, shot, start, leave, until, watcher, eyes, runOut, fallAndMeasure, route, key, tap, hold, click };
})();
