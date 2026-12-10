// N10 browser checks (hiking: trails, places to see, wild camps): the body that scripts/n10Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug, FREEZE=1: only this body moves time).
// Has `g = __game`; returns one JSON object, the node side turns it into PASS / FAIL lines. Starts from an empty save (g7Shot clears it).
const DT = 1 / 60, r1 = v => +(+v).toFixed(1), R = { budget: {} };
const w = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const lang = await import('/src/data/lang.js'), STR = (await import('/src/data/strings.js')).S, sv = await import('/src/core/save.js'), D = (await import('/src/data/island.json')).default;
const shown = e => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
const pill = k => { const e = $(`.hikepill[data-k="${k}"]`); return shown(e) ? e : null; };
const look = (yaw, pitch = 0.08) => { g.cam.st.yaw = yaw; g.cam.st.pitch = pitch; };
function budget(name, yaws = 8) {   // the worst of `yaws` headings where the hero stands
  let calls = 0, tris = 0;
  for (let i = 0; i < yaws; i++) { look(i / yaws * Math.PI * 2); g.step(2); g.draw(); calls = Math.max(calls, g.stats.calls); tris = Math.max(tris, g.stats.tris); }
  R.budget[name] = { calls, tris }; return R.budget[name];
}
// drive the hero along waypoints with the whole game loop (the input faked), as scripts/n1Checks.mjs
function drive(wp) {
  const r = { sec: 0, stuck: null }; let wi = 1, hist = [];
  const mv = { x: 0, y: 0, mag: 0, run: true }, old = g.input.move; g.input.move = () => mv;
  try {
    for (let f = 0; f < 60 * 400 && wi < wp.length; f++) {
      const s = g.hero.s, dx = wp[wi][0] - s.x, dz = wp[wi][1] - s.z, d = Math.hypot(dx, dz);
      if (d < 1.0) { wi++; continue; }
      const yaw = g.cam.st.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), ux = dx / d, uz = dz / d;
      mv.y = ux * fx + uz * fz; mv.x = ux * -fz + uz * fx; mv.mag = 1; g.step(1, DT); r.sec += DT;
      if (!r.stamp && shown($('#trailstamp'))) r.stamp = $('#trailstamp').textContent;   // the stamp, the moment the last cairn is passed
      if (f % 120 === 0) { hist.push([s.x, s.z]); if (hist.length > 2 && Math.hypot(s.x - hist.at(-3)[0], s.z - hist.at(-3)[1]) < 2) { r.stuck = { at: [r1(s.x), r1(s.z)], to: wp[wi], wi }; break; } }
    }
  } finally { g.input.move = old; }
  r.done = wi >= wp.length && !r.stuck; r.sec = r1(r.sec); return r;
}

// ---- 0 the chunk is lazy (in ?debug it is fetched at once; the start chunk only has its loader)
R.lazy = { module: performance.getEntriesByType('resource').filter(e => /world\/(trails|poi|wildCamp)\.js/.test(e.name)).map(e => e.name.split('/').pop().split('?')[0]) };
const H = await g.loadHike(); g.step(2);
const tri = m => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, near = () => H.marks.children.filter(m => m.visible).length;
R.marks = { mat: H.marks.children[0]?.material.type, chunks: H.marks.children.length, tris: H.marks.children.reduce((a, m) => a + tri(m), 0), shadow: H.marks.children.some(m => m.castShadow) };
g.goto('crags'); g.teleport(-125, -6, 0); g.step(3); R.marks.nearCrags = near(); g.goto('camp'); g.teleport(30, 170, 0); g.step(3); R.marks.nearCamp = near();
R.trails = H.trails.map(t => ({ id: t.id, cairns: t.list.length, len: t.len }));

// ---- 1 walk every trail from end to end: each cairn counted, the stamp at the end
R.walk = [];
for (const t of H.trails) {
  const P = t.points.map(p => [...p]); if (t.loop) P.push([...P[0]]);
  g.goto(t.zone === 'wallbase' ? 'camp' : t.zone === 'crags' ? 'woods' : t.zone); g.teleport(P[0][0], P[0][1], 0); g.step(3);
  const r = drive(P), h = sv.getHike().trails[t.id];
  R.walk.push({ id: t.id, ...r, got: h?.got.length ?? 0, of: t.list.length, done: h?.done ?? null, note: $('#hikenote').textContent });
  for (let i = 0; i < 300; i++) g.step(1);   // the stamp goes
}

// ---- 2 every place to see: the Look pill, the wide moment, the caption, the journal entry; budget at the stand and in the middle of the Look
R.poi = [];
for (const p of D.poi) {
  if (p.zone === 'summit') { await g.loadPitch(); g.goto('wallbase'); } else g.goto(p.zone);
  g.teleport(p.at[0], p.at[1], 0); g.step(6); await w(30);
  const b = pill('look'), r = { id: p.id, pill: b?.textContent ?? null, heroY: r1(g.hero.s.y) };
  if (b) {
    const c0 = g.camera.position.clone(), f0 = g.camera.fov; b.click(); g.step(1);
    r.on = g.hike.poi.looking; for (let i = 0; i < 140; i++) g.step(1); g.draw();
    r.mid = { moved: r1(g.camera.position.distanceTo(c0)), fovUp: r1(g.camera.fov - f0), cap: $('#lookcap').textContent, calls: g.stats.calls, tris: g.stats.tris, ui: g.modes.uiOpen };
    for (let i = 0; i < 160; i++) g.step(1);
    r.after = { looking: g.hike.poi.looking, fovBack: r1(g.camera.fov - f0), ui: g.modes.uiOpen, cap: shown($('#lookcap')) };
  }
  r.seen = sv.getHike().seen[p.id] ?? null;
  const bd = budget('poi ' + p.id); r.budget = bd;
  if (r.mid) R.budget['look ' + p.id] = { calls: r.mid.calls, tris: r.mid.tris };
  R.poi.push(r);
}

