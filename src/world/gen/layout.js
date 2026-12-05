// Plain-data layout of every location (no three.js). G6b builds the scenes from it, G6c draws the map from it.
// hubGates(): the three gaps of the hub karst ring. sectorLayout(id): clearing outline, gate, spawn, boulders (with markers), trails, karst arc, props.
// World axes: +x east, +z south (the hub's sea). Cached per session; same seed -> same data.
import { C } from '../../config.js';
import { genSector, SECTOR_IDS } from './sector.js';
import { stream } from './rng.js';
import { SECTORS } from './names.js';
import { PROBLEMS } from '../../climb/problems.js';
import { vnoise } from '../noise.js';

export { SECTOR_IDS, SECTORS };
export const GATE_R = 2;
const SPAWN_D = 3.2;
const q = v => Math.round(v * 100) / 100;

// inward: unit vector from the gate zone into the location. yaw convention: forward = (sin yaw, cos yaw)
function gate(to, pos, toward, extra) {
  const dx = toward[0] - pos[0], dz = toward[1] - pos[1], l = Math.hypot(dx, dz), ix = dx / l, iz = dz / l;
  return { to, pos, spawn: [q(pos[0] + ix * SPAWN_D), q(pos[1] + iz * SPAWN_D)], yaw: Math.atan2(ix, iz), outYaw: Math.atan2(-ix, -iz), ...extra };
}

// ---- hub: gaps = pillar angles (deg) left out of the ring; path = dirt trail from the camp to the gate zone
export const HUB_GAP_DEG = [-4, 5, 86, 95, 185, 194];
let hub = null;
export function hubGates() {
  if (hub) return hub;
  const c = C.world.camp, mk = (to, path) => gate(to, path[path.length - 1], path[path.length - 2], { path });
  return (hub = [
    mk('garden', [c, [9, -3], [21, -4], [31.8, -6]]),
    mk('shell', [c, [-8, 1.2], [-19, 4.5], [-29.5, 8]]),
    mk('drip', [c, [4, -11], [5.5, -24], [2.4, -31], [-0.2, -34.4], [-0.8, -37.8]]),
  ]);
}

// ---- sectors
const SEA = { shell: { axis: 1, limit: -26 }, drip: { axis: 0, limit: -26 } }; // walkable only on the land side of `limit`
const ARC_GAP = { garden: [], shell: [[Math.PI * 1.5, 0.95]], drip: [[Math.PI, 0.55]] }; // [angle, half width] left open to the sea
const ARC_H = { garden: [10, 18], shell: [4, 8], drip: [13, 19] };
const angDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function outlineFn(seedN) { // noise-blob squircle, ~56 x 56 m; a = atan2(z, x)
  return a => {
    const c = Math.cos(a), s = Math.sin(a), base = 28 / Math.pow(c ** 4 + s ** 4, 0.25);
    const n = (vnoise(c * 3 + seedN, s * 3 + 7) - 0.5) * 3.2;
    return base + (angDist(a, Math.PI / 2) < 0.35 ? Math.abs(n) : n); // the gate side never pulls in
  };
}

// distance to a boulder footprint (oriented rectangle, longer in front so trails stay off other pads); <= 0 inside
function footDist(b, x, z, pad, front) {
  const dx = x - b.pos[0], dz = z - b.pos[1], c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = dx * c - dz * s, f = dx * s + dz * c;
  const du = Math.abs(u) - (b.w / 2 + pad), df = f > 0 ? f - (b.d / 2 + front) : -f - (b.d / 2 + pad);
  return du > 0 || df > 0 ? Math.hypot(Math.max(0, du), Math.max(0, df)) : Math.max(du, df);
}
export function distSeg(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); }
export function distPath(x, z, paths) { let best = 1e9; for (const p of paths) for (let i = 0; i < p.length - 1; i++) best = Math.min(best, distSeg(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1])); return best; }

