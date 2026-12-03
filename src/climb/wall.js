// A climbable face: a raycast grid over the boulder mesh (surface point + normal at face coords u,y), the holds placed on it, a crash pad.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from '../render/toon.js';
import { C } from '../config.js';
import { PROBLEMS, HOLD_COL } from './problems.js';

const STEP = 0.14;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _bx = new THREE.Vector3(), _by = new THREE.Vector3();

// hold silhouettes in the hold frame (x right, y wall-up, z out of the wall). Every shape is a solid, closed form that sits ON the rock:
// its back is buried ~0.08 m, its front reaches DEPTH (the grip surface). No scaling hacks, so the contact point equals the drawn form.
const ell = (sx, sy, sz, x, y, z, col, w = 10, h = 6) => { const g = new THREE.SphereGeometry(1, w, h); g.scale(sx, sy, sz); g.translate(x, y, z); return tint(g, col); };
function tint(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
// box whose front edge is bevelled on the +y side (kTop = share of the front depth cut away there)
function slab(sx, sy, sz, x, y, z, col, kTop) { const g = new THREE.BoxGeometry(sx, sy, sz); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0 && p.getY(i) > 0) p.setZ(i, sz / 2 * (1 - kTop)); g.translate(x, y, z); return tint(g, col); }
// contact shadow: a flat dark ellipse just proud of the rock, pushed down and away from the sun, so the hold stands off the wall instead of being a sticker
const CONTACT = '#8d897a';
const shadow = (rx, ry, ox = 0.022, oy = -0.03) => { const g = new THREE.CircleGeometry(1, 14); g.scale(rx, ry, 1); g.translate(ox, oy, 0.012); return tint(g, CONTACT); };
// hold material: unsnapped vertex colours + a lit band (faces turned up / to the sun) and a shade band (faces turned down / away) with hard edges, both from the view-space normal.
// A face looking straight at the camera (hs about 0.45) stays the base colour; the thresholds bring the bands in on the dome, the lip and the underside.
let HOLDMAT = null;
function holdMat() {
  if (HOLDMAT) return HOLDMAT;
  HOLDMAT = toon('#ffffff', { vertexColors: true });
  HOLDMAT.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 { float hs = dot(normalize(vNormal), normalize(vec3(-0.7, 0.55, 0.45)));
   float lit = smoothstep(0.6, 0.66, hs), dark = 1.0 - smoothstep(0.16, 0.22, hs);
   diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.42 * lit);
   diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.6, 0.7), dark); }`);
  };
  HOLDMAT.customProgramCacheKey = () => 'g7-hold';
  return HOLDMAT;
}
const SHAPES = {
  // jug: fat bucket with a thick light lip across the top
  jug: h => { const k = h.rest ? 1.75 : 1; return [shadow(0.2 * k, 0.15), ell(0.17 * k, 0.12, 0.11, 0, 0, 0.04, HOLD_COL.jug, 12, 7), ell(0.15 * k, 0.05, 0.07, 0, 0.075, 0.085, '#f2b441', 10, 6)]; },
  // tufa: long vertical round rib with knuckle ends
  tufa: () => { const g = new THREE.CylinderGeometry(0.058, 0.07, 0.5, 8, 1); g.scale(1, 1, 1.25); g.translate(0, 0, 0.03); return [shadow(0.1, 0.3, 0.025, -0.02), tint(g, HOLD_COL.tufa), ell(0.075, 0.075, 0.09, 0, 0.26, 0.03, HOLD_COL.tufa, 8, 5), ell(0.085, 0.085, 0.1, 0, -0.26, 0.03, HOLD_COL.tufa, 8, 5)]; },
  // pocket: thick pale rim round a dark hole
  pocket: () => { const t = new THREE.TorusGeometry(0.115, 0.048, 7, 16); t.scale(1, 0.9, 1.15); t.translate(0, 0, 0.02); const d = new THREE.CircleGeometry(0.12, 16); d.scale(1, 0.92, 1); d.translate(0, 0, 0.034); return [shadow(0.17, 0.16), tint(t, HOLD_COL.pocket), tint(d, '#6b4f3a')]; },
  // pinch: thin vertical fin, blade-shaped (deep at the bottom, tapering up)
  pinch: () => [shadow(0.052, 0.235, 0.022, -0.02), slab(0.075, 0.42, 0.2, 0, 0, 0.03, HOLD_COL.pinch, 0.7)],
  // sloper: broad low dome
  sloper: () => { const g = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2); g.rotateX(Math.PI / 2); g.scale(0.26, 0.2, 0.11); g.translate(0, 0, -0.02); return [shadow(0.29, 0.22), tint(g, HOLD_COL.sloper), ell(0.14, 0.075, 0.03, -0.07, 0.075, 0.062, '#79b07a', 8, 5)]; },
  // crimp: thin horizontal flat edge with a sloping top
  crimp: () => [shadow(0.24, 0.07, 0.02, -0.03), slab(0.42, 0.065, 0.16, 0, 0, 0.01, HOLD_COL.crimp, 0.55)],
};
// half sizes (m) of the drawn hold along its side and up axes, shadow disc excluded: the HUD uses them to keep cards and the rope off holds within reach
const HALF = { jug: [0.17, 0.13], tufa: [0.085, 0.3], pocket: [0.165, 0.15], pinch: [0.075, 0.22], sloper: [0.26, 0.2], crimp: [0.21, 0.07] };
export const holdHalf = (h, o = [0, 0]) => { o[0] = HALF[h.type][0] * (h.type === 'jug' && h.rest ? 1.75 : 1); o[1] = HALF[h.type][1]; return o; };
const DEPTH = { jug: 0.15, tufa: 0.125, pocket: 0.075, pinch: 0.13, sloper: 0.09, crimp: 0.09 };

// front-most surface under every grid point, by rasterising the front-facing triangles in boulder space (x = u, z = depth)
function faceGrid(geo, P, { nu, ny, hw, y0, du, dy, base, right, front }) {
  const p = geo.attributes.position, ix = geo.index.array, Z = new Float32Array(nu * ny).fill(-Infinity);
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2], ax = p.getX(a), ay = p.getY(a), bx = p.getX(b), by = p.getY(b), cx = p.getX(c), cy = p.getY(c), area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (area <= 1e-10) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + hw) / du - 1e-6)), i1 = Math.min(nu - 1, Math.floor((Math.max(ax, bx, cx) + hw) / du + 1e-6));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / dy - 1e-6)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / dy + 1e-6));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = -hw + i * du, y = y0 + j * dy, wa = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area, wb = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area, wc = 1 - wa - wb;
      if (wa < -1e-5 || wb < -1e-5 || wc < -1e-5) continue;
      const z = wa * p.getZ(a) + wb * p.getZ(b) + wc * p.getZ(c); if (z > Z[j * nu + i]) Z[j * nu + i] = z;
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) {
    const u = -hw + i * du, z = Z[j * nu + i] === -Infinity ? 0 : Z[j * nu + i], k = (j * nu + i) * 3;
    P[k] = base.x + right.x * u + front.x * z; P[k + 1] = base.y + y0 + j * dy; P[k + 2] = base.z + right.z * u + front.z * z;
  }
}

export function makeWall(b, groundHeight) {
  const mesh = b.mesh, right = new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw)), front = b.front, base = mesh.position;
  mesh.updateMatrixWorld();
  const hw = b.w / 2 * 0.8, y0 = 0.15, y1 = b.h - 0.2, nu = Math.round(2 * hw / STEP) + 1, ny = Math.round((y1 - y0) / STEP) + 1;
  const du = 2 * hw / (nu - 1), dy = (y1 - y0) / (ny - 1);
  const P = new Float32Array(nu * ny * 3), N = new Float32Array(nu * ny * 3), rc = new THREE.Raycaster(), org = new THREE.Vector3(), dir = front.clone().negate();
  if (b.sector) faceGrid(mesh.geometry, P, { nu, ny, hw, y0, du, dy, base, right, front }); // generated boulders: same surface, no per-ray pass over every triangle
  else for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) {
    const u = -hw + i * du, y = y0 + j * dy;
    org.copy(base).addScaledVector(right, u).addScaledVector(front, 9); org.y = base.y + y;
    rc.set(org, dir); const hit = rc.intersectObject(mesh, false)[0], k = (j * nu + i) * 3;
    if (hit) { P[k] = hit.point.x; P[k + 1] = hit.point.y; P[k + 2] = hit.point.z; }
    else { P[k] = org.x - front.x * 9; P[k + 1] = org.y; P[k + 2] = org.z - front.z * 9; }
  }
  const pt = (i, j, o) => { const k = (Math.min(ny - 1, Math.max(0, j)) * nu + Math.min(nu - 1, Math.max(0, i))) * 3; return o.set(P[k], P[k + 1], P[k + 2]); };
  const a = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3();
  for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) {
    a.subVectors(pt(i + 1, j, c), pt(i - 1, j, d)); e.subVectors(pt(i, j + 1, c), pt(i, j - 1, d)); a.cross(e).normalize(); const k = (j * nu + i) * 3; N[k] = a.x; N[k + 1] = a.y; N[k + 2] = a.z;
  }
  const UP = new THREE.Vector3(0, 1, 0), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
  const wall = {
    b, id: b.id, right, front, base, hw, y0, y1, h: b.h, holds: [], group: new THREE.Group(),
    // surface at face coords -> o = {p, n, t}; clamped to the grid
    surf(u, y, o) {
      const fu = Math.min(nu - 1.001, Math.max(0, (u + hw) / du)), fy = Math.min(ny - 1.001, Math.max(0, (y - y0) / dy)), i = Math.floor(fu), j = Math.floor(fy), tu = fu - i, ty = fy - j;
      const g = (arr, out, ii, jj) => { const k = (jj * nu + ii) * 3; return out.set(arr[k], arr[k + 1], arr[k + 2]); };
      const mix = (arr, out) => { out.set(0, 0, 0); out.addScaledVector(g(arr, v1, i, j), (1 - tu) * (1 - ty)).addScaledVector(g(arr, v2, i + 1, j), tu * (1 - ty)).addScaledVector(g(arr, v3, i, j + 1), (1 - tu) * ty).addScaledVector(g(arr, v4, i + 1, j + 1), tu * ty); return out; };
      mix(P, o.p); mix(N, o.n).normalize();
      // extrapolate past the grid edges along the tangent plane so far-off coords stay on the wall plane
      const ex = u - Math.min(hw, Math.max(-hw, u)), ey = y - Math.min(y1, Math.max(y0, y));
      if (ex || ey) { o.p.addScaledVector(right, ex).addScaledVector(UP, ey); }
      o.t.copy(UP).addScaledVector(o.n, -o.n.y).normalize(); return o;
    },
    uy(p, o = {}) { o.u = (p.x - base.x) * right.x + (p.z - base.z) * right.z; o.y = p.y - base.y; return o; },
    // signed clearance of world point p from the face (>0 outside). Used by ragdoll.
    clearance(p, o) { const q = wall.uy(p), cu = Math.min(hw, Math.max(-hw, q.u)), cy = Math.min(y1, Math.max(y0, q.y)); wall.surf(cu, cy, o); return o.p.distanceTo(p) * Math.sign(v1.subVectors(p, o.p).dot(o.n) || 1); },
  };
  // ---- holds
  const prob = b.holds ? b : PROBLEMS[b.id], o = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() }, geos = [];
  for (const h of prob.holds) {
    wall.surf(h.u, h.y, o);
    const hold = { i: h.i, type: h.type, rest: h.rest, wide: h.wide, u: h.u, y: h.y, pos: o.p.clone(), n: o.n.clone(), t: o.t.clone(), side: new THREE.Vector3().crossVectors(o.t, o.n).negate(), slots: !h.wide ? [[0, 0]] : (h.type === 'tufa' || h.type === 'pinch') ? [[0, -0.13], [0, 0.13]] : [[-0.13, 0], [0.13, 0]], depth: DEPTH[h.type] };
    wall.holds.push(hold);
    _bx.copy(hold.side).negate(); _by.copy(hold.t);   // right-handed basis (x = t cross n): a left-handed one flips the winding and the holds render inside-out
    _m.makeBasis(_bx, _by, hold.n).setPosition(hold.pos);
    for (const g of SHAPES[h.type](h)) { g.applyMatrix4(_m); geos.push(g); }
  }
  const hm = new THREE.Mesh(mergeGeometries(geos), holdMat()); hm.castShadow = false; hm.receiveShadow = false; hm.name = 'holds-' + b.id;
  wall.group.add(hm); wall.holdMesh = hm; hm.updateMatrixWorld(true);
  // grip point of a hold for a slot: 3 cm above the DRAWN surface under that slot (measured by ray, so the hand never floats or sinks whatever the shape: pocket hole, fin taper, dome edge)
  const rcH = new THREE.Raycaster(), ro = new THREE.Vector3(), rd = new THREE.Vector3();
  for (const hold of wall.holds) hold.sd = hold.slots.map(q => {
    ro.copy(hold.pos).addScaledVector(hold.side, q[0]).addScaledVector(hold.t, q[1]).addScaledVector(hold.n, 0.5); rd.copy(hold.n).negate(); rcH.set(ro, rd);
    const hit = rcH.intersectObject(hm, false)[0]; return hit ? (0.5 - hit.distance) : hold.depth;
  });
  wall.gripPos = (hold, slot, out) => { const si = hold.slots[slot] ? slot : 0, q = hold.slots[si]; return out.copy(hold.pos).addScaledVector(hold.side, q[0]).addScaledVector(hold.t, q[1]).addScaledVector(hold.n, hold.sd[si] + 0.03); };
  // ---- crash pad
  // size and place: a body let go falls roughly straight down from where it hangs, so the pad sits under the hang line of the route (hips about 1.1 m under the hand, standing off the rock by padHang),
  // reaches back to the foot of the rock, and stops padGap short of the walk marker. Width follows the holds' spread. Never larger than padMax.
  const K = C.climb, ref = wall.surf(0, 1.0, o).p.clone(), outAt = y => (wall.surf(0, y, o).p.x - ref.x) * front.x + (o.p.z - ref.z) * front.z;
  const hy = prob.holds.map(h => h.y), hu = prob.holds.map(h => h.u), yHi = Math.max(0.8, Math.max(...hy) - 1.1);
  let lo = 9, hi = -9; for (let k = 0; k <= 8; k++) { const q = outAt(Math.max(0.3, 0.7 + (yHi - 0.7) * k / 8)) + K.padHang; lo = Math.min(lo, q); hi = Math.max(hi, q); }
  const mk = b.marker ? (b.marker.x - ref.x) * front.x + (b.marker.z - ref.z) * front.z : 9, rock = outAt(0.25);
  let z1 = Math.min(hi + K.padMargin, mk - K.padGap), z0 = Math.max(rock, lo - K.padMargin);
  if (z1 - z0 < K.padSize[1]) z1 = Math.min(z0 + K.padSize[1], mk - K.padGap);
  z0 = Math.min(z0, z1 - K.padSize[1]); z0 = Math.max(z0, z1 - K.padMax[1]); if (z0 < rock - 0.4) z0 = rock - 0.4;   // base depth when the route is short, never more than padMax
  const uc = (Math.min(...hu) + Math.max(...hu)) / 2, PD = z1 - z0, PW = Math.min(K.padMax[0], Math.max(K.padSize[0], Math.max(...hu) - Math.min(...hu) + 1.8)), zc = (z0 + z1) / 2;
  const cx = ref.x + front.x * zc + right.x * uc, cz = ref.z + front.z * zc + right.z * uc, gh = groundHeight(cx, cz);
  const padGeo = new THREE.BoxGeometry(PW, C.climb.padH, PD), side = toon('#2fa3a0');
  if (b.sector) { // generated pads are vertex coloured so a sector's pads merge into one draw call
    const cl = [], a = new THREE.Color('#2fa3a0'), t = new THREE.Color('#f2b441'); for (let i = 0; i < padGeo.attributes.position.count; i++) { const c = padGeo.attributes.normal.getY(i) > 0.5 ? t : a; cl.push(c.r, c.g, c.b); }
    padGeo.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); padGeo.deleteAttribute('uv'); padGeo.clearGroups();
  }
  const pad = new THREE.Mesh(padGeo, b.sector ? toon('vc') : [side, side, toon('#f2b441'), side, side, side]);
  pad.position.set(cx, gh + C.climb.padH / 2 - 0.01, cz); pad.rotation.y = b.yaw; pad.castShadow = true; pad.receiveShadow = false; wall.group.add(pad);
  wall.pad = { x: cx, z: cz, hw: PW / 2, hd: PD / 2, top: gh + C.climb.padH - 0.01, mesh: pad };
  // floor under (x,z): pad top inside the pad, else terrain
  wall.floor = (x, z) => { const dx = x - cx, dz = z - cz, lu = dx * right.x + dz * right.z, lf = dx * front.x + dz * front.z; return (Math.abs(lu) < PW / 2 && Math.abs(lf) < PD / 2) ? Math.max(groundHeight(x, z), wall.pad.top) : groundHeight(x, z); };
  wall.onPad = (x, z) => wall.floor(x, z) > groundHeight(x, z) + 0.01;
  return wall;
}
