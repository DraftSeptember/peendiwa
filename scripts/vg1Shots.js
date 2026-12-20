// VG1 (copy of v1Shots.js + grass / dirt / sky patches against GOAL_camp): V1 shots and per-spot numbers (docs/cards/shots-v1/): scripts/v1Checks.mjs runs this body once per picture through g7Shot.mjs (FREEZE=1), with `const SHOT = '<spot>';` put in front. The page URL carries ?v1=0 for the before pictures, ?ink=1 for the ink ones.
// Spots: camp (the spawn of Basecamp), coast, cragswide (the Canopy Crags canyon from the floor, looking at the cliffs), climb (c3, in the wall), woods, azure. Returns { shot, calls, tris, sky, ground } (calls / tris with shadows, the mean colour of the sky and ground patches as 0..255 rgb)
const step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms)), D = (await import('/src/data/island.json')).default;
for (let i = 0; i < 100 && !g.detail.done && !/[?&]notex\b/.test(location.search); i++) await sleep(100);
const ui = document.getElementById('ui'); if (ui) ui.style.display = 'none';
window.__l1.fresh?.(); g.cam.setAspect(innerWidth / innerHeight);
const out = { shot: SHOT };
const sp = id => D.zones.find(q => q.id === id).spawn.pos, face = y => { g.cam.st.yaw = y; g.cam.st.pitch = 0.05; };
if (SHOT === 'camp') { g.goto('camp'); step(30); const s = sp('camp'); g.teleport(s[0], s[1], g.hero.s.yaw); face(g.hero.s.yaw); step(60); }
if (SHOT === 'coast') { g.goto('coast'); step(4); const s = g.hero.s; g.teleport(s.x, s.z, s.yaw); face(s.yaw); step(40); }
if (SHOT === 'cragswide') { g.goto('crags'); step(20); g.teleport(-150, 22, 0); const y = Math.atan2(-172 + 150, 30 - 22); g.teleport(-150, 22, y); g.cam.st.yaw = y; g.cam.st.pitch = 0.2; step(120); }   // the whole canyon from the floor (the same stand as R1's 'wide')
if (SHOT === 'woods') { g.goto('woods'); step(4); face(g.hero.s.yaw); step(60); }
if (SHOT === 'azure') { g.goto('azure'); step(30); face(g.hero.s.yaw); step(40); }
if (SHOT === 'climb') {
  g.goto('crags'); step(20); const C = () => g.climb, id = C().walls.c3 ? 'c3' : 'c1'; await window.__l1b.enter(id);
  const w = C().walls[id], i = Math.round(w.holds.length * 0.4), y = w.holds[i].pos.y, clips = C().leadMode.walls.get(id).bolts.filter(b => !b.anchor && b.pos.y < y).map(b => b.i);
  window.__l1b.stance(id, i, clips, 90); step(90); out.wall = id;
}
g.draw();
out.calls = g.stats.calls; out.tris = g.stats.tris;
// mean colours of a patch of sky (top middle) and of ground (bottom third, left of the hero), read back from the drawn picture
{ const cv = g.renderer.domElement, t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height; const c2 = t.getContext('2d', { willReadFrequently: true }); c2.drawImage(cv, 0, 0);
  const mean = (fx, fy, fw, fh) => { const d = c2.getImageData(Math.round(fx * t.width), Math.round(fy * t.height), Math.max(1, Math.round(fw * t.width)), Math.max(1, Math.round(fh * t.height))).data; let r = 0, gg = 0, b = 0, n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } return [r, gg, b].map(v => +(v / n).toFixed(1)); };
  out.sky = mean(0.45, 0.04, 0.1, 0.06); out.ground = mean(0.1, 0.8, 0.15, 0.1); out.skyLow = mean(0.55, 0.22, 0.08, 0.04); out.grass = mean(0.78, 0.7, 0.12, 0.06); out.dirt = mean(0.2, 0.92, 0.12, 0.05); out.frame = mean(0, 0.5, 1, 0.5); out.size = [t.width, t.height]; }
return out;
