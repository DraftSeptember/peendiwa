// L6: the Drip Cave roof lines in play. Built once with the sector (their rock strips come from world/gen/roof.js through world/sector.js) and fixed on the cliff by the L1c rules
// (climb/cliff.js): chalk painted on the rock while walking, the one line looked at or climbed shows its 3D holds; nothing is shown, hidden or merged again by distance. Gone with the sector.
import { toon } from '../render/toon.js';
import { createCliff, asHold } from './cliff.js';

export function createCaveRoutes({ sector, climb, pillFor }) {
  const cave = sector.cave, group = sector.group, t0 = performance.now();
  for (const r of cave.routes) r.mesh.material = toon('vc', { pal: 'rockDrip' });
  const made = climb.addWalls(cave.routes); group.add(made.group);
  const cliff = createCliff(group, 'rockDrip');
  cave.routes.forEach((r, i) => {
    const w = climb.walls[r.id], h = w.hardware; h.removeFromParent(); w.hardware = null;
    cliff.add(w, r.mesh, 'cave', [asHold(h.geometry), ...(i ? [] : cave.signGeos)]); r.pill = pillFor(r);
  });
  cliff.finish(); for (const m of cave.big) cliff.tiles(m);
  console.info(`[cave] roof lines built in ${Math.round(performance.now() - t0)} ms`);
  const wait = { x: cave.wait[0], z: cave.wait[1], yaw: Math.PI };
  return { routes: cave.routes, cliff, wait, dispose() { cliff.dispose(); made.dispose(); } };
}
