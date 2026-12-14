// B2 checks in the game (run by scripts/b2Checks.mjs through g7Shot.mjs): the bugs of card B2 (docs/cards/B2.md) stay fixed. At 1180x820 the behaviour and the layout,
// on the phone sizes the layout only. The last thing it does is leave a broken old save behind for b2Reload.js (THEN).
const sleep = ms => new Promise(r => setTimeout(r, ms)), step = (n, dt = 1 / 60) => g.step(n, dt), out = {};
const desk = innerWidth >= 1000, el = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const key = (code, target = document.activeElement || document.body) => { const e = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }); target.dispatchEvent(e); target.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); return e.defaultPrevented; };
const walked = () => { const a = [g.hero.s.x, g.hero.s.z]; g.input.keys.add('KeyW'); step(60); g.input.keys.delete('KeyW'); step(2); return +Math.hypot(g.hero.s.x - a[0], g.hero.s.z - a[1]).toFixed(2); };
const openJ = async page => { g.journal.hide(); g.journal.show(page); for (let i = 0; i < 50 && !g.journal.open; i++) await sleep(100); await sleep(350); step(2); };
const rect = e => e.getBoundingClientRect();
const meet = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
const reach = e => { const r = rect(e), x = r.left + r.width / 2, y = r.top + r.height / 2, h = document.elementFromPoint(x, y); return r.top >= -1 && r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && !!h && (h === e || e.contains(h)); };

for (const id of ['coast', 'woods', 'crags', 'azure', 'wallbase', 'home', 'camp']) { g.goto(id); step(15); }
await g.camp.ready(); await g.loadHike(); await g.loadSocial(); await g.loadPitch(); await g.journal.load(); g.flushExtras(true); step(5);
g.goto('camp'); step(30);

// ---- layout (every size)
await openJ('crags');
{ const go = el('.jr-back [data-k="zgo"]'), back = el('.jr-back [data-k="back"]'); out.goBack = { both: !!go && !!back, apart: !!go && !!back && !meet(rect(go), rect(back)), backReach: !!back && reach(back), goReach: !!go && reach(go) }; }
await openJ(null); await sleep(400);
{ const w = el('.jr-back .mapw'), tags = $$('.jr-back .mwarp'); el('.jr-back .jin').scrollTop = 0;
  out.map = { w: Math.round(rect(w).width), tags: tags.length, goOnGo: tags.filter((a, i) => tags.some((b, j) => j > i && meet(rect(a), rect(b)))).length }; }
g.journal.hide(); g.journal.showSent('lead1'); await sleep(500);
{ const sin = el('.sentc .sin'); sin.scrollTop = sin.scrollHeight; await sleep(100); out.sent = { keep: reach(el('.sentc [data-k="k"]')), book: reach(el('.sentc [data-k="j"]')) }; }
g.journal.hideSent(); step(5);
await g.openPhoto('pro'); step(10); await sleep(700);
{ const pro = el('#photohud .phpro'), shut = el('#photohud .shut'), a = rect(pro); g.photo.set('grid', false); step(5); await sleep(300);
  out.photo = { inside: a.top >= 0 && a.left >= 0 && a.right <= innerWidth + 1 && a.bottom <= innerHeight + 1, shutter: reach(shut), apart: !meet(a, rect(shut)), close: reach(el('#photohud [data-k="ph-close"]')), auto: reach(el('#photohud [data-k="ph-auto"]')), h: Math.round(a.height) }; }
g.photo.close(); step(5);

if (desk) {
  // ---- sitting by the fire: no Go, no warp; Esc closes the book and only that
  g.goto('home'); step(30); const seat = g.camp.L.seats[0]; g.teleport(seat.x, seat.z, 0); step(20);
  const sat = g.camp.fire.sit(0); step(120); await openJ(null);
  const tags = $$('.jr-back .mwarp').length, went = g.warp.go('coast'); key('Escape'); step(5);
  out.fire = { sat, tags, went, closed: !g.journal.open, stillSitting: g.camp.fire.sitting };
  g.camp.fire.stand(); step(200); out.fire.canAfter = g.warp.can();
  // ---- a card keeps the keys to itself
  const got = []; g.input.on('key', c => got.push(c)); g.goto('camp'); step(30);
  await openJ('routes'); const space = key('Space'), arrow = key('ArrowDown'); key('KeyE'); key('KeyF'); const quiet = got.filter(c => c === 'KeyE' || c === 'KeyF').length; key('KeyJ'); step(2);
  out.keys = { space, arrow, quiet, jCloses: !g.journal.open, walkSpace: key('Space', document.body) }; got.length = 0; key('KeyE', document.body); out.keys.heard = got.includes('KeyE');
  // ---- a rest's fade and a Look: no book over them
  g.goto('home'); step(30); g.teleport(g.camp.L.door[0], g.camp.L.door[1], 0); step(10);
  const r1 = g.camp.rest(); step(5); key('KeyJ', document.body); await sleep(300); step(2);
  out.rest = { r: r1, open: g.journal.open, held: g.modes.uiOpen, can: g.warp.can() }; step(400);
  const camps = g.hike.camps, c = camps.camps.find(q => !q.group);
  g.goto(c.zone); step(30); g.teleport(c.at[0] + 1, c.at[1], 0); step(10); camps.pitch(c.id); step(60);
  const { door } = camps.lay(c); g.teleport(door[0], door[1], 0); step(20);
  const r2 = camps.rest(c.id); step(5); key('KeyJ', document.body); await sleep(300); step(2);
  out.wild = { r: r2, open: g.journal.open, held: g.modes.uiOpen, resting: !!camps.S.rest }; step(400);   // (no walk here: the rest itself moves you to the tent)
  const p = (await import('/src/data/island.json')).default.poi.find(q => q.zone === 'coast');
  g.goto('coast'); step(30); g.teleport(p.at[0], p.at[1], 0); step(30); key('KeyF', document.body); step(5);
  const looking = !!g.hike.poi.S.look; key('KeyJ', document.body); await sleep(300); step(2);
  out.look = { looking, open: g.journal.open, still: !!g.hike.poi.S.look, walked: walked() }; step(600);
  // ---- a warp from a ledge of the multi-pitch leaves the group, so it can be joined again
  g.goto('wallbase'); step(20); const P = g.pitch.debug, s = P.stance(3); Object.assign(P.st, { joined: true, k: 3, next: 0, mode: 'ready' }); g.teleport(s.x, s.z, s.yaw); step(30);
  const w = g.warp.go('camp'); step(200);
  out.pitch = { went: w, here: g.here, joined: P.st.joined, mode: P.st.mode }; g.goto('wallbase'); step(30); const foot = Object.values(P.byId)[0].marker; g.teleport(foot.x, foot.z, 0); step(60); out.pitch.canJoin = !!P.pills.join?.b.visible;
}
// ---- an old save with broken fields, for the reload check
g.goto('coast'); step(30);
const s0 = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}');
localStorage.setItem('peendiwa.v1', JSON.stringify({ island: s0.island, lang: 'th', ticks: { lead1: '2026-12-01' }, warp: { seen: {} }, camp: 'x', gear: 7, friends: 'no', hike: [], board: 3 }));
return out;
