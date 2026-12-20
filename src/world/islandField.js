// A3: what the ground of each island zone is made of, as fields over (x, z) in island coords. Pure (no three, no DOM): the ground texture (islandGround.js)
// and the scatter (islandScatter.js) both read the same field, so grass tufts stand where the texture is grass and never on a path.
// Colours are sRGB triples 0..255. Zone character (card A3): coast sand + sparse beach grass, camp trodden clearing, woods grass + clover + flowers,
// crags and wall base stony grass, azure ledge bare.
import { vnoise, smoothstep, lerp, hash } from './noise.js';

const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const P = Object.fromEntries(Object.entries({
  // the backdrop's own colours (islandBackdrop COL): the ground fades into them at the cut
  sand: '#d9c79b', grass: '#6d8a47', forest: '#5a7e41',
  // grass: soft patches, never one flat green (V2: more yellow in the sun, deeper in the hollows, as the goal's meadow)
  grassHi: '#84994e', grassYel: '#9fa056', grassLo: '#46763a', moss: '#4f7752', clover: '#7fa855', dry: '#9d9a5c',
  // sand
  sandHi: '#e6d6ab', sandLo: '#c9b583', wet: '#b4a174', duneGrass: '#a9a863', trod: '#c4aa78', trodWorn: '#b39a68',
  // dirt: warm ochre, worn centre darker, dusty edge lighter
  dirt: '#d6b97f', dirtWorn: '#c4a56e', dirtEdge: '#dfc99a', fleckLo: '#8f7146', fleckHi: '#efe2bd',
  // stone
  stone: '#a8a38e', stoneHi: '#c4bda3', stoneLo: '#8d8a78',
}).map(([k, v]) => [k, rgb(v)]));
export const PAL = P;
// N7: the ground's own height (islandMain sets it: groundHeight(x, z) in metres) gives each texel its slope; with its height over the sea it tints the ground (steep = stony, low = damp, high = drier)
export const FIELD = { height: null };

// per zone: base ground, the colour the seam fades into, scatter counts, flowers on or off. tufts / flowers / pebbles are caps (the scatter fills what the field allows).
export const STYLE = {
  coast:    { base: 'sand',  edge: 'sand',   grass: 0.0,  drift: 0.0,  clover: 0.0,  stony: 0.0,  dune: 1, tufts: 900,  flowers: 0,    pebbles: 520, bushes: 0, tuft: ['#b5b06a', '#a0a85f', '#c0b873'] },
  camp:     { base: 'grass', edge: 'grass',  grass: 0.9,  drift: 0.6,  clover: 0.6,  stony: 0.0,  dune: 0, tufts: 1700, flowers: 520,  pebbles: 380, bushes: 20, tuft: ['#789f56', '#88a95a', '#6d9150'] },
  woods:    { base: 'forest', edge: 'forest', grass: 1.0, drift: 1.0,  clover: 1.0,  stony: 0.0,  dune: 0, tufts: 1000, flowers: 380, pebbles: 300, bushes: 50, tuft: ['#6f9d4f', '#85ad56', '#5e8e48', '#9bb85c'] },
  crags:    { base: 'forest', edge: 'forest', grass: 0.8, drift: 0.25, clover: 0.2,  stony: 0.9,  dune: 0, tufts: 1700, flowers: 220,  pebbles: 900, bushes: 30, tuft: ['#6c9450', '#7d9d58', '#8d9f5c'] },
  wallbase: { base: 'forest', edge: 'grass',  grass: 0.7, drift: 0.12, clover: 0.1,  stony: 1.0,  dune: 0, tufts: 1700, flowers: 90,   pebbles: 800, bushes: 30, tuft: ['#6c9450', '#7d9d58', '#8d9f5c'] },
  azure:    { base: 'sand',  edge: 'sand',   grass: 0.0,  drift: 0.0,  clover: 0.0,  stony: 0.0,  dune: 0, tufts: 0,    flowers: 0,    pebbles: 0,   tuft: [] },
};
// V2: a tuft is a tall fan of 18 triangles (was 6): the scatter draws TUFT_K of a style's `tufts` (the caps below are the old counts, home's too: world/myCamp.js sets it)
export const TUFT_K = 0.47;
const PLAZA = 6.5;   // VG1: radius (m) of Basecamp's dirt plaza round its spawn
export const FLOWER = ['#f4f1e6', '#f5d34a', '#ee9bbd', '#a77bd1', '#fbfaf2', '#f6dc5a', '#f0a3c2'];   // VG1: white (twice), yellow (twice), pink (twice), a little purple: the goal's meadow clusters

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
  for (const t of walkTrails(D)) for (let i = 1; i < t.points.length; i++) {
    const [ax, az] = t.points[i - 1], [bx, bz] = t.points[i];
    if (Math.max(ax, bx) < near[0] || Math.min(ax, bx) > near[2] || Math.max(az, bz) < near[1] || Math.min(az, bz) > near[3]) continue;
    trail.push([ax, az, bx, bz, 1.3]);
  }
  // gates: the trail link ends in this zone (two posts 2.8 m apart): a worn patch between them, and a narrower footpath from there to the spawn
  const gates = [], foot = [], spots = [], sp = z.spawn.pos;
  for (const L of D.links.filter(l => l.kind === 'trail')) for (const e of [L.a, L.b]) if (e.zone === id) {
    gates.push(e.pos); spots.push([e.pos[0], e.pos[1], 2.6]);
    foot.push([e.pos[0], e.pos[1], sp[0], sp[1], 0.55]);
  }
  spots.push([sp[0], sp[1], 2.1]);
  const clearing = []; if (id === 'camp') { if (z.rest?.pos) clearing.push({ x: z.rest.pos[0], z: z.rest.pos[1], r: 11 }); clearing.push({ x: sp[0], z: sp[1], r: PLAZA }); }   // VG1: Basecamp's wide sandy plaza round the spawn (the goal's camp), on top of the clearing at the rest spot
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
    for (const cl of clearing) if (Math.abs(x - cl.x) < cl.r + 14 && Math.abs(q - cl.z) < cl.r + 14) { const d = Math.hypot(x - cl.x, q - cl.z) - (cl.r + rag * 5 + (L[1] - 0.5) * 3); path = Math.max(path, (1 - smoothstep(-2.5, 0.6, d)) * 0.92); core = Math.max(core, 1 - smoothstep(-cl.r, -3, d)); }
    // O1: the trails run on past the edge (the backdrop's ground draws the same paths now: groundLook.js)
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

