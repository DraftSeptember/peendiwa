// D1: the Azure Cliffs as one lazy chunk (not in the JS at start): the sea cliffs (world/dwsCliffs.js), their climbing walls and chalk, and deep water solo itself
// (climb/dws.js: the swim, the ladders, the rowboat and kayaks, Nok's laps, the falls). islandMain.js loads it when the game is idle, or before the first frame if you wake here.
import { buildSeaCliffs } from './dwsCliffs.js';
import { createCliff } from '../climb/cliff.js';
import { createDws } from '../climb/dws.js';

export function createAzure({ D, scene, group, camera, cam, hero, climb, isLive }) {
  const az = buildSeaCliffs(D); az.faces = az.buttresses;
  group.add(az.body, az.band, az.water.mesh);
  const walls = climb.addWalls(az.routes); group.add(walls.group);
  const cliff = createCliff(group, 'rock', true);
  for (const r of az.routes) cliff.add(climb.walls[r.id], r.mesh, 'dws');
  cliff.finish();
  const dws = createDws({ scene, group, camera, cam, hero, climb, routes: az.routes, isLive, blocked: az.blocked });
  const set = { routes: az.routes, faces: az.faces };
  return { az, set, cliff, dws, routes: az.routes, colliders: az.colliders, update: t => az.water.update(t) };
}
