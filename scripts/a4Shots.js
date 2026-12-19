// A4 shots (docs/cards/shots-a4/): scripts/a4Checks.mjs runs this body once per shot through g7Shot.mjs (FREEZE=1), with `const SHOT = '<scene>', PHASE = 'before'|'after';` put in front.
// before = the page opened with ?notex (no texture is loaded: it draws what main drew), after = the page with the textures, waited for until the fade has ended.
// Scenes: the six zones (the nearest rock to the spawn, the hero in front of it) and two close ups: the camp's tent and logs, the hero's face and clothes.
const step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms)), D = (await import('/src/data/island.json')).default;
for (let i = 0; i < 100 && PHASE === 'after' && !g.detail.done; i++) await sleep(100);
const look = (x, y, z, tx, ty, tz) => { g.camera.position.set(x, y, z); g.camera.lookAt(tx, ty, tz); g.camera.updateMatrixWorld(); };
const out = { shot: SHOT, phase: PHASE, tex: g.detail.loaded };
const zone = SHOT === 'campclose' ? 'home' : SHOT === 'herolook' ? 'camp' : SHOT === 'coastrock' ? 'coast' : SHOT;   // coastrock: the beach boulder of problem coast-b2 (foot27) with its Det_ lumps
g.goto(zone); step(30);
const sp = D.zones.find(q => q.id === zone).spawn.pos, gh = (x, z) => g.groundHeight(x, z);
if (SHOT === 'campclose') {
  const t = [3.3, 192.9]; g.teleport(t[0] - 4.2, t[1] + 1.8, Math.atan2(4.2, -1.8)); step(20); look(t[0] - 3.4, gh(t[0] - 3.4, t[1] + 3.4) + 1.5, t[1] + 3.4, t[0], gh(t[0], t[1]) + 0.9, t[1]); g.draw();
} else if (SHOT === 'herolook') {
  g.teleport(sp[0], sp[1], 0); step(30); const h = g.hero.pose.head; look(h.x + 0.7, h.y + 0.05, h.z + 1.25, h.x, h.y - 0.15, h.z); g.draw();
} else {
  const rocks = SHOT === 'coastrock' ? g.ROCKS.filter(r => r.key === 'foot27') : g.ROCKS.filter(r => Math.hypot(r.cx - sp[0], r.cz - sp[1]) > 3).sort((a, b) => Math.hypot(a.cx - sp[0], a.cz - sp[1]) - Math.hypot(b.cx - sp[0], b.cz - sp[1])), r = rocks[0];
  // a zone with no Blender rock near its spawn (Canopy Crags: its cliffs are built in code; the old 'crags' shot jumped 130 m to a Coast boulder): the hero stands at the spawn, camera as the game puts it
  if (!r || (SHOT !== 'coastrock' && Math.hypot(r.cx - sp[0], r.cz - sp[1]) > 45)) { g.teleport(sp[0], sp[1], 0); step(40); g.draw(); out.rock = null; out.stats = { ...g.stats }; return out; }
  const dx = r.cx - sp[0], dz = r.cz - sp[1], d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d, hx = r.cx - ux * (r.r + 2.2), hz = r.cz - uz * (r.r + 2.2);
  g.teleport(hx, hz, Math.atan2(ux, uz)); step(20);
  const cx = hx - ux * 3.2 - uz * 0.8, cz = hz - uz * 3.2 + ux * 0.8; look(cx, gh(cx, cz) + 1.6, cz, r.cx, gh(r.cx, r.cz) + 1.6, r.cz); g.draw();
  out.rock = { key: r.key, x: +r.cx.toFixed(1), z: +r.cz.toFixed(1), r: +r.r.toFixed(1) };
}
out.stats = { ...g.stats };
return out;
