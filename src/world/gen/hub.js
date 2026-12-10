// P3: the light half of gen/layout.js (no sector generator, no names): the hub's gates (terrain.js, leadRoutes.js) and findProblem's lookup of the
// hub, island and route problems (the climb overlay and the project card, both in the start JS). layout.js re-exports all of it; its findProblem
// adds the old world's generated sectors (the journal and the map, lazy).
import { C } from '../../config.js';
import { PROBLEMS } from '../../climb/problems.js';

export const GATE_R = 2;
const SPAWN_D = 3.2;
export const q = v => Math.round(v * 100) / 100;

// inward: unit vector from the gate zone into the location. yaw convention: forward = (sin yaw, cos yaw)
export function gate(to, pos, toward, extra) {
  const dx = toward[0] - pos[0], dz = toward[1] - pos[1], l = Math.hypot(dx, dz), ix = dx / l, iz = dz / l;
  return { to, pos, spawn: [q(pos[0] + ix * SPAWN_D), q(pos[1] + iz * SPAWN_D)], yaw: Math.atan2(ix, iz), outYaw: Math.atan2(-ix, -iz), ...extra };
}

// ---- hub: gaps = pillar angles (deg) left out of the ring; path = dirt trail from the camp to the gate zone
export const HUB_GAP_DEG = [-4, 5, 86, 95, 185, 194];
let hub = null;
export function hubGates() {
  if (hub) return hub;
  const c = C.world.camp, mk = (to, path) => gate(to, path[path.length - 1], path[path.length - 2], { path });
  return (hub = [
    mk('garden', [c, [9, -3], [21, -4], [31.8, -6]]),
    mk('shell', [c, [-8, 1.2], [-19, 4.5], [-29.5, 8]]),
    mk('drip', [c, [4, -11], [5.5, -24], [2.4, -31], [-0.2, -34.4], [-0.8, -37.8]]),
  ]);
}

// a hub / island / route problem by id: {id, name, nameTh?, grade, h, holds}, or null
export function findHub(id) {
  const hb = [...C.boulders, ...C.leadWalls, ...C.karstWalls, ...C.caveWalls].find(b => b.id === id); return hb ? { ...hb, holds: hb.holds || PROBLEMS[id].holds } : null;
}
export const findProblem = findHub;   // for the start JS (the island has no generated sectors); gen/layout.js's findProblem also finds those
