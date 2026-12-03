// G8: node scripts/g8Probe.mjs id u  -- surface point (world, flat ground) down a column u of the grid dumps, before vs after
import fs from 'node:fs';
const [id, u] = [process.argv[2], +process.argv[3]], A = JSON.parse(fs.readFileSync('docs/cards/shots-g8/grid-before.json'))[id], B = JSON.parse(fs.readFileSync('docs/cards/shots-g8/grid-after.json'))[id];
let best = 1e9, bu; for (let k = 0; k < A.length; k += 8) if (Math.abs(A[k] - u) < best) { best = Math.abs(A[k] - u); bu = A[k]; }
for (let k = 0; k < A.length; k += 8) if (A[k] === bu) { const d = Math.hypot(A[k + 2] - B[k + 2], A[k + 3] - B[k + 3], A[k + 4] - B[k + 4]); if (d > 0.005) console.log('y', A[k + 1].toFixed(2), 'before', A.slice(k + 2, k + 5).map(v => v.toFixed(2)).join(','), 'after', B.slice(k + 2, k + 5).map(v => v.toFixed(2)).join(','), 'shift cm', (d * 100).toFixed(1)); }
