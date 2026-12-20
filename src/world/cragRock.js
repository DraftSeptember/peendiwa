// R1: the limestone crag faces of Canopy Crags, sculpted in code. A cragFace is a slab, not a pillar: a broad flat front that looks out over the climbing floor, built as a stack of
// horizontal strata bands of unequal thickness (each leaning a little, each in or out of the one below by 0.2 - 0.8 m: the ledges between them, and the corners step), cut across into big
// flat blocks by vertical joints (a step, a groove, a rib; one big tufa column of its own), with roofs and shallow caves where one band juts out over a recessed one, a stepped crest
// (every block its own height, leaning back, grass hanging over the edge), and a talus of fallen blocks at the foot. Everything is flat-shaded (two triangles to a quad), so the toon
// shader and the outline read big facets, and the same seed always gives the same rock. The mesh is indexed with position / normal / colour (as world/karst.js pillar(): it merges with
// it, and the lead routes lay on it, world/gen/leadFaces.js).
import * as THREE from 'three';
// (no other imports: this file is a lazy chunk that the start chunk waits for at load, so it must not import anything out of the start chunk, or the two wait for each other for ever; config, hash and stream come in as `o.deps`)

const LIP = 0.45;                  // the height of the sloping strip between two bands: a ledge, or the underside of a roof
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const q05 = v => Math.round(v * 20) / 20;

