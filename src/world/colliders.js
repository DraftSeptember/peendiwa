import { C } from '../config.js';
import { groundHeight } from './terrain.js';
export const colliders = []; // {x,z,r,h}
export function addCollider(x, z, r, h = 99) { colliders.push({ x, z, r, h }); }
const [CX, CZ] = C.world.center;
let bound = null; // a sector's own walk-area clamp (x, z, radius) -> [x, z]; null = the hub valley
export function setBounds(fn) { bound = fn; }
let apron = null; // L1b: the hub reaches further out along the cliff foot: angle (rad, east = 0, north = pi/2) -> walk radius
export function setApron(fn) { apron = fn; }
export function setColliders(list) { colliders.length = 0; for (const c of list) colliders.push(c); }
// N1: the open island. walkable(x, z, fromX, fromZ) -> false stops a step (sea deeper than ~1 m, ground steeper than 50 deg); a blocked step slides along the free axis.
// A jump of more than TELEPORT metres in one call (a teleport, a rappel landing, a debug goto) is not a step: it is taken as it is.
let walkable = null, last = null; const TELEPORT = 3;
export function setWalkable(fn) { walkable = fn; last = null; }
// F4: a teleport is never a step, however near (a rappel's landing 2.5 m from where you stood on the ledge was read as walking off it, and put you back up there)
export function forgetStep() { last = null; }
// push (x,z,radius) out of circles and inside the valley; returns [x,z]. list: the circles to try (a caller that asks often passes the few near it)
export function resolve(x, z, rad, list = colliders) {
  // O7: where circles overlap (four in a cluster at -86,-20), being pushed out of one can put you inside the next: go round again until a whole pass moves nothing (at most 12)
  for (let it = 0, moved = true; it < 12 && moved; it++) {
    moved = false;
    for (const c of list) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + rad;
      if (d < m) { const k = d > 1e-6 ? (m - d) / d : 0; if (d > 1e-6) { x += dx * k; z += dz * k; } else x += m; moved = true; }
    }
  }
  if (walkable && rad === C.walk.radius) {   // the hero's own steps only (the ragdoll and the NPCs call resolve with other radii)
    const far = !last || Math.hypot(x - last[0], z - last[1]) > TELEPORT;
    if (!far && !walkable(x, z, last[0], last[1])) {   // slide: the move on one axis alone, else stay
      const [lx, lz] = last, tryAt = (a, b) => { for (const c of colliders) { const d = Math.hypot(a - c.x, b - c.z); if (d < c.r + rad - 1e-3) return false; } return walkable(a, b, lx, lz); };
      if (tryAt(x, lz)) z = lz; else if (tryAt(lx, z)) x = lx; else { x = lx; z = lz; }
    }
    last = [x, z];
  }
  if (bound) return bound(x, z, rad);
  const dx = x - CX, dz = z - CZ, d = Math.hypot(dx, dz), B = Math.max(C.world.bound, apron ? apron(Math.atan2(-dz, dx)) : 0) - rad;
  if (d > B) { x = CX + dx / d * B; z = CZ + dz / d * B; }
  if (z > C.world.maxZ) z = C.world.maxZ;
  return [x, z];
}
// B4: the ones a camera boom of `reach` round (x, z) can touch: the walk camera asks hundreds of points a frame, so it asks this short list, not all of them
export function nearColliders(x, z, reach) { return colliders.filter(c => c.h > 1 && Math.abs(c.x - x) < c.r + reach && Math.abs(c.z - z) < c.r + reach); }
// is camera-ish point inside a collider (3D)? A collider's h is its height over the ground under it (B1: it was read as a world height, so on high ground the camera
// went into rocks, props and tree trunks). An h of 2 or less is a low thing given headroom (low rock cells, camp clutter, rails: nothing drawn over 1.5 m): stop at 1.5,
// or the walk camera, which looks in from about 2 m up, pulls in behind knee-high rocks on flat ground.
export function blockedAt(x, y, z, pad = 0.2, list = colliders) {
  for (const c of list) if (c.h > 1 && Math.hypot(x - c.x, z - c.z) < c.r + pad && y < groundHeight(c.x, c.z) + (c.h <= 2 ? 1.5 : c.h + 0.2)) return true;
  return false;
}
