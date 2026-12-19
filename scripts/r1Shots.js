// R1 shots (docs/cards/shots-r1/): the Crags cliffs before (?pillars: the old round pillars) and after. Run through g7Shot.mjs (FREEZE=1) with `const SHOT = '<name>'; const OVR = {};` in front (scripts/r1Shots.sh does it).
// Cases: spawn (the Crags spawn, looking in), foot (the foot of c4/c5: rockfall, strata), c3 / c5 (climbing, the game's own camera), wide (the whole canyon from the floor, the camera pulled back), c1 (the climb on the south-west wall).
const CFG = (await import('/src/config.js')).C;
for (const [path, v] of Object.entries(typeof OVR === 'object' ? OVR : {})) { const ks = path.split('.'); let o = CFG; for (const k of ks.slice(0, -1)) o = o[k]; o[ks.at(-1)] = v; }
const step = n => g.step(n, 1 / 60), C = () => g.climb, toward = (x, z) => Math.atan2(x - g.hero.s.x, z - g.hero.s.z);
window.__l1.fresh(); g.cam.setAspect(innerWidth / innerHeight);
const climbAt = async (id, share) => { g.goto('crags'); step(20); await window.__l1b.enter(id); const w = C().walls[id], i = Math.round(w.holds.length * share), y = w.holds[i].pos.y, clips = C().leadMode.walls.get(id).bolts.filter(b => !b.anchor && b.pos.y < y).map(b => b.i); window.__l1b.stance(id, i, clips, 90); step(90); };
const stand = (x, z, lookX, lookZ, pitch = 0) => { g.teleport(x, z, 0); const y = toward(lookX, lookZ); g.teleport(x, z, y); g.cam.st.yaw = y; g.cam.st.pitch = pitch; step(60); };
if (SHOT === 'spawn') { g.goto('crags'); step(20); const s = g.hero.s; stand(s.x, s.z, -165, 30); }
if (SHOT === 'foot') { g.goto('crags'); step(20); const r = g.crag.routes.find(q => q.id === 'c4'); stand(r.marker.x + 4, r.marker.z + 2.5, r.marker.x - 6, r.marker.z - 6, 0.1); }
if (SHOT === 'c1') await climbAt('c1', 0.45);
if (SHOT === 'c3') await climbAt('c3', 0.45);
if (SHOT === 'c5') await climbAt('c5', 0.45);
if (SHOT === 'wide') { g.goto('crags'); step(20); stand(-150, 22, -172, 30, 0.2); step(60); }
g.draw();
return { shot: SHOT, mode: g.modes.mode, hero: [g.hero.s.x, g.hero.s.z].map(v => +v.toFixed(1)), size: [innerWidth, innerHeight] };