// ---- O1: one ground for the whole island. The zone grounds and the backdrop's terrain are drawn by the same shader (groundLook.js) from two island-wide maps
// baked here: the paths (worn dirt and its darker core, 0.5 m) and the ground kind (sand, grass, forest weights and how stony, 2 m). Inside a zone and ~20 m round it the
// kind is the zone's STYLE; further out it is read from Blender's terrain colour. Everything else (patches, clover, ripples, grain, slope, wet sand) is worked out per
// pixel in world space, so the detail has the same size everywhere and nothing changes at a zone's edge.
// the trails you walk (a rappel or a boat line in D.trails is not a path on the ground)
export const walkTrails = D => (D.trails || []).filter(t => { const l = (D.links || []).find(q => q.id === t.id); return !l || l.kind === 'trail'; });
// every path shape on the island: trails (w 1.0), the footpath from each trail end to its zone's spawn, the worn spots at gates and spawn, Basecamp's clearing
export function pathShapes(D, ids) {
  const trail = [], foot = [], spots = [], clear = [];
  for (const t of walkTrails(D)) for (let i = 1; i < t.points.length; i++) trail.push([...t.points[i - 1], ...t.points[i], 1.3]);
  for (const z of D.zones) {
    if (ids && !ids.includes(z.id)) continue; const sp = z.spawn?.pos; if (!sp) continue;
    for (const L of (D.links || []).filter(l => l.kind === 'trail')) for (const e of [L.a, L.b]) if (e.zone === z.id) { spots.push([e.pos[0], e.pos[1], 2.6]); foot.push([e.pos[0], e.pos[1], sp[0], sp[1], 0.55]); }
    spots.push([sp[0], sp[1], 2.1]);
    if (z.id === 'camp') { if (z.rest?.pos) clear.push([z.rest.pos[0], z.rest.pos[1], 11]); clear.push([sp[0], sp[1], PLAZA]); }
  }
  return { trail, foot, spots, clear };
}
// path (0..1) and wear (the darker core, 0..1) at a point: the same shapes and ragged edges as a zone's field (sample above)
// each kind of shape: the box it can reach, and what it adds at a point (o = [path, core], kept as the max). rag: the ragged-edge noise at the point
const segBox = s => [Math.min(s[0], s[2]) - 3, Math.min(s[1], s[3]) - 3, Math.max(s[0], s[2]) + 3, Math.max(s[1], s[3]) + 3];
const SHAPE = {
  trail: [segBox, ([ax, az, bx, bz, w], x, q, rag, o) => { const d = segDist(x, q, ax, az, bx, bz) - (w + rag * 0.7 * w); o[0] = Math.max(o[0], 1 - smoothstep(-0.3, 0.3, d)); o[1] = Math.max(o[1], 1 - smoothstep(-w, -0.1, d)); }],
  foot: [segBox, ([ax, az, bx, bz, w], x, q, rag, o) => { const d = segDist(x, q, ax, az, bx, bz) - (w + rag * 0.8 * w); o[0] = Math.max(o[0], (1 - smoothstep(-0.2, 0.25, d)) * 0.8); o[1] = Math.max(o[1], (1 - smoothstep(-w, 0, d)) * 0.6); }],
  spots: [([x, z, r]) => [x - r - 4, z - r - 4, x + r + 4, z + r + 4], ([sx, sz, r], x, q, rag, o) => { const d = Math.hypot(x - sx, q - sz) - (r + rag * 1.3); o[0] = Math.max(o[0], 1 - smoothstep(-0.5, 0.4, d)); o[1] = Math.max(o[1], 1 - smoothstep(-r, -0.2, d)); }],
  clear: [([x, z, r]) => [x - r - 14, z - r - 14, x + r + 14, z + r + 14], ([cx, cz, r], x, q, rag, o) => { const d = Math.hypot(x - cx, q - cz) - (r + rag * 5 + (vnoise(x * 0.13 + 1, q * 0.13 + 9) - 0.5) * 3); o[0] = Math.max(o[0], (1 - smoothstep(-2.5, 0.6, d)) * 0.92); o[1] = Math.max(o[1], 1 - smoothstep(-r, -3, d)); }],
};
const ragAt = (x, q) => vnoise(x * 1.4 + 11, q * 1.4 + 5) - 0.5;
export function pathAt(S, x, q, out) {
  const rag = ragAt(x, q), o = [0, 0];
  for (const [k, [box, add]] of Object.entries(SHAPE)) for (const s of S[k]) { const b = box(s); if (x >= b[0] && x <= b[2] && q >= b[1] && q <= b[3]) add(s, x, q, rag, o); }
  out[0] = o[0]; out[1] = o[1] * o[0]; return out;
}
// the ground kind of a zone: [sand, grass, forest, stony]
const KIND = { sand: [1, 0, 0], grass: [0, 1, 0], forest: [0, 0, 1] };
export const zoneKind = id => { const S = STYLE[id] || STYLE.camp; return [...KIND[S.base], S.stony]; };
// Blender's terrain colour -> the same four weights (nearest of four colours, soft); grey rock counts as stony forest ground
const PROTO = [[225, 205, 155], [125, 158, 84], [106, 142, 72], [150, 150, 122]];
export function kindOfColour(rgb, out) {
  let s = 0; const w = PROTO.map(p => { const d2 = (rgb[0] - p[0]) ** 2 + (rgb[1] - p[1]) ** 2 + (rgb[2] - p[2]) ** 2, v = Math.exp(-d2 / (2 * 22 * 22)) + 1e-6; s += v; return v; });
  out[0] = w[0] / s; out[1] = w[1] / s; out[2] = (w[2] + w[3]) / s; out[3] = w[3] / s; return out;
}
// the two maps. zones: [{ id, rect }]; blender(x, z, out) -> sRGB of Blender's terrain there or null; h(x, z) -> island height (m over the sea)
// returns { path: { x0, z0, cell, nx, nz, data }, kind: { ... } }, RGBA bytes, texel (i, j) centred at x0 + (i + 0.5) * cell
export function bakeGround(D, zones, blender, h, ext = [-320, -320, 320, 320]) {
  const S = pathShapes(D, zones.map(z => z.id)), o = [0, 0], bc = [0, 0, 0], k4 = [0, 0, 0, 0];
  // paths: the box round every shape, 4 m more, and one empty texel all round (clamp-to-edge then reads no path outside)
  const bx = [1e9, 1e9, -1e9, -1e9], grow = (x, z, r) => { bx[0] = Math.min(bx[0], x - r); bx[1] = Math.min(bx[1], z - r); bx[2] = Math.max(bx[2], x + r); bx[3] = Math.max(bx[3], z + r); };
  for (const [ax, az, cx, cz] of [...S.trail, ...S.foot]) { grow(ax, az, 5); grow(cx, cz, 5); } for (const [x, z, r] of [...S.spots, ...S.clear]) grow(x, z, r + 16);
  const PC = 0.5, pnx = Math.ceil((bx[2] - bx[0]) / PC) + 2, pnz = Math.ceil((bx[3] - bx[1]) / PC) + 2, px0 = bx[0] - PC, pz0 = bx[1] - PC, pd = new Uint8Array(pnx * pnz * 4);
  // each shape is drawn over its own box only (the same sums as pathAt at every texel, far fewer of them)
  const PP = new Float32Array(pnx * pnz), PK = new Float32Array(pnx * pnz), RG = new Float32Array(pnx * pnz).fill(NaN), acc = [0, 0];
  for (const [kk, [box, add]] of Object.entries(SHAPE)) for (const s of S[kk]) {
    const b = box(s), i0 = Math.max(1, Math.ceil((b[0] - px0) / PC - 0.5)), i1 = Math.min(pnx - 2, Math.floor((b[2] - px0) / PC - 0.5)), j0 = Math.max(1, Math.ceil((b[1] - pz0) / PC - 0.5)), j1 = Math.min(pnz - 2, Math.floor((b[3] - pz0) / PC - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = px0 + (i + 0.5) * PC, q = pz0 + (j + 0.5) * PC, n = j * pnx + i; if (x < b[0] || x > b[2] || q < b[1] || q > b[3]) continue;
      let rag = RG[n]; if (rag !== rag) rag = RG[n] = ragAt(x, q); acc[0] = PP[n]; acc[1] = PK[n]; add(s, x, q, rag, acc); PP[n] = acc[0]; PK[n] = acc[1];
    }
  }
  for (let j = 1; j < pnz - 1; j++) for (let i = 1; i < pnx - 1; i++) { const n = j * pnx + i, k = n * 4; pd[k] = Math.round(PP[n] * 255); pd[k + 1] = Math.round(PK[n] * PP[n] * 255); pd[k + 3] = 255; }
  // kind: the zone's own within ~20 m of its rect (a ragged edge), Blender's colour beyond; under the sea: sand
  const KC = 2, knx = Math.round((ext[2] - ext[0]) / KC), knz = Math.round((ext[3] - ext[1]) / KC), kd = new Uint8Array(knx * knz * 4), zk = zones.map(z => zoneKind(z.id));
  for (let j = 0; j < knz; j++) for (let i = 0; i < knx; i++) {
    const x = ext[0] + (i + 0.5) * KC, q = ext[1] + (j + 0.5) * KC, jag = (vnoise(x * 0.05 + 3, q * 0.05 + 7) - 0.5) * 14 + (vnoise(x * 0.17, q * 0.17) - 0.5) * 4;
    const acc = [0, 0, 0, 0]; let wz = 0;
    zones.forEach((z, n) => { const w = 1 - smoothstep(4, 24, rectDist(x, q, z.rect) + jag); if (w > 0) { wz += w; for (let a = 0; a < 4; a++) acc[a] += zk[n][a] * w; } });
    if (wz > 1) { for (let a = 0; a < 4; a++) acc[a] /= wz; wz = 1; }
    if (wz < 1) { if (h(x, q) < -0.4 || !blender(x, q, bc)) { k4[0] = 1; k4[1] = k4[2] = k4[3] = 0; } else kindOfColour(bc, k4); for (let a = 0; a < 4; a++) acc[a] += k4[a] * (1 - wz); }
    const k = (j * knx + i) * 4, s = acc[0] + acc[1] + acc[2] || 1; kd[k] = Math.round(acc[0] / s * 255); kd[k + 1] = Math.round(acc[1] / s * 255); kd[k + 2] = Math.round(acc[2] / s * 255); kd[k + 3] = Math.round(Math.min(1, acc[3]) * 255);
  }
  return { path: { x0: px0, z0: pz0, cell: PC, nx: pnx, nz: pnz, data: pd }, kind: { x0: ext[0], z0: ext[1], cell: KC, nx: knx, nz: knz, data: kd } };
}
