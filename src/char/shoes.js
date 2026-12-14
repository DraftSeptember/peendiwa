// G5: climbing shoes. Bare on the ground, shoes on feet while not walking, pair left beside the pad afterwards.
// state: 'belt' (clipped at the back of the belt) | 'feet' | 'ground' (at x,z)
import { C } from '../config.js';
import { modes } from '../core/modes.js';
import { groundHeight } from '../world/terrain.js';

export function createShoes(hero, boulders) {
  const S = { mode: 'belt', x: 0, z: 0, y: 0, yaw: 0 };
  let prev = modes.mode;
  return {
    S,
    reset() { S.mode = 'belt'; prev = modes.mode; }, // new location: the pair travels on the belt
    update() {
      const m = modes.mode === 'inspect' || modes.mode === 'belay' ? 'walk' : modes.mode;   // looking at a face (G13) or belaying (B1) changes nothing about your shoes
      if (m !== 'walk') S.mode = 'feet';
      else if (prev !== 'walk') { // climb over: leave the pair beside the pad of this boulder
        const b = boulders.find(q => q.id === modes.lastProblem) ?? boulders[0];
        if (!b || C.karstWalls?.some(q => q.dws && q.id === modes.lastProblem)) { S.mode = 'belt'; prev = m; return; }   // D1: a line out of the sea has no pad: the pair stays on your belt
        const sx = -b.front.z, sz = b.front.x;
        S.x = b.marker.x + sx * C.shoes.sideOff + b.front.x * 0.3; S.z = b.marker.z + sz * C.shoes.sideOff + b.front.z * 0.3;
        S.y = groundHeight(S.x, S.z); S.yaw = Math.atan2(b.front.x, b.front.z) + 0.5; S.mode = 'ground';
      } else if (S.mode === 'ground' && Math.hypot(hero.s.x - S.x, hero.s.z - S.z) > C.shoes.pickupDist) S.mode = 'belt';
      prev = m;
    },
  };
}
