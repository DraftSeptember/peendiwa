// A3: what the ground of each island zone is made of, as fields over (x, z) in island coords. Pure (no three, no DOM): the ground texture (islandGround.js)
// and the scatter (islandScatter.js) both read the same field, so grass tufts stand where the texture is grass and never on a path.
// Colours are sRGB triples 0..255. Zone character (card A3): coast sand + sparse beach grass, camp trodden clearing, woods grass + clover + flowers,
// crags and wall base stony grass, azure ledge bare.
import { vnoise, smoothstep, lerp, hash } from './noise.js';

const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const P = Object.fromEntries(Object.entries({
  // the backdrop's own colours (islandBackdrop COL): the ground fades into them at the cut
  sand: '#d9c79b', grass: '#829a5f', forest: '#6a8a4c',
  // grass: soft patches, never one flat green
  grassHi: '#9bb15f', grassYel: '#b3b868', grassLo: '#628a4a', moss: '#5f8a55', clover: '#8fb862', dry: '#a9a468',
  // sand
  sandHi: '#e6d6ab', sandLo: '#c9b583', wet: '#b4a174', duneGrass: '#a9a863', trod: '#c4aa78', trodWorn: '#b39a68',
  // dirt: warm ochre, worn centre darker, dusty edge lighter
  dirt: '#aa8b5f', dirtWorn: '#957653', dirtEdge: '#bfa578', fleckLo: '#7e6a4e', fleckHi: '#dccfb2',
  // stone
  stone: '#a8a38e', stoneHi: '#c4bda3', stoneLo: '#8d8a78',
}).map(([k, v]) => [k, rgb(v)]));
export const PAL = P;
// N7: the ground's own height (islandMain sets it: groundHeight(x, z) in metres) gives each texel its slope; with its height over the sea it tints the ground (steep = stony, low = damp, high = drier)
export const FIELD = { height: null };

// per zone: base ground, the colour the seam fades into, scatter counts, flowers on or off. tufts / flowers / pebbles are caps (the scatter fills what the field allows).
export const STYLE = {
  coast:    { base: 'sand',  edge: 'sand',   grass: 0.0,  drift: 0.0,  clover: 0.0,  stony: 0.0,  dune: 1, tufts: 900,  flowers: 0,    pebbles: 520, tuft: ['#b5b06a', '#a0a85f', '#c0b873'] },
  camp:     { base: 'grass', edge: 'grass',  grass: 0.9,  drift: 0.35, clover: 0.6,  stony: 0.0,  dune: 0, tufts: 2600, flowers: 320,  pebbles: 380, tuft: ['#7da859', '#8fb35f', '#6f9a50'] },
  woods:    { base: 'forest', edge: 'forest', grass: 1.0, drift: 1.0,  clover: 1.0,  stony: 0.0,  dune: 0, tufts: 1600, flowers: 320, pebbles: 300, tuft: ['#6f9d4f', '#85ad56', '#5e8e48', '#9bb85c'] },
  crags:    { base: 'forest', edge: 'forest', grass: 0.8, drift: 0.25, clover: 0.2,  stony: 0.9,  dune: 0, tufts: 2800, flowers: 160,  pebbles: 900, tuft: ['#6c9450', '#7d9d58', '#8d9f5c'] },
  wallbase: { base: 'forest', edge: 'grass',  grass: 0.7, drift: 0.12, clover: 0.1,  stony: 1.0,  dune: 0, tufts: 1700, flowers: 70,   pebbles: 800, tuft: ['#6c9450', '#7d9d58', '#8d9f5c'] },
  azure:    { base: 'sand',  edge: 'sand',   grass: 0.0,  drift: 0.0,  clover: 0.0,  stony: 0.0,  dune: 0, tufts: 0,    flowers: 0,    pebbles: 0,   tuft: [] },
};
export const FLOWER = ['#f4f1e6', '#f5d34a', '#e98fb0', '#a77bd1', '#fbfaf2', '#f3b23d'];   // white (twice), yellow, pink, a little purple, marigold

const rectDist = (x, z, r) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3]));
function segDist(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)) : 0; return Math.hypot(x - ax - dx * t, z - az - dz * t); }