// o: { deps: { C, hash, stream }, x, z, y0, H, W, yaw, seed, ground(x, z), corridors: [[u, half width]] (route lines: kept smooth, no roofs, no talus), tilt (rad, + leans out over the foot), roofs (count), avoid(x, z, r) (rubble keeps clear) }
// -> { g (BufferGeometry), cores: [{ x, z, r }] (circles inside the rock, for the walk collision), tris }
export function cragFace(o) {
  const { C, hash, stream } = o.deps, { x: cx, z: cz, y0, H, W, yaw, ground, corridors = [], tilt = 0, zpush = 0, roofs = 1, avoid = () => false } = o, rnd = stream(o.seed, 'cragFace');
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz, rz = -fx;
  const R = W / 2, hw = R * 1.04, Zf = 0.92 * R + zpush, D = 0.55 * R, yTop = y0 + H, tk = Math.tan(tilt);
  const wx = (lx, lz) => cx + rx * lx + fx * lz, wz = (lx, lz) => cz + rz * lx + fz * lz;
  const near = (a, b) => corridors.some(([u, h]) => a < u + h && b > u - h);   // does [a, b] touch a route line

  // the ground along the foot of the front: the first band covers it
  let gLo = 1e9, gHi = -1e9;
  for (let i = 0; i <= 14; i++) { const lx = -hw + 2 * hw * i / 14, g = ground(wx(lx, Zf + 0.6), wz(lx, Zf + 0.6)); gLo = Math.min(gLo, g); gHi = Math.max(gHi, g); }
  const yS = Math.max(y0 + 0.8, gLo - 0.7);

  // ---- the strata bands, bottom to top, of unequal thickness (the top one stops short of the crest: the crest is a row of its own)
  const bands = []; let y = yS;
  { const t = Math.max(2.4, gHi + 1.6 - yS); bands.push({ yb: y, yt: y + t }); y += t + LIP; }
  const yCap = yTop - 1.8;
  while (yCap - y > 3.4) { let t = Math.min(rnd() < 0.3 ? 1.3 + 0.7 * rnd() : 2.6 + 2.4 * rnd(), yCap - y); if (yCap - (y + t + LIP) < 2.2) t = yCap - y; bands.push({ yb: y, yt: y + t }); y += t + LIP; }
  const nB = bands.length; let prevTop = 0;
  bands.forEach((b, i) => {
    const t = b.yt - b.yb; b.t = t; b.tone = rnd();
    b.lean = i === 0 ? 0 : (rnd() - 0.35) * 0.16;
    if (i === 0) b.off = 0;
    else { const ledge = rnd() < 0.5; b.off = clamp(prevTop * 0.6 + (ledge ? -(0.3 + 0.5 * rnd()) : 0.3 * rnd()), -0.8, 0.8); }
    let top = b.off + b.lean * t;
    if (Math.abs(top) > 0.8) { top = Math.sign(top) * 0.5; b.lean = (top - b.off) / t; }
    prevTop = top;
    b.ramp = i === 0 ? 0.15 : i === 1 ? 0.5 : 1;
    // the ends and the back: a different outline for every band (the corners step in and out by 0.2 - 0.8 m, so no corner is one straight line)
    b.sh = [0.9 + 0.18 * rnd(), 0.9 + 0.18 * rnd()]; b.ez = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5, rnd() - 0.5].map(v => v * 1.5); b.bz = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5].map(v => v * 1.4);
    b.cx = [(rnd() - 0.4) * 1.2, (rnd() - 0.6) * 1.2];
  });
  const dip = (rnd() - 0.5) * 0.02;   // the strata lie a hair off level (one tilt for the whole cliff: the bands never cross)

  // ---- the joints: a pair on each side of every route line (a panel of its own), cracks at random, and one big tufa column off the lines
  const joints = []; {
    const xs = []; for (const [u, h] of corridors) for (const e of [u - h, u + h]) if (e > -hw + 1.2 && e < hw - 1.2) xs.push(e);
    for (let n = 0, x = -hw + 2.4 + 2.2 * rnd(); x < hw - 2.4 && n < 30; n++, x += 3.2 + 2.8 * rnd()) if (!corridors.some(([u, h]) => x > u - h - 1.6 && x < u + h + 1.6)) xs.push(x);
    xs.sort((a, b) => a - b).forEach(x => { if (!joints.length || x - joints[joints.length - 1].bx > 2.6) joints.push({ bx: x }); });
    let best = null, bd = 2.2;   // the tufa: the spot off the lines that is furthest from every joint and every line
    for (let x = -hw + 1.8; x <= hw - 1.8; x += 0.25) { if (corridors.some(([u, h]) => Math.abs(x - u) < h + 1)) continue; const d = Math.min(...joints.map(j => Math.abs(j.bx - x)), ...corridors.flatMap(([u, h]) => [Math.abs(x - u) - h])); if (d > bd) { bd = d; best = x; } }
    if (best !== null) { joints.push({ bx: best, tufa: true }); joints.sort((a, b) => a.bx - b.bx); }
  }
  joints.forEach(j => {
    const inLine = j.edge = corridors.some(([u, h]) => Math.abs(Math.abs(j.bx - u) - h) < 0.01), r = rnd();
    j.type = j.tufa ? 'rib' : r < 0.4 || inLine && r < 0.8 ? 'step' : r < 0.75 ? 'groove' : 'rib';
    j.jw = j.tufa ? 0.4 : j.type === 'step' ? 0.12 : j.type === 'groove' ? 0.2 : 0.3;
    j.k = j.tufa ? 1.3 : (inLine ? 0.4 : 1) * (0.25 + 0.3 * rnd());
    j.s = bands.map((_, b) => (j.tufa ? (b === 0 ? 0 : 1) : rnd() < 0.3 ? 0 : 0.6 + 0.4 * rnd()));   // 0: no crack here, the two blocks are one
  });
  const edges = [-hw, ...joints.map(j => j.bx), hw], nBl = edges.length - 1, blocks = [];
  for (let j = 0; j < nBl; j++) {
    const a = edges[j], b = edges[j + 1], cf = near(a, b) ? 0.3 : 1, ob = (rnd() - 0.5) * 1.3;
    blocks.push({ a, b, xa: j ? a + joints[j - 1].jw : a, xb: j < nBl - 1 ? b - joints[j].jw : b, cf,
      bd: bands.map(s => ({ off: q05(cf * s.ramp * (ob + (rnd() - 0.5) * 0.6)), slope: q05(cf * s.ramp * (rnd() - 0.5) * 0.7), lean: cf * s.ramp * (rnd() - 0.5) * 0.08, dy: (rnd() - 0.5) * 0.14, ref: 0 })) });
  }
  for (let b = 0; b < nB; b++) {   // one face over a run of blocks with no crack between them
    for (let j = 0; j < nBl; j++) blocks[j].bd[b].ref = (blocks[j].xa + blocks[j].xb) / 2;
    let j = 0; while (j < nBl) { let k = j; while (k + 1 < nBl && joints[k].s[b] === 0 && !joints[k].edge) k++; for (let m = j + 1; m <= k; m++) Object.assign(blocks[m].bd[b], { off: blocks[j].bd[b].off, slope: blocks[j].bd[b].slope, lean: blocks[j].bd[b].lean, dy: blocks[j].bd[b].dy, ref: (blocks[j].xa + blocks[k].xb) / 2 }); blocks[j].bd[b].ref = (blocks[j].xa + blocks[k].xb) / 2; j = k + 1; }
  }
  // roofs and shallow caves, off every route line and well above the heads of the walkers: a roof is one band jutting out over the one under it; a cave is that band cut back deep with a roof over it
  let nRoof = 0;
  for (let pass = 0; pass < 2 && nRoof < Math.max(1, roofs); pass++) for (let tries = 0; tries < 200 && nRoof < roofs + (pass ? 1 : 0); tries++) {
    const k = 1 + Math.floor(rnd() * (nB - 3)), j = Math.floor(rnd() * nBl), bl = blocks[j];
    if (bands[k].yb < gHi + (pass ? 3.2 : 4.5) || near(bl.a + 0.1, bl.b - 0.1) || bl.b - bl.a < 1.5) continue;
    const cave = bands[k].t >= 2.4 && rnd() < 0.5;
    for (const m of [j, j + 1 < nBl && !near(blocks[j + 1].a + 0.1, blocks[j + 1].b - 0.1) && rnd() < 0.6 ? j + 1 : -1]) if (m >= 0) { const B = blocks[m]; B.bd[k].off -= cave ? 1.5 : 0.55; B.bd[k + 1].off += cave ? 0.8 : 1.2; if (k + 2 < nB) B.bd[k + 2].off += 0.5; B.roof = [...(B.roof || []), k]; }
    nRoof++;
  }
  // the crest: every block its own height (1 - 4 m between neighbours), the ones on a route line near the top (the anchor is 3 m under it) and every one leaning back a little
  let prevD = rnd() * 1.2;
  blocks.forEach((bl, j) => {
    let d = near(bl.a, bl.b) ? 0.1 + rnd() * 1.0 : rnd() < 0.5 ? 0.2 + rnd() * 1.0 : 2.0 + rnd() * 2.2;
    if (!near(bl.a, bl.b) && Math.abs(d - prevD) < 1) d = clamp(prevD < 2 ? prevD + 1.3 + rnd() : prevD - 1.3 - rnd(), 0, 4.2);
    bl.H = yTop - 0.4 - d; bl.f = (bl.H - yS) / (yTop - yS); bl.ins = 0.4 + 0.8 * rnd(); prevD = d;
  });
  blocks.forEach((bl, j) => {   // a narrow block never stands out of the crest (nor falls in it as a slot): it takes the height between its neighbours
    if (bl.b - bl.a >= 3.4 || near(bl.a, bl.b)) return;
    const l = blocks[j - 1] || blocks[j + 1], r = blocks[j + 1] || blocks[j - 1];
    if (l && r) { bl.H = (l.H + r.H) / 2; bl.f = (bl.H - yS) / (yTop - yS); }
  });
  blocks.forEach((bl, j) => {   // a block under 6.5 m wide is never a small box on the crest: within 1.6 m of both neighbours (the big blocks carry the big steps)
    if (bl.b - bl.a >= 6.5 || near(bl.a, bl.b)) return;
    const hs = [blocks[j - 1], blocks[j + 1]].filter(Boolean).map(q => q.H); if (!hs.length) return;
    const lo = Math.max(...hs) - 1.6, hi = Math.min(...hs) + 1.6; bl.H = lo <= hi ? clamp(bl.H, lo, hi) : (lo + hi) / 2; bl.f = (bl.H - yS) / (yTop - yS);
  });
  const Hb = Math.min(...blocks.map(b => b.H)) - 0.3, fb = (Hb - yS) / (yTop - yS);
  // ao: how far the band above this one juts out over it (dark under it)
  const dipAt = (b, x) => dip * x, blockAt = x => { let j = 0; while (j < nBl - 1 && x > blocks[j].b) j++; return j; };
  const zAt = (j, x, b, top) => { const B = bands[b], d = blocks[j].bd[b], k = blocks[j].cf < 1 ? 0.35 : 1; return Zf + k * (B.off + (top ? B.lean * B.t : 0)) + d.off + (top ? d.lean * B.t : 0) + d.slope * (x - d.ref); };   // (a route's own panel: the ledges and leans are a third as deep)
  const yAt = (j, x, b) => blocks[j].bd[b].dy + dipAt(b, x);
  blocks.forEach((bl, j) => { const xm = (bl.xa + bl.xb) / 2; bl.ao = bands.map((_, b) => (b < nB - 1 ? clamp((zAt(j, xm, b + 1, false) - zAt(j, xm, b, true)) / 1.2, 0, 0.7) : 0)); });

  // ---- the ring of one row: the front (left to right), the right end, the back (right to left), the left end. [lx, lz, dy, f]; f squeezes the row's height (a block's crest)
  const ring = (b, top) => {
    const B = bands[b], P = [], blk = [], at = (j, x) => [x, zAt(j, x, b, top), yAt(j, x, b), blocks[j].f];
    for (let j = 0; j < nBl; j++) {
      const bl = blocks[j];
      if (j) {   // the joint on the left of this block, between the last vertex of block j-1 and the first of block j
        const J = joints[j - 1], l = at(j - 1, J.bx - J.jw), r = at(j, J.bx + J.jw), s = J.s[b] * J.k * B.ramp;
        P.push(l); blk.push(j - 1);
        const mid = [J.bx, 0, (l[2] + r[2]) / 2, (l[3] + r[3]) / 2];
        if (J.type === 'groove' && s > 0) { mid[1] = Math.min(l[1], r[1]) - 0.15 - s * 1.1; P.push(mid); blk.push(j - 1); }
        else if (J.type === 'rib' && s > 0) { mid[1] = Math.max(l[1], r[1]) + 0.05 + s * 0.9; P.push(mid); blk.push(j - 1); }
        else if (J.type !== 'step') { mid[1] = (l[1] + r[1]) / 2; P.push(mid); blk.push(j - 1); }   // a joint that is not cracked here: a vertex on the plane (every row has the same number)
        P.push(r); blk.push(j);
        if (b === 0 && !top) J.mid = P.length - 2;
      } else { P.push(at(j, bl.xa + B.cx[0])); blk.push(j); }
      if (j === nBl - 1) { P.push(at(j, bl.xb + B.cx[1])); blk.push(j); }
    }
    const F = P.length, zR = P[F - 1][1], zL = P[0][1], s0 = B.sh[0], s1 = B.sh[1], dp = x => dipAt(b, x);
    P.push([hw + 0.7 * s0, zR - 0.28 * (Zf + D) + B.ez[0], dp(hw), fb], [hw * 0.98, -D * 0.55 + B.ez[1], dp(hw), fb]);
    P.push([hw * 0.68 * s0, -D + B.bz[0], dp(hw * 0.7), fb], [hw * 0.24, -D - 0.5 + B.bz[1], dp(hw * 0.2), fb], [-hw * 0.24, -D - 0.5 + B.bz[2], dp(-hw * 0.2), fb], [-hw * 0.68 * s1, -D + B.bz[0] * 0.6, dp(-hw * 0.7), fb]);
    P.push([-hw * 0.98, -D * 0.55 + B.ez[2], dp(-hw), fb], [-hw - 0.7 * s1, zL - 0.28 * (Zf + D) + B.ez[3], dp(-hw), fb]);
    P.front = F; P.blk = blk;
    return P;
  };
  // rows { y, b, P: [lx, lz], Y: world height of each vertex }: the first is buried (the foot of band 0 straight down); each band has a bottom and a top row; the crest row last (a bevel in)
  const rows = [], trend = yy => tk * (Math.max(yy, yS) - yS);
  const push = (yy, b, top, crest = false) => {
    const P = ring(b, top), F = P.front, mx = P.reduce((s, p) => s + p[0], 0) / P.length, mz = P.reduce((s, p) => s + p[1], 0) / P.length, Y = [];
    const Q = P.map(([lx, lz, dy, f], i) => { const ins = crest ? (i < F ? blocks[P.blk[i]].ins : 0.6) : 0, d = Math.hypot(lx - mx, lz - mz) || 1; Y.push((yy > yS ? yS + (yy - yS) * f : yy) + dy); return [lx - (lx - mx) / d * ins, lz - (lz - mz) / d * ins + trend(yy)]; });
    if (!rows.length) Q.forEach(([lx, lz], i) => { Y[i] = Math.min(Y[i], ground(wx(lx, lz), wz(lx, lz)) - 1.2); });   // VL1: the buried foot follows the ground (1.2 m under it at every corner): where the hill falls away below the foot's middle, the floor under the rock showed as a green slab
    rows.push({ y: yy, b, P: Q, Y, blk: P.blk, F, mx: wx(mx, mz + trend(yy)), mz: wz(mx, mz + trend(yy)) });
  };
  push(y0, 0, false); bands.forEach((B, b) => { push(B.yb, b, false); push(B.yt, b, true); });
  push(yTop, nB - 1, true, true);
  const nP = rows[0].P.length, nF = rows[0].F, blkOf = rows[0].blk;
  const tufa = new Set(); joints.forEach(j => { if (j.tufa && j.mid !== undefined) for (const m of [j.mid - 1, j.mid, j.mid + 1]) tufa.add(m); });

  // ---- the faces (own corners each: flat shading; the index is only the order)
  const pos = [], nor = [], col = [], V3 = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nn = new THREE.Vector3(), cc = new THREE.Color();
  const [LI, SH, ST, MD, ML] = ['lime', 'limeShade', 'stain', 'leafDark', 'leaf'].map(k => new THREE.Color(C.pal[k])), WH = new THREE.Color('#fbf7ea');
  // one triangle; `out` (optional): a point it must face away from (the winding is turned if it does not); paint(ny) gives the colour
  function tri(A, B, Cc, paint, out) {
    V3[0].set(...A); V3[1].set(...B); V3[2].set(...Cc); e1.subVectors(V3[1], V3[0]); e2.subVectors(V3[2], V3[0]); nn.crossVectors(e1, e2); if (nn.lengthSq() < 1e-10) return;
    if (out && nn.dot(e1.set((A[0] + B[0] + Cc[0]) / 3 - out[0], (A[1] + B[1] + Cc[1]) / 3 - out[1], (A[2] + B[2] + Cc[2]) / 3 - out[2])) < 0) { V3[1].set(...Cc); V3[2].set(...B); nn.negate(); }
    nn.normalize(); const k = paint(nn.y);
    for (const v of V3) { pos.push(v.x, v.y, v.z); nor.push(nn.x, nn.y, nn.z); col.push(k.r, k.g, k.b); }
  }
  const skin = (ny, cy, gx, gz, b, i, r, under) => {   // the colour of a face of the stack: grey cream, darker under a ledge and a roof, water stains in vertical stripes
    const B = bands[b], h = hash(i * 1.7 + r * 3.1, 0.37), bl = i < nF ? blocks[blkOf[i]] : null;
    cc.copy(LI).lerp(SH, 0.08 + 0.5 * B.tone * B.tone);   // VG2: the body is cream-beige (the toon shader snaps it to the nearest of five rock colours: past the half way it turns grey), a band in four or so is the grey one
    if (ny < -0.3) cc.copy(UND).lerp(SH, 0.15 * h);
    else if (ny > 0.35) cc.lerp(h > 0.45 ? ML : MD, clamp((ny - 0.35) / 0.3, 0, 1) * 0.75);   // VG2: faces turned to the sky go green by their angle: grass or moss on the ledges
    else if (hash(i * 5.3, o.seed.length * 0.7) > 0.74 && r > 2) cc.lerp(SH, 0.8);   // VG2: grey water streaks, the same stripe up the whole face (the brown stain snapped to flat orange stripes)
    if (under) cc.multiplyScalar(0.85);
    if (bl) cc.multiplyScalar(1 - 0.5 * bl.ao[b]);
    if (tufa.has(i) && r > 2) cc.lerp(WH, 0.4);
    const gh = ground(gx, gz); if (cy < gh + 0.8) cc.lerp(MD, 0.5 * (1 - clamp((cy - gh) / 0.8, 0, 1)));   // moss at the foot
    return cc;
  };
  const TOP = new THREE.Color(C.pal.leaf).lerp(SH, 0.2), UND = new THREE.Color('#858c96');
  const world = (row, n) => [wx(row.P[n][0], row.P[n][1]), row.Y[n], wz(row.P[n][0], row.P[n][1])];
  for (let r = 0; r + 1 < rows.length; r++) {
    const A = rows[r], Bw = rows[r + 1];
    for (let i = 0; i < nP; i++) {
      const k = (i + 1) % nP, a = world(A, i), b = world(A, k), c = world(Bw, k), d = world(Bw, i);
      const cy = (a[1] + c[1]) / 2, gx = (a[0] + c[0]) / 2, gz = (a[2] + c[2]) / 2, lip = A.b !== Bw.b, x = A.P[i][0];
      const under = lip && i < nF && blocks.some(bl => bl.roof?.includes(A.b) && x >= bl.a - 0.05 && x <= bl.b + 0.05);
      const paint = ny => skin(ny, cy, gx, gz, A.b, i, r, under);
      const out = lip ? undefined : [A.mx, cy, A.mz];   // a wall of a band faces away from the middle of its slab, whatever the corners did
      tri(a, b, c, paint, out); tri(a, c, d, paint, out);
    }
  }
  const T = rows[rows.length - 1], U = rows[rows.length - 2];
  // the top: every block has a flat top of its own height (a 2 m strip back from the crest edge: the steps between neighbours are the joint gaps, steep), then it drops to the low back, which a fan closes
  { const zc = T.P.slice(0, nF).reduce((a, p) => a + p[1], 0) / nF - 2.2, Zs = i => [T.P[i][0], zc], at = (i, h) => { const [lx, lz] = i < nF ? Zs(i) : T.P[i]; return [wx(lx, lz), h, wz(lx, lz)]; };
    const hbk = Math.min(...T.Y) - 0.3, front = [wx(0, 0) + fx * 40, 1e3, wz(0, 0) + fz * 40], mid = [wx(0, -D * 0.4), hbk, wz(0, -D * 0.4)], up = [mid[0], hbk - 12, mid[2]];
    for (let i = 0; i + 1 < nF; i++) {
      const a = world(T, i), b = world(T, i + 1), a2 = at(i, T.Y[i]), b2 = at(i + 1, T.Y[i + 1]);
      tri(a, b, b2, () => TOP, up); tri(a, b2, a2, () => TOP, up);   // the flat top
      const a3 = at(i, hbk), b3 = at(i + 1, hbk), pt = [(a2[0] + b2[0]) / 2 + fx * 5, (a2[1] + b2[1]) / 2, (a2[2] + b2[2]) / 2 + fz * 5];   // the drop behind it (faces back: away from the front)
      tri(a2, b2, b3, () => LI, pt); tri(a2, b3, a3, () => SH, pt);
    }
    const poly = [world(T, 0), ...Array.from({ length: nF }, (_, i) => at(i, hbk)), world(T, nF - 1), ...Array.from({ length: nP - nF }, (_, k) => world(T, nF + k))];
    for (let i = 0; i < poly.length; i++) tri(mid, poly[i], poly[(i + 1) % poly.length], () => TOP, up); }
  // and a floor under it (where the ground falls away from the foot, as at the west end of crags-w, you see it from below)
  { const B0 = rows[0], mx = B0.P.reduce((s, p) => s + p[0], 0) / nP, mz = B0.P.reduce((s, p) => s + p[1], 0) / nP, yMin = Math.min(...B0.Y) - 0.5, mid = [wx(mx, mz), yMin, wz(mx, mz)], dn = [mid[0], yMin + 10, mid[2]];
    for (let i = 0; i < nP; i++) tri(mid, world(B0, i), world(B0, (i + 1) % nP), () => MD, dn); }
  // ---- loose blocks at the foot (and a few at the back), off the route lines and whatever else `avoid` keeps clear
  const chunks = [], nCh = Math.round(6 + 4 * rnd());
  for (let n = 0, tries = 0; n < nCh && tries < 80; tries++) {
    const lx = (rnd() * 2 - 1) * (hw + 1.8), front = rnd() < 0.8, lz = front ? Zf + 1.9 + 1.4 * rnd() : -D - 1 - rnd(), sz = 0.7 + 0.5 * rnd(), qx = wx(lx, lz), qz = wz(lx, lz);
    const c = { x: qx, z: qz, s: 0.8 + 0.3 * rnd(), a: rnd() * Math.PI, h: 0.85 + 0.25 * rnd(), w: 0.9 + 0.4 * rnd(), k: Array.from({ length: 12 }, () => 0.72 + 0.5 * rnd()), tx: (rnd() - 0.5) * 0.5, tz: (rnd() - 0.5) * 0.5, moss: rnd() < 0.4 };
    if (corridors.some(([u, h]) => Math.abs(lx - u) < h + 1.5) || avoid(qx, qz, sz) || chunks.some(q => Math.hypot(q.x - qx, q.z - qz) < 2.2)) continue;
    chunks.push(c); n++;
  }
  // each loose block: a twisted icosahedron (12 corners pushed in and out, wider than tall, tipped over, its foot in the ground), as the A4 rock lumps
  const PHI = (1 + Math.sqrt(5)) / 2, IV = [[0, 1, PHI], [0, -1, PHI], [0, 1, -PHI], [0, -1, -PHI], [1, PHI, 0], [-1, PHI, 0], [1, -PHI, 0], [-1, -PHI, 0], [PHI, 0, 1], [-PHI, 0, 1], [PHI, 0, -1], [-PHI, 0, -1]].map(v => { const l = Math.hypot(...v); return v.map(q => q / l); });
  const IF = [[0, 1, 8], [0, 8, 4], [0, 4, 5], [0, 5, 9], [0, 9, 1], [1, 6, 8], [8, 6, 10], [8, 10, 4], [4, 10, 2], [4, 2, 5], [5, 2, 11], [5, 11, 9], [9, 11, 7], [9, 7, 1], [1, 7, 6], [3, 6, 7], [3, 7, 11], [3, 11, 2], [3, 2, 10], [3, 10, 6]];
  for (const c of chunks) {
    const gy = ground(c.x, c.z), ca = Math.cos(c.a), sa = Math.sin(c.a), cy = gy + 0.05;
    const V = IV.map(([vx, vy, vz], m) => { const k = c.k[m], ex = vx * c.w * k, ez = vz * c.s * k; return [c.x + ca * ex - sa * ez, cy + vy * c.h * k * (vy > 0.8 ? 0.72 : 1) + c.tx * ex + c.tz * ez, c.z + sa * ex + ca * ez]; }), mid = [c.x, cy, c.z];
    const mossy = new THREE.Color().copy(LI).lerp(MD, 0.45), paint = ny => (c.moss ? (ny > 0.6 ? mossy : LI) : ny > 0.5 ? SH : LI);   // limestone; the mossy ones are green only on their top, and only half
    for (const [a, b, d] of IF) tri(V[a], V[b], V[d], paint, mid);
  }
  const solidTris = pos.length / 9;   // the closed rock (body and loose blocks) comes first: the fringe and the talus are open sheets laid on it
  // grass hangs over the edge of the crest: ragged teeth 0.3 - 1.5 m long (over every front edge that is not a step between two blocks), as the tops of the old pillars stayed green
  { const lerp3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    for (let i = 0; i + 1 < nF; i++) {
      const a = world(T, i), b = world(T, i + 1); if (Math.abs(a[1] - b[1]) > 0.5) continue;
      const ua = world(U, i), ub = world(U, i + 1), out = [wx(0, 0), a[1] - 1, wz(0, 0)], len = Math.hypot(b[0] - a[0], b[2] - a[2]), K = Math.max(1, Math.round(len / 1.1));
      for (let k = 0; k < K; k++) {
        const t0 = k / K, t1 = (k + 1) / K, tm = (t0 + t1) / 2, h = hash(i * 7.1 + k * 3.3, o.seed.length * 1.3), drop = (0.18 + 0.32 * h) / Math.max(0.5, a[1] - ua[1]);
        const up = q => [q[0] + fx * 0.14, q[1] + 0.18, q[2] + fz * 0.14], A = up(lerp3(a, b, t0)), B = up(lerp3(a, b, t1)), tip = lerp3(up(lerp3(a, b, tm)), lerp3(ua, ub, tm), Math.min(1, drop));
        tip[0] += fx * 0.1; tip[2] += fz * 0.1;
        tri(A, B, tip, () => (h > 0.55 ? ML : MD), out);
      }
    } }

  // ---- the talus: a slope of fallen blocks from the wall down to the ground (1.4 - 2.1 m out, up to 1 m high at the wall), where there is no route line, path or pad
  let talusTris = 0; const talusFrom = pos.length / 9;
  { const lanes = corridors.map(([u, h]) => [u - Math.max(h + 0.7, 3.8), u + Math.max(h + 0.7, 3.8)]).sort((p, q) => p[0] - q[0]), free = []; let xc = -hw - 0.5;
    for (const [a, b] of lanes) { if (a - xc > 1.6) free.push([xc, a]); xc = Math.max(xc, b); } if (hw + 0.5 - xc > 1.6) free.push([xc, hw + 0.5]);
    for (const [a, b] of free) {
      if (rnd() < 0.1) continue; const len = Math.min(b - a, 4 + 3.5 * rnd()), s0 = a + (b - a - len) * rnd(), n = Math.max(3, Math.ceil(len)), N = [];
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = clamp(s0 + len * t, -hw, hw), j = blockAt(x), w0 = zAt(j, x, 0, false) + trend(ground(wx(x, Zf), wz(x, Zf))), taper = Math.pow(Math.sin(Math.PI * t), 0.6), hm = (0.55 + 0.45 * rnd()) * taper * 1.0, dd = 1.4 + 0.7 * rnd();
        const rowsK = [[-0.5, hm], [dd * 0.45, hm * 0.5 + 0.2 * (rnd() - 0.5)], [dd, -0.12]].map(([s, h], m) => { const lx = x + (m ? 0.25 * (rnd() - 0.5) : 0), lz = w0 + s, X = wx(lx, lz), Z = wz(lx, lz); return [X, ground(X, Z) + h, Z]; });
        N.push(avoid(rowsK[2][0], rowsK[2][2], 0.5) ? null : rowsK);
      }
      for (let k = 0; k < n; k++) if (N[k] && N[k + 1]) for (let m = 0; m < 2; m++) {
        const A = N[k][m], B = N[k + 1][m], Cc = N[k + 1][m + 1], Dd = N[k][m + 1], below = [A[0], A[1] - 6, A[2]], g = hash(k * 2.1 + s0, 7.7), paint = ny => cc.copy(LI).lerp(SH, 0.3 + 0.3 * g).lerp(MD, m ? 0.35 : ny > 0.6 ? 0.05 : 0);
        tri(A, B, Cc, paint, below); tri(A, Cc, Dd, paint, below); talusTris += 2;
      }
    } }

  const g = new THREE.BufferGeometry(), n = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(Array.from({ length: n }, (_, i) => i));   // every face has its own corners (flat shading), the index is just the order
  g.userData = { bodyTris: solidTris, talus: talusTris, talusFrom, chunks: chunks.length, bands: nB, roofs: blocks.filter(b => b.roof).length, tufa: joints.some(j => j.tufa), drops: blocks.map(b => +(yTop - 0.4 - b.H).toFixed(1)), joints: joints.map(j => j.type) };
  // circles inside the slab for the walk collision (the foot of the rock is covered by islandCliffs.js bulges())
  const zm = (Zf - D) / 2, rc = 0.8 * (Zf + D) / 2, cores = [];
  const nC = Math.max(1, Math.ceil((2 * (hw - rc)) / (rc * 1.1)) + 1);   // as few circles as cover the middle, the ends of the first and last just inside the slab
  for (let m = 0; m < nC; m++) { const lx = nC === 1 ? 0 : -(hw - rc) + 2 * (hw - rc) * m / (nC - 1); cores.push({ x: wx(lx, zm), z: wz(lx, zm), r: rc }); }
  return { g, cores, tris: n / 3 };
}
