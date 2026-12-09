// G-I1 checks (node, no browser): node scripts/gi1Check.mjs
// 1 the real island.json has no problems · 2 each kind of broken layout is caught · 3 moving a zone in the data moves it on the map
// Writes docs/world/island_preview.svg from the same drawing code the ?debug overlay uses.
import fs from 'fs';
import { checkIsland, islandModel, walkTimes, parseUnlock } from '../src/world/island.js';
import { islandSvg } from '../src/ui/islandMap.js';

const data = JSON.parse(fs.readFileSync(new URL('../src/data/island.json', import.meta.url), 'utf8'));
const copy = () => structuredClone(data);
let fail = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fail++; };

// G-I3b1: the cliffs and routes in the json (checked here, island.js stays as it is): every cliff inside its zone's rectangle, every route on an existing cliff, no id taken from the saved ones
const SAVED = ['easy', 'mid', 'hard', 'lead1'];
function checkCliffs(d) {
  const e = [], zones = new Map(d.zones.map(z => [z.id, z])), cliffs = new Map();
  for (const c of d.cliffs || []) {
    if (cliffs.has(c.id)) e.push(`duplicate cliff id ${c.id}`); cliffs.set(c.id, c);
    const z = zones.get(c.zone); if (!z) { e.push(`cliff ${c.id}: unknown zone ${c.zone}`); continue; }
    const [x, q] = c.pos, hw = z.size[0] / 2, hd = z.size[1] / 2;
    if (Math.abs(x - z.center[0]) > hw || Math.abs(q - z.center[1]) > hd) e.push(`cliff ${c.id} outside zone ${c.zone}`);
  }
  const ids = new Set();
  for (const r of d.routes || []) {
    if (ids.has(r.id)) e.push(`duplicate route id ${r.id}`); ids.add(r.id);
    if (SAVED.includes(r.id)) e.push(`route id ${r.id} is a saved id`);
    if (!cliffs.has(r.cliff)) e.push(`route ${r.id} points at missing cliff ${r.cliff}`);
    if (SAVED.includes(r.cliff) || (d.cliffs || []).some(c => SAVED.includes(c.id))) e.push(`cliff id equals a saved id`);
  }
  return e;
}
const cl = checkCliffs(data);
ok(cl.length === 0 && data.cliffs.length === 8 && data.routes.length === 12 && data.routes.filter(r => r.kind === 'dws').length === 7,   // G-I3b2: + 4 Azure cliffs, the 7 DWS routes d1..d7
   `cliffs/routes in island.json: ${data.cliffs.length} cliffs, ${data.routes.length} routes, ${cl.length} problem(s)${cl.length ? '\n  ' + cl.join('\n  ') : ''}`);
for (const [name, edit, want] of [
  ['cliff outside its zone', d => { d.cliffs[0].pos = [-260, 22]; }, /outside zone crags/],
  ['route on a missing cliff', d => { d.routes[1].cliff = 'nowhere'; }, /missing cliff nowhere/],
  ['route with a saved id', d => { d.routes[0].id = 'lead1'; }, /saved id/],
  ['cliff with a saved id', d => { d.cliffs[2].id = 'mid'; }, /saved id/],
  ['cliff in an unknown zone', d => { d.cliffs[3].zone = 'moon'; }, /unknown zone moon/],
]) { const d = copy(); edit(d); const e = checkCliffs(d); ok(e.some(x => want.test(x)), `caught: ${name} (${e.find(x => want.test(x)) || 'nothing reported'})`); }

const real = checkIsland(data);
ok(real.length === 0, `real island.json: ${real.length} problem(s)${real.length ? '\n  ' + real.join('\n  ') : ''}`);
const M = islandModel(data);
console.log(`     ${M.zones.size} scenes, ${data.links.length} links, ${fs.statSync(new URL('../src/data/island.json', import.meta.url)).size} bytes`);

const broken = [
  ['link end outside its zone', d => { d.links[0].a.pos = [-240, 172]; }, /outside zone/],
  ['trail end too far from the edge', d => { d.links[0].a.pos = [-100, 172]; d.trails[0].points[0] = [-100, 172]; }, /from edge/],
  ['zone nobody can reach', d => { d.links = d.links.filter(l => l.id !== 'woods-crags'); }, /unreachable zone crags/],
  ['duplicate id', d => { d.zones.push({ ...d.zones[1] }); }, /duplicate zone id camp/],
  ['gap between pitches', d => { d.pitches[1].base += 1; }, /pitch gap/],
  ['malformed unlock rule', d => { d.links[1].unlock = 'sends:woods>3'; }, /bad unlock rule/],
  ['unlock naming nobody', d => { d.links[5].unlock = 'met:nobody'; }, /unknown npc nobody/],
];
for (const [name, edit, want] of broken) {
  const d = copy(); edit(d); const e = checkIsland(d);
  ok(e.some(x => want.test(x)), `caught: ${name} (${e.find(x => want.test(x)) || e.join('; ') || 'nothing reported'})`);
}

ok(['always', 'tutorial:coast', 'sends:woods>=3', 'lead:crags>=1', 'met:captain', 'reached:pitch4'].every(parseUnlock) && !parseUnlock('sends:woods') && !parseUnlock(''), 'unlock rule parser');

const rectX = (svg, id) => +svg.match(new RegExp('data-zone="' + id + '" x="(-?[0-9.]+)"'))[1];
const moved = copy(); moved.zones.find(z => z.id === 'woods').center[0] += 10;
const dx = rectX(islandSvg(islandModel(moved)), 'woods') - rectX(islandSvg(M), 'woods');
ok(dx === 10, `woods moved 10 m in the data -> ${dx} map units on the map`);

const svg = islandSvg(M, { errors: real });
fs.writeFileSync(new URL('../docs/world/island_preview.svg', import.meta.url), svg);
const count = re => (svg.match(re) || []).length;
ok(count(/data-zone=/g) === data.zones.length && count(/data-trail=/g) === data.trails.length && count(/data-stop=/g) === data.boatStops.length && count(/data-monolith/g) === 1,
  `map draws ${count(/data-zone=/g)} zones, ${count(/data-trail=/g)} trails, ${count(/data-stop=/g)} boat stops, ${count(/data-view=/g)} viewpoints, the monolith`);
console.log('     walk across @3.2 m/s (s): ' + JSON.stringify(walkTimes(data, 3.2)));
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
