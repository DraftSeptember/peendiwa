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
// the same strand for both builds (the before build has no vines): a Crags cliff top at (-187.3, 41.5, 40.5), the wall's outward direction (-0.873, 0.488)
const VP = { p: { x: -187.3, y: 41.5, z: 40.5 }, w: { x: -0.873, z: 0.488 } };
const stand = (d, h, ty) => { const T = g.zones.get('crags').trees?.group; if (T) T.visible = false;   // the Crags' near trees stand in front of the face: hidden for these two views (the same in both builds)
   const hx = VP.p.x + VP.w.x * d, hz = VP.p.z + VP.w.z * d; g.teleport(hx, hz, Math.atan2(-VP.w.x, -VP.w.z)); step(30); look(hx, gh(hx, hz) + h, hz, VP.p.x, VP.p.y + ty, VP.p.z); g.draw(); };
if (SHOT === 'cragswide') stand(13, 1.7, -7);   // the cliffs from the floor, 13 m out, looking at the upper face
else if (SHOT === 'vineclose') { stand(11, 1.6, -3); out.vine = [VP.p.x, VP.p.y, VP.p.z]; }
else if (SHOT === 'treeclose') {
  const T = g.zones.get('woods').trees.list.filter(t => !/palm|pine/.test(g.zones.get('woods').trees.group.children[0]?.name || '')).sort((a, b) => Math.hypot(a.x - sp[0], a.z - sp[1]) - Math.hypot(b.x - sp[0], b.z - sp[1]))[1];
  const hx = T.x + 9, hz = T.z + 3; g.teleport(hx, hz, Math.atan2(T.x - hx, T.z - hz)); step(30); look(hx + 1.5, gh(hx, hz) + 2.2, hz + 3, T.x, T.y + 8, T.z); g.draw(); out.tree = [+T.x.toFixed(1), +T.z.toFixed(1)];
} else if (SHOT === 'pathclose') {
  const [x, z] = sp; g.teleport(x, z, 0); step(30); look(x + 1.5, gh(x, z) + 1.2, z + 4, x, gh(x, z - 6) + 0.4, z - 6); g.draw();
} else { step(40); g.draw(); }
out.stats = { ...g.stats };
return out;
