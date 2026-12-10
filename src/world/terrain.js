import * as THREE from 'three';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { fbm, vnoise, smoothstep, lerp } from './noise.js';
import { hubGates } from './gen/hub.js';   // P3

const [CX, CZ] = C.world.center, [CAX, CAZ] = C.world.camp;
let pads = [];
function raw(x, z) {
  let h = 1.0 + (fbm(x * 0.06, z * 0.06) - 0.5) * 0.8;
  h = lerp(h, 1.0, 1 - smoothstep(5, 10, Math.hypot(x - CAX, z - CAZ)));
  const shore = 27 + (fbm(x * 0.05, 5) - 0.5) * 8;
  h = lerp(h, 0, smoothstep(10, shore, z));
  h -= smoothstep(shore - 2, shore + 18, z) * 3;
  const d = Math.hypot(x - CX, z - CZ), mask = 1 - smoothstep(6, 26, z);
  h += smoothstep(33, 46, d) * mask * (5 + 9 * smoothstep(46, 64, d));
  if (d > 27) for (const g of hubGates()) { // a pass through the hills behind each gate
    const gx = g.pos[0] - CX, gz = g.pos[1] - CZ, l = Math.hypot(gx, gz), along = ((x - CX) * gx + (z - CZ) * gz) / l, off = Math.abs((x - CX) * gz - (z - CZ) * gx) / l;
    const k = smoothstep(28, 33, along) * (1 - smoothstep(3.5, 9, off));
    if (k > 0) h = lerp(h, Math.min(h, 1.0 + 4 * smoothstep(44, 62, along)), k);
  }
  return h;
}
export function setPads(list) { pads = list.map(b => ({ x: b.pos[0], z: b.pos[1], h: raw(b.pos[0], b.pos[1]), r: b.r || [5, 9] })); }   // r: [flat, blended out] radius
let other = null; // a sector's own ground function while the player is there
export function setGround(fn) { other = fn; }
export function groundHeight(x, z) {
  if (other) return other(x, z);
  let h = raw(x, z);
  for (const p of pads) h = lerp(h, p.h, 1 - smoothstep(p.r[0], p.r[1], Math.hypot(x - p.x, z - p.z)));
  return h;
}
export function distToPolys(x, z, polys) {
  let best = 1e9;
  for (const pl of polys) for (let i = 0; i < pl.length - 1; i++) {
    const [ax, az] = pl[i], [bx, bz] = pl[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
export function makeTerrain(trails) {
  const W = 140, X0 = -70, Z0 = -70, SX = 110, SZ = 94, DZ = 118; // z from -70 to 48
  const g = new THREE.PlaneGeometry(W, DZ, SX, SZ).rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), 0, p.getZ(i) + (Z0 + DZ / 2));
  for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const n = g.attributes.normal, c = new THREE.Color(), A = k => new THREE.Color(C.pal[k]);
  const leaf = A('leaf'), leafD = A('leafDark'), sand = A('sand'), dirt = A('dirt'), lime = A('lime'), shade = A('limeShade'), foam = new THREE.Color('#eef6ea'), wet = new THREE.Color('#d8c08f');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = n.getY(i);
    c.copy(leaf).lerp(leafD, smoothstep(0.35, 0.8, vnoise(x * 0.12 + 3, z * 0.12)) * 0.8);
    const tr = 1 - smoothstep(0.7, 1.6, distToPolys(x, z, trails)), camp = 1 - smoothstep(5, 8.5, Math.hypot(x - CAX, z - CAZ));
    const sandT = smoothstep(0.55, 0.2, y) + smoothstep(14, 18, z + (vnoise(x * 0.1, 7) - 0.5) * 5) * 0.9;
    c.lerp(sand, Math.min(1, sandT)); c.lerp(wet, smoothstep(0.18, -0.02, y) * 0.8);
    c.lerp(foam, smoothstep(0.1, -0.1, y) * smoothstep(-0.35, -0.1, y));
    c.lerp(dirt, Math.max(tr * 0.9, camp * 0.6));
    const rock = smoothstep(3, 8, y) * 0.8 + smoothstep(0.85, 0.5, ny) * smoothstep(2, 4, y);
    c.lerp(lime, Math.min(1, rock)); c.lerp(shade, smoothstep(0.7, 0.4, ny) * smoothstep(2, 5, y) * 0.5);
    if (y < -0.4) c.set('#9fc7a8');
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // L1 budget: faces that lie wholly under the opaque sea are never seen
  const ix = g.index.array, keep = []; for (let i = 0; i < ix.length; i += 3) if (Math.max(p.getY(ix[i]), p.getY(ix[i + 1]), p.getY(ix[i + 2])) > -0.6) keep.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(keep);
  const m = new THREE.Mesh(g, toon('vc')); m.receiveShadow = true;
  return m;
}
