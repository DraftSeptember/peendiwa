// N15 + N13 browser checks: the body scripts/n15Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug). Has `g = __game`; returns one JSON object, the node side turns it into PASS / FAIL lines.
// The boards (each camp: pill, E, the panel), Join from a board (the Monolith multi-pitch starts), a pinned plan (Fah answers, comes at that time, cheers the send), the four events
// (each one forced: its progress counts, the reward unlocks, the journal's Event page), EN/TH, the budget at each board.
const KEY = 'peendiwa.v1', step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms));
const modUrl = name => performance.getEntriesByType('resource').map(e => e.name).find(n => n.split('?')[0].endsWith('/src/' + name)) ?? '/src/' + name;
for (let i = 0; i < 150 && !g.boards; i++) await sleep(100);   // the boards' chunk is lazy
const lang = await import(modUrl('data/lang.js')), SV = await import(modUrl('core/save.js')), CO = await import(modUrl('world/conditions.js')), GD = await import(modUrl('data/gear.js'));
const B = g.boards, R = {}, key = c => dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true }));
const st = () => JSON.parse(localStorage.getItem(KEY) || '{}'), put = f => { const s = st(); f(s); localStorage.setItem(KEY, JSON.stringify(s)); };
const send = (id, nok = false) => dispatchEvent(new CustomEvent('climb:complete', { detail: { id, nok } }));
const panelOn = () => document.querySelector('.n9b')?.style.display === 'flex', boardOn = () => panelOn() && document.querySelector('.n9b [data-board]')?.dataset.board;
const q = k => document.querySelector(`.n9b [data-k="${k}"]`), txt = () => document.querySelector('.n9b')?.innerText ?? '';
const leave = () => { for (let k = 0; k < 8 && (g.modes.mode !== 'walk' || g.climb.phase !== 'idle'); k++) { key('Escape'); step(90); } step(20); };
const atBoard = s => { g.goto(s.zone); step(20); g.flushExtras(true); const yaw = Math.atan2(s.pos[0] - s.front[0], s.pos[1] - s.front[1]); g.teleport(s.front[0], s.front[1], yaw); g.cam.st.yaw = yaw; g.cam.st.pitch = 0.1; step(30); };
const fresh = () => { put(s => { delete s.board; delete s.gear; delete s.reached; delete s.hike; }); g.gear.reset(); g.gear.dress(); };
lang.setLang('en'); fresh(); CO.setClock(0, 0); B.events.force(null);

// ---- 1 a board at each camp: in its zone, its pill near it, E opens the notes; Esc closes; the budget with the board in view
R.boards = []; R.budget = [];
for (const s of B.spots) {
  atBoard(s); const o = { id: s.id, zone: s.zone, island: !!s.island, mesh: !!s.mesh, inZone: !!s.mesh?.parent || !!s.island, near: B.near?.id, pill: B.pill?.visible ?? document.querySelector('.boardpill')?.style.display === 'block', pillText: document.querySelector('.boardpill')?.textContent.trim() };
  g.draw(); R.budget.push({ name: 'board ' + s.id, calls: g.stats.calls, tris: g.stats.tris });
  key('KeyE'); step(4); o.open = boardOn(); o.uiOpen = g.modes.uiOpen; o.sections = [...document.querySelectorAll('.n9b [data-sec]')].map(e => e.dataset.sec); o.ev = document.querySelector('.n9b .n15ev')?.dataset.ev; o.title = document.querySelector('.n9b .n9t')?.textContent;
  key('Escape'); step(4); o.closed = !panelOn() && !g.modes.uiOpen;
  R.boards.push(o);
}
// the pill only shows by the board: 9 m off it is gone
{ const s = B.spots[0]; atBoard(s); g.teleport(s.pos[0] + 9, s.pos[1] + 2, 0); step(20); R.pillFar = document.querySelector('.boardpill')?.style.display === 'block'; }

