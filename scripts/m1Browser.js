// M1 browser checks, part 1: belaying Nok (headless Edge through scripts/g7Shot.mjs; scripts/m1Checks.mjs picks CASE). Body of an async function with `g = __game`; it returns JSON.
// Real keys and the real loop (g.step); the belayer here does only what the screen asks (the prompts' key caps and ring are read, the setting is turned on for the run).
const C = g.climb, step = n => g.step(n, 1 / 60), r2 = x => +x.toFixed(2), r3 = x => +x.toFixed(3);
const { C: CFG } = await import('/src/config.js'), DLG = await import('/src/data/dialogue.js');
const keys = new Set();
const key = (c, d) => { if (d === keys.has(c)) return; d ? keys.add(c) : keys.delete(c); dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code: c, bubbles: true })); };
const tap = c => { dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })); };
const releaseAll = () => { for (const k of [...keys]) key(k, false); };
const save = () => JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'), put = o => localStorage.setItem('peendiwa.v1', JSON.stringify({ ...save(), ...o }));
const B = () => g.belay.B, L = () => g.climb.leadMode.L;
const route = id => (id === 'lead1' ? g.leads[0] : g.crags.routes.find(q => q.id === id));
const nokP = () => g.npcs.byId.nok.pose;
const settle = () => { releaseAll(); if (g.belay.on) g.belay.stop(); for (let i = 0; i < 900 && (g.belay.on || g.modes.mode !== 'walk'); i++) step(1); return g.modes.mode; };
function startBelay(id, prompts = true) {
  put({ belayTired: undefined, belayPrompts: prompts }); g.goto('crags'); step(5); const r = route(id);
  g.hero.teleport(r.marker.x + 1.2, r.marker.z + 1.2, 0); step(5); const ok = g.belay.start(id); step(2); return ok;
}
// o: idle (no keys), noBrake (no brake through the fall), hop: 'right' | 'early' | 'late' | 'none' (default right)
function bot(o = {}) {
  const b = B(), c = g.belay.cue, cap = c && c.cap && c.cap.key, when = o.hop || 'right';
  key('KeyS', !o.idle && (cap === 'S' || b.step === 'lower' || b.step === 'top'));
  key('KeyW', !o.idle && b.step === 'hang' && b.taken < 0 && b.slack > 0.02);
  key('Space', !o.idle && (cap === 'Space' || (b.step === 'hang' && b.slack <= 0.02) || b.step === 'top' || b.step === 'lower') && !(o.noBrake && b.step === 'catch'));
  if (b.meet === null) bot.tapped = false;
  else if (!bot.tapped && !o.idle && when !== 'none' && b.time >= b.meet + { right: 0, early: -0.35, late: 0.3 }[when] - 1 / 120) { tap('ShiftLeft'); bot.tapped = true; }
}
// run until `stop(b)` says so or the belay ends; `seen(b)` is called after every frame
function run(o = {}, stop = null, seen = null, max = 60 * 420) {
  let f = 0; for (; g.belay.on && f < max; f++) { const b = B(); if (stop && stop(b)) break; bot(o); step(1); if (seen && B()) seen(B()); } return f;
}

