// N12 browser checks (fist bump, cheer, the plaza): the body that scripts/n12Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug, FREEZE=1: only this body moves time).
// Has `g = __game`; returns one JSON object, the node side turns it into PASS / FAIL lines. Starts from an empty save (g7Shot clears it).
const r1 = v => +(+v).toFixed(1), r2 = v => +(+v).toFixed(2), R = {};
const w = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const step = n => g.step(n, 1 / 60), key = c => { window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })); };
const lang = await import('/src/data/lang.js');
const meas = () => { const i = g.renderer.info; i.autoReset = false; i.reset(); g.renderer.render(g.scene, g.camera); const o = { calls: i.render.calls, tris: i.render.triangles }; i.autoReset = true; return o; };

// ---- 0 the lazy chunk: loaded once (debug loads it at boot, a player at the first idle moment)
R.lazy = { fetched: performance.getEntriesByType('resource').some(e => /\/world\/social\.js/.test(e.name)) };
const So = await g.loadSocial(), P = So.plaza; R.lazy.made = !!g.social && g.social === So;
const meet = () => { for (let i = 0; i < 60 * 3 && !So.S.bump?.met; i++) step(1); step(1); };   // O3: the two walk in first, then the fists go out: step to the meet

// ---- 1 the plaza: its people go about their day for two minutes of game time (sit, chat with a word in a bubble, out to the routes and back, laps on the plaza boulder)
g.goto('camp'); step(5); g.teleport(9, 168, 0); step(2);
{
  const acts = {}, dist = {}, minTree = {}, said = new Set(), last = {}; let bubbles = 0, awayHidden = 0, inside = 0;
  for (const n of P.people) { acts[n.id] = new Set(); dist[n.id] = 0; minTree[n.id] = 99; last[n.id] = [n.x, n.z]; }
  for (let f = 0; f < 60 * 150; f++) {
    step(1);
    for (const n of P.people) {
      acts[n.id].add(n.plan?.act === 'away' ? (n.hidden ? 'away' : 'walk') : n.speed ? 'walk' : n.act);
      dist[n.id] += Math.hypot(n.x - last[n.id][0], n.z - last[n.id][1]); last[n.id] = [n.x, n.z];
      if (!n.hidden && n.act !== 'climb') minTree[n.id] = Math.min(minTree[n.id], Math.hypot(n.x - P.at[0], n.z - P.at[1]));
      if (n.bubble.visible) { bubbles++; said.add(n.bubble.el.textContent); }
      if (n.hidden) awayHidden++;
    }
    if (f % 60 === 0 && P.people.filter(n => !n.hidden && Math.hypot(n.x - P.at[0], n.z - P.at[1]) < P.P.r + 3.5).length >= 2) inside++;
  }
  R.wander = { acts: Object.fromEntries(Object.entries(acts).map(([k, v]) => [k, [...v].sort()])), dist: Object.fromEntries(Object.entries(dist).map(([k, v]) => [k, r1(v)])), minTree: Object.fromEntries(Object.entries(minTree).map(([k, v]) => [k, r2(v)])),
    S: { laps: P.S.laps, tops: P.S.tops, falls: P.S.falls, aways: P.S.aways, chats: P.S.chats }, bubbles, said: [...said].slice(0, 8), awaySec: r1(awayHidden / 60), shared: inside, logs: Object.fromEntries(P.people.map(n => [n.id, n.log.slice(-6)])) };
  R.props = { mesh: P.mesh.isMesh, mat: P.mesh.material.type, tris: (P.mesh.geometry.index ? P.mesh.geometry.index.count : P.mesh.geometry.attributes.position.count) / 3, benches: P.benches.length, cols: g.colliders.filter(c => c.n12).length };
}