// ---- 2 Join from the board: the walk over (a fade), then the Monolith's multi-pitch starts with the group (Nok belays pitch 1)
{ const s = B.spots[0]; atBoard(s); key('KeyE'); step(3); const plans = txt(); q('join')?.click();
  let t0 = performance.now(); for (let i = 0; i < 120 && g.modes.mode !== 'climb'; i++) { await sleep(80); step(1); }
  const P = g.pitch?.debug; R.join = { plansLine: /Nok and Pim: Monolith pitch 1 to 3 at 10:00/.test(plans), ms: Math.round(performance.now() - t0), mode: g.modes.mode, joined: P?.st.joined, k: P?.st.k, on: g.modes.lastProblem, isPitch: g.pitch?.isPitch(g.modes.lastProblem), nok: P?.G.nok.mode, panel: panelOn() };
  step(30); leave(); P?.unjoin(); step(10); R.join.after = { mode: g.modes.mode, joined: P?.st.joined }; }

// ---- 3 your plan: pin a route and a time at a board, Fah answers, she is at the route at that time, she cheers the send
{ fresh(); CO.setClock(2, 0); const s = B.spots.find(x => x.id === 'approach-camp'); atBoard(s); key('KeyE'); step(3);
  q('pin')?.click(); step(2); const routes = [...document.querySelectorAll('.n9b [data-k^="route-"]')].map(b => b.dataset.k.slice(6));
  const id = routes[0]; q('route-' + id)?.click(); step(2); const whens = [...document.querySelectorAll('.n9b [data-k^="when-"]')].map(b => b.textContent);
  q('when-1')?.click(); step(2); const p1 = st().board?.plan, line = q('plan')?.textContent, state = document.querySelector('.n9b [data-k^="state-"]')?.dataset.k, note = document.getElementById('n15note')?.textContent;
  key('Escape'); step(3);
  const w = [...g.zones.values()].flatMap(Z => Z.walls).find(x => x.id === id);
  g.goto(p1.zone); step(20); g.flushExtras(true); g.teleport(w.marker.x + 6, w.marker.z + 6, 0); step(40); const before = g.boards.fah.n.on;
  CO.setClock(2, 1); step(40);
  const F = g.boards.fah.n, dist = Math.hypot(F.x - w.marker.x, F.z - w.marker.z), bub = g.boards.fah.bubble;
  R.plan = { routes: routes.length, id, whens, saved: p1, line, state, note, before, on: F.on, dist: +dist.toFixed(2), said: bub.visible ? bub.el.textContent.trim() : null };
  send(id); step(30); R.plan.done = st().board?.plan?.done; R.plan.cheer = bub.visible ? bub.el.textContent.trim() : null;
  atBoard(s); key('KeyE'); step(3); R.plan.boardSays = document.querySelector('.n9b [data-k^="state-"]')?.dataset.k; key('Escape'); step(3);
  CO.setClock(2, 2); step(20); R.plan.later = { on: g.boards.fah.n.on };
  // a plan for "now" that is let pass: missed, and Fah is not there
  g.boards.pin(id, { day: 2, slot: 2 }); CO.setClock(3, 0); step(20); R.plan.missed = g.boards.planState(g.boards.plan); R.plan.missedOn = g.boards.fah.n.on;
  g.boards.unpin(); R.plan.unpinned = st().board?.plan === null;
}

