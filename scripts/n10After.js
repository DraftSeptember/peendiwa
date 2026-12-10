// N10 reload check, part 2 (after the reload, see scripts/n10Reload.js): the hiking chunk was loaded before the first frame, you wake up at Ridge Camp by its tent, the tents are
// there again. Then the profile is put back to an empty English save (the next check script starts as it expects) and Edge is given time to write it.
const sv = await import('/src/core/save.js'), lang = await import('/src/data/lang.js');
const H = g.hike, c = H?.camps.camps.find(q => q.id === 'ridge-camp'), L = c ? H.camps.lay(c) : null;
const R = { hikeAtBoot: !!H, here: g.here, hero: [+g.hero.s.x.toFixed(1), +g.hero.s.z.toFixed(1)], wake: L?.wake, off: L ? +Math.hypot(g.hero.s.x - L.wake[0], g.hero.s.z - L.wake[1]).toFixed(2) : null,
  tent: !!c?.group && c.group.visible, respawn: sv.getHike().respawn, inCollider: g.colliders.some(q => Math.hypot(q.x - g.hero.s.x, q.z - g.hero.s.z) < q.r + 0.2) };
localStorage.clear(); lang.setLang('en'); const s = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}'); s.lang = 'en'; localStorage.setItem('peendiwa.v1', JSON.stringify(s));
await new Promise(r => setTimeout(r, 3000));
R.lang = lang.lang;
return R;
