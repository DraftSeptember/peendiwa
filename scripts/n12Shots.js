// N12 shots: scripts/n12Checks.mjs prepends `const SHOT = '<name>', LANG = 'en' | 'th';` and runs this through g7Shot.mjs (FREEZE=1), which photographs the page after it returns.
const w = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
const step = n => g.step(n, 1 / 60), key = c => { window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true })); };
const So = await g.loadSocial(), P = So.plaza, meet = (n = 2) => { for (let i = 0; i < 60 * 3 && !So.S.bump?.met; i++) step(1); step(n); };   // O3: the walk in comes first
async function book(tab) { if (!g.journal.open) { g.journal.show(); await w(250); } $(`[data-k=tab-${tab}]`)?.click(); await w(150); }
if (LANG === 'th') { await book(0); $('[data-k=l]')?.click(); await w(250); g.journal.hide(); await w(100); }
key('ShiftLeft'); step(45);   // a keyboard player: the key caps show (and the place card has settled on its new size)
const cam = (yaw, pitch = 0.12, dist) => { g.cam.st.yaw = yaw; g.cam.st.pitch = pitch; if (dist) g.cam.st.dist = dist; step(24); };   // the follow camera eases in: let it arrive
const toward = (x, z) => Math.atan2(x - g.hero.s.x, z - g.hero.s.z);
const sitBy = (id, bi, frames = 0) => { P.force(id, 'sit'); const n = P.byId[id]; for (let i = 0; i < 60 * 40 && n.phase2 !== 'there'; i++) step(1); const b = P.benches[bi]; g.teleport(n.x + Math.sin(b.yaw) * 1.3, n.z + Math.cos(b.yaw) * 1.3, b.yaw + Math.PI); step(3 + frames); return n; };
const onBoulder = (id, frames = 50) => { P.force(id, 'climb'); const n = P.byId[id]; for (let i = 0; i < 60 * 40 && n.phase2 !== 'on'; i++) step(1); n.fallAt = 9; step(frames); return n; };
const friends = ids => { const s = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'); s.friends = Object.fromEntries(ids.map((id, i) => [id, `2026-12-0${i + 3}`])); localStorage.setItem('peendiwa.v1', JSON.stringify(s)); };

g.goto('camp'); step(5); for (let i = 0; i < 12; i++) step(20);
if (SHOT === 'plaza') {   // the plaza from the camp path: benches round the old tree, the plaza boulder, the four of them going about their day
  for (let i = 0; i < 40; i++) step(20); g.teleport(10, 167.5, 0); cam(toward(-1, 160.5), 0.2, 8.5);
} else if (SHOT === 'plaza-near') {   // among them: one on a bench, two chatting, one on the boulder
  sitBy('mali', 0); P.force('ken', 'chat'); P.force('tong', 'chat'); onBoulder('ploy', 70); for (let i = 0; i < 60 * 9; i++) step(1);
  g.teleport(7.5, 163.2, -Math.PI / 2); cam(toward(-3, 160.5) + 0.35, 0.06, 6);
} else if (SHOT === 'bump') {   // F by Mali on her bench: the fists meet, the spark, her line
  const m = sitBy('mali', 0); cam(toward(m.x, m.z) + 1.35, 0.1, 3.2); key('KeyF'); meet(3);
} else if (SHOT === 'bump-nok') {   // Nok at the Crags
  g.goto('crags'); step(30); const nok = g.npcs.byId.nok; for (let i = 0; i < 60 * 30 && g.npcs.nokSpot.left > 0.05; i++) step(1);
  g.teleport(nok.x + Math.sin(nok.yaw) * 1.5, nok.z + Math.cos(nok.yaw) * 1.5, nok.yaw + Math.PI); step(3); cam(toward(nok.x, nok.z) + 1.4, 0.1, 3.4); key('KeyF'); meet(5);
} else if (SHOT === 'pills') {   // walking up to the plaza boulder while Ploy is on it and Ken sits close: both pills
  onBoulder('ploy', 10); P.force('ken', 'stand'); const k = P.byId.ken; Object.assign(k, { path: [], x: -4.6, z: 160.2, phase2: 'there', left: 60 }); g.teleport(-3.6, 161.7, -Math.PI / 2 - 0.5); cam(toward(-6.4, 161.4) + 0.8, 0.1, 5);
} else if (SHOT === 'cheer') {   // H while Ploy is on the plaza boulder: arms up, the word, the sparkle round her
  onBoulder('ploy', 26); g.teleport(-3.4, 164.6, -Math.PI / 2 - 0.25); cam(-Math.PI / 2 + 0.55, 0.1, 5); key('KeyH'); step(14);
} else if (SHOT === 'cheer-belay') {   // belaying Nok at the Crags: the pill by her, H, the sparkle
  g.goto('crags'); step(30); g.belay.start(g.crag.routes[0].id); for (let i = 0; i < 60 * 60 && g.belay.B?.step !== 'climb'; i++) step(1); step(60 * 9); key('KeyH'); step(16);
} else if (SHOT === 'cheer-group') {   // the Monolith group: Pim on lead, the thank-you comes back down
  g.goto('wallbase'); step(2); await g.loadPitch(); step(10); const d = g.pitch.debug; d.gs.speed = 12; for (let i = 0; i < 60 * 120 && !(d.gs.step === 'lead' && d.G.pim.mode === 'climb'); i++) step(1); d.gs.speed = 1; step(90);
  const pim = d.G.pim; cam(toward(pim.pose.chest.x, pim.pose.chest.z) + 0.3, -0.05, 6); key('KeyH'); step(62);
} else if (SHOT === 'cheer-dws') {   // deep water: watching Nok's lap from the boat, its own Cheer, and the N12 sparkle round her
  g.goto('azure'); step(30); const D = g.dws; g.teleport(250, 142, 0); step(5); D.board(); for (let i = 0; i < 60 * 60 && D.mode !== 'out'; i++) step(1);
  D.watchStart(); for (let i = 0; i < 60 * 120 && !(D.npcOn && D.npc.B && g.climb.phase === 'climb'); i++) step(1); step(120); key('KeyH'); step(14);
} else if (SHOT === 'journal-friends') {   // the Climber page: the friends, with the day, and who is not met yet
  friends(['mali', 'nok', 'ken']); await book(2); const pg = $('.me .pg:last-child'); if (pg) pg.scrollTop = pg.scrollHeight; await w(100);
}
g.draw();
return { shot: SHOT, lang: document.documentElement.lang, near: So.S.near?.id ?? null, target: So.S.target?.kind ?? null, sparkle: So.S.sparkling | 0 };
