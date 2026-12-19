// D1: the Azure Cliffs as one lazy chunk (not in the JS at start): the sea cliffs (world/dwsCliffs.js), their climbing walls and chalk, and deep water solo itself
// (climb/dws.js: the swim, the ladders, the rowboat and kayaks, Nok's laps, the falls). islandMain.js loads it when the game is idle, or before the first frame if you wake here.
import * as THREE from 'three';
import { C } from '../config.js';
import { buildSeaCliffs } from './dwsCliffs.js';
import { createCliff } from '../climb/cliff.js';
import { createDws } from '../climb/dws.js';

export async function createAzure({ D, scene, group, camera, cam, hero, climb, isLive, pause, look }) {
  performance.mark('boot:az0'); const az = await buildSeaCliffs(D, pause); az.faces = az.buttresses; performance.mark('boot:azCliffs');
  await pause();
  const walls = await climb.addWallsEased(az.routes, pause); performance.mark('boot:azWalls');
  await pause();
  group.add(az.body, az.far, az.band, az.water.mesh);
  group.add(walls.group);
  const cliff = createCliff(group, 'rock', true);
  for (const r of az.routes) cliff.add(climb.walls[r.id], r.mesh, 'dws');
  cliff.finish(); performance.mark('boot:azCliff');
  await pause();
  const dws = createDws({ scene, group, camera, cam, hero, climb, routes: az.routes, isLive, blocked: az.blocked, onLook: look });
  const set = { routes: az.routes, faces: az.faces };
  // seen from another zone (the Woods trail, 200 m off, keeps this one shown) the cliffs are the coarse loft alone: the trail stays under its triangle budget
  const box = new THREE.Box3().setFromObject(az.body), near = [az.body, az.band, az.water.mesh], small = group.children.filter(o => /^(rock-dws|karst-dws|dws-buoys)$/.test(o.name));
  let far = false;
  const lod = cam3 => {   // (after climb/cliff.js cull, which puts its own meshes back)
    const now = box.distanceToPoint(cam3.position) > C.dws.lodFar - (far ? 8 : 0), back = far && !now; far = now;
    for (const m of near) m.visible = !now; az.far.visible = now;   // set every time: the warm-up draw at the start puts every mesh's visibility back
    if (now || back) for (const m of small) m.visible = !now;   // (near, cliff.cull decides for its rock)
  };
  return { az, set, cliff, dws, routes: az.routes, colliders: az.colliders, update: t => az.water.update(t), lod };
}
