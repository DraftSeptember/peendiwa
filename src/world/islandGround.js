// A3: the ground of an island zone (moved out of islandMain.js, card GI3a's graybox ground): one heightfield per zone over its cut-out, plus the zone's scatter (islandScatter.js).
// Seam: the heightfield blends from the island's true height to the backdrop's own (linear) height between 5 and 10 m outside the zone and ends 4 m under the
// backdrop's cut, so no sea or sky shows between the two. O1: its colour is no longer a texture painted per zone: the zone ground and the backdrop's terrain are drawn by
// one shader (groundLook.js) from the island position, so the palette and the size of the detail are the same on both sides of every seam; over the blend its normals
// go to the backdrop's smooth ones (islandBackdrop backdropNormal), so the light matches too.
import * as THREE from 'three';
import { C } from '../config.js';
import D from '../data/island.json';
import { ramp } from '../render/toon.js';
import { smoothstep, lerp } from './noise.js';
import { groundHeight } from './terrain.js';
import { colliders } from './colliders.js';
import { backdropHeight, backdropNormal, ensureGround, walkGround } from './islandBackdrop.js';
import { makeField } from './islandField.js';
import { groundMaterial } from './groundLook.js';
import { makeScatter } from './islandScatter.js';

const CELL = 2, MARGIN = 14, SEA = C.world.seaLevel;   // MARGIN: the backdrop's cut is 10 m out, the ground runs 4 m under it
const SEAT = 0.05;   // the ground at the seam sits this far under the backdrop's surface
const seedOf = id => { let h = 2166136261; for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

export function zoneGround(z, rawHeight = groundHeight) {   // N1: rawHeight = the island's own height (the open island's walk height blends to the backdrop outside the zones)   // z: islandModel zone (has rect). Returns a hidden Group: the ground mesh ('ground-<id>') and the scatter meshes
  const field = makeField(D, z.id), [x0, z0] = [z.rect[0] - MARGIN, z.rect[1] - MARGIN];
  const nx = Math.ceil((z.rect[2] - z.rect[0] + 2 * MARGIN) / CELL), nz = Math.ceil((z.rect[3] - z.rect[1] + 2 * MARGIN) / CELL), Wm = nx * CELL, Hm = nz * CELL;
  ensureGround(D); const W = walkGround(D, SEA);   // O1: the blend runs on the distance to the nearest zone (as the walk height does), not to this one: where two zones'
  // grounds overlap (Basecamp and My Camp) both meshes have the same height, and the props settled on the walk height stand on what is drawn
  const g = new THREE.PlaneGeometry(Wm, Hm, nx, nz).rotateX(-Math.PI / 2).deleteAttribute('uv'), p = g.attributes.position, tb = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + x0 + Wm / 2, q = p.getZ(i) + z0 + Hm / 2, t = smoothstep(5, 10, W.near(x, q)), hb = t > 0 ? backdropHeight(D, x, q) : null;
    let h = rawHeight(x, q);
    if (t > 0) h = hb === null ? h - 0.3 * t : lerp(h, hb + SEA - SEAT, t);   // no backdrop cell here (open sea): the old 0.3 m drop
    p.setXYZ(i, x, h, q); tb[i] = hb === null ? 0 : t;
  }
  g.computeVertexNormals();
  const nr = g.attributes.normal, bn = [0, 0, 0];   // O1: over the blend, the backdrop's own (smooth) normal
  for (let i = 0; i < p.count; i++) if (tb[i] > 0 && backdropNormal(p.getX(i), p.getZ(i), bn)) {
    const t = tb[i], a = lerp(nr.getX(i), bn[0], t), b = lerp(nr.getY(i), bn[1], t), c = lerp(nr.getZ(i), bn[2], t), l = Math.hypot(a, b, c); nr.setXYZ(i, a / l, b / l, c / l);
  }
  const m = new THREE.Mesh(g, groundMaterial(new THREE.MeshToonMaterial({ gradientMap: ramp() }), { off: SEA, key: 'zone' })); m.receiveShadow = true; m.name = 'ground-' + z.id;
  const group = new THREE.Group(); group.name = 'groundGroup-' + z.id; group.visible = false; group.add(m);
  const sc = makeScatter(field, ramp); group.add(sc.group);
  // the scatter fills on the zone's first draw too, when the rocks, markers and colliders of the zone are all in place (islandMain builds them after this call)
  // F2 (P4 L7): filling the scatter on the first draw cost time at the zone change. group.prep(ms) does it ahead when the game is idle (islandMain.js); O1: the ground has no
  // texture to paint any more (groundLook.js), so prep is the scatter only
  const fillNow = () => {
    if (sc.filled) return;
    const markers = []; group.parent?.children.forEach(o => { if (o.isMesh && o.geometry?.type === 'RingGeometry') markers.push([o.position.x, o.position.z]); });
    // N1: the island's colliders are one list; only the zone's own matter
    sc.fill({ height: groundHeight, sea: SEA, colliders: colliders.filter(c => c.x > z.rect[0] - 24 && c.x < z.rect[2] + 24 && c.z > z.rect[1] - 24 && c.z < z.rect[3] + 24).map(c => ({ x: c.x, z: c.z, r: c.r, h: c.h })), markers, seed: seedOf(z.id) });
  };
  m.onBeforeRender = () => fillNow();
  group.prep = () => { fillNow(); return sc.filled; };
  group.ready = () => sc.filled;
  return group;
}
