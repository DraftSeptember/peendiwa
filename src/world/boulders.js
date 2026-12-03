// Three climbing boulders. Front face = +Z in local space; faceFront(b) gives world pos/normal.
// The front face carries limestone character: facet terraces, tufa ridges, pockets and a feature under every route hold (problems.js).
import * as THREE from 'three';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { vnoise, smoothstep, rng } from './noise.js';
import { PROBLEMS } from '../climb/problems.js';

function profile(b, y) { // forward shear of the face at height y (m): slab leans back, overhangs lean out
  const a = Math.tan(b.angle * Math.PI / 180), k = b.kind;
  if (k === 'slab') return a * y;                                     // slab: top moves back
  if (k === 'overhang' || k === 'vertical' || k === 'tufaWall') return a * Math.max(0, y - 0.9) * 1.1;   // vertical, then up to 15 deg over
  const bulge = k === 'caveLip' ? 0.35 : k === 'prow' ? 0.15 : 0.25;
  return a * Math.max(0, y - 0.8) * 1.15 + bulge * Math.sin(Math.min(1, y / b.h) * Math.PI);   // roof bulge
}
const gauss = (dx, dy, sx, sy) => Math.exp(-(dx * dx) / (sx * sx) - (dy * dy) / (sy * sy));
// list of relief features in face coords (x from centre, y from base): {k:'bump'|'ridge', x, y, sx, sy, a}
function faceFeatures(b, seed) {
  const F = [], holds = (b.holds || PROBLEMS[b.id].holds), R = rng(Math.floor(seed * 100) + 7);
  for (const h of holds) {
    if (h.type === 'jug') F.push({ x: h.u, y: h.y, sx: h.rest ? 0.34 : 0.22, sy: 0.2, a: 0.07 });
    else if (h.type === 'tufa') F.push({ x: h.u, y: h.y, sx: 0.1, sy: 0.55, a: 0.1, wob: 1 });
    else if (h.type === 'pocket') F.push({ x: h.u, y: h.y, sx: 0.15, sy: 0.12, a: -0.12 });
    else if (h.type === 'pinch') F.push({ x: h.u, y: h.y, sx: 0.07, sy: 0.22, a: 0.08 });
    else if (h.type === 'sloper') F.push({ x: h.u, y: h.y, sx: 0.24, sy: 0.2, a: 0.06 });
    else if (h.type === 'crimp') F.push({ x: h.u, y: h.y, sx: 0.3, sy: 0.05, a: 0.06 });
  }
  const far = (x, y, m) => holds.every(h => Math.hypot(h.u - x, (h.y - y) * 0.8) > m);
  const hw = b.w / 2 * 0.78, nR = b.kind === 'overhang' || b.kind === 'tufaWall' ? 5 : 3, nP = b.kind === 'roof' || b.kind === 'caveLip' ? 9 : 6;
  for (let t = 0, n = 0; n < nR && t < 60; t++) { const x = (R() * 2 - 1) * hw, y = 0.8 + R() * (b.h - 1.8); if (far(x, y, 0.45)) { F.push({ x, y, sx: 0.09 + R() * 0.06, sy: 0.35 + R() * 0.35, a: 0.07 + R() * 0.05, wob: 1 }); n++; } }
  for (let t = 0, n = 0; n < nP && t < 80; t++) { const x = (R() * 2 - 1) * hw, y = 0.6 + R() * (b.h - 1.2); if (far(x, y, 0.5)) { F.push({ x, y, sx: 0.09 + R() * 0.06, sy: 0.07 + R() * 0.05, a: -(0.05 + R() * 0.05) }); n++; } }
  return F;
}
function field(b, F, seed, x, y) { // outward relief (m) at face coords
  let f = 0; const t = vnoise(x * 0.6 + seed, y * 0.55 + seed * 0.3) * 3.0, fl = Math.floor(t);
  f += (fl + smoothstep(0.62, 1.0, t - fl)) * (b.kind === 'slab' ? 0.04 : 0.012);   // facet terraces
  for (const q of F) {
    let dx = x - q.x; if (q.wob) dx -= 0.07 * Math.sin((y - q.y) * 2.6 + q.x * 7);
    const dy = y - q.y; let g = gauss(dx, dy, q.sx, q.sy);
    if (q.wob) g *= 1 - 0.25 * (vnoise(y * 3 + q.x * 5, 3) - 0.5);          // knobbly tufa
    f += q.a * g;
  }
  return f;
}
export function boulderGeo(b, seed) {
  const lite = !!b.sector; // generated boulders: fewer segments (sector triangle budget); hub mesh unchanged
  const g = lite ? new THREE.BoxGeometry(b.w, b.h, b.d, 21, 25, 5) : new THREE.BoxGeometry(b.w, b.h, b.d, 26, 30, 8);
  if (lite) { const bot = g.groups[3], ix = Array.from(g.index.array); ix.splice(bot.start, bot.count); g.setIndex(ix); g.clearGroups(); } // the bottom is buried
  const p = g.attributes.position, hx = b.w / 2, hy = b.h / 2, hz = b.d / 2, F = faceFeatures(b, seed);
  const col = new Float32Array(p.count * 3), tmp = new THREE.Color(), fld = new Float32Array(p.count);
  const cl = new THREE.Color(C.pal.lime), cs = new THREE.Color(C.pal.limeShade), cst = new THREE.Color(C.pal.stain), cg = new THREE.Color(C.pal.leafDark);
  for (let i = 0; i < p.count; i++) {
    let qx = p.getX(i) / hx, qy = p.getY(i) / hy, qz = p.getZ(i) / hz;
    const inf = Math.max(Math.abs(qx), Math.abs(qy), Math.abs(qz)), l2 = Math.hypot(qx, qy, qz) || 1;
    let k = 1 + (inf / l2 - 1) * 0.5;                 // round the box towards an ellipsoid
    // generated problems finish within 0.2-0.45 m of the top: keep the face standing up to there instead of curling away under the top hold
    if (lite) k += (1 - k) * 0.85 * smoothstep(0, 0.7, qz) * smoothstep(0, 0.6, qy) * (1 - smoothstep(0.75, 1, Math.abs(qx)));
    qx *= k; qy *= k; qz *= k;
    let x = qx * hx, y = (qy * hy) + hy, z = qz * hz;  // y from 0
    const side = qz > 0.5 ? 0.18 : 1;                 // keep the climbing face calm, carved by the field instead
    const n = (vnoise(x * 0.9 + seed, y * 0.9 + z) - 0.5) * 0.28 * side;
    x += n * 0.6 + (vnoise(y * 1.7 + seed, z) - 0.5) * 0.1 * side; z += n; y = Math.max(0, y + n * 0.3);
    const fw = smoothstep(0.55, 0.85, qz) * (1 - smoothstep(0.8, 0.97, Math.abs(qx))) * smoothstep(0.1, 0.5, y) * (1 - smoothstep(b.h - 0.5, b.h - 0.1, y));
    if (fw > 0) { const f = field(b, F, seed, x, y) * fw; z += f; fld[i] = f; }
    z += profile(b, y);
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), ny = nrm.getY(i);
    const streak = vnoise(x * 1.6 + seed, p.getZ(i) * 0.3) * 0.8 + vnoise(x * 4 + seed, 1.7) * 0.3;
    tmp.copy(cl).lerp(cs, smoothstep(-0.1, -0.75, ny) * 0.5);
    tmp.lerp(cst, smoothstep(0.5, 0.9, streak) * 0.45 * (0.5 + 0.5 * smoothstep(b.h, 0, y)));
    tmp.lerp(cst, smoothstep(0.7, 0, y) * 0.28);
    tmp.lerp(cst, smoothstep(-0.05, -0.1, fld[i]) * 0.85);                     // pocket interiors read dark
    if (ny > 0.75 && y > b.h * 0.7) tmp.lerp(cg, 0.7);   // moss/foliage cap on top
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
export function makeBoulders(groundHeight, defs = C.boulders, pal = 'rock') {
  const list = [];
  defs.forEach((b, i) => {
    const m = new THREE.Mesh(boulderGeo(b, b.geoSeed ?? i * 13.7), toon('vc', { pal }));
    const [x, z] = b.pos; m.position.set(x, groundHeight(x, z) - 0.15, z); m.rotation.y = b.yaw;
    m.castShadow = true; m.receiveShadow = false; m.updateMatrixWorld();   // no receive: the shadow map made saw-tooth streaks on the faces
    const f = new THREE.Vector3(Math.sin(b.yaw), 0, Math.cos(b.yaw)); // world front dir
    const marker = new THREE.Vector3(x + f.x * (b.d / 2 + 2.3), 0, z + f.z * (b.d / 2 + 2.3));
    marker.y = groundHeight(marker.x, marker.z);
    list.push({ ...b, mesh: m, front: f, marker });
  });
  return list;
}
// collision circles covering the base footprint
export function boulderColliders(list) {
  const out = [];
  for (const b of list) {
    const right = new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw));
    const n = Math.ceil(b.w / 1.6);
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1) - 0.5) * (b.w - 1.6);
      const r = b.d / 2 + 0.2;
      out.push({ x: b.pos[0] + right.x * t, z: b.pos[1] + right.z * t, r, h: b.h });
    }
  }
  return out;
}
