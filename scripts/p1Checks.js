// P1 projects checks (browser, ?debug; after climbDriver, l1Checks, l1bChecks, l4Checks).
// await __p1.rule() | .cuts() | .linking() | .boulder() | .lead(id) | .onsight() | .corrupt() | .seedReload() / .afterReload() | .show(what, lang)
(() => {
  const G = () => window.__game, C = () => G().climb, M = () => C().leadMode, L = () => M().L, step = (n = 1) => G().step(n, 1 / 60), SIDES = ['L', 'R'], KEY = 'peendiwa.v1';
  const r2 = v => (v == null ? v : +v.toFixed(2)), P = () => import('/src/climb/project.js'), S = () => import('/src/core/save.js'), LAY = () => import('/src/world/gen/layout.js');
  const saved = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const fresh = (extra = {}) => { const s = saved(); for (const k of ['ticks', 'attempts', 'mastery', 'tickMarks', 'beta', 'progress', 'lead', 'proj']) delete s[k]; localStorage.setItem(KEY, JSON.stringify({ ...s, clipMode: 'easy', ...extra })); };
  const leave = () => { if (G().inspect.S.on) G().inspect.exit(); if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); } G().journal.hideSent(); G().journal.hide(); };
  const routes = () => [...G().crag.routes, ...G().mount.routes], route = id => routes().find(r => r.id === id);
  const place = id => { const sid = id.includes('-') ? id.split('-')[0] : 'hub'; if (G().place.id !== sid) { G().goTo(sid); step(5); } };
  const spotOf = id => [...(G().active), ...G().leads, ...routes()].find(b => b.id === id);
  const toFoot = id => { const g = G(), b = spotOf(id), yaw = Math.atan2(-b.front.x, -b.front.z); g.teleport(b.marker.x, b.marker.z, yaw); g.cam.st.yaw = yaw; step(40); return b; };
  async function enter(id) { leave(); place(id); toFoot(id); G().modes.enterClimb(id); for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1); delete C().last.complete; delete C().last.section; if (C().phase !== 'climb') throw new Error('no climb ' + id); }
  const dropHands = () => window.__l1.dropHands();
  const settle = () => { for (let f = 0; f < 3000 && C().phase !== 'idle'; f++) { if (C().phase === 'climb' && C().lead?.hang) M().lower(); else if (C().phase === 'climb') dropHands(); step(1); } };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const stampNow = async () => { await wait(250); const e = document.getElementById('projstamp'); return e && e.style.display !== 'none' ? e.innerText.replace(/\n+/g, ' | ') : null; };
  const stampOff = async () => { const { C: K } = await import('/src/config.js'), was = K.climb.proj.stampSec; for (let i = 0; i < 80 && await stampNow(); i++) await wait(200); return was; };
  const grips = () => SIDES.filter(k => ['grip', 'snap'].includes(C().hands[k].state));
  const clipNow = () => { for (let t = 0; t < 2; t++) { const c = C(), q = c.lead?.can; if (!q || c.phase !== 'climb') return; const keep = c.hands[q.k === 'L' ? 'R' : 'L'].hold?.type; if (!['jug', 'tufa', 'pocket'].includes(keep) && !L().bolts[q.i].anchor) return; M().startClip(); for (let f = 0; f < 120 && L()?.clip; f++) step(1); step(20); } };
  // climb by real drags from the stance you are in: holds `from`..`to` (default the top), then wait for the end
  async function drive(from, to, lead) {
    const D = window.__climbDriver, o = { mouse: false, restPump: 15, wait: 0, ...D.PRESETS.practised }, c = C(), holds = c.holds, N = holds.length, end = to ?? N - 1;
    const hy = k => (c.hands[k].hold ? c.hands[k].hold.y : -1), slotOf = (i, k) => { const sl = holds[i].slots; if (sl.length < 2) return 0; if (sl[0][0] !== sl[1][0]) return k === 'L' ? 0 : 1; const q = c.hands[k === 'L' ? 'R' : 'L']; return q.hold && q.hold.i === i && q.slot === 0 ? 1 : 0; };
    const go = async (k, i) => { for (let t = 0; t < 4; t++) { if (c.phase !== 'climb') return false; const s = slotOf(i, k), ok = await D.dragTo(k, () => { const v = c.holdScreen(i, s); return [v.x, v.y]; }, 0, { ...o }); if (ok && c.hands[k].hold.i === i) return true; } return false; };
    let fail = null;
    for (let i = from; i <= end && c.phase === 'climb'; i++) {
      if (lead) clipNow(); if (c.phase !== 'climb') break; c.S.pump = Math.min(c.S.pump, 40); c.S.core = c.coreMax;   // the check is about the bookkeeping, not the pump
      const k = hy('L') < hy('R') - 0.01 ? 'L' : hy('R') < hy('L') - 0.01 ? 'R' : (holds[i].u < ((c.hands.L.hold?.u ?? holds[i].u) + (c.hands.R.hold?.u ?? holds[i].u)) / 2 ? 'L' : 'R');
      if (!await go(k, i)) { fail = 'move ' + i; break; }
      if (holds[i].rest) { await go(k === 'L' ? 'R' : 'L', i); c.S.pump = 0; }
      if (i === N - 1 && c.phase === 'climb') await go(k === 'L' ? 'R' : 'L', i);
    }
    if (to === undefined) { if (lead) { step(20); clipNow(); step(30); } for (let f = 0; f < 200 && c.phase === 'climb' && !lead; f++) step(2); }
    return { fail };
  }

  // ---------- the project rule
  async function rule() {
    const p = await P(), grade = Object.fromEntries(['V0', 'V4', 'V5', 'V9', '5c (5.9)', '6b+ (5.10d)', '6c (5.11a)', '6c+ (5.11b)', '7a (5.11d)'].map(g => [g, p.hardGrade(g)]));
    const t = (extra, grade = 'V2') => { fresh(extra); return p.isProject({ id: 'x', grade }); };
    return { grade, tries: { none: t({}), two: t({ attempts: { x: 2 } }), three: t({ attempts: { x: 3 } }), threeSent: t({ attempts: { x: 3 }, ticks: { x: '2026-01-01' } }), hardSent: t({ ticks: { x: '2026-01-01' } }, 'V5') } };
  }
  async function allWalls() {
    const lay = await LAY(), { SECTOR_IDS } = lay, { C: K } = await import('/src/config.js'), ids = [...K.boulders, ...K.leadWalls, ...K.karstWalls].map(b => b.id);
    for (const s of SECTOR_IDS) for (let i = 1; i <= 8; i++) if (lay.findProblem(`${s}-${i}`)) ids.push(`${s}-${i}`);
    return ids.map(id => lay.findProblem(id));
  }
  // 2-5 sections on every route, each at least minLen holds, same twice
  async function cuts() {
    const p = await P(), list = await allWalls(), rows = list.map(b => { const c = p.sections(b.holds, b.ledge), len = c.map((q, k) => (c[k + 1] ?? b.holds.length - 1) - q); return { id: b.id, grade: b.grade, project: p.hardGrade(b.grade), n: c.length, cuts: c, min: Math.min(...len), same: String(c) === String(p.sections(b.holds, b.ledge)) }; });
    return { routes: rows.length, sections: [Math.min(...rows.map(r => r.n)), Math.max(...rows.map(r => r.n))], shortest: Math.min(...rows.map(r => r.min)), unstable: rows.filter(r => !r.same).length, hard: rows.filter(r => r.project).map(r => r.id).join(' '), sample: rows.filter(r => ['drip-3', 'hard', 'lead1', 'back1', 'back2'].includes(r.id)) };
  }
  // dialed / linked bookkeeping on made-up runs of one wall
  async function linking() {
    const p = await P(), s = await S(); place('drip-3'); const b = spotOf('drip-3'), w = C().walls['drip-3'], cut = p.sections(w.prob.holds, w.b.ledge), H = w.holds, n = cut.length, out = { cuts: cut };
    const run = (from, seq, top) => { const t = p.createTry(w, from); for (const i of seq) i === 'fall' ? t.broke() : t.grip(H[i]); if (top) t.top(); t.end(); return s.getProj('drip-3').secs; };
    const upto = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    fresh(); out.firstOnly = run(null, upto(2, cut[1]));
    fresh(); out.oneShortOfNext = run(null, upto(2, cut[1] - 1));
    fresh(); out.fallBetween = run(null, [...upto(2, cut[1]), 'fall', ...upto(cut[1] + 1, H.length - 1)], true);
    fresh(); out.fromSection1 = run(cut[1], upto(cut[1] + 1, H.length - 1), true);
    fresh(); out.fromAboveItsFirstHold = run(cut[1] + 1, upto(cut[1] + 2, H.length - 1), true);
    fresh(); run(null, upto(2, cut[1])); out.twoSeparateGoes = run(cut[1], upto(cut[1] + 1, cut[2] ?? H.length - 1), n === 2);
    out.inOneGo = run(null, upto(2, cut[2] ?? H.length - 1), n === 2);
    fresh(); out.wholeRoute = run(null, upto(2, H.length - 1), true); out.n = n;
    fresh(); return out;
  }
  // drip-3: two tries (a high point, a better one, then a lower one), the stamp and the topo tick; then Start here from inspect on a boulder
  async function boulder(id = 'drip-3') {
    const p = await P(), s = await S(); fresh(); leave(); place(id); const out = { id, grade: spotOf(id).grade ?? (await LAY()).findProblem(id).grade };
    const topo = () => { const g = G(); g.journal.show(); document.querySelector('[data-k="p-hub"]'); return g; };
    const go = async upto => { await enter(id); await drive(2, upto); const y = Math.max(...grips().map(k => C().hands[k].hold.y)); dropHands(); for (let f = 0; f < 900 && C().phase !== 'idle'; f++) step(1); return y; };
    const N = (await LAY()).findProblem(id).holds.length;
    const y1 = await go(4); out.try1 = { y: r2(y1), saved: s.getProj(id), attempts: s.getAttempts()[id], stamp: await stampNow(), project: p.isProject((await LAY()).findProblem(id)) }; await stampOff();
    const y2 = await go(6); out.try2 = { y: r2(y2), hp: s.getProj(id).hp, fresh: s.getProj(id).fresh, tries: s.getProj(id).tries, stamp: await stampNow() }; await stampOff();
    const y3 = await go(3); out.try3 = { y: r2(y3), hp: s.getProj(id).hp, tries: s.getProj(id).tries, stamp: await stampNow(), project: p.isProject((await LAY()).findProblem(id)) }; await stampOff();
    // Start here
    leave(); toFoot(id); G().inspect.enter(id); step(70); const w = C().walls[id], pill = document.getElementById('startpill'), offered = G().inspect.S.spots.slice();
    out.inspect = { pill: pill.style.display !== 'none', offered, unfoundOffered: offered.filter(i => !w.holds[i].stage).length, startPairOffered: offered.includes(0) || offered.includes(1), topOffered: offered.includes(N - 1) };
    const cut = p.sections(w.prob.holds, w.b.ledge), from = offered.filter(i => i <= (cut[1] ?? 4)).at(-1) ?? offered.at(-1);
    pill.click(); step(5);
    const sc = i => G().worldToScreen(w.gripPos(w.holds[i], 0, new (G().THREE.Vector3)()), G().camera);
    const marks0 = JSON.stringify(s.getTickMarks(id)); const unfound = w.holds.find(h => !h.stage); if (unfound) { const v = sc(unfound.i); out.inspect.tapUnfound = G().inspect.tap(v.x, v.y); }
    const v = sc(from), res = G().inspect.tap(v.x, v.y); step(90);
    const c = C(); out.start = { from, tap: res, phase: c.phase, section: c.section, hands: SIDES.map(k => c.hands[k].hold?.i).sort((a, b) => a - b), handState: SIDES.map(k => c.hands[k].state), hipsY: r2(c.pose.hips.y - w.base.y), holdY: r2(w.holds[from].y), ticksUnchanged: JSON.stringify(s.getTickMarks(id)) === marks0, attempts: s.getAttempts()[id], worked: s.getProj(id).worked, chip: document.getElementById('climbchip').innerText.replace(/\n/g, ' | ') };
    // top out from there: no send of any kind
    const hp0 = s.getProj(id).hp; let sentEvent = 0; const on = () => sentEvent++; addEventListener('climb:complete', on);
    const d = await drive(from + 1); for (let f = 0; f < 900 && c.phase !== 'idle'; f++) step(1); step(10); removeEventListener('climb:complete', on);
    out.top = { fail: d.fail, section: c.last.section, complete: c.last.complete ?? null, sentEvent, sentCard: G().journal.sent, tick: s.getTicks()[id] ?? null, betaLine: s.getBeta(id).n, attempts: s.getAttempts()[id], hpBefore: hp0, hpAfter: s.getProj(id).hp, secs: s.getProj(id).secs, cuts: cut, stamp: await stampNow() };
    await stampOff();
    // journal: the tick, dialed and bracket on its topo
    leave(); out.topo = await journalTopo(id); leave(); return out;
  }
  async function journalTopo(id, lng) {
    const g = G(), { setLang } = await import('/src/data/lang.js'); if (lng) setLang(lng);
    const sid = id.includes('-') ? id.split('-')[0] : 'hub'; g.journal.show(); const j = g.journal.el;
    j.querySelector(`[data-k="p-${sid}"]`)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const { C: K } = await import('/src/config.js'), lay = await LAY(), list = sid === 'hub' ? [...K.boulders, ...K.leadWalls, ...K.karstWalls] : lay.sectorLayout(sid).boulders, n = list.findIndex(b => b.id === id);
    if (!j.querySelector('.row')) throw new Error('no list ' + sid);
    j.querySelector(`[data-k="r${n}"]`).click(); const svg = j.querySelector('svg.jt'), q = s => [...svg.querySelectorAll(s)];
    j.querySelector(`[data-k="r${n}"]`).scrollIntoView({ block: 'nearest' });
    return { star: !!j.querySelector(`[data-k="r${n}"] .pstar`), tick: q('.hpt').length, tickText: svg.querySelector('.hpt text')?.textContent ?? null, redraw: !!svg.querySelector('.hpt.new'), stamp: j.querySelector('.stamp')?.textContent ?? null, dialed: q('.dialed').map(e => +e.dataset.k), linked: q('.linked').map(e => e.dataset.k), cuts: q('.cut').length, line: j.querySelector('.pjl')?.innerText.replace(/\n/g, ' | ') ?? null };
  }
  // lead: Start here lowers / hangs under the nearest clipped bolt below, rope clipped below; climb on to the anchor: no send
  async function lead(id = 'back2', at = 0.5, finish = true) {
    const s = await S(), p = await P(), lay = await LAY(); leave(); place(id); const r = lay.findProblem(id);
    fresh({ mastery: { [id]: Object.fromEntries(r.holds.map(h => [h.i, 9])) }, attempts: { [id]: 3 } }); toFoot(id); const w = C().walls[id], bs = M().walls.get(id).bolts, cut = p.sections(r.holds, r.ledge);
    G().inspect.enter(id); step(30); const offered = G().inspect.S.spots, k = Math.max(1, Math.round((cut.length - 1) * at)), from = offered.includes(cut[k]) ? cut[k] : offered.filter(i => i <= cut[k]).at(-1);
    const want = bs.filter(b => !b.anchor && b.y < w.holds[from].y - 0.05).at(-1);
    const entered = G().inspect.startAt(from); step(5); const c = C(), v = () => new (G().THREE.Vector3)();
    const rope = () => bs.slice(0, want.i + 1).map(b => Math.min(...M().rope.pts.map(q => q.p.distanceTo(b.pos)))); step(150);
    const tie = c.pose.hips, inReach = w.holds.filter(h => Math.min(...SIDES.map(q => w.gripPos(h, 0, v()).distanceTo(c.shoulder(q)))) <= c.reach).map(h => h.i);
    const out = { id, grade: r.grade, from, section: k, holdY: r2(w.holds[from].y), entered, phase: c.phase, hang: !!c.lead?.hang, hung: c.last.hung, wantBolt: want.i, clipped: [...L().clipped], boltY: r2(want.y), hipsY: r2(tie.y - w.base.y), hipsUnderBoltM: r2(want.pos.y - tie.y), ropeToEachBoltM: r2(Math.max(...rope())), holdsInReachHanging: [inReach[0], inReach.at(-1), inReach.length], lowerPebble: document.getElementById('climblower').style.display !== 'none', fell: c.falls };
    if (!finish) return out;
    // grab from the hang: the two highest holds in reach at or below the chosen one, then on up
    const base = inReach.filter(i => i <= from), pair = base.slice(-2), D = window.__climbDriver, o = { ...D.PRESETS.practised, mouse: false }, byU = [...pair].sort((a, b) => w.holds[a].u - w.holds[b].u), got = [];
    for (const [n, side] of SIDES.entries()) { const i = byU[n]; got.push(await D.dragTo(side, () => { const q = c.holdScreen(i, 0); return [q.x, q.y]; }, 0, { ...o })); }
    out.grab = { pair, got, hang: !!c.lead?.hang };
    const d = await drive(pair[1] + 1, undefined, true); for (let f = 0; f < 3000 && c.phase !== 'idle'; f++) { if (c.phase === 'climb' && c.lead?.hang) M().lower(); step(1); }
    out.end = { fail: d.fail, section: c.last.section ?? null, complete: c.last.complete ?? null, tick: s.getTicks()[id] ?? null, style: s.getLead(id).style, attempts: s.getAttempts()[id], worked: s.getProj(id).worked, secs: s.getProj(id).secs, cuts: cut, sentCard: G().journal.sent, mode: G().modes.mode, stamp: await stampNow() };
    await stampOff(); out.topo = await journalTopo(id); leave(); return out;
  }
  // an untouched 7a worked in sections (found by a tick, no try): its later clean go is a redpoint, never onsight / flash; another route is still an onsight
  async function onsight(id = 'back1', other = 'back2') {
    const s = await S(), lay = await LAY(); leave(); place(id); const r = lay.findProblem(id), i = r.holds.findIndex((h, j) => j > 4 && h.y > 5);
    fresh({ tickMarks: { [id]: [{ h: i }] } }); toFoot(id); G().inspect.enter(id); step(20); const offered = G().inspect.S.spots.slice(); G().inspect.startAt(i); step(60);
    const a = { offered, from: i, hang: !!C().lead?.hang, attempts: s.getAttempts()[id] ?? 0, worked: s.getProj(id).worked }; M().lower(); settle(); leave();
    const full = async q => { await enter(q); const w = C().walls[q], bs = M().walls.get(q).bolts; const n = w.holds.length; window.__l1b.stance(q, n - 1, bs.filter(b => !b.anchor).map(b => b.i), 90); C().S.attempted || (C().S.proj.attempt(), (await S()).recordAttempt(q)); M().startClip(); for (let f = 0; f < 200 && !C().last.complete; f++) step(1); const st = C().last.complete?.style ?? null; for (let f = 0; f < 3000 && C().phase !== 'idle'; f++) { if (C().phase === 'climb' && C().lead?.hang) M().lower(); step(1); } leave(); return st; };
    // L.first is read at the start of the go, so the anchor clip from a placed stance tells the style
    const same = await full(id), fresh2 = await full(other); fresh(); return { worked: a, sameRouteStyle: same, otherRouteStyle: fresh2 };
  }
  // corrupt `proj` values read as nothing and the game still climbs and draws
  async function corrupt() {
    const s = await S(), p = await P(), lay = await LAY(), out = [];
    for (const bad of [undefined, null, 5, 'x', [], { 'drip-3': null }, { 'drip-3': { hp: 'x', secs: 7 } }, { 'drip-3': { hp: -3, tries: -1, days: [null, 3, ['a']], secs: { done: [99, -1, 'a'], link: {} } } }, { 'drip-3': { hp: 1e9, date: 4, secs: { done: [4, 4, 4], link: [4] } } }]) {
      leave(); fresh({ attempts: { 'drip-3': 3 }, proj: bad }); const r = s.getProj('drip-3'); const topo = await journalTopo('drip-3'); leave(); await enter('drip-3'); await drive(2, 3); dropHands(); for (let f = 0; f < 900 && C().phase !== 'idle'; f++) step(1); leave();
      out.push({ read: [r.hp, r.tries, r.secs.done.length, r.secs.link.length], topoTick: topo.tick, hpAfter: s.getProj('drip-3').hp });
    }
    // an old save, as main wrote it: no proj at all
    fresh({ ticks: { 'drip-3': '2026-11-30', easy: '2026-11-29' }, attempts: { 'drip-3': 6, hard: 4 } }); const old = await journalTopo('drip-3'); leave(); fresh(); return { cases: out, oldSave: old };
  }
  // survives a reload: seedReload() writes a project state by play, afterReload() reads it back
  async function seedReload() {
    await boulder('drip-3'); const s = await S(); const keep = JSON.stringify(saved().proj); sessionStorage.setItem('p1keep', keep); return { proj: saved().proj };
  }
  async function afterReload() { const s = await S(); if (G().place.id !== 'drip') { G().goTo('drip'); step(5); } return { same: sessionStorage.getItem('p1keep') === JSON.stringify(saved().proj), read: s.getProj('drip-3'), topo: await journalTopo('drip-3') }; }

  // ---------- pictures: a made project state (high point, sections 1-2 done in one go) | 'topo' (journal) | 'look' (Start here picking) | 'stamp'
  async function show(what, lng = 'en', id = 'drip-3') {
    const p = await P(), lay = await LAY(), { setLang } = await import('/src/data/lang.js'); setLang(lng); leave(); place(id); const r = lay.findProblem(id), cut = p.sections(r.holds, r.ledge), d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const hpi = Math.min(r.holds.length - 2, (cut[2] ?? cut[1]) + 1), found = Object.fromEntries(r.holds.slice(0, hpi + 1).map(h => [h.i, 3]));
    const secs = what === 'topo' ? { done: cut.length > 3 ? [0, 1, 3] : [0, 1], link: [0] } : { done: [0], link: [] };
    fresh({ attempts: { [id]: 4 }, mastery: { [id]: found }, proj: { [id]: { tries: 4, hp: r.holds[hpi].y, date, fresh: true, days: [[date, r.holds[hpi].y]], secs } } });
    toFoot(id);
    if (what === 'topo') return { cut, ...await journalTopo(id) };
    if (what === 'look') { G().inspect.enter(id); step(80); document.getElementById('startpill').click(); step(5); return { offered: G().inspect.S.spots }; }
    if (what === 'sign') { const g = G(), b = spotOf(id); g.teleport(b.marker.x + b.front.x * 2, b.marker.z + b.front.z * 2, Math.atan2(-b.front.x, -b.front.z)); step(40); return { sign: [...document.querySelectorAll('.routesign')].map(e => e.innerText.replace(/\n+/g, ' | ')) }; }
    fresh({ attempts: { [id]: 4 }, mastery: { [id]: found }, proj: { [id]: { tries: 4, hp: r.holds[3].y, date, secs } } });
    await enter(id); await drive(2, 6); dropHands(); for (let f = 0; f < 900 && C().phase !== 'idle'; f++) step(1); step(60); await wait(300); return { stamp: await stampNow() };
  }
  // rects of the P1 extras against the other HUD: Start pill vs Back pebble and chip in Look; the stamp vs walk pebbles
  async function overlap() {
    const rect = e => (e && e.style.display !== 'none' && e.getClientRects().length ? e.getBoundingClientRect() : null), hit = (a, b) => !!a && !!b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const out = {};
    for (const lng of ['en', 'th']) {
      await show('look', lng); const a = rect(document.getElementById('startpill')), q = [rect(document.getElementById('inspectback')), rect(document.getElementById('inspectchip'))];
      out[lng] = { look: q.filter(b => hit(a, b)).length, pill: a && [Math.round(a.left), Math.round(a.top), Math.round(a.width), Math.round(a.height)], offscreen: !a || a.left < 0 || a.right > innerWidth };
      await show('stamp', lng); const s = rect(document.getElementById('projstamp')); out[lng].stamp = s && [...document.querySelectorAll('.wpeb, .bub')].map(rect).filter(b => hit(s, b)).length; out[lng].stampOff = !s || s.left < 0 || s.right > innerWidth;
      await stampOff();
    }
    leave(); return { size: [innerWidth, innerHeight], ...out };
  }
  window.__p1 = { rule, cuts, linking, boulder, lead, onsight, corrupt, seedReload, afterReload, show, overlap, journalTopo };
})();
