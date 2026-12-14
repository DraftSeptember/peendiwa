// N2: the rocks of the Blender island as climbing boulders. Pure (no three): the generator (scripts/n2Gen.mjs) and the game (islandMain.js) both use it.
// A rock is a bag of triangles (the Kenney moss boulders of props.bin, the beach rocks of backdrop.bin's rock block). One problem stands on a face of it: the
// face is the front-most surface seen from a heading (yaw), the holds are laid on it by the wall builder (climb/wall.js, same raster as a generated boulder),
// the marker, the pad and the camera follow from the heading. Collision: a rock is a ring of small circles round its footprint (no invisible disc over it).
import { frontZ } from './gen/raster.js';

export const FACE = { hw: 1.2, w: 3.0, du: 0.3, dy: 0.35, y0: 0.2, hMin: 3.0, hMax: 4.7, angle: [-32, 28], stepMax: 0.6, hit: 0.95 };
export const MARKER_D = 2.9;   // from the foot of the face to the walk marker
const GRID = 1.6, GRID_R = 1.2;   // footprint circles: one per occupied 1.6 m cell, radius 1.2 (cell corner = 1.13)

// an indexed-out triangle list (Float32Array, 9 per triangle) as the geometry frontZ reads
export function triGeo(pos) { const n = pos.length / 3, ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; return { attributes: { position: { getX: i => pos[i * 3], getY: i => pos[i * 3 + 1], getZ: i => pos[i * 3 + 2] } }, index: { array: ix } }; }

// the rocks that can be climbed. PR = props (readProps), BK = backdrop (readBackdrop), sea = C.world.seaLevel.
// -> [{ key, src: 'prop' | 'foot', pos (triangles, world: y already includes the sea offset the rock is drawn with), cx, cz, r, ymin, ymax }]
export function listRocks(PR, BK, sea) {
  const out = [];
  const add = (key, src, pos, dy, col) => {
    const p = new Float32Array(pos.length); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < pos.length; i += 3) { p[i] = pos[i]; p[i + 1] = pos[i + 1] + dy; p[i + 2] = pos[i + 2]; x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
    out.push({ key, src, pos: p, col, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.max(x1 - x0, z1 - z0) / 2, ymin: y0, ymax: y1 });
  };
  for (const p of PR) if (/^MossBoulder/.test(p.name)) add(p.name, 'prop', p.block.pos, 0, p.block.col);
  // the backdrop's rock block: every triangle goes to the foot (x, z, r) whose circle it sits in best; the small rocks on dry land are the boulders
  const blk = BK.blocks.find(b => b.name === 'rocks')?.block; if (blk) {
    const F = BK.feet, own = F.map(() => []);
    for (let t = 0; t < blk.pos.length; t += 9) {
      const cx = (blk.pos[t] + blk.pos[t + 3] + blk.pos[t + 6]) / 3, cz = (blk.pos[t + 2] + blk.pos[t + 5] + blk.pos[t + 8]) / 3; let best = -1, bd = 1.4;
      F.forEach(([x, z, r], i) => { const d = Math.hypot(cx - x, cz - z) / r; if (d < bd) { bd = d; best = i; } });
      if (best >= 0) own[best].push(t);
    }
    F.forEach(([x, z, r, top], i) => {
      if (top > 14 || !own[i].length) return;
      const pos = new Float32Array(own[i].length * 9), col = new Float32Array(own[i].length * 9); own[i].forEach((t, k) => { pos.set(blk.pos.subarray(t, t + 9), k * 9); col.set(blk.col.subarray(t, t + 9), k * 9); });
      add('foot' + i, 'foot', pos, sea, col);
    });
  }
  return out;
}