// trails: minimum spanning tree from the gate over the markers; each edge is a grid shortest path round the boulders, then smoothed
const N = 69, O = -34;
function makeTrails(nodes, free) {
  const grid = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) grid[j * N + i] = free(O + i, O + j) ? 1 : 0;
  const cell = p => (Math.round(p[1] - O)) * N + Math.round(p[0] - O);
  nodes.forEach(p => { grid[cell(p)] = 1; });
  function dijkstra(s) {
    const dist = new Float64Array(N * N).fill(1e9), prev = new Int32Array(N * N).fill(-1), heap = [[0, s]]; dist[s] = 0;
    const push = e => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    while (heap.length) {
      const [d, k] = pop(); if (d > dist[k]) continue; const x = k % N, y = (k / N) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= N || yy >= N) continue; const n = yy * N + xx; if (!grid[n]) continue;
        const nd = d + (dx && dy ? Math.SQRT2 : 1); if (nd < dist[n]) { dist[n] = nd; prev[n] = k; push([nd, n]); }
      }
    }
    return { dist, prev };
  }
  const runs = nodes.map(p => dijkstra(cell(p))), done = new Set([0]), edges = [];
  while (done.size < nodes.length) {
    let best = null;
    for (const a of done) for (let b = 0; b < nodes.length; b++) if (!done.has(b)) { const d = runs[a].dist[cell(nodes[b])]; if (!best || d < best.d) best = { a, b, d }; }
    if (!best || best.d >= 1e9) throw new Error('sector trail: unreachable marker');
    done.add(best.b); edges.push(best);
  }
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2); for (let i = 1; i < n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n; if (!free(x, z)) return false; } return true; };
  return edges.map(({ a, b }) => {
    const raw = []; for (let k = cell(nodes[b]); k >= 0; k = runs[a].prev[k]) raw.push([O + (k % N), O + ((k / N) | 0)]);
    raw.reverse(); raw[0] = nodes[a]; raw[raw.length - 1] = nodes[b];
    const pts = [raw[0]]; for (let i = 0; i < raw.length - 1;) { let j = raw.length - 1; while (j > i + 1 && !clear(raw[i], raw[j])) j--; pts.push(raw[j]); i = j; }
    let s = pts; for (let it = 0; it < 2; it++) { const out = [s[0]]; for (let i = 0; i < s.length - 1; i++) { const p = s[i], r = s[i + 1]; if (i) out.push([p[0] * 0.75 + r[0] * 0.25, p[1] * 0.75 + r[1] * 0.25]); if (i < s.length - 2) out.push([p[0] * 0.25 + r[0] * 0.75, p[1] * 0.25 + r[1] * 0.75]); } out.push(s[s.length - 1]); s = out; }
    const ok = s.every((p, i) => !i || i === s.length - 1 || free(p[0], p[1]));
    return { from: a, to: b, pts: (ok ? s : pts).map(p => [q(p[0]), q(p[1])]) };
  });
}

// biome prop tables: n wanted, trail / marker / boulder clearance (m), collider radius (0 = walk through), out = may stand outside the clearing (m)
export const BIOME = {
  garden: [
    { type: 'tree', n: 46, trail: 5.5, marker: 3.5, boulder: 6.5, r: 0.28, gap: 2.8, out: 3 },
    { type: 'column', n: 16, trail: 3, marker: 3.5, boulder: 5, r: 0.55, gap: 3, out: 2 },
    { type: 'root', n: 24, trail: 1.8, marker: 2.2, boulder: 4, r: 0, gap: 2, out: 0 },
    { type: 'fern', n: 60, trail: 1.4, marker: 1.8, boulder: 3.8, r: 0, gap: 1.2, out: 2 },
  ],
  shell: [
    { type: 'palm', n: 14, trail: 5.5, marker: 3.5, boulder: 6.5, r: 0.25, gap: 4, out: 2 },
    { type: 'pool', n: 8, trail: 2.6, marker: 3.5, boulder: 5.2, r: 0, gap: 5, out: 0 },
    { type: 'log', n: 7, trail: 2.5, marker: 3.5, boulder: 4.8, r: 0.6, gap: 4, out: 0 },
    { type: 'rock', n: 16, trail: 2, marker: 3, boulder: 4.4, r: 0.4, gap: 2.5, out: 0 },
    { type: 'shell', n: 90, trail: 0.9, marker: 1.4, boulder: 3.4, r: 0, gap: 0.9, out: 0 },
  ],
  drip: [
    { type: 'tree', n: 7, trail: 5.5, marker: 3.5, boulder: 6.5, r: 0.28, gap: 3, out: 3, zMin: 12 },
    { type: 'stalagmite', n: 22, trail: 2.8, marker: 3.5, boulder: 4.8, r: 0.45, gap: 2.4, out: 1 },
    { type: 'pool', n: 5, trail: 2.6, marker: 3.5, boulder: 5.2, r: 0, gap: 6, out: 0 },
    { type: 'rock', n: 20, trail: 2, marker: 3, boulder: 4.4, r: 0.4, gap: 2.2, out: 1 },
    { type: 'fern', n: 26, trail: 1.4, marker: 1.8, boulder: 3.8, r: 0, gap: 1.2, out: 1, zMin: 2 },
  ],
};

