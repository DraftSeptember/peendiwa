import * as THREE from 'three';
import { makeWall } from './wall.js';

export function createClimb({ boulders, groundHeight }) {
  const group = new THREE.Group(), walls = {};
  for (const b of boulders) { const w = makeWall(b, groundHeight); walls[b.id] = w; group.add(w.group); }
  return { group, walls, update() {} };
}
