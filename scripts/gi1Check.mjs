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

const real = checkIsland(data);
ok(real.length === 0, `real island.json: ${real.length} problem(s)${real.length ? '\n  ' + real.join('\n  ') : ''}`);
const M = islandModel(data);
console.log(`     ${M.zones.size} scenes, ${data.links.length} links, ${fs.statSync(new URL('../src/data/island.json', import.meta.url)).size} bytes`);

const broken = [
  ['link end outside its zone', d => { d.links[0].a.pos = [-200, 262]; }, /outside zone/],
  ['trail end too far from the edge', d => { d.links[0].a.pos = [-60, 262]; d.trails[0].points[0] = [-60, 262]; }, /from edge/],
  ['zone nobody can reach', d => { d.links = d.links.filter(l => l.id !== 'woods-crags'); }, /unreachable zone crags/],
  ['duplicate id', d => { d.zones.push({ ...d.zones[1] }); }, /duplicate zone id camp/],
  ['gap between pitches', d => { d.pitches[3].base += 1; }, /pitch gap/],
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