// ---- 2 the fist bump: the pill by Mali on her bench, F, both fists meet (the spark), her line, a new friend (the note, the save); again: no second note
{
  P.force('mali', 'sit'); const m = P.byId.mali; for (let i = 0; i < 60 * 40 && m.phase2 !== 'there'; i++) step(1);
  const b = P.benches[0]; g.teleport(m.x + Math.sin(b.yaw) * 1.3, m.z + Math.cos(b.yaw) * 1.3, b.yaw + Math.PI); step(3);
  const o = { near: So.S.near?.id, pill: So.pills.bump.b.visible && So.pills.bump.b.el.textContent };
  key('KeyF'); meet();
  o.meet = r2(g.hero.pose.rHand.distanceTo(m.pose.rHand)); o.held = m.hold && g.hero.s.speed < 0.05; o.spark = So.S.sparkling; o.pillGone = !So.pills.bump.b.visible;
  step(30); o.line = m.bubble.visible && m.bubble.el.textContent; o.note = So.note.style.display !== 'none' && So.note.textContent; o.friends = So.getFriends();
  step(60 * 1.5); o.free = !m.hold && !So.S.bump; o.handBack = r2(g.hero.pose.rHand.distanceTo(m.pose.rHand));
  step(60 * 4); key('KeyF'); meet(); step(20); o.again = { bumps: So.S.bumps, first: So.S.log.filter(q => q[0] === 'bump').map(q => q[2]), note: So.note.style.display !== 'none' };
  step(60 * 2); R.bump = o;
}
// Nok at the Crags, by her wall: the same, she answers in her own bubble
{
  g.goto('crags'); step(30); const nok = g.npcs.byId.nok; for (let i = 0; i < 60 * 30 && g.npcs.nokSpot.left > 0.05; i++) step(1);
  g.teleport(nok.x + Math.sin(nok.yaw) * 1.5, nok.z + Math.cos(nok.yaw) * 1.5, nok.yaw + Math.PI); step(3);
  const o = { near: So.S.near?.id, pill: So.pills.bump.b.visible }; key('KeyF'); meet();
  o.meet = r2(g.hero.pose.rHand.distanceTo(nok.pose.rHand)); step(20); o.line = So.reply.visible && So.reply.el.textContent; o.note = So.note.textContent; step(60 * 3); o.friends = Object.keys(So.getFriends()).sort();
  R.bumpNok = o;
}
// the journal's Climber page: the friends, with the day
async function book(tab) { if (!g.journal.open) { g.journal.show(); await w(250); } $(`[data-k=tab-${tab}]`)?.click(); await w(150); }
await book(2);
R.page = { tab: $('[data-k=tab-2]')?.textContent, title: [...$$('.me h3')].map(e => e.textContent).find(t => /Friends/.test(t)), list: $$('.friends li[data-f]').map(e => e.dataset.f + ': ' + e.textContent), rest: $('.friends li.next')?.textContent };
g.journal.hide(); await w(100);