// the footprint of a rock as circles [{ x, z, r, h }]: the cells of 1.6 m that the rock's triangles reach between 0.3 and 2.2 m above the ground there
export function footprint(rock, gh) {
  const cells = new Map(), p = rock.pos;
  for (let t = 0; t < p.length; t += 9) {
    const x0 = Math.min(p[t], p[t + 3], p[t + 6]), x1 = Math.max(p[t], p[t + 3], p[t + 6]), z0 = Math.min(p[t + 2], p[t + 5], p[t + 8]), z1 = Math.max(p[t + 2], p[t + 5], p[t + 8]), y1 = Math.max(p[t + 1], p[t + 4], p[t + 7]);
    for (let i = Math.floor(x0 / GRID); i <= Math.floor(x1 / GRID); i++) for (let j = Math.floor(z0 / GRID); j <= Math.floor(z1 / GRID); j++) {
      const cx = (i + 0.5) * GRID, cz = (j + 0.5) * GRID, g = gh(cx, cz); if (y1 < g + 0.3 || rock.ymax < g + 0.3) continue;
      const key = i * 100000 + j; if (!cells.has(key)) cells.set(key, { x: cx, z: cz, r: GRID_R, h: rock.ymax - g + 1 });
    }
  }
  return [...cells.values()];
}

// B3: the backdrop's big rocks have one circle at their foot (islandMain: r * 0.8): where their rock stands out of a slope beyond it you walked through. Every 1.6 m cell
// with rock surface 0.45 .. 1.7 m over the ground and no collider there yet (covered) gets a circle. -> [{ x, z, r, h }]
export function rockLedges(BK, sea, gh, covered) {
  const blk = BK.blocks.find(b => b.name === 'rocks')?.block, out = [], done = new Set(); if (!blk) return out;
  const a = blk.pos, S = 0.8;
  for (let t = 0; t < a.length; t += 9) {
    const n = Math.min(60, Math.max(1, Math.ceil(Math.max(Math.hypot(a[t + 3] - a[t], a[t + 4] - a[t + 1], a[t + 5] - a[t + 2]), Math.hypot(a[t + 6] - a[t], a[t + 7] - a[t + 1], a[t + 8] - a[t + 2])) / S)));
    for (let u = 0; u <= n; u++) for (let v = 0; u + v <= n; v++) {
      const w = n - u - v, x = (a[t] * w + a[t + 3] * u + a[t + 6] * v) / n, z = (a[t + 2] * w + a[t + 5] * u + a[t + 8] * v) / n, i = Math.floor(x / GRID), j = Math.floor(z / GRID), k = i * 100000 + j;
      if (done.has(k)) continue;
      const h = (a[t + 1] * w + a[t + 4] * u + a[t + 7] * v) / n + sea - gh(x, z); if (h < 0.45 || h > 1.7) continue;
      if (covered(x, z)) continue;   // only this point: the rest of its cell may stick out past the big circle
      done.add(k); out.push({ x: (i + 0.5) * GRID, z: (j + 0.5) * GRID, r: GRID_R * 0.85, h: 3 });
    }
  }
  return out;
}

