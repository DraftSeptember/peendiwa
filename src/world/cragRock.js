// R1: the limestone crag faces of Canopy Crags (and the rappel wall in Azure), sculpted in code. A cragFace is a slab, not a pillar: a broad flat front that looks out over the
// climbing floor, built as a stack of horizontal strata bands (each leaning a little, each a little in or out of the one below: the ledges between them), cut across into big flat
// blocks by vertical joints (a step, a groove, or a narrow rib/tufa), with a few roofs where one band juts out over a recessed one, a flat grassy rim and rockfall at the foot.
// Everything is flat-shaded quads (two triangles each), so the toon shader and the outline read big facets, and the same seed always gives the same rock.
// The slab is an indexed mesh with position / normal / colour (as world/karst.js pillar(): it merges with it and the lead routes lay on it, world/gen/leadFaces.js).
import * as THREE from 'three';
import { C } from '../config.js';
import { hash } from './noise.js';
import { stream } from './gen/rng.js';

const LIP = 0.45;                  // the height of the sloping strip between two bands: a ledge, or the underside of a roof
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const q05 = v => Math.round(v * 20) / 20;

// o: { x, z, y0, H, W, yaw, seed, ground(x, z), corridors: [[u, half width]] (route lines: kept smooth, no roofs), tilt (rad, + leans out over the foot), roofs (count), avoid(x, z, r) (rockfall keeps clear) }
// -> { g (BufferGeometry), cores: [{ x, z, r }] (circles inside the rock, for the walk collision), tris }
export function cragFace(o) {
  const { x: cx, z: cz, y0, H, W, yaw, ground, corridors = [], tilt = 0, roofs = 1, avoid = () => false } = o, rnd = stream(o.seed, 'cragFace');
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
  const R = W / 2, hw = R * 1.04, Zf = 0.92 * R, D = 0.55 * R, yTop = y0 + H, tk = Math.tan(tilt);
  const wx = (lx, lz) => cx + rx * lx + fx * lz, wz = (lx, lz) => cz + rz * lx + fz * lz;
  const near = (a, b) => corridors.some(([u, h]) => a < u + h && b > u - h);   // does [a, b] touch a route line

  // the ground along the foot of the front: the first band covers it
  let gLo = 1e9, gHi = -1e9;
  for (let i = 0; i <= 14; i++) { const lx = -hw + 2 * hw * i / 14, g = ground(wx(lx, Zf + 0.6), wz(lx, Zf + 0.6)); gLo = Math.min(gLo, g); gHi = Math.max(gHi, g); }
  const yS = Math.max(y0 + 0.8, gLo - 0.7);

  // ---- the strata bands, bottom to top (the top one stops short of the crest: the crest is a row of its own, higher or lower block by block)
  const bands = []; let y = yS;
  { const t = Math.max(2.4, gHi + 1.6 - yS); bands.push({ yb: y, yt: y + t }); y += t + LIP; }
  const yCap = yTop - 1.8;
  while (yCap - y > 3.4) { let t = Math.min(rnd() < 0.3 ? 1.3 + 0.7 * rnd() : 2.6 + 2.4 * rnd(), yCap - y); if (yCap - (y + t + LIP) < 2.2) t = yCap - y; bands.push({ yb: y, yt: y + t }); y += t + LIP; }
  const nB = bands.length; let prevTop = 0;
  bands.forEach((b, i) => {
    const t = b.yt - b.yb; b.t = t; b.tone = rnd();
    b.lean = i === 0 ? 0 : (rnd() - 0.35) * 0.16;
    if (i === 0) b.off = 0;
    else { const ledge = rnd() < 0.5; b.off = clamp(prevTop * 0.6 + (ledge ? -(0.3 + 0.5 * rnd()) : 0.3 * rnd()), -0.7, 0.7); }
    let top = b.off + b.lean * t;
    if (Math.abs(top) > 0.7) { top = Math.sign(top) * 0.5; b.lean = (top - b.off) / t; }
    prevTop = top;
    b.ramp = i === 0 ? 0.15 : i === 1 ? 0.5 : 1;
    b.dip = (rnd() - 0.5) * 0.024;   // the strata lie a hair off level
    // ends and back: a different outline for every band (so the sides are faceted too)
    b.sh = [0.93 + 0.1 * rnd(), 0.93 + 0.1 * rnd()]; b.ez = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]; b.bz = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
  });

  // ---- the blocks (cut by the joints). Every joint is a crack in some bands only: where it is not, the blocks on both sides of it are one face
  // the route lines are panels of their own: a joint on each side of them; the rest of the width is cut at random (wider blocks, so a face reads big)
  const joints = []; {
    const xs = []; for (const [u, h] of corridors) for (const e of [u - h, u + h]) if (e > -hw + 1.2 && e < hw - 1.2) xs.push(e);
    for (let n = 0, x = -hw + 2.4 + 2.2 * rnd(); x < hw - 2.4 && n < 30; n++, x += 3.2 + 2.8 * rnd()) if (!corridors.some(([u, h]) => x > u - h - 1.6 && x < u + h + 1.6)) xs.push(x);
    xs.sort((a, b) => a - b).forEach(x => { if (!joints.length || x - joints[joints.length - 1].bx > 1.5) joints.push({ bx: x }); });
  }
  joints.forEach(j => {
    const inLine = j.edge = corridors.some(([u, h]) => Math.abs(Math.abs(j.bx - u) - h) < 0.01), r = rnd();
    j.type = r < 0.4 || inLine && r < 0.8 ? 'step' : r < 0.75 ? 'groove' : 'rib';
    j.jw = j.type === 'step' ? 0.12 : j.type === 'groove' ? 0.2 : 0.3;
    j.k = (inLine ? 0.4 : 1) * (0.25 + 0.3 * rnd());
    j.s = bands.map(() => (rnd() < 0.3 ? 0 : 0.6 + 0.4 * rnd()));   // 0: no crack here, the two blocks are one
  });
  const edges = [-hw, ...joints.map(j => j.bx), hw], nBl = edges.length - 1, blocks = [];
  for (let j = 0; j < nBl; j++) {
    const a = edges[j], b = edges[j + 1], cf = near(a, b) ? 0.3 : 1, ob = (rnd() - 0.5) * 1.3;
    blocks.push({ a, b, xa: j ? a + joints[j - 1].jw : a, xb: j < nBl - 1 ? b - joints[j].jw : b, cf,
      bd: bands.map(s => ({ off: q05(cf * s.ramp * (ob + (rnd() - 0.5) * 0.6)), slope: q05(cf * s.ramp * (rnd() - 0.5) * 0.7), lean: cf * s.ramp * (rnd() - 0.5) * 0.08, dy: (rnd() - 0.5) * 0.2, ref: 0 })) });
  }
  for (let b = 0; b < nB; b++) {   // one face over a run of blocks with no crack between them
    for (let j = 0; j < nBl; j++) blocks[j].bd[b].ref = (blocks[j].xa + blocks[j].xb) / 2;
    let j = 0; while (j < nBl) { let k = j; while (k + 1 < nBl && joints[k].s[b] === 0 && !joints[k].edge) k++; for (let m = j + 1; m <= k; m++) Object.assign(blocks[m].bd[b], { off: blocks[j].bd[b].off, slope: blocks[j].bd[b].slope, lean: blocks[j].bd[b].lean, dy: blocks[j].bd[b].dy, ref: (blocks[j].xa + blocks[k].xb) / 2 }); blocks[j].bd[b].ref = (blocks[j].xa + blocks[k].xb) / 2; j = k + 1; }
  }
  // roofs: one band juts out over the one under it, over a block that is off every route line, well above the heads of the walkers
  for (let n = 0, tries = 0; n < roofs && tries < 200; tries++) {
    const k = 1 + Math.floor(rnd() * (nB - 3)), j = Math.floor(rnd() * nBl), bl = blocks[j];
    if (bands[k].yb < gHi + 4.5 || near(bl.a + 0.1, bl.b - 0.1) || bl.b - bl.a < 1.5) continue;
    for (const m of [j, j + 1 < nBl && !near(blocks[j + 1].a + 0.1, blocks[j + 1].b - 0.1) && rnd() < 0.6 ? j + 1 : -1]) if (m >= 0) { const B = blocks[m]; B.bd[k].off -= 0.55; B.bd[k + 1].off += 1.1; if (k + 2 < nB) B.bd[k + 2].off += 0.5; B.roof = [...(B.roof || []), k]; }
    n++;
  }
  // the front of block j at x, bottom or top of band b: [depth, height shift]
  const dipAt = (b, x) => bands[b].dip * x;
  const zAt = (j, x, b, top) => { const B = bands[b], d = blocks[j].bd[b], k = blocks[j].cf < 1 ? 0.35 : 1; return Zf + k * (B.off + (top ? B.lean * B.t : 0)) + d.off + (top ? d.lean * B.t : 0) + d.slope * (x - d.ref); };   // (a route's own panel: the ledges and leans of the strata are a third as deep)
  const yAt = (j, x, b) => blocks[j].bd[b].dy + dipAt(b, x);

  // ---- the ring of one row: the front (left to right), the right end, the back (right to left), the left end. [lx, lz, dy]
  const ring = (b, top) => {
    const B = bands[b], P = [], at = (j, x) => [x, zAt(j, x, b, top), yAt(j, x, b)];
    for (let j = 0; j < nBl; j++) {
      const bl = blocks[j];
      if (j) {   // the joint on the left of this block, between the last vertex of block j-1 and the first of block j
        const J = joints[j - 1], l = at(j - 1, J.bx - J.jw), r = at(j, J.bx + J.jw), s = J.s[b] * J.k * B.ramp;
        P.push(l);
        if (J.type === 'groove' && s > 0) P.push([J.bx, Math.min(l[1], r[1]) - 0.15 - s * 1.1, (l[2] + r[2]) / 2]);
        else if (J.type === 'rib' && s > 0) P.push([J.bx, Math.max(l[1], r[1]) + 0.05 + s * 0.9, (l[2] + r[2]) / 2]);
        else if (J.type !== 'step') P.push([J.bx, (l[1] + r[1]) / 2, (l[2] + r[2]) / 2]);   // a joint that is not cracked here: a vertex on the plane (every row has the same number)
        P.push(r);
      } else P.push(at(j, bl.xa));
      if (j === nBl - 1) P.push(at(j, bl.xb));
    }
    const F = P.length, zR = P[F - 1][1], zL = P[0][1], s0 = B.sh[0], s1 = B.sh[1], dp = x => dipAt(b, x);
    P.push([hw + 0.7 * s0, zR - 0.28 * (Zf + D) + B.ez[0], dp(hw)], [hw * 0.98, -D * 0.55 + B.ez[1], dp(hw)]);
    P.push([hw * 0.68 * s0, -D + B.bz[0], dp(hw * 0.7)], [hw * 0.24, -D - 0.5 + B.bz[1], dp(hw * 0.2)], [-hw * 0.24, -D - 0.5 + B.bz[2], dp(-hw * 0.2)], [-hw * 0.68 * s1, -D + B.bz[0] * 0.6, dp(-hw * 0.7)]);
    P.push([-hw * 0.98, -D * 0.55 + B.ez[2], dp(-hw)], [-hw - 0.7 * s1, zL - 0.28 * (Zf + D) + B.ez[3], dp(-hw)]);
    P.front = F;
    return P;
  };
  // rows { y, b, P }: the first is buried (the foot of band 0 straight down); each band has a bottom and a top row; the crest row last (a bevel in, then the flat top, higher or lower block by block)
  const rows = [], trend = yy => tk * (Math.max(yy, yS) - yS);
  const push = (yy, b, top, inset = 0, crest = false) => {
    let P = ring(b, top); const F = P.front, mx = P.reduce((s, p) => s + p[0], 0) / P.length, mz = P.reduce((s, p) => s + p[1], 0) / P.length;
    P = P.map(([lx, lz, dy], i) => { const d = Math.hypot(lx - mx, lz - mz) || 1, u = crest ? 1.5 * hash(i * 2.3, o.seed.length * 1.1 + 0.5) * (i < F ? (near(lx - 0.6, lx + 0.6) ? 0.3 : 1) : 0.6) : 0; return [lx - (lx - mx) / d * inset, lz - (lz - mz) / d * inset + trend(yy), dy - u]; }); P.front = F; rows.push({ y: yy, b, P });
  };
  push(y0, 0, false); bands.forEach((B, b) => { push(B.yb, b, false); push(B.yt, b, true); });
  push(yTop, nB - 1, true, 0.5, true);
  const nP = rows[0].P.length, nF = rows[0].P.front;

  // ---- the faces: two flat triangles to each quad of the stack (own corners each: flat shading; the index is only the order)
  const pos = [], nor = [], col = [], V3 = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3(), cc = new THREE.Color();
  const [LI, SH, ST, MD, ML] = ['lime', 'limeShade', 'stain', 'leafDark', 'leaf'].map(k => new THREE.Color(C.pal[k]));
  // one triangle; `out` (optional): a point it must face away from (the winding is turned if it does not); paint(ny) gives the colour
  function tri(A, B, Cc, paint, out) {
    V3[0].set(...A); V3[1].set(...B); V3[2].set(...Cc); e1.subVectors(V3[1], V3[0]); e2.subVectors(V3[2], V3[0]); nn.crossVectors(e1, e2); if (nn.lengthSq() < 1e-10) return;
    if (out && nn.dot(e1.set((A[0] + B[0] + Cc[0]) / 3 - out[0], (A[1] + B[1] + Cc[1]) / 3 - out[1], (A[2] + B[2] + Cc[2]) / 3 - out[2])) < 0) { V3[1].set(...Cc); V3[2].set(...B); nn.negate(); }
    nn.normalize(); const k = paint(nn.y);
    for (const v of V3) { pos.push(v.x, v.y, v.z); nor.push(nn.x, nn.y, nn.z); col.push(k.r, k.g, k.b); }
  }
  const skin = (ny, cy, gx, gz, b, i, r, under) => {   // the colour of a face of the stack
    const B = bands[b], h = hash(i * 1.7 + r * 3.1, 0.37);
    cc.copy(LI).lerp(SH, 0.12 + 0.3 * B.tone);
    if (ny < -0.3) cc.copy(SH).lerp(ST, 0.35 + 0.25 * h);
    else if (ny > 0.55) cc.lerp(h > 0.6 ? ML : MD, h > 0.6 ? 0.5 : 0.3);   // grass or moss on some ledges
    else if (hash(i * 5.3, o.seed.length * 0.7) > 0.8 && r > 2) cc.lerp(ST, 0.3);   // a water streak: the same stripe up the whole face
    if (under) cc.lerp(ST, 0.35);
    const gh = ground(gx, gz); if (cy < gh + 0.8) cc.lerp(MD, 0.5 * (1 - clamp((cy - gh) / 0.8, 0, 1)));   // moss at the foot
    return cc;
  };
  const world = (row, n) => [wx(row.P[n][0], row.P[n][1]), row.y + row.P[n][2], wz(row.P[n][0], row.P[n][1])];
  for (let r = 0; r + 1 < rows.length; r++) {
    const A = rows[r], Bw = rows[r + 1];
    for (let i = 0; i < nP; i++) {
      const k = (i + 1) % nP, a = world(A, i), b = world(A, k), c = world(Bw, k), d = world(Bw, i);
      const cy = (a[1] + c[1]) / 2, gx = (a[0] + c[0]) / 2, gz = (a[2] + c[2]) / 2, lip = A.b !== Bw.b, x = A.P[i][0];
      const under = lip && i < nF && blocks.some(bl => bl.roof?.includes(A.b) && x >= bl.a - 0.05 && x <= bl.b + 0.05);
      const paint = ny => skin(ny, cy, gx, gz, A.b, i, r, under);
      tri(a, b, c, paint); tri(a, c, d, paint);
    }
  }
  // the flat top: a fan round the middle of the last ring, the grass of the rim
  { const T = rows[rows.length - 1], mx = T.P.reduce((s, p) => s + p[0], 0) / nP, mz = T.P.reduce((s, p) => s + p[1], 0) / nP, mid = [wx(mx, mz), T.y - 0.7, wz(mx, mz)], up = [mid[0], T.y - 10, mid[2]];
    for (let i = 0; i < nP; i++) tri(mid, world(T, (i + 1) % nP), world(T, i), () => ML, up); }
  // and a floor under it (where the ground falls away from the foot, as at the west end of crags-w, you see it from below)
  { const T = rows[0], mx = T.P.reduce((s, p) => s + p[0], 0) / nP, mz = T.P.reduce((s, p) => s + p[1], 0) / nP, mid = [wx(mx, mz), T.y, wz(mx, mz)], dn = [mid[0], T.y + 10, mid[2]];
    for (let i = 0; i < nP; i++) tri(mid, world(T, i), world(T, (i + 1) % nP), () => MD, dn); }
  const bodyTris = pos.length / 9;

  // ---- rockfall: a few blocks at the foot, off the route lines and whatever else `avoid` keeps clear
  const chunks = [], nCh = Math.round(6 + 4 * rnd());
  for (let n = 0, tries = 0; n < nCh && tries < 80; tries++) {
    const lx = (rnd() * 2 - 1) * (hw + 1.8), front = rnd() < 0.8, lz = front ? Zf + 0.7 + 1.5 * rnd() : -D - 1 - rnd(), sz = 0.7 + 0.5 * rnd(), qx = wx(lx, lz), qz = wz(lx, lz);
    const c = { x: qx, z: qz, s: sz, a: rnd() * Math.PI, h: 0.6 + 0.4 * rnd(), w: 0.6 + 0.5 * rnd(), k: [0, 1, 2, 3, 4, 5, 6, 7].map(() => 0.85 + 0.3 * rnd()), moss: rnd() < 0.4 };
    if (corridors.some(([u, h]) => Math.abs(lx - u) < h + 1.5) || avoid(qx, qz, sz) || chunks.some(q => Math.hypot(q.x - qx, q.z - qz) < 1.6)) continue;
    chunks.push(c); n++;
  }
  for (const c of chunks) {
    const gy = ground(c.x, c.z), ca = Math.cos(c.a), sa = Math.sin(c.a), pt = (sx, top, sz2, m) => { const ex = sx * c.w * c.k[m] * 0.5, ez = sz2 * c.s * c.k[m] * 0.5; return [c.x + ca * ex - sa * ez, gy - 0.2 + (top ? c.h * c.k[m] : 0), c.z + sa * ex + ca * ez]; };
    const V = [pt(-1, 0, -1, 0), pt(1, 0, -1, 1), pt(1, 0, 1, 2), pt(-1, 0, 1, 3), pt(-0.6, 1, -0.6, 4), pt(0.6, 1, -0.7, 5), pt(0.7, 1, 0.6, 6), pt(-0.7, 1, 0.7, 7)], mid = [c.x, gy + c.h * 0.4, c.z];
    const paint = ny => (ny > 0.5 ? ML : c.moss ? MD : LI);
    for (const [a, b, c2, d] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]) { tri(V[a], V[b], V[c2], paint, mid); tri(V[a], V[c2], V[d], paint, mid); }
  }
  const g = new THREE.BufferGeometry(), n = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(Array.from({ length: n }, (_, i) => i));   // every face has its own corners (flat shading), the index is just the order
  g.userData = { bodyTris, chunks: chunks.length, bands: nB, roofs: blocks.filter(b => b.roof).length, joints: joints.map(j => j.type) };
  // circles inside the slab for the walk collision (the foot of the rock is covered by islandCliffs.js bulges())
  const zm = (Zf - D) / 2, rc = 0.8 * (Zf + D) / 2, cores = [];
  const nC = Math.max(1, Math.ceil((2 * (hw - rc)) / (rc * 1.1)) + 1);   // as few circles as cover the middle, the ends of the first and last just inside the slab
  for (let n = 0; n < nC; n++) { const lx = nC === 1 ? 0 : -(hw - rc) + 2 * (hw - rc) * n / (nC - 1); cores.push({ x: wx(lx, zm), z: wz(lx, zm), r: rc }); }
  return { g, cores, tris: n / 3 };
}
