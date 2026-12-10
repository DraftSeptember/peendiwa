// G-I3b3 shots (docs/cards/shots-gi3b3/): scripts/gi3b3Checks.mjs runs this body once per shot through g7Shot.mjs (FREEZE=1), with `const SHOT = '<name>', LANG = 'en'|'th';` put in front.
// Each case sets the scene with the debug handles and draws once; g7Shot.mjs takes the screenshot after it.
const step = n => g.step(n, 1 / 60), C = () => g.climb, lang = await import('/src/data/lang.js'), D = (await import('/src/data/island.json')).default;
const KEY = 'peendiwa.v1';
window.__l1.fresh(); { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of ['reached', 'summits', 'photos']) delete s[k]; s.island = { zone: D.start }; localStorage.setItem(KEY, JSON.stringify(s)); }
lang.setLang(LANG);
g.goto('wallbase'); step(2); await g.loadPitch(); step(10);
const p = g.pitch, d = p.debug, look = (x, y, z, tx, ty, tz) => { g.camera.position.set(x, y, z); g.camera.lookAt(tx, ty, tz); g.camera.updateMatrixWorld(); };
const ready = (k, next) => { Object.assign(d.st, { joined: true, mode: 'ready', k, next }); };
const out = { shot: SHOT };
if (SHOT === 'wallbase-join') {
  const r = d.routes[0]; g.teleport(r.marker.x - 0.8, r.marker.z + 2.6, Math.PI - 0.25); g.cam.st.yaw = Math.PI - 0.25; g.cam.st.pitch = 0.2; step(30); g.draw();
}
if (SHOT === 'group-climbing') {
  d.gs.speed = 30; for (let i = 0; i < 2000 && !(d.gs.step === 'lead' && d.gs.k === 1 && d.G.pim.wall?.y > 80); i++) step(1); d.gs.speed = 0;
  g.teleport(46, -60, Math.PI + 0.35); step(20); const h = d.G.pim.pose.hips; look(h.x + 14, h.y - 4, h.z + 26, h.x, h.y + 2, h.z); g.draw();
  out.pim = d.G.pim.wall?.y;
}
if (SHOT === 'lead-pitch2') {
  ready(1, 2); const r = d.byId.m2; g.teleport(r.marker.x, r.marker.z + 0.8, Math.PI); step(5); d.lead(2); for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1);
  const w = C().walls.m2, i = Math.round(w.holds.length * 0.45), y = w.holds[i].pos.y, clips = g.climb.leadMode.walls.get('m2').bolts.filter(b => !b.anchor && b.pos.y < y).map(b => b.i);
  window.__l1b.stance('m2', i, clips, 90); step(90); g.draw(); out.h = C().lead?.height;
}
if (SHOT === 'bring-up') {
  Object.assign(d.st, { joined: true, k: 1, mode: 'ledge' }); const s = d.stance(1); g.teleport(s.x, s.z, 0); step(20); d.bring(); step(2); const tk = document.getElementById('takeinpeb'); tk.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  for (let i = 0; i < 60 * 200 && g.hero.pose.hips.y < 100; i++) step(1); tk.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); step(30); g.draw(); out.nokY = g.hero.pose.hips.y;
}
if (SHOT === 'summit-stamp') {
  const s = d.stance(3); g.teleport(s.x, s.z, 0); step(5); d.summitView(); step(60 * 3); g.draw();
}
if (SHOT === 'rappel-photo') {
  ready(3, 0); const s = d.stance(3); g.teleport(s.x, s.z, 0); step(10); d.down(); step(60 * 6); g.rappel.photoOn(); g.input.orbit.dx = 300; g.input.orbit.dy = -60; step(40); g.draw();
}
if (SHOT === 'monolith-wide') {
  g.teleport(40, -56, Math.PI); step(10); look(78, 118, 16, 40, 128, -100); g.draw();
}
if (SHOT === 'ledge2-view') {
  const s = d.stance(2); g.teleport(s.x - 6, s.z - 3, Math.PI); step(30); look(s.x + 4, s.y + 5, s.z + 9, s.x - 4, s.y + 14, s.z - 14); g.draw();
}
out.stats = { ...g.stats }; out.here = g.here;
{ const s = JSON.parse(localStorage.getItem(KEY) || '{}'); s.island = { zone: D.start }; localStorage.setItem(KEY, JSON.stringify(s)); }
return out;
