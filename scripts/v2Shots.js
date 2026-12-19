// V2 shots (docs/cards/shots-v2/): scripts/v2Checks.mjs runs this body once per shot through g7Shot.mjs (FREEZE=1), with `const SHOT = '<scene>';` put in front.
// Scenes: camp, woods, coast, crags, home (the game's own camera at the spawn), cragswide (the Crags' cliffs from the floor, looking up at their tops), treeclose (a broadleaf tree seen from the path),
// vineclose (a vine on a cliff), pathclose (the dirt path with its grass edge and tufts)
const step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms)), D = (await import('/src/data/island.json')).default;
const look = (x, y, z, tx, ty, tz) => { g.camera.position.set(x, y, z); g.camera.lookAt(tx, ty, tz); g.camera.updateMatrixWorld(); };
const gh = (x, z) => g.groundHeight(x, z), out = { shot: SHOT };
try { await g.loadNature(); } catch (e) { out.natureError = String(e); }
const zone = { cragswide: 'crags', vineclose: 'crags', treeclose: 'woods', pathclose: 'camp' }[SHOT] || SHOT;
g.goto(zone); step(30); g.flushExtras(true);
for (let i = 0; i < 300 && g.nature?.vines && !g.nature.vines.done; i++) { step(4); if (i % 10 === 0) await sleep(20); }
step(10);
const sp = D.zones.find(q => q.id === zone).spawn.pos;
if (SHOT === 'cragswide') {
  g.teleport(sp[0], sp[1], 0); step(20); g.cam.st.pitch = 0.5; step(20); g.draw();
} else if (SHOT === 'vineclose') {
  const V = g.nature?.vines, j = V?.jobs?.find(q => q.vines.length), p = j?.vines[Math.min(2, j.vines.length - 1)];
  if (!p) { g.teleport(sp[0], sp[1], 0); step(30); g.draw(); out.vine = null; }
  else {   // stand under the strand, camera from the floor, 7 m out from the wall, looking up at it
    const hx = p.p.x + p.w.x * 8, hz = p.p.z + p.w.z * 8; g.teleport(hx, hz, Math.atan2(-p.w.x, -p.w.z)); step(30);
    look(hx, gh(hx, hz) + 1.6, hz, p.p.x, p.p.y - 3, p.p.z); g.draw(); out.vine = [+p.p.x.toFixed(1), +p.p.y.toFixed(1), +p.p.z.toFixed(1)];
  }
} else if (SHOT === 'treeclose') {
  const T = g.zones.get('woods').trees.list.filter(t => !/palm|pine/.test(g.zones.get('woods').trees.group.children[0]?.name || '')).sort((a, b) => Math.hypot(a.x - sp[0], a.z - sp[1]) - Math.hypot(b.x - sp[0], b.z - sp[1]))[1];
  const hx = T.x + 9, hz = T.z + 3; g.teleport(hx, hz, Math.atan2(T.x - hx, T.z - hz)); step(30); look(hx + 1.5, gh(hx, hz) + 2.2, hz + 3, T.x, T.y + 8, T.z); g.draw(); out.tree = [+T.x.toFixed(1), +T.z.toFixed(1)];
} else if (SHOT === 'pathclose') {
  const [x, z] = sp; g.teleport(x, z, 0); step(30); look(x + 1.5, gh(x, z) + 1.2, z + 4, x, gh(x, z - 6) + 0.4, z - 6); g.draw();
} else { step(40); g.draw(); }
out.stats = { ...g.stats };
return out;