// ---- 3 cheer: four kinds of climber within 25 m. Each time: the pill, H, arms up and a word, the sparkle round the climber, a thank-you, and the fall that was coming does not come
const cheerOn = (o, done) => { o.target = So.S.target?.kind; o.pill = So.pills.cheer.b.visible && So.pills.cheer.b.el.textContent; key('KeyH'); step(2); o.word = So.word.visible && So.word.el.textContent; o.sparkle = So.S.sparkling; o.arms = done(); };
const armsUp = () => { const p = g.hero.pose; return r2(Math.min(p.lHand.y, p.rHand.y) - p.neck.y); };   // both hands over the neck: > 0
R.cheer = {};
{ // a plaza climber on the plaza boulder (set to come off: the cheer keeps her on)
  g.goto('camp'); step(5); P.force('ploy', 'climb'); const p = P.byId.ploy; for (let i = 0; i < 60 * 40 && p.phase2 !== 'on'; i++) step(1);
  p.willFall = true; p.fallAt = p.cy + 0.25; g.teleport(-2, 164, -Math.PI / 2); step(2); const o = { dist: r1(Math.hypot(p.pose.chest.x - g.hero.s.x, p.pose.chest.z - g.hero.s.z)) };
  cheerOn(o, () => { step(10); return armsUp(); }); o.willFall = p.willFall; step(60); o.thanks = So.thanks.visible && So.thanks.el.textContent;
  for (let i = 0; i < 60 * 20 && !p.top && p.phase2 === 'on'; i++) step(1); o.held = p.top && !p.fell; R.cheer.plaza = o; step(60 * 4);
}
{ // Nok on belay at the Crags (she is set to fall on this try)
  g.goto('crags'); step(30); const o = { started: g.belay.start(g.crag.routes[0].id) };
  for (let i = 0; i < 60 * 60 && g.belay.B?.step !== 'climb'; i++) step(1); step(60); g.belay.B.willFall = true; const pump = g.climb.pump;
  o.dist = r1(Math.hypot(g.hero.pose.chest.x - g.npcs.byId.nok.x, g.hero.pose.chest.z - g.npcs.byId.nok.z)); o.mode = g.modes.mode;
  cheerOn(o, () => true); o.willFall = g.belay.B.willFall; o.pump = [r1(pump), r1(g.climb.pump)]; step(60); o.thanks = So.thanks.visible && So.thanks.el.textContent;
  g.belay.stop(); for (let i = 0; i < 120 && g.belay.on; i++) step(1); step(200); R.cheer.belay = o;
}
{ // the Monolith group: Pim on lead (the group never falls: a cheer is a burst of pace for a few seconds)
  g.goto('wallbase'); step(2); await g.loadPitch(); step(10); const d = g.pitch.debug; d.gs.speed = 12;
  for (let i = 0; i < 60 * 120 && !(d.gs.step === 'lead' && d.G.pim.mode === 'climb'); i++) step(1); d.gs.speed = 1; step(60);
  // O7: O6 moved the Monolith Foot spawn to (64,-71) (gentle ground, 22 deg); the group's cheer reaches 25 m and Pim is 30 m from there, so stand where the spawn was before O6
  g.teleport(24, -70, 0); step(10);
  const pim = d.G.pim, o = { dist: r1(Math.hypot(pim.pose.chest.x - g.hero.s.x, pim.pose.chest.z - g.hero.s.z)), who: null };
  cheerOn(o, () => { step(10); return armsUp(); }); o.who = So.S.lastBoost?.id; o.pace = d.gs.speed; step(50); o.thanks = So.thanks.visible && So.thanks.el.textContent; step(60 * 6); o.paceAfter = d.gs.speed; R.cheer.group = o;
}
{ // deep water: Nok's laps at Azure while you watch from the boat (its own pill and H: N12 adds the sparkle and the hold-on)
  g.goto('azure'); step(30); const D = g.dws; g.teleport(250, 142, 0); step(5); const o = { boarded: D.board() }; for (let i = 0; i < 60 * 60 && D.mode !== 'out'; i++) step(1);
  D.watchStart(); for (let i = 0; i < 60 * 120 && !(D.npcOn && D.npc.B && g.climb.phase === 'climb'); i++) step(1); step(60);
  D.npc.B.willFall = true; o.target = So.S.target?.kind; o.ownPill = [...D.bar.querySelectorAll('button')].filter(b => b.style.display !== 'none').map(b => b.textContent).find(t => /Cheer/.test(t)); o.ourPillHidden = !So.pills.cheer.b.visible;
  key('KeyH'); step(3); o.dwsCheer = D.st.cheer > 0; o.willFall = D.npc.B.willFall; o.sparkle = So.S.sparkling; o.boost = So.S.lastBoost?.kind;
  D.watchStop(); D.rowBack(); for (let i = 0; i < 60 * 40 && D.mode !== 'none'; i++) step(1); R.cheer.dws = o;
}
// nobody climbing near: no pill, H does nothing
{ g.goto('camp'); step(5); for (const n of P.people) if (n.plan?.act === 'climb') P.force(n.id, 'stand'); step(5); g.teleport(30, 180, 0); step(3); const c0 = So.S.cheers; key('KeyH'); step(3); R.cheer.none = { pill: So.pills.cheer.b.visible, cheered: So.S.cheers !== c0 }; }
R.cheerSaved = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}').cheers | 0;

