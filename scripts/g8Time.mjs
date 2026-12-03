// G8: boulderGeo cost, old (HEAD) vs new, 6 generated boulders of the garden sector.
// Needs src/world/_old_boulders.js (git show HEAD:src/world/boulders.js > src/world/_old_boulders.js; delete it afterwards).
import { genSector } from '../src/world/gen/sector.js';
import * as N from '../src/world/boulders.js';
import * as O from '../src/world/_old_boulders.js';
const S = genSector('garden'), bs = S.boulders.map(g => ({ ...g, holds: S.problems[g.id].holds }));
for (const [n, m] of [['old', O], ['new', N], ['old', O], ['new', N]]) { const t = performance.now(); for (let r = 0; r < 5; r++) for (const b of bs) m.boulderGeo(b, b.geoSeed); console.log(n, ((performance.now() - t) / 5).toFixed(1), 'ms per sector (6 boulders)'); }
