// N10 reload check, part 1 (scripts/n10Checks.mjs runs it through g7Shot.mjs WITHOUT FREEZE, so the save survives the reload; part 2 is scripts/n10After.js, run after
// the page is reloaded): walk to Ridge Camp's spot, pitch the tent, rest there. Returns what part 2 must find.
const w = ms => new Promise(r => setTimeout(r, ms)), $ = s => document.querySelector(s);
const shown = e => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
const pill = k => { const e = $(`.hikepill[data-k="${k}"]`); return shown(e) ? e : null; };
const sv = await import('/src/core/save.js'), D = (await import('/src/data/island.json')).default, c = D.wildCamps.find(q => q.id === 'ridge-camp');
const H = await g.loadHike();
g.goto(c.zone); g.teleport(c.at[0] + 0.5, c.at[1] + 0.5, 0); g.step(6); await w(60);
const p1 = pill('pitch')?.textContent ?? null; pill('pitch')?.click(); g.step(40);
const L = H.camps.lay(H.camps.camps.find(q => q.id === c.id)); g.teleport(L.door[0], L.door[1], 0); g.step(6); await w(60);
const p2 = pill('rest')?.textContent ?? null; pill('rest')?.click(); for (let i = 0; i < 130; i++) g.step(1);
g.teleport(-110, 175, 0); g.step(10);   // walk away (here: the coast): a reload still wakes you at the camp
await w(600);   // the save is written (and the Edge profile keeps it)
return { pitch: p1, rest: p2, respawn: sv.getHike().respawn, wake: L.wake, zoneNow: g.here };