// the field of one zone. D = island.json, id = zone id.
export function makeField(D, id) {
  const z = D.zones.find(q => q.id === id), c = z.center, rect = [c[0] - z.size[0] / 2, c[1] - z.size[1] / 2, c[0] + z.size[0] / 2, c[1] + z.size[1] / 2];
  const S = STYLE[id] || STYLE.azure, near = rect.map((v, i) => (i < 2 ? v - 40 : v + 40));
  // N7: the slope (from the ground's own height, 4 samples) is kept on a 1.6 m lattice, filled when first asked for, and blended between its nodes: a texel costs no height sample of its own
  const SC = 1.6, SW = Math.ceil((near[2] - near[0]) / SC) + 3, SH = Math.ceil((near[3] - near[1]) / SC) + 3, SG = new Float32Array(SW * SH).fill(NaN);
  const node = (i, j) => { const k = j * SW + i; if (SG[k] !== SG[k]) { const e = 0.8, hf = FIELD.height, x = near[0] + i * SC, q = near[1] + j * SC; SG[k] = Math.hypot(hf(x + e, q) - hf(x - e, q), hf(x, q + e) - hf(x, q - e)) / (2 * e); } return SG[k]; };
  const slopeAt = (x, q) => { const u = (x - near[0]) / SC, v = (q - near[1]) / SC, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= SW - 1 || j >= SH - 1) return 0; const fu = u - i, fv = v - j;
    return (node(i, j) * (1 - fu) + node(i + 1, j) * fu) * (1 - fv) + (node(i, j + 1) * (1 - fu) + node(i + 1, j + 1) * fu) * fv; };
  // trails: every segment of D.trails that comes within 40 m of the zone; half-width 1.0 m (a trail is 2 m of worn dirt)
  const trail = [];
  for (const t of D.trails || []) for (let i = 1; i < t.points.length; i++) {
    const [ax, az] = t.points[i - 1], [bx, bz] = t.points[i];
    if (Math.max(ax, bx) < near[0] || Math.min(ax, bx) > near[2] || Math.max(az, bz) < near[1] || Math.min(az, bz) > near[3]) continue;
    trail.push([ax, az, bx, bz, 1.0]);
  }
  // gates: the trail link ends in this zone (two posts 2.8 m apart): a worn patch between them, and a narrower footpath from there to the spawn
  const gates = [], foot = [], spots = [], sp = z.spawn.pos;
  for (const L of D.links.filter(l => l.kind === 'trail')) for (const e of [L.a, L.b]) if (e.zone === id) {
    gates.push(e.pos); spots.push([e.pos[0], e.pos[1], 2.6]);
    foot.push([e.pos[0], e.pos[1], sp[0], sp[1], 0.42]);
  }
  spots.push([sp[0], sp[1], 2.1]);
  const clearing = id === 'camp' && z.rest?.pos ? { x: z.rest.pos[0], z: z.rest.pos[1], r: 11 } : null;
  const posts = [];   // link posts, as in islandMain.js: two at gate.pos +- 1.4 across the inward direction
  for (const g of gates) { const l = Math.hypot(c[0] - g[0], c[1] - g[1]) || 1, ix = (c[0] - g[0]) / l, iz = (c[1] - g[1]) / l; for (const s of [-1.4, 1.4]) posts.push([g[0] - iz * s, g[1] + ix * s]); }
  // the slow noise (patches, drifts, clover) lives on a coarse lattice (0.6 m) and is interpolated: the texture paint and the scatter both sample it thousands of times
  const LS = 0.6, LP = 16, lx0 = rect[0] - LP, lz0 = rect[1] - LP, LW = Math.ceil((rect[2] - rect[0] + 2 * LP) / LS) + 2, LH = Math.ceil((rect[3] - rect[1] + 2 * LP) / LS) + 2;
  let lat = null;   // built on the first sample
  const build = () => { lat = Array.from({ length: 7 }, () => new Float32Array(LW * LH));
  for (let j = 0; j < LH; j++) for (let i = 0; i < LW; i++) {
    const x = lx0 + i * LS, q = lz0 + j * LS, k = j * LW + i, n2 = vnoise(x * 0.13 + 1, q * 0.13 + 9), n3 = vnoise(x * 0.55 + 4, q * 0.55 + 2);
    lat[0][k] = vnoise(x * 0.045 + 7, q * 0.045 + 3); lat[1][k] = n2; lat[2][k] = vnoise(x * 0.05 + 40, q * 0.05 + 17);
    lat[3][k] = vnoise(x * 0.07 + 13, q * 0.07 + 2) * 0.7 + n2 * 0.3; lat[4][k] = vnoise(x * 0.09 + 20, q * 0.09 + 5); lat[5][k] = vnoise(x * 0.07 + 11, q * 0.07 + 31) * 0.75 + n3 * 0.25; lat[6][k] = n3;
  } };
  const L = new Float32Array(7);   // the lattice at the last sampled point
  function atLattice(x, q) {
    if (!lat) build();
    const fx = Math.min(LW - 1.001, Math.max(0, (x - lx0) / LS)), fz = Math.min(LH - 1.001, Math.max(0, (q - lz0) / LS)), i = fx | 0, j = fz | 0, u = fx - i, w = fz - j, k = j * LW + i;
    const a = (1 - u) * (1 - w), b = u * (1 - w), c = (1 - u) * w, d = u * w;
    for (let m = 0; m < 7; m++) { const t = lat[m]; L[m] = t[k] * a + t[k + 1] * b + t[k + LW] * c + t[k + LW + 1] * d; }
  }
  const out0 = { z, id, rect, style: S, gates, posts, spawn: sp, clearing, trail, foot, spots, rectDist: (x, q) => rectDist(x, q, rect), sample };
  return out0;

  // out: path 0..1 (worn dirt), wear 0..1 (the darker core), grass 0..1 (where tufts may stand), clover, drift (flowers), stony, hi / lo (patch tints), dune (beach grass), wet (damp sand), seam 0..1 (fade to the backdrop colour)
  function sample(x, q, hRel, out) {
    const rd = rectDist(x, q, rect), rag = vnoise(x * 1.4 + 11, q * 1.4 + 5) - 0.5; atLattice(x, q);
    let path = 0, core = 0;
    for (const [ax, az, bx, bz, w] of trail) { if (x < Math.min(ax, bx) - 3 || x > Math.max(ax, bx) + 3 || q < Math.min(az, bz) - 3 || q > Math.max(az, bz) + 3) continue; const d = segDist(x, q, ax, az, bx, bz) - (w + rag * 0.7 * w); path = Math.max(path, 1 - smoothstep(-0.3, 0.3, d)); core = Math.max(core, 1 - smoothstep(-w, -0.1, d)); }
    for (const [ax, az, bx, bz, w] of foot) { if (x < Math.min(ax, bx) - 3 || x > Math.max(ax, bx) + 3 || q < Math.min(az, bz) - 3 || q > Math.max(az, bz) + 3) continue; const d = segDist(x, q, ax, az, bx, bz) - (w + rag * 0.8 * w); path = Math.max(path, (1 - smoothstep(-0.2, 0.25, d)) * 0.8); core = Math.max(core, (1 - smoothstep(-w, 0, d)) * 0.6); }
    for (const [sx, sz, r] of spots) { if (Math.abs(x - sx) > r + 4 || Math.abs(q - sz) > r + 4) continue; const d = Math.hypot(x - sx, q - sz) - (r + rag * 1.3); path = Math.max(path, 1 - smoothstep(-0.5, 0.4, d)); core = Math.max(core, 1 - smoothstep(-r, -0.2, d)); }
    if (clearing && Math.abs(x - clearing.x) < clearing.r + 14 && Math.abs(q - clearing.z) < clearing.r + 14) { const d = Math.hypot(x - clearing.x, q - clearing.z) - (clearing.r + rag * 5 + (L[1] - 0.5) * 3); path = Math.max(path, (1 - smoothstep(-2.5, 0.6, d)) * 0.92); core = Math.max(core, 1 - smoothstep(-clearing.r, -3, d)); }
    // trails and patches run on past the edge and fade out before the backdrop's cut (10 m): the backdrop has no path
    const trim = 1 - smoothstep(6, 9.5, rd); path *= trim; core *= trim;
    const free = 1 - path;
    out.path = path; out.wear = core * path;
    out.hi = smoothstep(0.48, 0.74, L[0]) * free; out.lo = smoothstep(0.5, 0.76, L[2]) * free;
    out.dune = S.dune ? smoothstep(0.55, 0.7, L[3]) * free : 0;
    out.wet = S.base === 'sand' ? smoothstep(0.7, 0.05, hRel + (L[1] - 0.5) * 0.5) : 0;
    out.stony = S.stony ? smoothstep(0.46, 0.66, L[1] * 0.6 + L[0] * 0.4 + (S.stony - 0.5) * 0.25) * free : 0;
    out.clover = S.clover ? smoothstep(0.62, 0.76, L[4]) * S.clover * free : 0;
    out.drift = S.drift ? smoothstep(0.52, 0.74, L[5]) * S.drift * free * (1 - out.stony * 0.7) : 0;
    out.grass = (S.base === 'sand' ? out.dune * 0.6 : S.grass * (1 - out.stony * 0.5)) * free;
    out.seam = smoothstep(4, 11, rd);
    out.hRel = hRel; out.slope = 0;
    if (FIELD.height) out.slope = slopeAt(x, q);
    return out;
  }
}

