// B1 checks (browser, ?debug): you belay Nok. Real keys on the window (B, W, S, Space, Esc), game time by __game.step. Load by g7Shot.mjs, then e.g.
//   return await __b1.run();                      every pass item
//   return await __b1.good('wall');               one part
//   return await __b1.shot('clip', 'en');         set up a screenshot (clip | catch | lower | note)
// Routes are picked by kind ('wall' = the first line on the karst ring, 'roof' = the first line of the Drip Cave, 'camp' = the camp wall, 'tall' = the first long line), never by id.
(() => {
  const G = () => window.__game, step = n => G().step(n, 1 / 60), B = () => G().belay.B, C = () => G().climb, M = () => C().leadMode;
  const r2 = x => (typeof x === 'number' ? +x.toFixed(2) : x);
  const held = new Set();
  const key = (code, down) => { if (down === held.has(code)) return; if (down) held.add(code); else held.delete(code); dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })); };
  const tap = code => { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
  const release = () => { for (const k of [...held]) key(k, false); };
  const save = () => JSON.parse(localStorage.getItem('peendiwa.v1') || '{}');
  function leave() { release(); if (G().belay.on) { G().belay.stop(); for (let i = 0; i < 60 && G().belay.on; i++) step(1); } step(2); }
  function route(kind) {
    if (typeof kind === 'object') return kind;
    const g = G(), id = kind === 'roof' ? 'drip' : 'hub'; if (g.place.id !== id) { leave(); g.goTo(id); step(5); }
    return kind === 'roof' ? g.place.cave.routes[0] : kind === 'camp' ? g.leads[0] : kind === 'tall' ? g.mount.routes[0] : g.crag.routes[0];
  }
  // walk up to the line and press B
  function start(kind, { fall = false } = {}) {
    leave(); const g = G(), r = route(kind), yaw = Math.atan2(-r.front.x, -r.front.z);
    g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; step(40);
    const pill = r.pill.belayEl, shown = pill && pill.style.display !== 'none', label = pill?.textContent;
    tap('KeyB'); step(1);
    if (!g.belay.on) throw new Error('belay did not start on ' + r.id);
    if (!fall) B().willFall = false;
    return { r, shown, label };
  }
  // a belayer who watches the mark: keeps it in the good zone, catches on time, takes in on "Take!", lowers without hurrying
  function goodHands(o = {}) {
    const b = B(); if (!b) return;
    if (b.step === 'climb') { const clip = b.clip && !b.clip.going; key('KeyS', b.slack < (clip ? 0.15 : 0.35)); key('KeyW', !clip && b.slack > 1.05); }
    else if (b.step === 'catch') { release(); if (b.t > 0.1 && !b.soft && !o.noCatch) tap('Space'); }
    else if (b.step === 'hang') { key('KeyS', false); key('KeyW', b.asked && b.taken < 0 && b.slack > 0); }
    else if (b.step === 'top' || b.step === 'lower') { key('KeyW', false); key('KeyS', b.t > 0.4 && !(b.speed > 1.8)); }
    else release();
  }

  // ---------- what is on the screen: the two belay things only, and neither over her
  const v = () => new (G().THREE.Vector2)();
  const shownEls = () => [...document.querySelectorAll('#ui > *, body > div, body > button')].filter(e => { if (['ui', 'dbg', 'load'].includes(e.id) || e.tagName === 'SCRIPT') return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); if (e.id === 'startrings' && !e.children.length) return false; return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; });
  function lookAtScreen(acc) {
    const g = G(), els = shownEls(), p = C().pose, pts = ['head', 'chest', 'hips', 'lHand', 'rHand', 'lFoot', 'rFoot'].map(j => g.worldToScreen(p[j], g.camera, v()));
    acc.samples++; acc.maxItems = Math.max(acc.maxItems, els.length); for (const e of els) acc.items.add(e.id || e.className);
    for (const e of els) { const r = e.getBoundingClientRect(); if (pts.some(q => q.x >= r.left && q.x <= r.right && q.y >= r.top && q.y <= r.bottom)) { acc.over++; acc.overBy.add(e.id || e.className); } }
    const on = q => q.x >= 0 && q.y >= 0 && q.x <= innerWidth && q.y <= innerHeight;
    if (!on(pts[0]) || !on(pts[2])) acc.nokOff++;
    const L = M().L, c = L.clipped.length ? L.bolts[L.clipped.at(-1)].pos : null; if (c && !on(g.worldToScreen(c, g.camera, v()))) acc.clipOff++;
  }
  const screenAcc = () => ({ samples: 0, maxItems: 0, items: new Set(), over: 0, overBy: new Set(), nokOff: 0, clipOff: 0 });
  const screenOut = a => ({ samples: a.samples, maxItems: a.maxItems, items: [...a.items], overNok: a.over, overBy: [...a.overBy], nokOffScreen: a.nokOff, lastClipOffScreen: a.clipOff });
  function budget(acc) { const g = G(); g.draw(); acc.calls = Math.max(acc.calls, g.stats.calls); acc.tris = Math.max(acc.tris, g.stats.tris); }

  // run a belay to its end with `hands` every frame. -> what happened
  function runOut(hands, { max = 60 * 600, look = false, draw = false } = {}) {
    const sc = screenAcc(), bd = { calls: 0, tris: 0 }; let f = 0, quiet = 0, worst = 0, mark = '', minHips = 99, hips = [];
    const rec = { sent: false, lowered: null, slackMin: 9, slackMax: -9 };
    while (G().belay.on && f < max) {
      hands?.(); step(1); f++;
      if (!G().belay.on) break;
      const b = B(), L = M().L, h = C().hands, now = `${b.step}|${h.L.hold?.i}|${h.R.hold?.i}|${L?.clipped.length}|${Math.round(C().pose.hips.y * 2)}`;
      if (now === mark) quiet += 1 / 60; else { quiet = 0; mark = now; } worst = Math.max(worst, quiet);
      if (L?.sent) rec.sent = true;
      if (b.step === 'climb') { rec.slackMin = Math.min(rec.slackMin, b.slack); rec.slackMax = Math.max(rec.slackMax, b.slack); }
      if (b.step === 'untie' && !rec.lowered) { const w = b.w, a = w.surf(b.footU, 0.3, { p: new (G().THREE.Vector3)(), n: new (G().THREE.Vector3)(), t: new (G().THREE.Vector3)() }).p, p = C().pose.hips; rec.lowered = { ...C().last.lowered, fromFootM: Math.hypot(p.x - (a.x + w.front.x * 0.62), p.z - (a.z + w.front.z * 0.62)), alongFaceM: Math.abs(w.uy(p).u - b.footU), toMarkerM: Math.hypot(p.x - w.b.marker.x, p.z - w.b.marker.z) }; }
      if (look && f % 20 === 0 && f > 90 && b.step !== 'tie') lookAtScreen(sc);
      if (draw && f % 90 === 0) budget(bd);
    }
    release();
    const e = G().belay.last, b = e ?? {};
    return {
      ended: !G().belay.on, seconds: r2(f / 60), longestStillS: r2(worst), sent: rec.sent, count: { ...b.count }, selfPulls: b.self, tugs: b.tugs, easy: b.easy, fell: b.fell, topSpeed: r2(b.top),
      slack: [r2(rec.slackMin), r2(rec.slackMax)], lowered: rec.lowered && Object.fromEntries(Object.entries(rec.lowered).map(([k, x]) => [k, r2(x)])),
      said: [...new Set((b.said || []).map(s => s[1]))], mode: G().modes.mode, ...(look ? { screen: screenOut(sc) } : {}), ...(draw ? { budget: bd } : {}),
    };
  }
  const learned = r => { const m = save().mastery?.[r.id] || {}, n = Array.isArray(m) ? m.filter(Boolean).length : Object.values(m).filter(Boolean).length; return { holds: n, of: C().walls[r.id].holds.length, maxCount: Math.max(0, ...Object.values(m)) }; };
  const writes = r => { const s = save(); return { attempts: s.attempts?.[r.id] ?? 0, tick: !!s.ticks?.[r.id], lead: s.lead?.[r.id]?.style ?? null, progress: JSON.stringify(s.progress ?? null), belay: s.belays?.[r.id] ?? null }; };

  function good(kind) {
    const before = (() => { const s = save(); return JSON.stringify(s.progress ?? null); })();
    const { r, shown, label } = start(kind), id = r.id, grade = r.grade, out = runOut(goodHands, { look: true, draw: true }), w = writes(r);
    return { kind, id, grade, pill: { shown, label }, ...out, learned: learned(r), noXpNoTick: w.progress === before && !w.attempts && !w.tick && !w.lead, note: w.belay };
  }
  function lazy(kind) { const { r } = start(kind), out = runOut(null); return { kind, id: r.id, ...out, learned: learned(r) }; }

  // climb with good hands until `when()` says so
  function until(when, max = 60 * 240) { for (let f = 0; f < max && G().belay.on; f++) { if (when()) return true; goodHands(); step(1); } return false; }
  // her fall at once, from a move above the clip. catchAt: s after the fall that Space is pressed (null = never; 'held' = already down)
  function fallAndMeasure(catchAt, slack) {
    release(); const b = B(), w = b.w;
    if (slack !== undefined) b.out = b.need + slack, b.slack = slack;
    if (catchAt === 'held') key('Space', true);
    const clip = M().L.clipped.at(-1), before = { clip, slack: r2(b.slack), above: r2(C().pose.hips.y - M().L.bolts[clip].pos.y), heightM: r2(C().pose.hips.y - w.floor(C().pose.hips.x, C().pose.hips.z)) };
    if (!G().belay.forceFall()) throw new Error('no fall');
    let minHips = 99, t = 0, hop = 0; const youY = G().npcs.byId.nok.pose.hips.y;
    for (let i = 0; i < 60 * 6 && B().step === 'catch'; i++) {
      if (typeof catchAt === 'number' && t >= catchAt && t < catchAt + 1 / 60) tap('Space');
      step(1); t += 1 / 60; const p = C().pose.hips; minHips = Math.min(minHips, p.y - w.floor(p.x, p.z)); hop = Math.max(hop, G().npcs.byId.nok.pose.hips.y - youY);
    }
    release(); const h = C().last.hang;
    return { ...before, soft: h.soft, dropM: r2(h.drop), lowestM: r2(h.low), wallSpeed: r2(h.wallV), minOutM: r2(h.minOut), hipsMinM: r2(Math.min(minHips, h.minHips)), ground: h.ground, belayerHopM: r2(hop), said: b.line, air: !!h.air };
  }
  // same state three times: caught on time, late, and with Space already held
  function falls(kind, clips = 3) {
    const one = c => { start(kind); if (!until(() => B().step === 'climb' && M().L.clipped.length >= clips && B().move?.going && B().move.t > 0.3)) throw new Error('never got there'); return fallAndMeasure(c, 0.5); };
    const onTime = one(0.1), late = one(0.7), early = one('held'), slackMore = (() => { start(kind); until(() => B().step === 'climb' && M().L.clipped.length >= clips && B().move?.going && B().move.t > 0.3); return fallAndMeasure(0.1, 2.5); })();
    leave(); return { kind, onTime, late, early, moreSlack: slackMore };
  }
  // from every bolt, with all the slack there is: a fall caught soft (the longest one) right after she gets going above it
  function ground(kind) {
    const { r } = start(kind), n = M().walls.get(r.id).bolts.length, rows = [];
    for (let k = 1; k < n; k++) {
      for (const catchAt of [0.1, null]) {
        if (!until(() => B().step === 'climb' && M().L.clipped.length >= k && !B().clip && B().move?.going && B().move.t > 0.3)) break;
        if (M().L.clipped.length > k) break;
        rows.push(fallAndMeasure(catchAt, 3.5));
        until(() => B().step !== 'hang');
      }
    }
    const out = runOut(goodHands);
    return { kind, id: r.id, bolts: n, falls: rows.length, fromClips: [...new Set(rows.map(x => x.clip))], lowestHipsM: Math.min(...rows.map(x => x.hipsMinM)), longestDropM: Math.max(...rows.map(x => x.dropM)), clamped: rows.filter(x => x.ground).length, then: { ended: out.ended, sent: out.sent }, rows: rows.map(x => [x.clip, x.soft ? 's' : 'h', x.heightM, x.dropM, x.hipsMinM]) };
  }
  // clips: asked for and not given (short-rope, "Slack!", pump), then left alone (she pulls it herself); rope held tight while she moves
  function rules() {
    start('wall'); const out = {};
    until(() => B().clip && !B().clip.going); release(); B().out = B().need - 0.3; const t0 = B().time, pump = C().pump, short = B().count.short;
    for (let i = 0; i < 60 * 9 && B().clip && !B().clip.going; i++) { step(1); if (B().count.short > short && out.shortAfterS === undefined) { out.shortAfterS = r2(B().time - t0); out.pumpUp = r2(C().pump - pump); out.line = B().line; } if (B().self && out.selfAfterS === undefined) { out.selfAfterS = r2(B().time - t0); out.selfLine = B().line; } }
    until(() => !B().clip && B().move?.going); const tugs = B().tugs, at = () => B().w.gripPos(B().w.holds[B().move?.i ?? 0], 0, new (G().THREE.Vector3)());
    release(); B().tight = false; B().grace = B().lock = 0; B().out = B().need - 0.2; step(2); out.tug = { said: B().line, tugs: B().tugs - tugs };
    // wheel: one notch down pays out, one up takes in
    B().lock = 0; B().out = B().need + 0.5; step(1);
    const o0 = B().out; dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true })); step(1); const o1 = B().out; dispatchEvent(new WheelEvent('wheel', { deltaY: -100, bubbles: true })); step(1); out.wheelM = [r2(o1 - o0), r2(B().out - o1)];
    key('KeyS', true); const o2 = B().out; step(60); out.payPerS = r2(B().out - o2); key('KeyS', false); key('KeyW', true); const o3 = B().out; step(30); out.takeHalfS = r2(o3 - B().out); release();
    // marks
    const zones = []; for (const s of [-0.2, 0.6, 1.8]) { B().out = B().need + s; step(1); zones.push([G().belay.zone, document.querySelector('#belaymark b').textContent]); } out.zones = zones;
    // lowering fast: "Easy!"
    B().out = B().need + 0.6; until(() => B().step === 'top'); step(30); key('KeyS', true); let top = 0, easy = null; for (let i = 0; i < 240 && B().step !== 'untie'; i++) { step(1); top = Math.max(top, B().speed); if (B().line === 'easy' && !easy) easy = r2(B().speed); }
    out.lowerTop = r2(top); out.easyAtSpeed = easy; key('KeyS', false); step(10); out.stoppedSpeed = B()?.speed ?? null;
    // Esc: stop, back at the marker, nothing noted
    const noted = JSON.stringify(save().belays?.[route('wall').id] ?? null); start('wall'); until(() => M().L.clipped.length >= 1); tap('Escape'); for (let i = 0; i < 60; i++) step(1); const r = route('wall'); out.esc = { on: G().belay.on, mode: G().modes.mode, atMarkerM: r2(Math.hypot(G().state.x - r.marker.x, G().state.z - r.marker.z)), noteUnchanged: JSON.stringify(save().belays?.[r.id] ?? null) === noted, nokStandIn: G().npcs.standing };
    return out;
  }
  // her own fall (as the seed gives it at the crux): once, with good hands, and with nobody touching anything
  function ownFall(kind, hands) {
    const { r } = start(kind, { fall: true }); const b = B(); b.willFall = true; const crux = b.crux;
    let n = 0, was = 'tie'; const sc = screenAcc();
    const out = runOut(() => { const q = B(); if (q.step === 'catch' && was !== 'catch') n++; was = q.step; hands?.(); if ((q.step === 'catch' || q.step === 'hang') && q.t > 0.5 && Math.round(q.time * 60) % 15 === 0) lookAtScreen(sc); });
    return { kind, id: r.id, crux, fellAt: G().belay.last.fallAt, falls: n, ...out, screen: screenOut(sc) };
  }
  // every lead line there is (camp wall, ring, long lines, cave), her fall switched on: she gets up, is caught and gets down on all of them
  function sweep(from = 0, to = 99) {
    const g = G(); leave(); if (g.place.id !== 'hub') { g.goTo('hub'); step(5); }
    const hub = [...g.leads, ...g.crag.routes, ...g.mount.routes], rows = [];
    const one = r => { try { start(r, { fall: true }); B().willFall = true; const o = runOut(goodHands, { max: 60 * 900 }); rows.push({ id: r.id, grade: r.grade, ok: o.ended && o.sent, s: o.seconds, still: o.longestStillS, short: o.count.short, falls: (o.count.soft || 0) + (o.count.hard || 0), hard: o.count.hard, self: o.selfPulls, along: o.lowered?.alongFaceM, marker: o.lowered?.toMarkerM }); } catch (e) { rows.push({ id: r.id, ok: false, err: String(e.message || e) }); leave(); } };
    hub.slice(from, to).forEach(one);
    if (to > hub.length) { leave(); g.goTo('drip'); step(5); g.place.cave.routes.slice(Math.max(0, from - hub.length), to - hub.length).forEach(one); }
    const bad = rows.filter(x => !x.ok || x.short || x.hard || x.falls !== 1);
    return { lines: rows.length, of: hub.length + 2, ok: rows.filter(x => x.ok).length, bad, longestS: Math.max(...rows.map(x => x.s || 0)), longestStillS: Math.max(...rows.map(x => x.still || 0)), maxAlong: Math.max(...rows.map(x => x.along || 0)) };
  }
  function chance() { const f = G().belay.fallChance; const seeds = []; for (const k of ['wall', 'roof']) { const r = route(k); seeds.push([r.grade, r2(f(r.grade))]); } return { c6a: r2(f('6a (5.10a)')), c6c: r2(f('6c (5.11a)')), c7b: r2(f('7b (5.12b)')), c5c: r2(f('5c (5.9)')), here: seeds }; }

  // ---------- screenshots
  function language(l) { const g = G(); if (!l || document.documentElement.lang === l) return; g.journal.show(); g.journal.el.querySelector('[data-k="l"]').click(); g.journal.hide(); step(2); }
  // the journal on the page of the line you belayed
  function journalAt(r) {
    const g = G(), j = () => g.journal.el; g.journal.show(); j().querySelector(`[data-k="p-${g.place.id}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true })) ?? j().querySelector(`.mp-${g.place.id}`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    for (let i = 0; i < 60; i++) { const row = j().querySelector(`[data-k="r${i}"]`); if (!row) break; row.click(); if (j().querySelector('.bnote')) { j().querySelector(`[data-k="r${i}"]`).scrollIntoView({ block: 'center' }); return j().querySelector('.bnote').innerText; } }
    return null;
  }
  function shot(what, lang) {
    language(lang); let extra = null;
    if (what === 'pill') { leave(); const g = G(), r = route('wall'), yaw = Math.atan2(-r.front.x, -r.front.z); g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; tap('KeyB'); step(1); leave(); g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; step(60); }
    else if (what === 'clip') { start('wall'); until(() => B().step === 'climb' && M().L.clipped.length >= 3 && B().clip && !B().clip.going); release(); B().out = B().need - 0.1; step(10); }
    else if (what === 'catch') { start('wall'); until(() => B().step === 'climb' && M().L.clipped.length >= 3 && B().move?.going && B().move.t > 0.3); release(); B().out = B().need + 0.6; G().belay.forceFall(); step(8); tap('Space'); for (let i = 0; i < 90 && B().line !== 'nice'; i++) step(1); step(4); }
    else if (what === 'lower') { start('wall'); until(() => B().step === 'lower'); release(); key('KeyS', true); step(110); }
    else if (what === 'roof') { start('roof'); until(() => B().step === 'climb' && M().L.clipped.length >= 5 && B().clip && !B().clip.going); release(); B().out = B().need - 0.1; step(10); }
    else if (what === 'tall') { start('tall'); until(() => B().step === 'climb' && M().L.clipped.length >= 10 && B().clip && !B().clip.going); release(); step(30); }
    else if (what === 'camp') { start('camp'); until(() => B().step === 'climb' && M().L.clipped.length >= 2 && B().clip && !B().clip.going); release(); step(10); }
    else if (what === 'note') { const { r } = start('wall'); runOut(goodHands); step(30); extra = journalAt(r); }
    G().draw(); return { what, lang: document.documentElement.lang, line: B()?.line, step: B()?.step, calls: G().stats.calls, tris: G().stats.tris, extra };
  }

  async function run() {
    const out = { size: [innerWidth, innerHeight] };
    out.goodRoof = good('roof'); out.goodWall = good('wall');
    out.lazyWall = lazy('wall'); out.lazyRoof = lazy('roof');
    out.falls = falls('wall'); out.fallsRoof = falls('roof', 5);
    out.ownGood = ownFall('wall', goodHands); out.ownRoof = ownFall('roof', goodHands); out.ownLazy = ownFall('roof', null);
    out.groundWall = ground('wall'); out.groundRoof = ground('roof');
    out.rules = rules(); out.chance = chance();
    const hub = out.goodWall.budget, cave = out.goodRoof.budget;
    const bothClean = g => g.ended && g.sent && g.count.short === 0 && g.count.hard === 0;
    out.pass = {
      goodRoof: bothClean(out.goodRoof), goodWall: bothClean(out.goodWall),
      oneFallAtCrux: [out.ownGood, out.ownRoof, out.ownLazy].every(x => x.falls === 1 && x.fellAt > x.crux[0] && x.ended && x.sent) && out.ownGood.count.soft === 1 && out.ownLazy.count.hard === 1 && [out.ownGood, out.ownRoof, out.ownLazy].every(x => x.screen.maxItems <= 2 && x.screen.overNok === 0),
      lazyEnds: [out.lazyWall, out.lazyRoof].every(x => x.ended && x.sent && x.longestStillS < 15),
      catchDiffers: out.falls.onTime.soft && !out.falls.late.soft && !out.falls.early.soft && out.falls.onTime.dropM > out.falls.late.dropM + 0.2 && out.falls.late.wallSpeed > out.falls.onTime.wallSpeed + 0.8 && out.falls.moreSlack.dropM > out.falls.onTime.dropM + 0.5,
      catchDiffersRoof: out.fallsRoof.onTime.soft && !out.fallsRoof.late.soft && out.fallsRoof.onTime.lowestM > out.fallsRoof.late.lowestM + 0.2 && out.fallsRoof.moreSlack.lowestM > out.fallsRoof.onTime.lowestM + 0.5,
      noGroundFall: [out.groundWall, out.groundRoof].every(x => x.lowestHipsM >= 1 && x.then.ended && x.then.sent && x.fromClips.length >= x.bolts - 1),
      rules: out.rules.shortAfterS >= 1.4 && out.rules.shortAfterS <= 1.7 && out.rules.pumpUp > 5 && out.rules.line === 'slack' && Math.abs(out.rules.selfAfterS - 6) < 0.3 && out.rules.tug.said === 'tight' && out.rules.wheelM[0] > 0.2 && out.rules.wheelM[1] < -0.2 && Math.abs(out.rules.payPerS - 1.2) < 0.1 && out.rules.easyAtSpeed >= 2 && out.rules.stoppedSpeed === 0 && !out.rules.esc.on && out.rules.esc.noteUnchanged && !out.rules.esc.nokStandIn,
      lowerOnSpot: [out.goodWall, out.goodRoof].every(x => x.lowered && x.lowered.alongFaceM !== undefined) && out.goodWall.lowered.alongFaceM < 0.25 && out.goodRoof.lowered.toMarkerM < 1,
      learned: [out.goodWall, out.goodRoof].every(x => x.learned.holds >= x.learned.of * 0.75 && x.learned.maxCount === 1 && x.noXpNoTick && x.note?.n >= 1),
      hud: [out.goodWall, out.goodRoof].every(x => x.screen.maxItems <= 2 && x.screen.overNok === 0 && x.screen.nokOffScreen === 0),
      budgetHub: hub.calls <= 100 && hub.tris <= 120000, budgetSector: cave.calls <= 70 && cave.tris <= 110000,
    };
    return out;
  }
  window.__b1 = { run, good, lazy, falls, ground, rules, chance, ownFall, sweep, shot, start, leave, until, goodHands, runOut, fallAndMeasure, route, key, tap };
})();