// one candidate face. yaw = the heading the face looks along (world: front = (sin yaw, cos yaw)), su = sideways shift of the face's middle (m).
// -> { ok, why, base: [x, y, z], yaw, h, angle, rough, marker: [x, z] } ; gh(x, z) = ground height, hard(x, z, r) = true where something solid or deep water is in the way
export function planFace(rock, gh, yaw, su, hard, F = FACE) {
  const s = Math.sin(yaw), c = Math.cos(yaw), fx = s, fz = c, rx = c, rz = -s, nu = Math.round(2 * F.hw / F.du) + 1, ny = 14;
  const cx = rock.cx + rx * su, cz = rock.cz + rz * su, n = rock.pos.length / 3, loc = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const dx = rock.pos[i * 3] - cx, dz = rock.pos[i * 3 + 2] - cz; loc[i * 3] = dx * rx + dz * rz; loc[i * 3 + 1] = rock.pos[i * 3 + 1]; loc[i * 3 + 2] = dx * fx + dz * fz; }
  const geo = triGeo(loc), at = (y0, yb) => frontZ(geo, nu, ny, F.hw, yb + y0, F.du, F.dy);
  // the foot: the ground where the face meets it, found in two passes
  let yb = gh(rock.cx, rock.cz), Z = at(F.y0, yb), zf = Z[Math.floor(nu / 2)];
  if (!isFinite(zf)) return { ok: false, why: 'no surface in the face column' };
  for (let k = 0; k < 2; k++) { yb = gh(cx + fx * zf, cz + fz * zf); Z = at(F.y0, yb); zf = Z[Math.floor(nu / 2)]; if (!isFinite(zf)) return { ok: false, why: 'no surface at the foot' }; }
  const base = [cx + fx * zf, yb, cz + fz * zf], used = [];
  for (let i = 0; i < nu; i++) if (Math.abs(-F.hw + i * F.du) <= F.hit + 1e-6) used.push(i);
  // how high the face stands without a gap in the hold area
  let top = -1; for (let j = 0; j < ny; j++) { if (used.every(i => isFinite(Z[j * nu + i]))) top = j; else break; }
  const H = Math.min(F.hMax, F.y0 + top * F.dy - 0.15);
  if (top < 0 || H < F.hMin) return { ok: false, why: `face only ${Math.max(0, H).toFixed(1)} m tall` };
  const rows = Math.floor((H + 0.15 - F.y0) / F.dy);
  // the lean: the line through the middle column; roughness: the biggest step between neighbours and the wobble from that line
  let sy = 0, sz = 0, syy = 0, syz = 0, m = 0, step = 0;
  for (let j = 0; j <= rows; j++) { const y = F.y0 + j * F.dy; let zz = 0; for (const i of used) zz += Z[j * nu + i]; zz /= used.length; sy += y; sz += zz; syy += y * y; syz += y * zz; m++; }
  const slope = (m * syz - sy * sz) / (m * syy - sy * sy), icpt = (sz - slope * sy) / m;
  let wob = 0;
  for (let j = 0; j <= rows; j++) for (const i of used) { const z = Z[j * nu + i]; wob += Math.abs(z - (icpt + slope * (F.y0 + j * F.dy))); if (j && Math.abs(z - Z[(j - 1) * nu + i]) > F.stepMax) step++; if (i > used[0] && Math.abs(z - Z[j * nu + i - 1]) > F.stepMax) step++; }
  const angle = Math.atan(slope) * 180 / Math.PI;
  if (angle < F.angle[0] || angle > F.angle[1]) return { ok: false, why: `lean ${angle.toFixed(0)} deg` };
  if (step > 3) return { ok: false, why: `${step} steps over ${F.stepMax} m in the face` };
  // the way in: the pad and the marker in front of the face must be dry, flat and free
  const mk = [base[0] + fx * MARKER_D, base[2] + fz * MARKER_D]; let gmin = 1e9, gmax = -1e9;
  for (const v of [1.2, 2.0, MARKER_D]) for (const u of [-1, 0, 1]) {
    const x = base[0] + fx * v + rx * u, z = base[2] + fz * v + rz * u, g = gh(x, z);
    if (hard(x, z, 0.35)) return { ok: false, why: 'something solid or deep water in front' };
    gmin = Math.min(gmin, g); gmax = Math.max(gmax, g);
  }
  if (gmax - gmin > 0.9) return { ok: false, why: `ground in front is ${(gmax - gmin).toFixed(1)} m out of level` };
  return { ok: true, base, yaw, h: Math.round(H * 100) / 100, angle: Math.round(angle * 10) / 10, rough: wob / ((rows + 1) * used.length) + step, marker: mk, gap: gmax - gmin };
}

// the best face of a rock over every heading (15 deg steps) and a few sideways shifts; list = every ok face with its score (smaller = better)
export function bestFaces(rock, gh, hard, F = FACE) {
  const out = [], why = {};
  const shifts = rock.r > 3 ? [-2, -1, 0, 1, 2] : [0];
  for (let k = 0; k < 24; k++) for (const su of shifts) {
    const yaw = k * Math.PI / 12, f = planFace(rock, gh, yaw, su, hard, F);
    if (f.ok) out.push({ ...f, su, k, score: f.rough + Math.abs(f.angle - 4) * 0.02 + f.gap * 0.3 }); else why[f.why] = (why[f.why] || 0) + 1;
  }
  out.sort((a, b) => a.score - b.score || a.k - b.k);
  return { faces: out, why };
}