export function fieldNew() { return { path: 0, wear: 0, hi: 0, lo: 0, dune: 0, wet: 0, stony: 0, clover: 0, drift: 0, grass: 0, seam: 0, hRel: 0, slope: 0 }; }

// ground colour at a texel, sRGB 0..255 into col[0..2]
const mix = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; };
const tmp = [0, 0, 0];
export function groundColor(F, S, x, q, out) {
  const base = P[S.base], c = out;
  c[0] = base[0]; c[1] = base[1]; c[2] = base[2];
  const grain = hash(Math.floor(x * 5), Math.floor(q * 5)), mid = vnoise(x * 0.9 + 2, q * 0.9 + 8);
  if (S.base === 'sand') {
    mix(c, P.sandHi, F.hi * 0.7, c); mix(c, P.sandLo, F.lo * 0.7, c); mix(c, P.wet, F.wet * 0.55, c); mix(c, P.duneGrass, F.dune * 0.55, c);
    mix(c, P.sandLo, smoothstep(0.62, 0.8, mid) * 0.35, c);   // ripples
  } else {
    mix(c, P.grassHi, F.hi * 0.8, c); mix(c, P.grassYel, F.hi * smoothstep(0.55, 0.9, mid) * 0.6, c); mix(c, P.grassLo, F.lo * 0.85, c);
    mix(c, P.moss, F.lo * smoothstep(0.5, 0.9, 1 - mid) * 0.4, c);
    if (F.clover > 0) { const cl = hash(Math.floor(x * 4.5) + 3, Math.floor(q * 4.5) + 9); mix(c, P.clover, F.clover * (0.35 + 0.45 * (cl > 0.55 ? 1 : 0)), c); if (cl > 0.96) mix(c, [236, 238, 222], F.clover * 0.45, c); }
    mix(c, P.dry, smoothstep(0.7, 0.9, mid) * 0.18 * (1 - F.lo), c);
    if (F.stony > 0) { mix(c, P.stone, F.stony * 0.6, c); mix(c, P.stoneHi, F.stony * smoothstep(0.6, 0.85, mid) * 0.5, c); mix(c, P.stoneLo, F.stony * (grain > 0.8 ? 0.5 : 0), c); }
  }
  // N7: height and slope. Steeper ground shows the stone through the grass (sand: darker, packed), the damp low ground goes a deeper green, the high ground a little drier and yellower
  if (F.slope > 0.32 || F.hRel < 2.6 || F.hRel > 6) { const steep = smoothstep(0.32, 0.95, F.slope) * (1 - F.path) * (1 - F.seam), low = (1 - smoothstep(0.4, 2.6, F.hRel)) * (1 - F.path) * (1 - F.seam), high = smoothstep(6, 60, F.hRel) * (1 - F.path) * (1 - F.seam);
    if (S.base === 'sand') { mix(c, P.sandLo, steep * 0.55, c); mix(c, P.wet, low * 0.25, c); }
    else { mix(c, P.stone, steep * 0.55, c); mix(c, P.stoneLo, steep * smoothstep(0.7, 1.4, F.slope) * 0.35, c); mix(c, P.grassLo, low * 0.3, c); mix(c, P.dry, high * 0.22, c); } }
  if (F.path > 0) {
    // dirt: dusty lighter edge, worn darker core, pebble flecks
    const sandy = S.base === 'sand';
    mix(sandy ? P.sandHi : P.dirtEdge, sandy ? P.trod : P.dirt, smoothstep(0.2, 0.8, F.path), tmp); mix(tmp, sandy ? P.trodWorn : P.dirtWorn, F.wear, tmp);
    const fk = hash(Math.floor(x * 7) + 5, Math.floor(q * 7) + 1); if (fk > 0.92) mix(tmp, P.fleckHi, 0.3, tmp); else if (fk < 0.06) mix(tmp, P.fleckLo, 0.3, tmp);
    mix(c, tmp, Math.min(1, F.path * 1.15), c);
  }
  const g = (grain - 0.5) * 7; c[0] += g; c[1] += g; c[2] += g;   // fine grain
  // fade into the backdrop's colour at the cut
  if (F.seam > 0) { mix(c, P[S.edge], F.seam, c); }
  return c;
}
export { lerp };