const CASES = {
  // a whole lead line: every draw clipped, to the anchor, down, and the rating line on the screen
  async clipAll() {
    const ok = startBelay(CASE_ARG); if (!ok) return { ok };
    const bolts = L().bolts.length, rope = { max: 0 }; let clipped = 0, sent = false, rateShown = null, rateText = '', bubble = '', minOver = 9;
    run({}, null, b => {
      const q = L(); if (q) { clipped = Math.max(clipped, q.clipped.length); sent ||= q.sent; }
      minOver = Math.min(minOver, C.pose.hips.y - b.w.floor(C.pose.hips.x, C.pose.hips.z)); rope.max = Math.max(rope.max, b.slack);
      if (b.step === 'untie' && b.rate && rateShown === null && b.t > 2) { rateText = DLG.clientLine({ great: 'rateGreat', ok: 'rateOk', scary: 'rateScary' }[b.rate]); rateShown = document.body.innerText.replace(/\s+/g, ' ').includes(rateText.replace(/\s+/g, ' ')); const e = document.getElementById('nokbubble'), h = g.worldToScreen(C.pose.head, g.camera, new g.THREE.Vector2()); bubble = `${e?.style.display}/${e?.style.visibility}/her head at ${Math.round(h.x)},${Math.round(h.y)} of ${innerWidth}x${innerHeight}`; }
    });
    releaseAll(); const last = g.belay.last;
    return { ok, ended: !g.belay.on, mode: g.modes.mode, bolts, clipped, sent, rate: last.rate, count: last.count, run: last.run, deck: last.deck, alone: last.alone, rateShown, rateText, bubble, minOver: r2(minOver), good: last.count.good };
  },
  // before a clip: she sinks a little, looks down to you, and her hand goes under the knot before the rope comes up
  async signal() {
    startBelay(CASE_ARG || 'c4');
    run({}, b => L().clipped.length >= 1 && !b.clip && b.step === 'climb');
    const toward = () => { const n = g.npcs.byId.nok, d = { x: n.x - C.pose.hips.x, z: n.z - C.pose.hips.z }, l = Math.hypot(d.x, d.z); return ((C.pose.head.x - C.pose.hips.x) * d.x + (C.pose.head.z - C.pose.hips.z) * d.z) / l; };
    let base = null; const s = [];
    run({ idle: true }, b => b.clip && b.clip.phase !== 'reach', b => {
      if (!b.clip) { base = { hips: C.pose.hips.y, head: C.pose.head.y, toward: toward() }; return; }
      const c = b.clip, h = C.S.hands[c.k], knot = C.pose.hips.clone().lerp(C.pose.chest, 0.12);
      if (c.phase === 'reach') s.push({ t: c.t, sig: b.sig, hips: C.pose.hips.y, head: C.pose.head.y, toward: toward(), hand: h.pos.y - knot.y });
    }, 60 * 60);
    const late = s.filter(x => x.t > 0.3);
    const out = { samples: s.length, sig: r2(Math.max(...s.map(x => x.sig))), sinkM: r3(base.hips - Math.min(...late.map(x => x.hips))), headDropM: r3(base.head - Math.min(...late.map(x => x.head))), headToYouM: r3(Math.max(...late.map(x => x.toward)) - base.toward), handUnderKnotM: r3(-Math.min(...s.filter(x => x.t < 0.3).map(x => x.hand))) };
    run({}, b => !b.clip); step(30); out.sigAfter = r2(B().sig); settle(); return out;
  },
  // one forced fall with a set amount of rope out: CASE_ARG = hop-brake, e.g. right, none, early, late, nobrake, small
  async catch() {
    const kind = CASE_ARG, ok = startBelay('c4'); if (!ok) return { ok };
    B().willFall = false;
    run({}, b => L().clipped.length >= 5 && b.step === 'climb' && !b.clip && !b.move && !b.slip);
    const want = kind === 'small' ? 0.1 : 3.0; let fy = 0;
    for (let i = 0; i < 20; i++) { B().out = B().need + want; bot({ idle: true }); step(1); }
    const rest = { x: g.npcs.byId.nok.pose.hips.x, y: nokP().hips.y, z: nokP().hips.z }, hips0 = C.pose.hips.y, slack = B().slack, clips = L().clipped.length;
    B().out = B().need + want; const forced = g.belay.forceFall();
    let lift = 0, fwd = 0, lowest = 9, hopped = false;
    const o = { hop: kind === 'nobrake' || kind === 'small' ? 'none' : kind, noBrake: kind === 'nobrake' };
    run(o, b => b.step === 'hang' && b.t > 1.5, b => {
      const h = nokP().hips; lift = Math.max(lift, h.y - rest.y); fwd = Math.max(fwd, Math.hypot(h.x - rest.x, h.z - rest.z));
      lowest = Math.min(lowest, C.pose.hips.y - b.w.floor(C.pose.hips.x, C.pose.hips.z));
    }, 60 * 30);
    const b = B(), h = C.S.last.hang;
    const out = { ok, forced, clips, slack: r2(slack), soft: b.soft, perfect: b.perfect, run: b.run, braked: b.braked, dropM: r2(h.drop), lowest: r2(lowest), ground: h.ground, liftM: r3(lift), stepM: r3(fwd), hipsFellM: r2(hips0 - C.pose.hips.y), after: r3(nokP().hips.y - rest.y) };
    settle(); return out;
  },
  // the sign at the foot of each face: a button for each of its lines; a click starts that belay. CASE_ARG = 'tired': greyed, and nothing starts
  async sign() {
    const out = { lines: [], small: 99, offScreen: 0 };
    put({ belayTired: undefined }); g.goto('crags'); step(5);
    if (CASE_ARG === 'tired') { const c = save().cond; put({ belayTired: { day: c ? c.day : -1, slot: c ? c.slot : -1 } }); }
    for (const f of g.crags.faces) {
      let found = null;
      for (const [dx, dz] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) {
        g.hero.teleport(f.sign.x + dx, f.sign.z + dz, Math.atan2(-dx, -dz)); step(40); const el = document.querySelector('.routesign');
        if (el && el.style.display !== 'none' && el.querySelector('.brow') && f.routes.some(r => el.querySelector(`[data-r="${r.id}"]`))) { found = el; break; }
      }
      if (!found) { out.lines.push({ face: f.id, sign: false }); continue; }
      for (const r of f.routes) {
        const b = found.querySelector(`[data-r="${r.id}"]`); if (!b) { out.lines.push({ face: f.id, id: r.id, button: false }); continue; }
        const q = b.getBoundingClientRect(); out.small = Math.min(out.small, q.height); if (q.left < 0 || q.top < 0 || q.right > innerWidth || q.bottom > innerHeight) out.offScreen++;
        const at = { x: g.state.x, z: g.state.z }, disabled = b.disabled, text = b.textContent;
        b.click(); step(3);
        const row = { face: f.id, id: r.id, button: true, disabled, text, on: g.belay.on, took: g.belay.on ? B().id : null };
        if (g.belay.on) { run({ idle: true }, x => x.step === 'climb', null, 60 * 30); row.climbing = B()?.step === 'climb'; }
        row.back = settle(); g.hero.teleport(at.x, at.z, 0); step(40); out.lines.push(row);
      }
    }
    out.lead1Pill = (() => { put({ belayTired: undefined }); const r = g.leads[0]; g.hero.teleport(r.marker.x + 0.8, r.marker.z + 0.8, 0); step(30); tap('KeyB'); step(3); const id = g.belay.on ? B().id : null; settle(); return id; })();
    return out;
  },
  async signShot() {
    put({ belayTired: undefined }); g.goto('crags'); step(5); const f = g.crags.faces.find(x => x.routes.length > 1) || g.crags.faces[0];
    g.hero.teleport(f.sign.x + 0.8, f.sign.z, 0); step(60); return { face: f.id };
  },
  // shots for before / after (this case also runs on the old build: it uses only what both have)
  async shot() {
    const what = CASE_ARG; put({ belayTired: undefined, belayPrompts: false }); g.goto('crags'); step(5); const r = route('c4'); g.hero.teleport(r.marker.x + 1.2, r.marker.z + 1.2, 0); step(5); g.belay.start('c4'); step(2);
    const lazy = () => { const b = B(); key('KeyS', !!b.clip && b.clip.phase !== 'going' && b.slack < 0.4 || b.slack < 0.05); };
    const until = test => { for (let i = 0; i < 60 * 200 && g.belay.on; i++) { if (test(B())) return true; lazy(); step(1); } return false; };
    B().willFall = false;
    if (what === 'clip') { until(b => L().clipped.length >= 1 && b.clip && b.clip.phase === 'reach' && b.clip.t > 0.45); return { t: B().clip?.t }; }
    until(b => L().clipped.length >= 5 && b.step === 'climb' && !b.clip && !b.move); releaseAll();
    for (let i = 0; i < 20; i++) { B().out = B().need + 2.6; step(1); }
    key('Space', true); g.belay.forceFall();
    if (what === 'catch') { let t = null; for (let i = 0; i < 60 * 8; i++) { step(1); if (t === null && B().tightAt !== null) t = i; if (t !== null && i > t + 20) break; } return { tight: t, nokY: r2(nokP().hips.y) }; }
    for (let i = 0; i < 60 * 6; i++) step(1); return { step: B().step };
  },
};

let CASE_ARG = '', CASE_NAME = typeof CASE === 'string' ? CASE : '';
{ const m = CASE_NAME.split(':'); CASE_NAME = m[0]; CASE_ARG = m[1] || ''; }
if (!CASES[CASE_NAME]) throw new Error('no case ' + CASE_NAME);
return await CASES[CASE_NAME]();