// ---- 4 the four events, each one forced: its progress counts, the reward unlocks (once, into the gear), the board's banner and the journal's Event page show it
R.events = {};
const boulders = [...new Set([...g.zones.values()].flatMap(Z => Z.walls).map(w => w.id))].filter(id => g.boardKind(id) === 'boulder').slice(0, 12), leadId = [...g.zones.values()].flatMap(Z => Z.walls).map(w => w.id).find(id => g.boardKind(id) === 'lead');
R.kinds = { boulders: boulders.length, lead: leadId, d1: g.boardKind('d1') };
for (const id of ['rally', 'dws', 'wall', 'trek']) {
  fresh(); const e = B.events.force(id), o = { goal: e.goal, reward: e.reward, steps: [] }, P = () => B.events.progress();
  o.steps.push(P());
  if (id === 'rally') { send(leadId); send(boulders[0], true); o.steps.push(P()); send(boulders[0]); send(boulders[0]); o.steps.push(P()); for (const b of boulders.slice(1, 8)) send(b); }
  if (id === 'dws') { send('d1'); send('d1'); send('woods-b3'); o.steps.push(P()); for (const d of ['d2', 'd3', 'd4', 'd5']) send(d); o.steps.push(P()); g.dws.st.watched += 2; step(80); }
  if (id === 'wall') { SV.recordReached('pitch1'); SV.recordReached('pitch2'); step(80); o.steps.push(P()); SV.recordReached('pitch3'); SV.recordReached('summit'); step(80); }
  if (id === 'trek') { SV.setHike(h => { h.trails.shore = { got: [0], done: '2026-12-10' }; }); step(80); o.steps.push(P()); SV.setHike(h => { h.trails.ridge = { got: [0], done: '2026-12-10' }; h.trails.approach = { got: [0], done: '2026-12-10' }; }); step(80); }
  o.end = P(); o.owns = g.gear.owns(e.reward); o.done = !!st().board?.ev?.[e.key]?.done; o.note = document.getElementById('n15note')?.textContent;
  g.gear.equip(e.reward); o.worn = g.gear.worn(GD.byId[e.reward].slot).id;
  const before = g.gear.coins; B.events.check(); o.once = g.gear.coins === before && g.gear.owns(e.reward);
  // the banner at a board and the journal's Event page
  atBoard(B.spots[0]); key('KeyE'); step(3); const ev = document.querySelector('.n9b .n15ev'); o.banner = { ev: ev?.dataset.ev, k2: ev?.dataset.k2, got: /Reward earned/.test(ev?.textContent ?? '') }; key('Escape'); step(3);
  g.journal.show('@event'); await sleep(200); step(2); const pg = document.querySelector('.hk[data-ev]'); o.page = { ev: pg?.dataset.ev, k2: pg?.dataset.k2, stamp: !!pg?.querySelector('.stamp'), next: [...document.querySelectorAll('.hk[data-next]')].map(x => x.dataset.next), rewards: [...document.querySelectorAll('[data-rw]')].map(x => x.dataset.rw + ':' + x.className) };
  g.journal.hide(); step(3);
  R.events[id] = o;
}
// the real date picks one (no override): the ISO week turns them round
{ B.events.force(null); const EV = await import(modUrl('data/events.js')); R.byDate = ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-10'].map(d => EV.eventOf(new Date(d + 'T12:00')).id); R.now = B.events.now.key; }
// the shop never sells a reward
{ g.goto('camp'); step(20); for (let i = 0; i < 60 && !g.n9?.shop; i++) { await sleep(100); step(2); } fresh(); g.n9?.shop?.open(); step(3); R.shopRewards = ['chR', 'hS', 't4', 'p3'].filter(i => q('buy-' + i)); key('Escape'); step(3); }

// ---- 5 TH: the pill, the board, the journal's tab
{ const out = {};
  for (const L of ['en', 'th']) {
    lang.setLang(L); const s = B.spots[0]; atBoard(s); const pill = document.querySelector('.boardpill')?.textContent.trim(); key('KeyE'); step(3); const board = txt(); key('Escape'); step(3);
    g.journal.show('@event'); await sleep(200); step(2); const tab = document.querySelector('[data-k=tab-4]')?.textContent, page = document.querySelector('.hk[data-ev] b')?.textContent; g.journal.hide(); step(3);
    out[L] = { pill, board: board.slice(0, 400), tab, page };
  }
  lang.setLang('en'); R.lang = out; }

R.budgetOk = R.budget.every(b => b.calls <= 100 && b.tris <= 120000);
R.final = { mode: g.modes.mode, uiOpen: g.modes.uiOpen, phase: g.climb.phase };
return R;
