// O1: are the island's built things and trees on the ground? node scripts/o1/props.mjs [--write]
// Settles them as the game does (islandProps settleProps, islandTrees settleTrees, on islandBackdrop walkGround) and measures every item against the walk height:
//   float = the highest of its base over the ground (its base: its vertices within 0.05 m of its lowest point), fails over 0.05 m
//   sink  = how deep the least buried contact is (= -float), fails over 0.15 m
// Items that are not on the ground (holds, chalk and route marks on rocks and walls) and FLOAT_OK (water, hanging) are listed apart, not measured against the ground.
// --write: the problems on a moss boulder that moved get the same move in public/island/boulders.json (their holds are relative to it); "o1dy" keeps what was added.
import fs from 'node:fs';
import { C } from '../../src/config.js';
import { setIslandData, walkGround } from '../../src/world/islandBackdrop.js';
const ROOT = new URL('../../', import.meta.url), rd = f => { const b = fs.readFileSync(new URL(`public/island/${f}.bin`, ROOT)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
const D = JSON.parse(fs.readFileSync(new URL('src/data/island.json', ROOT), 'utf8')), SEA = C.world.seaLevel;
setIslandData({ height: rd('height'), backdrop: rd('backdrop') });
const { loadProps, settled, contacts, propOff } = await import('../../src/world/islandProps.js');
const { loadTrees, treeFoot } = await import('../../src/world/islandTrees.js');
const W = walkGround(D, SEA), ground = W.ground, BAND = 0.05;   // the base: vertices within 5 cm of the lowest point (a round log's sides are not its base)
const P = loadProps(rd('props')), S = (await import('../../src/world/islandProps.js')).settled, T = loadTrees(rd('kits'), rd('trees'));
const zoneOf = (x, z) => { let b = null, bd = 1e9; for (const q of W.land) { const d = Math.hypot(Math.max(q.rect[0] - x, 0, x - q.rect[2]), Math.max(q.rect[1] - z, 0, z - q.rect[3])); if (d < bd) { bd = d; b = q.id; } } return bd < 10 ? b : 'between'; };
const rows = [];
for (const I of S) {
  const cs = contacts(I.p.block.pos, I.it, propOff(I.p), ground, BAND), hi = Math.max(...cs.map(c => c.g)), b = I.it.b, cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2;
  rows.push({ name: I.p.name, kind: I.kind, zone: zoneOf(cx, cz), x: +cx.toFixed(1), z: +cz.toFixed(1), before: +I.hi.toFixed(3), float: +hi.toFixed(3), sink: +(-hi).toFixed(3), shift: +I.shift.toFixed(3), host: I.host || '' });
}
// a moss boulder is a rock half in the ground by design (its climbing is built on that): it is measured for float only
for (const r of rows) if (r.kind === 'rock') r.sink = Math.min(r.sink, 0);
const onGround = rows.filter(r => r.kind !== 'on'), on = rows.filter(r => r.kind === 'on');
const trees = T.trees.map(t => { const f = treeFoot(T, t); let hi = -1e9; for (const [a, b] of f.ring) hi = Math.max(hi, f.y + SEA - ground(t.x + a, t.z + b)); return { x: t.x, z: t.z, zone: zoneOf(t.x, t.z), float: hi, sink: -hi, before: hi + t.y0 - t.y }; });
const cnt = (L, k) => ({ n: L.length, floatOver5cm: L.filter(r => r.float > 0.05).length, sinkOver15cm: L.filter(r => r.sink > 0.15).length, before: { floatOver5cm: L.filter(r => r.before > 0.05).length, sinkOver15cm: L.filter(r => -r.before > 0.15 && r.kind !== 'rock').length } });
const out = { props: cnt(onGround), trees: cnt(trees), byZone: {}, notOnGround: {}, asIs: P.filter(p => p.settle?.kind === 'as-is').map(p => p.name) };
for (const r of [...onGround, ...trees]) { const z = out.byZone[r.zone] ||= { items: 0, floatOver5cm: 0, sinkOver15cm: 0 }; z.items++; if (r.float > 0.05) z.floatOver5cm++; if (r.sink > 0.15) z.sinkOver15cm++; }
for (const r of on) { const k = r.name.replace(/\d+$/, ''); const e = out.notOnGround[k] ||= { n: 0, movedWithHost: 0 }; e.n++; if (r.host) e.movedWithHost++; }
out.kinds = Object.fromEntries(['ground', 'feet', 'rock'].map(k => [k, rows.filter(r => r.kind === k).length]));
out.rocks = rows.filter(r => r.kind === 'rock' && r.shift).map(r => ({ name: r.name, shift: r.shift }));
out.biggestMoves = [...onGround].sort((a, b) => Math.abs(b.shift) - Math.abs(a.shift)).slice(0, 8).map(r => `${r.name} ${r.zone} ${r.shift}`);
out.fails = onGround.filter(r => r.float > 0.05 || r.sink > 0.15).map(r => `${r.name}/${r.kind} ${r.zone} (${r.x},${r.z}) float ${r.float} before ${r.before}`);
console.log(JSON.stringify(out, null, 1));
const ok = out.props.floatOver5cm + out.props.sinkOver15cm + out.trees.floatOver5cm + out.trees.sinkOver15cm === 0;
if (process.argv.includes('--write')) {
  const f = new URL('public/island/boulders.json', ROOT), txt = fs.readFileSync(f, 'utf8'), B = JSON.parse(txt), dy = Object.fromEntries(out.rocks.map(r => [r.name, r.shift])); let n = 0;
  const lines = txt.split('\n').map(l => { const m = l.match(/"rock": "([^"]+)"/); if (!m || !l.includes('"base": [')) return l; const b = B.boulders.find(q => l.includes(`"id": "${q.id}"`)); if (!b) return l;
    const was = b.o1dy || 0, now = dy[b.rock] || 0; if (Math.abs(now - was) < 1e-4) return l; n++;
    l = l.replace(/"base": \[([^,]+), ([^,]+), ([^\]]+)\]/, (_, x, y, z) => `"base": [${x}, ${+(+y - was + now).toFixed(3)}, ${z}]`);
    return l.includes('"o1dy"') ? l.replace(/"o1dy": [-\d.e]+/, `"o1dy": ${+now.toFixed(3)}`) : l.replace(/"rock": "/, `"o1dy": ${+now.toFixed(3)}, "rock": "`); });
  fs.writeFileSync(f, lines.join('\n')); console.log('boulders.json: moved', n);
}
console.log(ok ? 'ALL OK' : 'FAILED');
