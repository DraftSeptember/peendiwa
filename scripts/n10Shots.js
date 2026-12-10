// N10 shots: scripts/n10Checks.mjs prepends `const SHOT = '<name>', LANG = 'en' | 'th';` and runs this through g7Shot.mjs (FREEZE=1), which photographs the page after it returns.
const w = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
const lang = await import('/src/data/lang.js'), sv = await import('/src/core/save.js'), D = (await import('/src/data/island.json')).default;
if (LANG === 'th') lang.setLang('th');
const H = await g.loadHike(); g.step(2);
const P = id => D.poi.find(p => p.id === id), CAMP = id => D.wildCamps.find(c => c.id === id);
const face = (x, z, tx, tz, pitch = 0.12) => { const yaw = Math.atan2(tx - x, tz - z); g.teleport(x, z, yaw); g.cam.st.yaw = yaw; g.cam.st.pitch = pitch; };
async function lookMid(id, frames = 150) { const p = P(id); if (p.zone === 'summit') { await g.loadPitch(); g.goto('wallbase'); } else g.goto(p.zone); face(p.at[0], p.at[1], p.look[0], p.look[1]); g.step(8); await w(40); H.poi.look(id); for (let i = 0; i < frames; i++) g.step(1); }
function seenSome() { sv.recordTick('easy'); sv.setHike(h => { for (const id of ['sea-arch', 'old-tree', 'crags-top', 'fern-falls']) h.seen[id] = '2026-12-10'; }); sv.setHike(h => { h.trails.shore = { got: [...Array(15).keys()], done: '2026-12-10' }; h.trails.ridge = { got: [0, 1, 2, 3, 4], done: null }; h.camps['ridge-camp'] = { pitched: '2026-12-10', rests: 1 }; h.respawn = 'ridge-camp'; }); }
async function camp(id, pitched = true) {
  const c = CAMP(id); g.goto(c.zone); g.teleport(c.at[0], c.at[1], 0); g.step(4); await w(30);
  if (pitched) { H.camps.pitch(id); for (let i = 0; i < 60; i++) g.step(1); }
  return c;
}

if (SHOT.startsWith('look-')) await lookMid(SHOT.slice(5));   // the middle of the Look at that place
if (SHOT === 'cairns-ridge') {   // on the Crag Ridge Trail, the next cairns ahead, the progress note
  const t = H.trails.find(q => q.id === 'ridge'), c = t.list[3], n = t.list[4]; g.goto('woods'); face(c.x, c.z, n.x, n.z, 0.18); g.step(30); await w(30);
}
if (SHOT === 'trail-stamp') {   // the last cairn of the Shoreline Loop
  const t = H.trails.find(q => q.id === 'shore'), last = t.list.length - 1; sv.setHike(h => { h.trails.shore = { got: [...Array(last).keys()], done: null }; });
  const c = t.list[last], b = t.list[last - 1]; g.goto('coast'); face(b.x, b.z, c.x, c.z, 0.15); g.step(4); g.teleport(c.x, c.z, Math.atan2(c.x - b.x, c.z - b.z)); g.step(40);
}
if (SHOT === 'pitch-pill') { const c = await camp('approach-camp', false); face(c.at[0] - 3.5, c.at[1] - 1.5, c.fire[0], c.fire[1], 0.18); g.step(2); g.teleport(c.at[0] - 1.2, c.at[1] - 0.4, Math.atan2(c.fire[0] - c.at[0], c.fire[1] - c.at[1])); g.step(20); await w(30); }
if (SHOT === 'camp-pitched') { const c = await camp('ridge-camp'); const dx = c.fire[0] - c.tent[0], dz = c.fire[1] - c.tent[1], d = Math.hypot(dx, dz); face(c.fire[0] + dx / d * 4 + dz / d * 2.5, c.fire[1] + dz / d * 4 - dx / d * 2.5, c.tent[0], c.tent[1], 0.2); g.step(40); }
if (SHOT === 'camp-rest') { const c = await camp('shore-camp'); const L = H.camps.lay(H.camps.camps.find(q => q.id === c.id)); face(L.door[0] + (L.door[0] - c.tent[0]) * 0.4, L.door[1] + (L.door[1] - c.tent[1]) * 0.4, c.tent[0], c.tent[1], 0.25); g.step(2); g.teleport(L.door[0], L.door[1], Math.atan2(c.tent[0] - L.door[0], c.tent[1] - L.door[1])); g.step(20); await w(30); }
if (SHOT === 'journal-map' || SHOT === 'journal-trails') {
  seenSome(); g.goto('crags'); g.teleport(-126.5, 26.5, 0); g.step(10);
  g.journal.show(); await w(300); if (SHOT === 'journal-trails') { $('[data-k=tab-3]')?.click(); await w(200); }
}
g.step(2); g.draw(); await w(120);
return { shot: SHOT, lang: lang.lang, looking: H.poi.looking, pose: H.poi.S.look ? { ...H.poi.S.look.pose, ms: H.poi.S.look.poseMs } : null, note: $('#hikenote')?.style.display === 'block' ? $('#hikenote').textContent : null };
