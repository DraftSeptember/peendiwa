// G9: node scripts/g9Table.mjs result.json [id,id...]   prints per-problem table (falls, on pad %, worst off, falls above 1.5 m on pad) and optionally every row of given ids.
import fs from 'node:fs';
const j = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').split('\n')[0]), ids = (process.argv[3] || '').split(',').filter(Boolean);
console.log('problem  falls  onPad%  worstOff(m)  >1.5m on pad');
for (const [k, v] of Object.entries(j.by)) console.log(k.padEnd(9), String(v[0]).padStart(5), String(v[1]).padStart(7), String(v[2]).padStart(11), String(v[3]).padStart(12));
console.log('TOTAL', JSON.stringify(j.T));
for (const r of j.rows.filter(r => ids.includes(r.id))) console.log(JSON.stringify(r));
