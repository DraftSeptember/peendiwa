// G12b checks (browser, dev server with ?debug). await import('/scripts/climbDriver.js'); ('/scripts/climbChecks.js'); ('/scripts/g7Overlap.js'); ('/scripts/g12bChecks.js')
// await __g12b.rates() | .input() | .hint() | .train() | .jugRule() | .lead() | .overlap() | .stage(wall, type) (for screenshots)
(() => {
  const G = () => window.__game, C = () => G().climb, step = n => G().step(n, 1 / 60), r2 = v => +(+v).toFixed(2), KEY = 'peendiwa.v1', SIDES = ['L', 'R'], WALLS = ['easy', 'mid', 'hard', 'lead1'];
  const read = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const xpFor = n => { let s = 0; for (let k = 2; k <= n; k++) s += 40 * k; return s; };
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function profile(endurance = 1, extra = {}) {
    localStorage.setItem(KEY, JSON.stringify({ hintsOver: true, music: false, shakeHint: true, clipMode: 'easy', progress: { xp: { finger: 0, endurance: xpFor(endurance), flex: 0, read: 0 }, callus: 0, day: { date: day(), pops: 0, grips: 0, sessions: 0 } }, ...extra })); C().refresh();
  }
  const leave = () => { if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); } G().journal.hideSent(); G().journal.hide(); };
  async function enter(id) {
    leave(); const g = G(), b = id === 'lead1' ? g.leads[0] : g.boulders.find(q => q.id === id); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(30); g.modes.enterClimb(id); for (let i = 0; i < 240 && C().phase !== 'climb'; i++) step(1); step(2);
  }
  const off = k => { const h = C().hands[k]; h.state = 'dangle'; h.hold = null; h.src = null; };
  const put = (k, i) => { const c = C(), h = c.hands[k], w = c.walls[c.id]; h.state = 'grip'; h.hold = w.holds[i]; h.slot = 0; h.src = null; w.gripPos(w.holds[i], 0, h.grip); h.pos.copy(h.grip); h.aim.copy(h.grip); h.crimpT = h.slipT = 0; };
  const where = type => { for (const id of WALLS) { const h = C().walls[id].holds.find(q => q.type === type && q.i > 2); if (h) return [id, h.i]; } return null; };
  // a stance: both hands on holds i-1 and i, body settled, then `keep` stays on hold i and the other hangs
  function stance(i, keep, settle = 70) {
    const w = C().walls[C().id], c = C(), hs = [w.holds[i - 1], w.holds[i]].sort((a, b) => a.u - b.u), other = keep === 'L' ? 'R' : 'L';
    const set = () => SIDES.forEach((k, n) => put(k, hs[n].i)); set(); c.S.fu = (hs[0].u + hs[1].u) / 2; c.S.fy = (hs[0].y + hs[1].y) / 2 - 0.75;
    for (let f = 0; f < settle; f++) { set(); c.S.pump = 0; step(1); }
    put(keep, i); off(other); c.S.pump = 0; step(1);
  }
  // one hand (L) on a hold of `type`, R hanging, long enough that every by-itself rule would have started
  async function hang(type, endurance = 1, extra) { const at = where(type); if (!at) return null; profile(endurance, extra); await enter(at[0]); stance(at[1], 'L'); for (let f = 0; f < 40; f++) { C().S.pump = 40; C().S.hands.L.slipT = 0; step(1); } return at; }
  const btn = () => document.getElementById('climbshake');
  const key = () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyS' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyS' })); };
  const shown = e => !!e && e.style.display !== 'none' && getComputedStyle(e).visibility !== 'hidden';
  // pump change and core change over one second
  function second() { const c = C(); c.S.pump = 60; c.S.core = 50; const p = c.pump, q = c.core; for (let f = 0; f < 60; f++) { c.S.hands.L.slipT = 0; step(1); } return { pumpPerS: r2(c.pump - p), corePerS: r2(c.core - q), shake: c.shake }; }
  function swingCm() { const c = C(), x = []; for (let i = 0; i < 90; i++) { c.S.pump = 40; step(1); x.push(c.pose.lHand.clone().sub(c.hands.R.pos).dot(c.walls[c.id].right)); } let n = 0; const mid = (Math.max(...x) + Math.min(...x)) / 2; for (let i = 1; i < x.length; i++) if ((x[i - 1] - mid) * (x[i] - mid) < 0) n++; return { peakToPeak: r2((Math.max(...x) - Math.min(...x)) * 100), hz: r2(n / 2 / 1.5) }; }
  async function rates() {
    const out = {};
    for (const type of ['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp']) {
      const at = await hang(type); if (!at) { out[type] = 'no such hold'; continue; }
      const row = { wall: at[0], hold: at[1], pebble: shown(btn()), greyed: btn().getAttribute('aria-disabled') === 'true', unpressed: second() };
      C().S.hands.L.crimpT = 0; btn().click(); step(2); row.pressed = second(); row.pebbleOn = btn().getAttribute('aria-pressed'); row.coreGain = row.pressed.corePerS;
      if (type === 'crimp') { const w = document.getElementById('shakewhy'); C().S.hands.L.crimpT = 0; btn().click(); step(2); row.why = shown(w) ? w.textContent : null; for (let f = 0; f < 200; f++) { C().S.hands.L.crimpT = 0; step(1); } row.whyGone = !shown(w); }
      if (type === 'jug') row.swing = swingCm();
      out[type] = row; leave();
    }
    return out;
  }
  async function input() {
    const out = {};
    await hang('pinch'); out.before = { shake: C().shake, pebble: shown(btn()) };
    key(); step(1); out.sOn = C().shake; out.swing = swingCm(); key(); step(2); out.sOff = C().shake;
    btn().click(); step(1); out.pebbleOn = C().shake; btn().click(); step(2); out.pebbleOff = C().shake;
    // the free hand picked up ends it; hung again it stays off until asked
    key(); step(2); const h = C().hands.R; h.state = 'drag'; h.src = 999; h.aim.copy(h.pos); step(3); out.whileDragged = { shake: C().shake, pebble: shown(btn()) }; off('R'); step(40); out.hungAgain = { shake: C().shake, pebble: shown(btn()) };
    // both hands on: no pebble, S does nothing
    const at = where('pinch'); stance(at[1], 'L'); put('R', at[1] - 1); step(3); key(); step(3); out.bothOn = { shake: C().shake, pebble: shown(btn()) };
    // chalk while shaking: the hand goes to the bag, no shake
    stance(at[1], 'L'); step(5); key(); step(2); C().chalkUp(); step(2); out.chalking = { shake: C().shake, pebble: shown(btn()) };
    leave(); key(); out.walking = { pebble: shown(btn()) };
    return out;
  }
  async function hint() {
    const card = () => { const e = document.getElementById('climbhint'); return shown(e) ? e.textContent : null; };
    const out = {}; profile(1, { shakeHint: false }); await enter('easy');
    C().S.pump = 55; step(5); out.at55 = card(); C().S.pump = 61; step(3); out.at61 = card(); out.saved = read().shakeHint;
    let f = 3; for (; f < 900 && card(); f++) { C().S.pump = 65; step(1); } out.goneAfterS = r2(f / 60);
    C().S.pump = 30; step(5); C().S.pump = 75; step(5); out.sameClimbAgain = card();
    await enter('mid'); C().S.pump = 75; step(5); out.nextClimb = card();
    // a press ends it early
    profile(1, { shakeHint: false }); await hang('pinch', 1, { shakeHint: false }); C().S.pump = 70; step(3); const a = card(); btn().click(); step(3); out.endsOnPress = [!!a, card()];
    // shown once while the first-climb hints are still running, then they come back
    leave(); profile(1, { shakeHint: false, hintsOver: false, hints: 0 }); await enter('easy'); step(3); const h0 = card(); C().S.pump = 70; step(3); const t = card(); for (let i = 0; i < 600; i++) { C().S.pump = 65; step(1); } out.withFirstHints = { before: h0, tip: t, after: card() };
    leave(); return out;
  }
  async function train() {
    const out = {};
    for (const n of [1, 4, 5, 8]) {
      const row = {};
      for (const type of ['jug', 'tufa', 'pinch']) { await hang(type, n); const a = second(); btn().click(); step(2); row[type] = { byItself: a.shake ? a.pumpPerS : 'no (' + a.pumpPerS + ')', pressed: second().pumpPerS }; leave(); }
      await hang('crimp', n); key(); step(2); row.crimp = C().shake; row.perk = C().mod.perks.microShake; leave(); out['endurance ' + n] = row;
    }
    profile(); return out;
  }
  // the older hidden rule: one hand on a jug, nothing pressed
  async function jugRule() {
    profile(); const at = where('jug'); await enter(at[0]); stance(at[1], 'L'); let f = 1; for (; f < 120 && !C().shake; f++) { C().S.pump = 60; step(1); } const out = { startsAfterS: r2(f / 60), ...second(), pebbleOn: btn().getAttribute('aria-pressed') }; leave(); return out;
  }
  async function lead() {
    const out = {}; profile(); await enter('lead1'); const w = C().walls.lead1, M = C().leadMode;
    for (const type of ['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp']) {
      const h = w.holds.find(q => q.type === type && q.i > 5); if (!h) continue; M.L.clipped.splice(0, 9, 0, 1, 2, 3, 4); M.L.hang = false; stance(h.i, 'L'); for (let f = 0; f < 40; f++) { C().S.pump = 40; C().S.hands.L.slipT = 0; step(1); } key(); step(2); out[type] = { hold: h.i, pebble: shown(btn()), ...second() }; if (C().shake) key(); step(1);
    }
    // while the free hand clips, no shake and no pebble
    M.L.clipped.splice(0, 9); stance(6, 'L'); step(5); key(); step(3); const a = C().shake; const ok = M.startClip(); step(40); out.clipping = { shookBefore: a, started: ok, shake: C().shake, pebble: shown(btn()) };
    leave(); return out;
  }
  const rect = id => { const e = document.getElementById(id); if (!e || e.style.display === 'none') return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom] : null; };
  const area = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  // every stance of the camp walls, either hand hanging: the Shake pebble (and its crimp line) against holds in reach and every other piece of HUD
  async function overlap(walls = WALLS) {
    const res = { size: [innerWidth, innerHeight], stances: 0, pebbleShown: 0, clipShown: 0, whyShown: 0, tipShown: 0, overlaps: {}, first: {}, offScreen: 0 };
    const others = ['climbclip', 'climbchalk', 'climbback', 'climbchip', 'rope', 'climbhint'];
    for (const id of walls) {
      profile(1, { shakeHint: false }); await enter(id); const w = C().walls[id], lead = id === 'lead1';
      for (let i = 3; i < w.holds.length; i++) for (const keep of SIDES) {
        if (C().phase !== 'climb') await enter(id);
        if (lead) { const M = C().leadMode; M.L.clip = null; M.L.clipped.splice(0, 9, ...M.L.bolts.filter(b => !b.anchor && b.pos.y < w.base.y + w.holds[i].y - 0.6).map(b => b.i)); M.L.hang = false; }
        stance(i, keep, 50); if (!['grip', 'snap'].includes(C().hands[keep].state)) continue;
        if (w.holds[i].type === 'crimp') key();
        for (let f = 0; f < 30; f++) { C().S.pump = i % 5 === 0 ? 70 : 20; C().S.hands[keep].crimpT = C().S.hands[keep].slipT = 0; step(1); }
        res.stances++; const s = rect('climbshake'); if (!s) continue; res.pebbleShown++; if (rect('climbclip')) res.clipShown++; const why = rect('shakewhy'); if (why) res.whyShown++; if (document.querySelector('#climbhint b') && rect('climbhint')) res.tipShown++;
        for (const [name, a] of [['pebble', s], ['line', why]]) {
          if (!a) continue; if (a[0] < 0 || a[1] < 0 || a[2] > innerWidth || a[3] > innerHeight) res.offScreen++;
          const list = [...window.__g7.holdRects().map(h => ['hold', h.r]), ...others.map(o => [o, rect(o)]).filter(o => o[1]), ...(name === 'line' ? [['pebble', s]] : [])];
          for (const [what, b] of list) if (area(a, b) > 0) { const k = name + ' x ' + what; res.overlaps[k] = (res.overlaps[k] || 0) + 1; res.first[k] ??= { id, i, keep, area: Math.round(area(a, b)), a: a.map(Math.round), b: b.map(Math.round) }; }
        }
      }
      leave();
    }
    return res;
  }
  async function stage(id, type, { press = false, pump = 55, tip = false, frames = 60 } = {}) {
    profile(1, { shakeHint: !tip }); await enter(id); const w = C().walls[id], h = w.holds.find(q => q.type === type && q.i > (id === 'lead1' ? 5 : 2));
    if (id === 'lead1') { C().leadMode.L.clipped.splice(0, 9, 0, 1); } stance(h.i, 'L'); for (let f = 0; f < frames; f++) { C().S.pump = pump; C().S.hands.L.crimpT = 0; if (press && f === 20) key(); step(1); } return { hold: h.i, shake: C().shake, pebble: shown(btn()) };
  }
  window.__g12b = { rates, input, hint, train, jugRule, lead, overlap, stage, where, profile, enter, off, put, stance };
})();