// ---- 4 TH and EN: the pills, a bump line, the note, a cheer word, the Climber page
for (const l of ['th', 'en']) {
  await book(0); $('[data-k=l]')?.click(); await w(250); g.journal.hide(); await w(100); step(2); const o = { lang: document.documentElement.lang };
  const [who, bi] = l === 'th' ? ['ken', 1] : ['tong', 2]; P.force(who, 'sit'); const k = P.byId[who]; for (let i = 0; i < 60 * 40 && k.phase2 !== 'there'; i++) step(1);
  const b = P.benches[bi]; g.teleport(k.x + Math.sin(b.yaw) * 1.3, k.z + Math.cos(b.yaw) * 1.3, b.yaw + Math.PI); step(3);
  o.bumpPill = So.pills.bump.b.el.textContent; key('KeyF'); meet(); step(20); o.line = k.bubble.el.textContent; o.note = So.note.textContent; step(60 * 2);
  P.force('ploy', 'climb'); const p = P.byId.ploy; for (let i = 0; i < 60 * 40 && p.phase2 !== 'on'; i++) step(1); g.teleport(-2, 164, -Math.PI / 2); step(3);
  o.cheerPill = So.pills.cheer.b.el.textContent; So.S.cool = 0; key('KeyH'); step(3); o.word = So.word.el.textContent; step(60 * 2);
  await book(2); o.title = [...$$('.me h3')].map(e => e.textContent).find(t => /Friends|เพื่อน/.test(t)); o.since = $('.friends li[data-f] small')?.textContent; g.journal.hide(); await w(100);
  R[l] = o; for (const n of P.people) if (n.plan?.act === 'climb') P.force(n.id, 'stand');
}

// ---- 5 the budget at the plaza: six places on and round it, four headings each, shadows in; and in the middle of a bump and a cheer
{
  g.goto('camp'); step(5); for (let i = 0; i < 20; i++) step(20); const B = [];
  for (const [x, z, yaw] of [[0, 168, Math.PI], [8, 160, -Math.PI / 2], [-3, 152, 0], [0, 163.5, Math.PI], [-12, 166, Math.PI / 2], [14, 172, -2.4]]) for (const cy of [0, 1.6, 3.2, 4.7]) { g.teleport(x, z, yaw); g.cam.st.yaw = yaw + cy; g.cam.st.pitch = 0.1; step(2); g.draw(); B.push({ at: [x, z, r1(cy)], ...meas() }); }
  P.force('tong', 'chat'); const t2 = P.byId.tong; for (let i = 0; i < 60 * 40 && t2.phase2 !== 'there'; i++) step(1); g.teleport(t2.x + 1.2, t2.z, -Math.PI / 2); step(3); key('KeyF'); meet(); g.draw(); B.push({ at: ['bump'], ...meas() });
  step(90); P.force('ploy', 'climb'); const p = P.byId.ploy; for (let i = 0; i < 60 * 40 && p.phase2 !== 'on'; i++) step(1); g.teleport(-2, 164, -Math.PI / 2); g.cam.st.yaw = -Math.PI / 2; step(3); So.S.cool = 0; key('KeyH'); step(12); g.draw(); B.push({ at: ['cheer'], ...meas() });
  R.budget = { n: B.length, worst: B.reduce((a, b) => (b.tris > a.tris ? b : a)), most: B.reduce((a, b) => (b.calls > a.calls ? b : a)), far: P.far.mesh.count, all: B.map(b => b.tris) };
}
return R;
