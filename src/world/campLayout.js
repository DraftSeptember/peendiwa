// N6: where things stand at My Camp (island metres): zone `home` of island.json. Shared by the start chunk (world/myCamp.js) and the lazy chunk (campfire, placer, campProps).
import D from '../data/island.json';

export const HOME = D.zones.find(z => z.id === 'home');
// where things stand (island metres). The tent's door faces +X (towards the fire); a seat's `face` is the yaw that looks at the fire.
const F = [-6.5, 205], SEAT_R = 2.0;
export const L = {
  tent: [-13, 204.5], tentYaw: Math.PI / 2, door: [-11, 204.5], fire: F, sign: [-1.9, 198.3], wood: [-11.3, 208.2],
  seats: [0, Math.PI / 2, Math.PI].map(a => ({ x: F[0] + Math.sin(a) * SEAT_R, z: F[1] + Math.cos(a) * SEAT_R, log: a + Math.PI / 2, face: a + Math.PI })),
  rect: [HOME.center[0] - HOME.size[0] / 2, HOME.center[1] - HOME.size[1] / 2, HOME.center[0] + HOME.size[0] / 2, HOME.center[1] + HOME.size[1] / 2],
};