// ---- 3 the wild camps: the pitch pill, the tent and fire, the budget there; rest at one (saved, the respawn), My Camp's rest takes the respawn back
R.camps = [];
for (const c of D.wildCamps) {
  g.goto(c.zone); g.teleport(c.at[0] + 0.6, c.at[1] + 0.4, 0); g.step(6); await w(30);
  const b = pill('pitch'), r = { id: c.id, pill: b?.textContent ?? null };
  b?.click(); for (let i = 0; i < 50; i++) g.step(1);
  const cc = g.hike.camps.camps.find(q => q.id === c.id); r.built = !!cc.group && cc.group.visible; r.saved = sv.getHike().camps[c.id] ?? null; r.tentScale = cc.tentMesh ? r1(cc.tentMesh.scale.x) : null;
  const L = g.hike.camps.lay(cc); g.teleport(L.door[0] + 1.4, L.door[1] + 1.4, 0); g.step(4); r.budget = budget('camp ' + c.id);
  g.teleport(L.door[0], L.door[1], 0); g.step(6); await w(30); r.restPill = pill('rest')?.textContent ?? null;
  if (c.id === 'ridge-camp') {
    const slot0 = sv.load().cond?.slot ?? null; pill('rest')?.click(); for (let i = 0; i < 130; i++) g.step(1);
    const h = sv.getHike(); r.rest = { respawn: h.respawn, rests: h.camps[c.id]?.rests, note: $('#hikenote').textContent, hero: [r1(g.hero.s.x), r1(g.hero.s.z)], wake: L.wake.map(r1), slot0, slot1: sv.load().cond?.slot ?? null, ui: g.modes.uiOpen, veil: $('#gatefade').style.opacity };
  }
  R.camps.push(r);
}
{ // My Camp's rest: you wake up at My Camp again, not at the wild camp
  g.goto('home'); await g.camp.ready(); g.step(5); g.teleport(g.camp.L.door[0] + 0.4, g.camp.L.door[1], Math.PI / 2); g.step(5);
  const before = sv.getHike().respawn, ok = g.camp.rest(); for (let i = 0; i < 130; i++) g.step(1);
  R.myCampRest = { before, rested: ok, after: sv.getHike().respawn };
}

// ---- 4 the journal: the map draws the trails, the places and the camps; the Trails page lists them; EN and TH
async function book(tab) { if (!g.journal.open) { g.journal.show(); await w(250); } $(`[data-k=tab-${tab}]`)?.click(); await w(120); }
await book(0);
{ const svg = $('.mapw svg'), q = s => svg ? svg.querySelectorAll(s).length : -1;
  R.map = { hikes: q('[data-hike]'), done: q('[data-hike][data-done="1"]'), poi: q('[data-poi]'), seen: q('[data-poi][data-seen="1"]'), camps: q('[data-wcamp]'), pitched: q('[data-wcamp][data-on="1"]'), views: q('[data-view]'),
    key: $$('.key2 span').map(e => e.textContent).join('|') }; }
await book(3);
R.page = { tab: $('[data-k=tab-3]')?.textContent, hikes: $$('.hk[data-hike]').map(e => e.dataset.hike + ' ' + e.dataset.k2 + ' ' + (e.querySelector('.stamp')?.textContent ?? '')), camps: $$('.hk[data-wcamp]').map(e => e.textContent.slice(0, 90)),
  views: $$('.vl li').map(e => e.dataset.poi + ':' + e.dataset.seen), note: $('.vl li[data-poi="old-tree"] small')?.textContent, head: $('.pg h3')?.textContent };
await book(0); $('[data-k=l]')?.click(); await w(250); await book(3);   // the journal's language button (on the Map page): TH
R.th = { lang: lang.lang, tab: $('[data-k=tab-3]')?.textContent, hike: $('.hk[data-hike="shore"] b')?.textContent, view: $('.vl li[data-poi="sea-arch"] b')?.textContent, camp: $('.hk[data-wcamp="ridge-camp"] b')?.textContent };
await book(0); R.th.key = $$('.key2 span').map(e => e.textContent).join('|');
g.journal.hide(); await w(100);
g.goto('coast'); g.teleport(D.poi[0].at[0], D.poi[0].at[1], 0); g.step(6); await w(30); R.th.pill = pill('look')?.textContent ?? null;
R.th.texts = ['trailStamp', 'pitchTent', 'restHere', 'lookSaved'].map(k => lang.t(k));
lang.setLang('en'); g.step(3); await w(50); R.en = { pill: pill('look')?.textContent ?? null, texts: ['trailStamp', 'pitchTent', 'restHere', 'lookSaved'].map(k => lang.t(k)) };
R.strings = { poi: D.poi.every(p => STR.en.poi[p.id]?.[1] && STR.th.poi[p.id]?.[1]), hikes: D.hikes.every(h => STR.en.hike[h.id] && STR.th.hike[h.id]), camps: D.wildCamps.every(c => STR.en.wcamp[c.id] && STR.th.wcamp[c.id]) };
return R;
