// A4: do two props.bin files give the game the same colliders? Compares every prop group's footprint (centre x z, radius, y0, y1: what islandProps.propCollider uses),
// and the triangle counts. node scripts/a4PropsCheck.mjs <new props.bin> [<old props.bin, default public/island/props.bin>]
import fs from 'node:fs';
const read = f => {
  const b = fs.readFileSync(f), dv = new DataView(b.buffer, b.byteOffset, b.byteLength); if (b.toString('latin1', 0, 4) !== 'PIP1') throw new Error('not a props.bin: ' + f);
  let o = 8; const n = dv.getUint32(4, true), out = new Map(), al = x => (x + 3) & ~3;
  for (let g = 0; g < n; g++) {
    const l = b[o]; const name = b.toString('utf8', o + 1, o + 1 + l); o += al(1 + l);
    const h = [0, 1, 2, 3, 4].map(i => dv.getFloat32(o + i * 4, true)); o += 20;
    const nv = dv.getUint32(o, true), ni = dv.getUint32(o + 4, true); o += al(12 + nv * 6 + nv * 3); o += al(ni * (nv < 65536 ? 2 : 4));
    out.set(name, { h, tris: ni / 3 });
  }
  if (o !== b.length) throw new Error(`parse ended at ${o} of ${b.length}`);
  return out;
};
const [nf, of = 'public/island/props.bin'] = process.argv.slice(2), A = read(of), B = read(nf);
let bad = 0, d = 0; for (const [k, a] of A) {
  const b = B.get(k); if (!b) { console.log('MISSING', k); bad++; continue; }
  const same = a.h.every((v, i) => v === b.h[i]); if (!same) { bad++; console.log('FOOTPRINT CHANGED', k, a.h, b.h); }
  if (a.tris !== b.tris) { d += b.tris - a.tris; console.log(`  ${k}: ${a.tris} -> ${b.tris} triangles`); }
}
const OK_NEW = /^Det_/;   // a new near-only detail prop is allowed (no collider, drawn in its own zone); anything else new is a change
for (const [k, v] of B) if (!A.has(k)) { if (OK_NEW.test(k)) { const [cx, cz] = v.h; const D = JSON.parse(fs.readFileSync('src/data/island.json', 'utf8')); const inz = D.zones.filter(z => { const r = [z.center[0] - z.size[0] / 2, z.center[1] - z.size[1] / 2, z.center[0] + z.size[0] / 2, z.center[1] + z.size[1] / 2]; return cx > r[0] - 10 && cx < r[2] + 10 && cz > r[1] - 10 && cz < r[3] + 10; }).map(z => z.id); console.log(`  new Det_ group ${k}: ${v.tris} triangles, centre (${cx.toFixed(1)}, ${cz.toFixed(1)}) drawn in zones: ${inz.join(', ') || 'none'}`); } else { bad++; console.log('NEW GROUP', k); } }
const tot = m => [...m].filter(([k]) => !k.startsWith('Det_')).reduce((s, [, v]) => s + v.tris, 0);
console.log(`${A.size} groups; footprints ${bad ? 'DIFFER (' + bad + ')' : 'identical (so every collider is the same)'}; triangles ${d >= 0 ? '+' : ''}${d} (far props ${tot(A)} -> ${tot(B)}, limit 8000)`);
process.exit(bad ? 1 : 0);