const cache = new Map();
export function sectorLayout(id) {
  if (cache.has(id)) return cache.get(id);
  const S = genSector(id), seed = C.world.seed + '|v' + C.world.genVersion, rOf = outlineFn(SECTOR_IDS.indexOf(id) * 13.7 + 3), sea = SEA[id] || null;
  const boulders = S.boulders.map(b => {
    const f = [Math.sin(b.yaw), Math.cos(b.yaw)], md = b.d / 2 + 2.3;
    return { ...b, holds: S.problems[b.id].holds, marker2: [q(b.pos[0] + f[0] * md), q(b.pos[1] + f[1] * md)] };
  });
  const land = (x, z, m) => Math.hypot(x, z) <= rOf(Math.atan2(z, x)) - m && (!sea || (sea.axis ? z : x) >= sea.limit + m);
  const gpos = S.gate, g = gate('hub', gpos, [gpos[0], gpos[1] - 10]);
  const free = (x, z) => land(x, z, 0.8) && boulders.every(b => footDist(b, x, z, 1, 1.8) > 0);
  const edges = makeTrails([gpos, ...boulders.map(b => b.marker2)], free);
  const trails = edges.map(e => e.pts), spurs = boulders.map(b => [b.marker2, [q(b.marker2[0] - Math.sin(b.yaw) * 0.8), q(b.marker2[1] - Math.cos(b.yaw) * 0.8)]]);
  const R = stream(seed, id, 'arc'), arc = [];
  for (let a = 0.02; a < Math.PI * 2 - 0.05; a += 0.205) {
    if (angDist(a, Math.PI / 2) < 0.2 || ARC_GAP[id].some(([m, w]) => angDist(a, m) < w)) continue;
    const r = rOf(a) + R.range(7, 9), rad = R.range(4.6, 6.2), near = angDist(a, Math.PI / 2) < 0.5 ? 0.6 : 1;
    arc.push({ x: q(Math.cos(a) * r), z: q(Math.sin(a) * r), r: q(rad), h: q(R.range(...ARC_H[id]) * near), seed: q(R.range(0, 50)) });
  }
  const P = stream(seed, id, 'props'), props = [];
  const paths = trails.concat(spurs);
  for (const T of BIOME[id]) {
    let n = 0;
    for (let t = 0; t < T.n * 40 && n < T.n; t++) {
      const x = q(P.range(-32, 32)), z = q(P.range(T.zMin ?? -32, 32)), s = q(P.range(0.75, 1.3)), rot = q(P.range(0, 6.283));
      if (!land(x, z, -T.out) || (sea && (sea.axis ? z : x) < sea.limit + 1)) continue;
      if (distPath(x, z, paths) < T.trail || Math.hypot(x - gpos[0], z - gpos[1]) < 5.5) continue;
      if (boulders.some(b => Math.hypot(x - b.marker2[0], z - b.marker2[1]) < T.marker || Math.hypot(x - b.pos[0], z - b.pos[1]) < T.boulder)) continue;
      if (props.some(p => Math.hypot(p.x - x, p.z - z) < (p.type === T.type ? T.gap : p.r || T.r ? 1.4 : 0.5))) continue;
      props.push({ type: T.type, x, z, s, rot, r: T.r }); n++;
    }
  }
  const outline = Array.from({ length: 64 }, (_, i) => { const a = i / 64 * Math.PI * 2, r = rOf(a); let x = Math.cos(a) * r, z = Math.sin(a) * r; if (sea) { if (sea.axis) z = Math.max(z, sea.limit); else x = Math.max(x, sea.limit); } return [q(x), q(z)]; });
  const L = { id, genVersion: S.genVersion, name: S.name, nameTh: S.nameTh, size: S.size, sea, outline, rOf, gate: g, boulders, trails, spurs, edges, arc, props };
  cache.set(id, L); return L;
}

// any problem by id (hub or generated): {id, name, nameTh?, grade, h, holds}
export function findProblem(id) {
  const hb = [...C.boulders, ...C.leadWalls, ...C.karstWalls, ...C.caveWalls].find(b => b.id === id); if (hb) return { ...hb, holds: hb.holds || PROBLEMS[id].holds };
  const sid = SECTOR_IDS.find(s => String(id).startsWith(s + '-'));
  return sid ? sectorLayout(sid).boulders.find(b => b.id === id) ?? null : null;
}
