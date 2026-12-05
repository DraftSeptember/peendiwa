// W1 checks (browser, dev server with ?debug). After climbDriver, climbChecks, g12bChecks.
// await __w1.numbers() | .days() | .sloper() | .crimp() | .radius() | .smear() | .chalk() | .wall() | .rest() | .look() | .leafHud() | .nok() | .map() | .sway() | .overlap() | .perf() | .drive(f) | .find(pred)
(() => {
  const G = () => window.__game, C = () => G().climb, K = () => G().cond, step = n => G().step(n, 1 / 60), r2 = v => +(+v).toFixed(2), r3 = v => +(+v).toFixed(3), SIDES = ['L', 'R'];
  const leave = () => { if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); } G().journal.hideSent(); G().journal.hide(); };
  const fresh = (extra = {}) => { leave(); window.__g12b.profile(1, extra); };
  async function enter(id) { await window.__g12b.enter(id); }
  const off = k => window.__g12b.off(k), put = (k, i) => window.__g12b.put(k, i);
  async function numbers() { const { friction } = await import('/src/world/conditions.js'); return { good: r3(friction(21, 60, 'offshore')), bad: r3(friction(34, 95, 'onshore')), base: r3(friction(21, 60, 'none')), cold: r3(friction(13, 45, 'offshore')) }; }
  async function days() {
    const { dayConditions, at } = await import('/src/world/conditions.js'), n = 40, list = Array.from({ length: n }, (_, i) => dayConditions(i)), good = list.map((_, i) => at(i, 0).f >= 1 || at(i, 2).f >= 1);
    let worst = 0, run = 0; for (const g of good) { run = g ? 0 : run + 1; worst = Math.max(worst, run); }
    const range = k => [Math.min(...list.map(d => d[k])), Math.max(...list.map(d => d[k]))], winds = list.reduce((o, d) => (o[d.wind] = (o[d.wind] || 0) + 1, o), {}), fs = list.flatMap((_, i) => [0, 1, 2].map(s => at(i, s).f));
    const feel = fs.reduce((o, f) => { const k = f >= 1 ? 'sticky' : f < 0.85 ? 'greasy' : 'ok'; o[k]++; return o; }, { sticky: 0, ok: 0, greasy: 0 });
    const hash = a => JSON.stringify(a).split('').reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
    // day 0 opens the game on good rock; days 1+ are the ones from before that rule (hashes taken then)
    const day0 = { ...list[0], morningF: r3(at(0, 0).f), sticky: at(0, 0).f >= 1 }, same19 = hash(list.slice(1, 10)) === -718405643, same139 = hash(list.slice(1, 40)) === -369977585;
    return { day0, days1to9AsBefore: same19, days1to39AsBefore: same139, first10: list.slice(0, 10), hash: hash(list.slice(0, 10)), goodDays: good.filter(Boolean).length, of: n, longestRunWithout: worst, temp: range('temp'), hum: range('hum'), winds, fRange: [r2(Math.min(...fs)), r2(Math.max(...fs))], slotsByFeel: feel };
  }
  // one hand on a sloper while the pull swings slowly (degPerS) away from the hold's downward load axis: seconds until it slips
  function swing(degPerS) {
    const c = C(), h = c.hands.L; delete c.last.pop; let f = 0, th = 0, angle = 0;
    for (; f < 3000 && !c.last.pop; f++) {
      th = f / 60 * degPerS; const down = h.hold.t.clone().negate(), side = h.hold.side.clone().addScaledVector(down, -h.hold.side.dot(down)).normalize(), dir = down.multiplyScalar(Math.cos(th * Math.PI / 180)).addScaledVector(side, Math.sin(th * Math.PI / 180));
      h.grip.copy(c.shoulder('L')).addScaledVector(dir, -0.62); h.pos.copy(h.grip); c.S.pump = 0; step(1);
      if (!c.last.pop) angle = c.shoulder('L').clone().sub(h.grip).angleTo(h.hold.t.clone().negate()) * 180 / Math.PI;
    }
    return { sec: r2(f / 60), angleAtSlip: r2(angle), cause: c.last.pop?.cause };
  }
  async function sloper(rate = 5) {
    const out = {}; const at = window.__g12b.where('sloper');
    for (const f of [1.0, 0.7, 1.1]) { fresh(); K().fix(f); await enter(at[0]); window.__g12b.stance(at[1], 'L'); step(30); C().S.pump = 0; out[f] = swing(rate); }
    K().fix(null); out.ratio_1_0_over_0_7 = r2(out[1].sec / out[0.7].sec); out.hold = at; return out;
  }
  // crimp held: tremor start and pop, seconds
  async function crimp() {
    const out = {}; const at = window.__g12b.where('crimp');
    for (const f of [1.0, 0.7, 1.1]) {
      fresh({ mastery: { [at[0]]: { [at[1]]: 5 } } }); K().fix(f); await enter(at[0]); window.__g12b.stance(at[1], 'L'); const c = C(), h = c.hands.L; h.crimpT = 0; delete c.last.pop; let n = 0, tr = null;
      for (; n < 900 && !c.last.pop; n++) { c.S.pump = 0; step(1); if (tr === null && h.crimpT >= 4.5 * f - 1e-6) tr = r2((n + 1) / 60); }
      out[f] = { tremorSec: tr, popSec: r3(n / 60), cause: c.last.pop?.cause };
    }
    K().fix(null); return out;
  }
  // grip radius: the farthest offset from a grip point (m, on screen-matched plane) at which a dragged hand still has the hold as candidate
  async function radius() {
    const out = {};
    for (const type of ['sloper', 'crimp', 'pinch', 'jug', 'tufa', 'pocket']) {
      const at = window.__g12b.where(type); if (!at) continue; out[type] = {};
      for (const f of [0.7, 1.0, 1.1]) {
        fresh(); K().fix(f); await enter(at[0]); window.__g12b.stance(at[1], 'L'); const c = C(), w = c.walls[at[0]], hold = w.holds[at[1]], h = c.hands.R; off('L'); put('L', at[1] - 1 < 0 ? 0 : at[1] - 1);
        h.state = 'drag'; h.hold = null; h.src = 999; const gp = w.gripPos(hold, 0, new (G().THREE.Vector3)()); let best = 0;
        for (let d = 0; d < 0.4; d += 0.001) { h.aim.copy(gp).addScaledVector(hold.side, d); h.pos.copy(h.aim); h.cand = null; step(1); const q = c.hands.R.cand; if (q && q.hold === hold) best = d; else if (d > 0.1) break; }
        out[type][f] = r3(best); h.src = null; off('R');
      }
      out[type].ratio = r3(out[type][0.7] / out[type][1]);
    }
    K().fix(null); return out;
  }
  // smear slip limit: faces of 10.5 and 8 deg on a smear (the easy slab's own angle is changed for the test)
  async function smear() {
    const out = {};
    for (const [angle, f] of [[8, 1.0], [8, 0.7], [10.5, 1.0], [10.5, 1.1]]) {
      fresh(); K().fix(f); await enter('easy'); const c = C(), w = c.walls.easy, keep = w.b.angle; await window.__climbDriver.run('easy', { stop: 4 }); step(20); w.b.angle = angle;
      const F = c.feet.L, q = w.uy(F.pos); let flat = null; const A = { p: F.pos.clone(), n: F.pos.clone(), t: F.pos.clone() };
      for (let du = -0.5; du <= 0.5 && flat === null; du += 0.05) { w.surf(q.u + du, q.y, A); const p = A.p.clone().addScaledVector(A.n, 0.08); const a = c.offNormal(p); if (a < 15) flat = p; }
      delete c.last.slip; F.state = 'set'; F.tech = 'smear'; F.hold = null; F.t = 1; F.pos.copy(flat); F.to.copy(flat); F.from.copy(flat);
      for (let n = 0; n < 40; n++) { c.S.pump = 0; if (F.state === 'set') { F.pos.copy(flat); F.to.copy(flat); } step(1); }
      out[`face ${angle} deg, f ${f}`] = { slipped: !!c.last.slip, limitDeg: r2(10 * f) }; w.b.angle = keep;
    }
    K().fix(null); return out;
  }
  // chalk: +0.05 on that hand for 8 s: crimp pop and sloper limit while chalked, gone after
  async function chalk() {
    const at = window.__g12b.where('crimp'); fresh({ mastery: { [at[0]]: { [at[1]]: 5 } } }); K().fix(0.8); await enter(at[0]); window.__g12b.stance(at[1], 'L'); const c = C(), h = c.hands.L; const risk = () => { h.crimpT = 2.4; c.S.pump = 0; step(1); return { popAt: r3(h.crimpT / h.risk), chalked: r2(h.chalked) }; };
    h.chalked = 0; const plain = risk(); h.chalked = 8; const on = risk(); h.crimpT = 0; for (let n = 0; n < 8.2 * 60; n++) { h.crimpT = 0; c.S.pump = 0; step(1); } const after = risk(); K().fix(null); return { f: 0.8, plain, chalkedPop: on, after8s: after };
  }
  // which f a wall gets: sunny, shaded (turned north / Drip Cave)
  async function wall() {
    const { shaded, wallF } = await import('/src/world/conditions.js'), c = C(); K().fix(null); const hub = Object.values(c.walls).map(w => ({ id: w.b.id, frontZ: r2(w.front.z), shade: shaded(w), f: r3(wallF(w)) }));
    G().goTo('drip'); step(10); const drip = Object.values(c.walls).filter(w => w.b.sector === 'drip').map(w => ({ id: w.b.id, shade: shaded(w), f: r3(wallF(w)) })); G().goTo('hub'); step(10);
    const ring = [...G().crag.routes, ...G().mount.routes]; return { slot: { ...K().clock }, sunF: r3(K().now().f), shadeF: r3(K().now(true).f), hub, drip, ringNorth: ring.filter(r => r.front.z < -0.7).map(r => r.id), ringRoutes: ring.length };
  }
  // find a day / slot whose conditions match
  async function find(pred) { const { at } = await import('/src/world/conditions.js'), fn = typeof pred === 'string' ? new Function('q', 'return ' + pred) : pred; for (let d = 0; d < 200; d++) for (let s = 0; s < 3; s++) if (fn(at(d, s))) return at(d, s); return null; }
  const key = c => { dispatchEvent(new KeyboardEvent('keydown', { code: c })); dispatchEvent(new KeyboardEvent('keyup', { code: c })); };
  const pill = () => { const e = G().camping.el, b = e.getBoundingClientRect(); return e.style.display === 'none' ? null : { text: e.textContent, box: [b.left, b.top, b.width, b.height].map(Math.round) }; };
  const go = (x, z, yaw = 0) => { leave(); G().teleport(x, z, yaw); G().cam.st.yaw = yaw; step(40); };
  async function rest() {
    fresh({ progress: { xp: {}, callus: 2, day: { date: new Date().toISOString().slice(0, 10), pops: 3, grips: 70, sessions: 2 } } }); K().setClock(0, 0); G().look(); const out = { atSpawn: null, spots: {} };
    go(0, 1); out.atSpawn = pill();
    for (const [name, x, z] of [['tentWest', -5.5, 6.8], ['tentEast', 5.5, 6.4], ['hammock', 3.2, 16]]) { go(x, z); out.spots[name] = pill(); }
    const day0 = JSON.stringify(G().progress().day), seq = [];
    go(5.5, 6.4);
    for (let n = 0; n < 4; n++) { const a = { ...K().clock }; G().camping.el.click(); let f = 0, peak = 0, mid = null; while (G().camping.busy && f < 200) { step(1); f++; peak = Math.max(peak, +document.getElementById('gatefade').style.opacity); if (!mid && JSON.stringify(a) !== JSON.stringify(K().clock)) mid = r2(f / 60); }
      seq.push({ from: `${a.day}:${a.slot}`, to: `${K().clock.day}:${K().clock.slot}`, fadeS: r2(f / 60), switchAtS: mid, veilPeak: r2(peak), saved: JSON.parse(localStorage.getItem('peendiwa.v1')).cond }); step(5); }
    key('KeyR'); for (let f = 0; f < 120; f++) step(1); seq.push({ keyR: `${K().clock.day}:${K().clock.slot}` });
    out.seq = seq; out.g15DayUnchanged = JSON.stringify(G().progress().day) === day0; out.g15 = G().progress().day;
    return out;
  }
  // grade per slot: light, sky, fog; draw calls and triangles at camp in each
  function view() { const g = G(), u = g.scene.background; return { bg: '#' + u.getHexString(), sun: '#' + g.sun.color.getHexString() + ' x' + r2(g.sun.intensity), sunY: r2(g.sunDir.y), fog: [Math.round(g.scene.fog.near), Math.round(g.scene.fog.far)] }; }
  async function look() {
    const out = {}; const dry = await find(q => q.slot === 1 && q.hum < 70 && q.wind === 'none'), humid = await find(q => q.slot === 1 && q.hum >= 85);
    for (const [name, q] of [['afternoon dry', dry], ['afternoon humid', humid]]) { K().setClock(q.day, 1); G().look(); out[name] = { hum: q.hum, wind: q.wind, ...view() }; }
    for (const s of [0, 2]) { K().setClock(dry.day, s); G().look(); out[['morning', '', 'evening'][s]] = view(); }
    return out;
  }
  async function perf(day = 0) {
    const out = {}; const views = [['spawn', 0, 1, 0], ['north', 0, 1, Math.PI], ['sea', 0, 8, 0], ['easy', null, 'easy'], ['hard', null, 'hard'], ['lead1', null, 'lead1']];
    for (const s of [1, 0, 2]) for (const humid of [false, true]) {
      const q = await find(o => o.slot === s && (humid ? o.hum >= 85 : o.hum < 70)); K().setClock(q.day, s); G().look(); const row = {};
      for (const [name, x, z, yaw] of views) { if (x === null) { const b = [...G().boulders, ...G().leads].find(o => o.id === z); go(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); } else go(x, z, yaw); G().draw(); row[name] = [G().stats.calls, +(G().stats.tris / 1000).toFixed(1)]; }
      out[`${['morning', 'afternoon', 'evening'][s]}${humid ? ' humid' : ''}`] = row;
    }
    return out;
  }
  async function sway() {
    const s = G().sway, run = windy => { const a = s.value; for (let f = 0; f < 60; f++) step(1); return r3(s.value - a); };
    const calm = await find(q => q.wind === 'none'), wind = await find(q => q.wind === 'offshore'); fresh(); K().setClock(calm.day, calm.slot); G().look(); const a = run(); const w0 = G().audioInfo().wind; K().setClock(wind.day, wind.slot); G().look(); const b = run();
    return { calmPerS: a, windPerS: b, ratio: r3(b / a), windLoopCalm: w0, windLoopWindy: G().audioInfo().wind };
  }
  // leaf on the HUD in three states, both languages; greasy: shine uniform and 2 ms buzz on taking a sloper
  async function leafHud() {
    const out = {}; const buzz = []; const keep = navigator.vibrate; navigator.vibrate = p => (buzz.push(p), true); Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: true } });
    for (const f of [1.04, 0.92, 0.72]) {
      fresh(); K().fix(f); await enter('hard'); const e = document.getElementById('rockfeel'); out[f] = { feel: e?.dataset.feel, text: e?.textContent.trim(), chip: document.getElementById('climbchip').textContent };
      buzz.length = 0; await window.__climbDriver.run('hard', { stop: 4, preset: 'average' }); out[f].buzz2ms = buzz.filter(p => p === 2).length; out[f].holdsToSloper = C().walls.hard.holds[3].type;
    }
    navigator.vibrate = keep; K().fix(null); leave(); return out;
  }
  async function nok() {
    const { forecastLine } = await import('/src/world/npcs.js'); const out = {};
    const cases = {}; for (let d = 0; d < 60; d++) for (let s = 0; s < 3; s++) { K().setClock(d, s); const { forecast } = await import('/src/world/conditions.js'); const F = forecast(), k = F.good ? `${s} good ${F.good.day - d}:${F.good.slot} ${F.good.wind}` : `${s} none`; if (!cases[F.good ? (F.good.day > d ? 'tomorrow' : 'today') : 'none']) cases[F.good ? (F.good.day > d ? 'tomorrow' : 'today') : 'none'] = [d, s]; }
    for (const [name, [d, s]] of Object.entries(cases)) {
      K().setClock(d, s); const { forecast } = await import('/src/world/conditions.js'), F = forecast(); const row = { at: `${d}:${s}`, f: r2(F.now.f), next: F.next.map(q => `${q.day}:${q.slot} ${r2(q.f)} ${q.wind}`), good: F.good && `${F.good.day}:${F.good.slot}` };
      for (const l of ['en', 'th']) { (await import('/src/data/lang.js')).setLang(l); row[l] = forecastLine(); }
      (await import('/src/data/lang.js')).setLang('en'); out[name] = row;
    }
    return out;
  }
  async function map() {
    const open = async () => { G().journal.show(); await new Promise(r => setTimeout(r, 150)); };
    leave(); go(0, 1); await open(); const cells = [...document.querySelectorAll('.fcast>div')].map(e => ({ label: e.getAttribute('aria-label'), pick: e.classList.contains('pick'), svg: !!e.querySelector('svg') })), s = document.querySelector('.fcast').getBoundingClientRect(), m = document.querySelector('.mapw').getBoundingClientRect(), card = document.querySelector('.jc').getBoundingClientRect(), x = document.querySelector('.closex').getBoundingClientRect(), top = document.querySelector('.jin .sub').getBoundingClientRect();
    const over = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const clipped = [...document.querySelectorAll('.fcast small,.fcast b,.fcast span')].filter(e => e.scrollWidth > e.parentElement.clientWidth + 1).length;
    const out = { size: [innerWidth, innerHeight], cells, strip: [s.left, s.top, s.width, s.height].map(Math.round), map: [m.width, m.height].map(Math.round), overlapStripMap: Math.round(over(s, m)), overlapStripSub: Math.round(over(s, top)), overlapStripClose: Math.round(over(s, x)), insideCard: s.left >= card.left && s.right <= card.right, clippedText: clipped }; G().journal.hide(); return out;
  }
  // HUD overlap through whole climbs: the chip (with the leaf), gauges, hint, Rest pill off while climbing
  async function overlap(f = 1.0, lng = 'en') {
    const out = {}; (await import('/src/data/lang.js')).setLang(lng); K().fix(f);
    for (const id of ['easy', 'mid', 'hard']) { fresh({ hintsOver: false, lang: lng }); const r = await window.__g7.run(id); out[id] = { samples: r.samples, overlaps: r.overlaps, done: r.done }; leave(); }
    // the lead wall is not in __g7.run: the same measure over a whole L1 climb
    { fresh({ hintsOver: false, lang: lng }); const g = G(), orig = g.step, r = { samples: 0, overlaps: { hint: 0, rope: 0, chip: 0 } }; let n = 0;
      g.step = (k = 1, dt = 1 / 60) => { for (let i = 0; i < k; i++) { orig(1, dt); if (++n % 3 || C().phase !== 'climb' || C().leadMode.L?.view) continue; r.samples++; const hr = window.__g7.holdRects(); for (const [k2, id] of [['hint', 'climbhint'], ['rope', 'rope'], ['chip', 'climbchip']]) { const e = window.__g7.el(id); if (e && hr.some(h => Math.min(e[2], h.r[2]) - Math.max(e[0], h.r[0]) > 0.7 && Math.min(e[3], h.r[3]) - Math.max(e[1], h.r[1]) > 0.7)) r.overlaps[k2]++; } } };
      try { r.done = (await window.__l1.climbOnce('practised'))?.done; } catch (e) { r.err = e.message; } g.step = orig; out.lead1 = r; leave(); }
    // the chip against the side pebbles at the start of every hub wall
    for (const id of ['easy', 'mid', 'hard', 'lead1']) { fresh(); await enter(id); step(20); const a = document.getElementById('climbchip').getBoundingClientRect(); const bad = ['climbback', 'climbchalk'].filter(i => { const e = document.getElementById(i); if (!e || e.style.display === 'none') return false; const b = e.getBoundingClientRect(); return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }); out[id].chipOverPebble = bad; out[id].chip = [a.left, a.width, a.height].map(Math.round); leave(); }
    K().fix(null); (await import('/src/data/lang.js')).setLang('en'); return out;
  }
  async function drive(f) {
    const out = {}; K().fix(f);
    for (const id of ['easy', 'mid', 'hard']) { fresh(); await enter(id); const r = await window.__climbDriver.run(id, { preset: 'average' }); out[id] = { done: r.done, peak: r.peak, pops: r.pops, retries: r.retries, fail: r.fail, lastPop: C().last.pop?.cause }; leave(); }
    K().fix(null); return out;
  }
  window.__w1 = { numbers, days, sloper, crimp, radius, smear, chalk, wall, rest, look, perf, sway, leafHud, nok, map, overlap, drive, find, go, enter, leave, fresh, pill };
})();
