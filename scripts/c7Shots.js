// C7 shots (docs/cards/shots-c7/): the walk / climb / belay / dws / boat views, before and after the camera retune. Run through g7Shot.mjs (FREEZE=1) with
//   const SHOT = '<name>'; const OVR = {};   put in front (scripts/c7Shots.sh does it). OVR sets config paths before the scene is built, e.g. {"cam.fov":104,"lens.k":0.55}: for finding the numbers without editing config.js.
// Each case sets the scene with the debug handles; the body returns where the hero (or the climber) sits on screen: height as a share of the screen, centre x / y as shares.
const CFG = (await import('/src/config.js')).C;
for (const [path, v] of Object.entries(typeof OVR === 'object' ? OVR : {})) { const ks = path.split('.'); let o = CFG; for (const k of ks.slice(0, -1)) o = o[k]; o[ks.at(-1)] = v; }
const step = n => g.step(n, 1 / 60), C = () => g.climb, L = { lens: g.lens, worldToScreen: g.worldToScreen };   // (g's own: a module imported from the same path can be another copy)
window.__l1.fresh(); L.lens.k = CFG.lens.k; g.cam.setAspect(innerWidth / innerHeight);
const toward = (x, z) => Math.atan2(x - g.hero.s.x, z - g.hero.s.z);
const out = { shot: SHOT, fov: +g.camera.fov.toFixed(1), k: L.lens.k };
if (SHOT === 'coast') { g.goto('coast'); step(4); const s = g.hero.s; g.teleport(s.x, s.z, s.yaw); g.cam.st.yaw = s.yaw; g.cam.st.pitch = 0; step(40); }
if (SHOT === 'plaza') { g.goto('camp'); step(4); await g.loadSocial?.(); g.teleport(9, 168, 0); const y = toward(0, 160); g.teleport(9, 168, y); g.cam.st.yaw = y; g.cam.st.pitch = 0; for (let i = 0; i < 8; i++) step(20); step(40); }
if (SHOT === 'woods') { g.goto('woods'); step(4); const s = g.hero.s; g.cam.st.yaw = s.yaw; g.cam.st.pitch = 0; step(60); }
if (SHOT === 'crags-climb') {
  g.goto('crags'); step(20); await window.__l1b.enter('c1'); const w = C().walls.c1, i = Math.round(w.holds.length * 0.4), y = w.holds[i].pos.y;
  const clips = C().leadMode.walls.get('c1').bolts.filter(b => !b.anchor && b.pos.y < y).map(b => b.i); window.__l1b.stance('c1', i, clips, 90); step(90);
}
if (SHOT === 'monolith-pitch') {
  g.goto('wallbase'); step(2); await g.loadPitch(); step(10); const d = g.pitch.debug; Object.assign(d.st, { joined: true, mode: 'ready', k: 1, next: 2 });
  const r = d.byId.m2; g.teleport(r.marker.x, r.marker.z + 0.8, Math.PI); step(5); d.lead(2); for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1);
  const w = C().walls.m2, i = Math.round(w.holds.length * 0.45), y = w.holds[i].pos.y, clips = C().leadMode.walls.get('m2').bolts.filter(b => !b.anchor && b.pos.y < y).map(b => b.i);
  window.__l1b.stance('m2', i, clips, 90); step(90);
}
if (SHOT === 'dws') { g.goto('azure'); step(10); await window.__climbDriver.run('d3', { preset: 'practised', stop: 10 }); step(30); }
if (SHOT === 'belay') { g.goto('crags'); step(30); g.belay.start(g.crag.routes[0].id); for (let i = 0; i < 60 * 60 && g.belay.B?.step !== 'climb'; i++) step(1); step(60 * 8); }
if (SHOT === 'boat') { g.goto('azure'); step(30); const D = g.dws; g.teleport(250, 142, 0); step(5); D.board(); for (let i = 0; i < 60 * 60 && D.mode !== 'out'; i++) step(1); D.watchStart(); step(60 * 3); }
g.draw();
// the hero on screen (through the lens): the box of its joints
{ const p = g.hero.pose, xs = [], ys = []; const v = new (g.camera.position.constructor)(); for (const k of ['head', 'lFoot', 'rFoot', 'lHand', 'rHand', 'hips']) { const s = L.worldToScreen(p[k], g.camera); xs.push(s.x); ys.push(s.y); }
  const W = L.lens.size.w, H = L.lens.size.h; out.hero = { h: +((Math.max(...ys) - Math.min(...ys) + 0.2 * H * 0) / H).toFixed(3), cx: +((Math.min(...xs) + Math.max(...xs)) / 2 / W).toFixed(3), cy: +((Math.min(...ys) + Math.max(...ys)) / 2 / H).toFixed(3) }; }
out.fov = +g.camera.fov.toFixed(1); out.k = L.lens.k; out.mode = g.modes.mode;
return out;
