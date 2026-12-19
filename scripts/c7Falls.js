// C7 follow-up: one fall from about 14 m on a DWS line, the fall camera's view frame by frame. Run through g7Shot.mjs (FREEZE=1) with
//   const ROUTE = 'd7', HEIGHT = 14, SHOTF = null;   put in front (scripts/c7Falls.sh does it).
// SHOTF null: returns the series (every 3rd frame of the fall: height above the sea, the share of the picture a steep rock takes (a 16x10 grid of rays, as d1Browser's `wall`), the share that is water (32x24 rays, as `camera`)).
// SHOTF a number: the same fall again, stopped at that frame, so the screenshot g7Shot takes afterwards is that instant.
const modUrl = name => performance.getEntriesByType('resource').map(e => e.name).find(n => n.split('?')[0].endsWith('/src/' + name)) ?? '/src/' + name;
const { C: CFG } = await import(modUrl('config.js')), D = g.dws, C = g.climb, drv = window.__climbDriver, SEA = CFG.world.seaLevel, V = g.THREE.Vector3, r2 = v => +(+v).toFixed(2);
const step = n => g.step(n, 1 / 60), key = code => dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
g.goto('azure'); step(30); g.flushExtras(true); step(10);
const r = g.azSet.routes.find(q => q.id === ROUTE), rc = new g.THREE.Raycaster(); rc.camera = g.camera;
const everything = () => { const out = []; g.scene.traverseVisible(o => { if (o.isMesh) out.push(o); }); return out; };
const h = C.walls[r.id].holds;
let stop = 2, best = 1e9; h.forEach((q, i) => { const d = Math.abs(q.y - SEA - (HEIGHT + 0.6)); if (i >= 2 && d < best) { best = d; stop = i; } });
let o = await drv.run(r.id, { preset: 'fast', stop }); step(30);
if (C.phase !== 'climb') { o = await drv.run(r.id, { preset: 'practised', stop }); step(30); }
if (C.phase !== 'climb') return { fail: o.fail ?? C.phase };
const from = r2(g.hero.pose.hips.y - SEA), sp = D.st.splashes | 0, n = new V(), series = [];
const cover = () => {
  const list = everything(), far = g.camera.position.distanceTo(g.hero.pose.hips) - 1.5, NX = 16, NY = 10, who = {}; let hit = 0;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const ray = g.screenToRay((i + 0.5) / NX * innerWidth, (j + 0.5) / NY * innerHeight, g.camera); rc.set(ray.origin, ray.direction); rc.near = 0.1; rc.far = far;
    const q = rc.intersectObjects(list, false)[0]; if (!q?.face) continue; n.copy(q.face.normal).transformDirection(q.object.matrixWorld); if (Math.abs(n.y) >= 0.7) continue;
    hit++; const nm = q.object.name || q.object.parent?.name || q.object.type; who[nm] = (who[nm] || 0) + 1;
  }
  return [hit / (NX * NY), who];
};
const water = () => {
  const list = everything(), NX = 32, NY = 24; let wet = 0;
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
    const ray = g.screenToRay((i + 0.5) / NX * innerWidth, (j + 0.5) / NY * innerHeight, g.camera); if (ray.direction.y >= -0.005) continue;
    const far = (SEA - ray.origin.y) / ray.direction.y; rc.set(ray.origin, ray.direction); rc.near = 0.1; rc.far = far;
    if (!rc.intersectObjects(list, false).some(q => q.point.y > SEA + 0.1)) wet++;
  }
  return wet / (NX * NY);
};
key('Escape');
for (let f = 0; f < 60 * 8 && (D.st.splashes | 0) === sp; f++) {
  step(1); if (C.phase !== 'fall') continue;
  if (SHOTF !== null) { if (f >= SHOTF) { g.draw(); return { shot: f, above: r2(g.hero.pose.hips.y - SEA), cam: [r2(g.camera.position.x), r2(g.camera.position.y), r2(g.camera.position.z)], fov: r2(g.camera.fov) }; } continue; }
  if (f % 3) continue;
  g.draw(); g.camera.updateMatrixWorld(); const [c, who] = cover();
  series.push({ f, above: r2(g.hero.pose.hips.y - SEA), cover: r2(c), water: r2(water()), who });
}
const worst = series.reduce((a, b) => (b.cover > a.cover ? b : a), series[0] || {});
return { route: r.id, from, size: [innerWidth, innerHeight], frames: series.length, maxCover: worst.cover, worstFrame: worst.f, worstAt: worst.above, worstWho: worst.who, minWater: Math.min(...series.map(s => s.water)), series: series.map(s => [s.f, s.above, s.cover, s.water]) };
