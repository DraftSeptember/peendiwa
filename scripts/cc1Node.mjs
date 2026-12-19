// CC1 node-only checks (no browser, no server): the look's data model, the save, what a friend can send, and the shop items. Run by scripts/cc1Checks.mjs first (node scripts/cc1Node.mjs alone is fine).
// 1 data/look.js: cleanLook puts any bad field back to its default; every count in N matches the lists; a random look is always inside the lists
// 2 core/save.js: look and name round-trip through the save; a corrupt save reads as the default; "done" is only set by setLookDone
// 3 net/protocol.js: clean() keeps a friend's look inside the ranges and throws away everything else (extra keys, html, huge numbers, nested things); the old `hi` (no look) still passes
// 4 data/gear.js: the shop items still dress the rig; wearing an item takes back the creator's free colour of that piece; the old save (no look) reads as the default look
import { cleanLook, DEFAULT_LOOK, N, SKIN, HAIR, CLOTH, KEYS, COLS, applyLook } from '../src/data/look.js';
import { randomLook, wireLook, outfitOf } from '../src/data/lookTools.js';
import { clean } from '../src/net/protocol.js';

let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const has = o => JSON.stringify(Object.keys(o).sort());

// ---- 1 the data
ok(N.sk === SKIN.length && N.hc === HAIR.length && N.b === 3 && KEYS.length === 9, `counts: bodies ${N.b}, skins ${N.sk}, hair styles ${N.hs}, hair colours ${N.hc}, eyes ${N.ey}, brows ${N.br}, tops ${N.tp}, trousers ${N.pn}, hats ${N.ht}, ${CLOTH.length} free cloth colours`);
ok(N.b >= 3 && N.tp >= 4 && N.pn >= 3 && N.ht >= 4, 'the card asks for 3 bodies, 4 tops, 3 trousers, 4 hats');
ok(JSON.stringify(cleanLook(DEFAULT_LOOK)) === JSON.stringify(DEFAULT_LOOK), 'the default look is its own clean form');
const junk = [null, undefined, 5, 'x', [], [1, 2], {}, { b: 9 }, { b: -1 }, { b: 1.5 }, { b: '1' }, { b: NaN }, { b: Infinity }, { sk: 1e12 }, { tc: 'red' }, { tc: '#GGGGGG' }, { tc: '#fff' }, { tc: '<img src=x onerror=1>' }, { tc: 5 }, { hs: {} }, { ey: [] }, { __proto__: { b: 2 } }, JSON.parse('{"__proto__":{"b":2},"b":1}')];
let allOk = true; for (const j of junk) { const c = cleanLook(j); const good = KEYS.every(k => Number.isInteger(c[k]) && c[k] >= 0 && c[k] < N[k]) && COLS.every(k => c[k] === '' || /^#[0-9a-f]{6}$/.test(c[k])) && has(c) === has(DEFAULT_LOOK); if (!good) { allOk = false; console.log('  bad', j, c); } }
ok(allOk, `${junk.length} kinds of junk all clean to a full look inside the ranges`);
ok(cleanLook({ b: 2, tc: '#aabbcc', evil: 1 }).b === 2 && cleanLook({ b: 2, tc: '#aabbcc' }).tc === '#aabbcc' && !('evil' in cleanLook({ evil: 1 })), 'a good value stays, an extra key goes');
let s = 3; const rnd = () => ((s = s * 16807 % 2147483647) - 1) / 2147483646; let rOk = true, seen = new Set();
for (let i = 0; i < 400; i++) { const r = randomLook(rnd); if (JSON.stringify(cleanLook(r)) !== JSON.stringify(r)) rOk = false; seen.add(r.b); }
ok(rOk && seen.size === 3, `400 random looks all inside the lists, all three bodies show up (${[...seen].sort()})`);
const o = applyLook({ top: '#111111' }, cleanLook({ b: 2, hs: 5, sk: 6, hc: 3 }));
ok(o.skin === SKIN[6] && o.hair === HAIR[3] && o.lk.b === 2 && o.lk.hs === 5 && o.top === '#111111', 'applyLook sets skin, hair and the style numbers and leaves the colours alone');
const lk = o.lk; applyLook(o, cleanLook({ b: 1 })); ok(o.lk === lk && o.lk.b === 1, 'applyLook keeps one `lk` object (every copy of the outfit follows)');
const w = wireLook({ tc: '', pc: '#123456' }, { top: '#2fa3a0', pants: '#d9683c', hat: '#f2b441' });
ok(w.tc === '#2fa3a0' && w.pc === '#123456' && w.hk === '#f2b441', 'what a friend gets: the colours you wear, settled');
ok(outfitOf(cleanLook({ tc: '#abcdef', hs: 3 }), { top: '#000000', pants: '#222222', hat: '#333333', bag: '#444444' }).top === '#abcdef', 'their outfit: the look\'s colour, else the base');

// ---- 3 the line
const good = { k: 'hi', name: 'Mali', re: false, look: { b: 1, sk: 2, hs: 3, hc: 4, ey: 1, br: 2, tp: 2, pn: 1, ht: 3, tc: '#aabbcc', pc: '', hk: '#ff0000' } };
const g = clean(good); ok(g && g.k === 'hi' && g.name === 'Mali' && g.look.b === 1 && g.look.hk === '#ff0000' && has(g.look) === has(DEFAULT_LOOK), 'a friend\'s hi with a good look passes with every field');
ok(clean({ k: 'hi', name: 'Old' })?.look === null, 'the old hi (no look) still passes: look is null');
const bad = clean({ k: 'hi', name: 'X', look: { b: 99, sk: -4, hs: 1e12, tc: '<script>', pc: 'javascript:1', hk: 7, extra: 'x', __proto__: { b: 2 } } });
ok(bad && bad.look.b === 0 && bad.look.sk === DEFAULT_LOOK.sk && bad.look.hs === DEFAULT_LOOK.hs && bad.look.tc === '' && bad.look.pc === '' && bad.look.hk === '' && !('extra' in bad.look), 'a look out of range comes back as the defaults, extra keys dropped');
for (const l of ['<b>x</b>', 5, [1, 2, 3], true, 'x'.repeat(1e6)]) { const r = clean({ k: 'hi', name: 'Y', look: l }); ok(r && r.look === null, `look = ${typeof l === 'string' ? JSON.stringify(l.slice(0, 12)) : JSON.stringify(l)} is dropped (null), the hello still works`); }
ok(clean({ k: 'hi', name: '<img src=x>', look: good.look }) !== null && !/[\u0000-\u001f]/.test(clean({ k: 'hi', name: 'a\u0000b‮c', look: good.look }).name), 'the name is still cleaned the way it was');
ok(clean({ k: 'hi', name: '', look: good.look }) === null, 'a hello with no name is still refused');
const deep = { k: 'hi', name: 'Z', look: { b: { toString() { return 1; } }, sk: [1], hs: () => 1 } }; ok(clean(deep).look.b === 0 && clean(deep).look.sk === DEFAULT_LOOK.sk, 'objects, arrays and functions where a number should be: defaults');

// ---- 2 the save (in node there is no localStorage: the save keeps its text in memory, as a browser that refuses storage does)
const save = await import('../src/core/save.js');
ok(!save.hasLook() && JSON.stringify(save.getLook()) === JSON.stringify(DEFAULT_LOOK), 'an empty save: no look made yet, the default look');
save.setLook({ b: 2, hs: 6, sk: 5, tc: '#aabbcc' }); save.setName('  Nok  ');
ok(save.getLook().b === 2 && save.getLook().hs === 6 && save.getLook().tc === '#aabbcc' && save.getName() === 'Nok', 'the look and the name round-trip through the save');
ok(!save.hasLook(), 'half-made (not Done) still counts as not made');
save.setLookDone(); ok(save.hasLook(), 'Done marks it made');
{ const d = save.load(); d.look = { b: 7, sk: 'x', tc: 5 }; d.playerName = 12345; save.save(d); const l = save.getLook(); ok(l.b === DEFAULT_LOOK.b && l.sk === DEFAULT_LOOK.sk && l.tc === '' && save.getName() === '', 'a hand-edited save reads as defaults (look and name)'); }
{ const d = save.load(); d.playerName = 'x'.repeat(100); save.save(d); ok(save.getName().length === 16, 'a long name is cut to 16'); }
{ const d = save.load(); d.gear = { coins: 7, own: ['t1', 'p2', 'zzz'], worn: { top: 't1' } }; delete d.look; delete d.lookDone; save.save(d); ok(save.load().gear.worn.top === 't1' && JSON.stringify(save.getLook()) === JSON.stringify(DEFAULT_LOOK), 'an old save (gear, no look) keeps its gear and reads the default look'); }

// ---- 4 the shop
globalThis.addEventListener ??= () => {}; globalThis.dispatchEvent ??= () => true;   // (gear.js listens for the page's events)
const gm = await import('../src/data/gear.js');
const OUT = { hero: { skin: '#b9805a', top: '#2fa3a0', pants: '#d9683c', hat: '#f2b441', bag: '#f4ecd8', hair: '#26312f' } };
gm.gear.reset(); gm.gear.init(OUT);
ok(OUT.hero.top === '#e8743b' && OUT.hero.pants === '#d9683c', `an old save's worn items dress the rig: top ${OUT.hero.top}, trousers ${OUT.hero.pants}`);
save.setLook({ ...save.getLook(), tc: '#112233', pc: '#445566', hk: '#778899' }); gm.gear.dress();
ok(OUT.hero.top === '#112233' && OUT.hero.pants === '#445566' && OUT.hero.hat === '#778899', 'a free colour from the creator overrides the item colour');
ok(gm.gear.equip('t1') && save.getLook().tc === '' && OUT.hero.top === gm.byId.t1.fx.col && OUT.hero.pants === '#445566', 'wearing a shop top takes the top\'s free colour back (the others stay)');
ok(gm.ITEMS.length >= 24 && gm.ITEMS.filter(i => ['top', 'pants', 'hat'].includes(i.slot)).every(i => /^#[0-9a-f]{6}$/.test(i.fx.col)), `${gm.ITEMS.length} shop items, all the clothes ones have a colour`);

console.log(fail ? `\n${fail} FAILED` : '\nALL OK');
process.exit(fail ? 1 : 0);
