// V2: the island's trees, painted like docs/art/GOAL_camp.webp: broadleaf trees of round leaf clumps (5-9 a tree) on a trunk with its main branches showing, bushes of
// 3-5 small clumps, and the pines and palms of the Kenney kit given the same light-on-top, dark-underneath greens. A pure leaf module (no three, no DOM; node scripts use it):
// islandTrees.js fetches it as its own small chunk at the start (the start bundle stays where it was). restyle(kits) replaces the kits' models in place, keeping what the game reads:
// the foot (y = -0.05), the trunk radius (kit.trunk: the colliders and the keep-clear rings are unchanged), the name, bush and the triangle counts of the order of the old models.
// A model is { pos, col (linear rgb), nor, tris }: three corners a triangle, normals smooth (a clump reads as a ball), colours light on top, dark under the crown.
// no imports at all: this chunk is loaded with a top-level await by the start chunk, and an import back into the start chunk (noise.js lives there) would wait for itself in the built game
const rng = seed => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };   // the same as noise.js rng

const srgb = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// leaf greens: [shade, mid, light] per tree kind (sRGB), the bark: [foot, top]
// VG2: nearer the goal picture's greens: less saturated, the light side a warm soft olive-lime, the shade side a dark blue-green (the goal's crowns turn teal in their own shadow)
const GREEN = {
  round: ['#2f5a45', '#668a42', '#a8b95a'], detailed: ['#2d5a47', '#608740', '#9fb55c'], tall: ['#2a5444', '#5a8545', '#98b25c'], fat: ['#34603f', '#6f9042', '#b0bb58'],
  oak: ['#2b5243', '#58803f', '#92aa50'], plateau: ['#335d45', '#6c8f44', '#aab95e'], bush: ['#31604a', '#628c45', '#a5ba5c'],
  pine: ['#1f4a3a', '#37694a', '#6f9a55'], palm: ['#487c42', '#6c9c48', '#adc45f'],
}, BARK = ['#55412f', '#8f7456'];   // VG2: bark a lighter, greyer brown (the goal's trunks are slim and warm, not chocolate)
const mute = c => { const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; return c.map(v => (v + (l - v) * 0.14) * 0.96); };   // VG2: the goal's crowns are olive, not lime: a seventh of the colour out, a little darker
const G = Object.fromEntries(Object.entries(GREEN).map(([k, v]) => [k, v.map(h => mute(srgb(h)))])), B = BARK.map(srgb);
const leaf = (p, g) => (g < 0.5 ? mix(p[0], p[1], sst(0, 0.5, g)) : mix(p[1], p[2], sst(0.5, 1, g)));

// icosahedron (12 points, 20 faces): a clump is one, squashed and pushed about a little
const T = (1 + Math.sqrt(5)) / 2, IV = [[-1, T, 0], [1, T, 0], [-1, -T, 0], [1, -T, 0], [0, -1, T], [0, 1, T], [0, -1, -T], [0, 1, -T], [T, 0, -1], [T, 0, 1], [-T, 0, -1], [-T, 0, 1]].map(v => { const l = Math.hypot(...v); return v.map(c => c / l); });
const IF = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];

function builder() {
  const pos = [], col = [], nor = [], centres = [], leafAt = []; let clumps = 0;
  const corner = (p, n, c) => { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); col.push(c[0], c[1], c[2]); };
  // a clump at (cx, cy, cz), radii (rx, ry, rz); jit = how lumpy; pal = [shade, mid, light]; y0..y1 = the crown's height range (the colour climbs with it); bias shifts the clump's colour
  const clump = (r, cx, cy, cz, rx, ry, rz, pal, y0, y1, jit = 0.08, bias = 0) => {
    clumps++; centres.push([cx, cy, cz]); const j = IV.map(() => 1 + (r() - 0.5) * 2 * jit), spin = r() * 6.2832, cs = Math.cos(spin), sn = Math.sin(spin), tone = (r() - 0.5) * 0.16 + bias;
    const P = IV.map((v, i) => { const x = v[0] * cs - v[2] * sn, z = v[0] * sn + v[2] * cs; return { x, y: v[1], z, p: [cx + x * rx * j[i], cy + v[1] * ry * j[i], cz + z * rz * j[i]] }; });
    for (const f of IF) for (const i of f) {
      const q = P[i], l = Math.hypot(q.x, q.y * 0.8 + 0.3, q.z), up = q.y * 0.5 + 0.5, t = Math.min(1, Math.max(0, (q.p[1] - y0) / (y1 - y0 || 1)));
      leafAt.push(pos.length / 3);
      corner(q.p, [q.x / l, (q.y * 0.8 + 0.3) / l, q.z / l], leaf(pal, Math.min(1, Math.max(0, 0.8 * t + 0.2 * up + tone))));
    }
  };
  // a tube along pts [[x, y, z]] with radii, `sides` round: bark (foot colour at the first point, top colour at the last); smooth normals
  const tube = (pts, rad, sides, c0 = B[0], c1 = B[1]) => {
    const rings = pts.map((p, k) => {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dl = Math.hypot(...d) || 1; d[0] /= dl; d[1] /= dl; d[2] /= dl;
      const ref = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let u = [d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0]]; const ul = Math.hypot(...u); u = u.map(q => q / ul);
      const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], c = mix(c0, c1, k / (pts.length - 1));
      return Array.from({ length: sides }, (_, s) => { const a = s / sides * 6.2832, ca = Math.cos(a), sa = Math.sin(a), n = [u[0] * ca + v[0] * sa, u[1] * ca + v[1] * sa, u[2] * ca + v[2] * sa]; return { p: [p[0] + n[0] * rad[k], p[1] + n[1] * rad[k], p[2] + n[2] * rad[k]], n, c }; });
    });
    for (let k = 0; k + 1 < rings.length; k++) for (let s = 0; s < sides; s++) {
      const a = rings[k][s], b = rings[k][(s + 1) % sides], c = rings[k + 1][s], d = rings[k + 1][(s + 1) % sides];
      for (const q of [a, c, b, b, c, d]) corner(q.p, q.n, q.c);
    }
  };
  // done(): the leaf corners' normals are half the clump's own (a ball each) and half pointing away from the middle of the whole crown, so the crown lights as one soft ball
  // (a clump has 12 corners only: on its own its light would band along the faces)
  return { clump, tube, done: () => {
    const m = centres.reduce((a, c) => [a[0] + c[0] / centres.length, a[1] + c[1] / centres.length, a[2] + c[2] / centres.length], [0, 0, 0]);
    for (const k of leafAt) { const o = k * 3; let dx = pos[o] - m[0], dy = (pos[o + 1] - m[1]) * 0.8 + 0.15, dz = pos[o + 2] - m[2]; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      const x = nor[o] * 0.5 + dx * 0.5, y = nor[o + 1] * 0.5 + dy * 0.5, z = nor[o + 2] * 0.5 + dz * 0.5, l = Math.hypot(x, y, z) || 1; nor[o] = x / l; nor[o + 1] = y / l; nor[o + 2] = z / l; }
    return { pos: new Float32Array(pos), col: new Float32Array(col), nor: new Float32Array(nor), tris: pos.length / 9, clumps };
  } };
}

// the trees. Heights are the old models' (kit units: about 10 m a unit), crowns wider (the goal's crowns lean on each other)
// spec: top y of the crown, crown radius R, y where the crown starts, trunk radius (kit.trunk), clumps, flatness (ry / rx), branches, lean (the trunk's bend)
const TREE = {
  tree_default: { kind: 'round', top: 1.62, R: 0.5, c0: 0.62, n: 7, flat: 0.82, br: 3, lean: 0.05 },
  tree_detailed: { kind: 'detailed', top: 1.34, R: 0.5, c0: 0.42, n: 9, flat: 0.8, br: 3, lean: -0.04 },
  tree_tall: { kind: 'tall', top: 1.7, R: 0.31, c0: 0.5, n: 6, flat: 1.15, br: 2, lean: 0.03 },
  tree_fat: { kind: 'fat', top: 1.12, R: 0.5, c0: 0.3, n: 6, flat: 0.78, br: 2, lean: 0.06 },
  tree_oak: { kind: 'oak', top: 1.3, R: 0.54, c0: 0.52, n: 7, flat: 0.7, br: 3, lean: -0.05 },
  tree_plateau: { kind: 'plateau', top: 1.3, R: 0.52, c0: 0.46, n: 7, flat: 0.55, br: 2, lean: 0.04 },
};
function broadleaf(name, trunk0, seed) {
  const trunk = trunk0 * 0.66,   // VG2: slimmer visible trunk (kit.trunk, the collider, is unchanged)
    S = TREE[name], r = rng(seed), b = builder(), pal = G[S.kind], { top, R, c0, n, flat, br, lean } = S, y0 = c0 - 0.1, y1 = top, rt = Math.max(0.05, trunk);
  const clumps = [];   // [x, y, z, radius]
  const ang0 = r() * 6.2832;
  if (S.kind === 'tall') {   // a stack up the stem, leaning left and right
    for (let i = 0; i < n; i++) { const t = i / (n - 1), a = ang0 + i * 2.4, off = (1 - t * 0.5) * R * 0.55, rad = R * (0.92 - t * 0.38); clumps.push([Math.cos(a) * off * (i ? 1 : 0), c0 + 0.1 + t * (top - c0 - 0.2), Math.sin(a) * off * (i ? 1 : 0), rad]); }
  } else if (S.kind === 'plateau') {   // two flat tiers
    const low = 4, hi = n - low;
    for (let i = 0; i < low; i++) { const a = ang0 + i / low * 6.2832 + (r() - 0.5) * 0.4; clumps.push([Math.cos(a) * R * 0.62, c0 + 0.12 + r() * 0.06, Math.sin(a) * R * 0.62, R * 0.52]); }
    for (let i = 0; i < hi; i++) { const a = ang0 + 0.8 + i / hi * 6.2832; clumps.push([hi > 1 ? Math.cos(a) * R * 0.3 : 0, top - 0.2 + r() * 0.04, hi > 1 ? Math.sin(a) * R * 0.3 : 0, R * 0.5]); }
  } else {   // a dome: one on top, a ring in the middle, the low ones out at the sides
    const lowN = Math.max(3, Math.round(n * 0.4)), midN = n - 1 - lowN;
    clumps.push([(r() - 0.5) * R * 0.2, top - R * flat * 0.62, (r() - 0.5) * R * 0.2, R * 0.62]);
    for (let i = 0; i < midN; i++) { const a = ang0 + i / midN * 6.2832 + (r() - 0.5) * 0.5; clumps.push([Math.cos(a) * R * 0.5, top - R * flat * 1.15 + r() * 0.06, Math.sin(a) * R * 0.5, R * (0.48 + r() * 0.1)]); }
    for (let i = 0; i < lowN; i++) { const a = ang0 + 0.6 + i / lowN * 6.2832 + (r() - 0.5) * 0.4; clumps.push([Math.cos(a) * R * 0.78, c0 + R * flat * 0.45 + r() * 0.1, Math.sin(a) * R * 0.78, R * (0.4 + r() * 0.1)]); }
  }
  // the trunk: three rings from the foot (a little thicker) up into the crown, bending by `lean`
  const tx = h => lean * ((h + 0.05) / (c0 + 0.3)) ** 2, tz = h => -lean * 0.4 * ((h + 0.05) / (c0 + 0.3)) ** 2;
  const hs = [-0.05, c0 * 0.45, c0 + 0.12];
  b.tube(hs.map(h => [tx(h), h, tz(h)]), [rt * 1.12, rt * 0.82, rt * 0.62], S.kind === 'tall' ? 5 : 6);
  // main branches: from the trunk to the outer low clumps
  const out = clumps.filter(c => Math.hypot(c[0], c[2]) > 0.08).sort((p, q) => p[1] - q[1]);
  for (let i = 0; i < Math.min(br, out.length); i++) {
    const c = out[i], hy = c0 * (0.7 + 0.12 * i), s = [tx(hy), hy, tz(hy)], k = 0.85, e = [c[0] * k, c[1] - c[3] * flat * 0.5, c[2] * k], m = [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2 + 0.05, (s[2] + e[2]) / 2];
    b.tube([s, m, e], [rt * 0.5, rt * 0.36, rt * 0.2], 4, B[0], B[1]);
  }
  for (const c of clumps) b.clump(r, c[0] + tx(Math.min(c[1], c0 + 0.3)) * 0.3, c[1], c[2], c[3], c[3] * flat, c[3], pal, y0, y1, 0.22);   // VG2: lumpier clumps: the crown's edge is a ragged run of leaf tufts, not a smooth ball
  return b.done();
}
// a bush: a heap of 3-5 small clumps on the ground
const BUSH = { plant_bush: [3, 0.1, 0.15], plant_bushDetailed: [5, 0.12, 0.27], plant_bushLarge: [4, 0.1, 0.17] };   // clumps, clump radius, height (kit units)
function bush(name, seed) {
  const [n, R, H] = BUSH[name], r = rng(seed), b = builder(), pal = G.bush, a0 = r() * 6.2832;
  for (let i = 0; i < n; i++) {
    const top = i === n - 1 && n > 3, a = a0 + i / (n - 1 || 1) * 6.2832 * 0.9, d = top ? 0.02 : R * (0.75 + r() * 0.3), y = top ? H - R * 0.55 : 0.02 + R * 0.55 + r() * 0.02;
    b.clump(r, Math.cos(a) * d, y, Math.sin(a) * d, R * (top ? 0.95 : 0.8 + r() * 0.25), R * (top ? 0.85 : 0.72), R * (top ? 0.95 : 0.8 + r() * 0.25), pal, -0.05, H, 0.21, top ? 0.1 : 0);
  }
  return b.done();
}
// the old tree (world/poi.js): the same oak, for one big landmark tree. -> { pos, col, nor, tris } in kit units (about 1.5 high)
export const landmarkTree = () => broadleaf('tree_oak', 0.21, 9001);
export const bushModel = () => bush('plant_bush', 4242);   // the scatter's bush (islandScatter.js): three small clumps, 60 triangles
// a pine or a palm of the kit: keep its shape, give its leaf colours the same light-on-top look. A leaf corner is the one where green beats red.
function recolour(kit, key) {
  const m = kit.near, p = m.pos, c = m.col, pal = G[key]; let top = 0, y0 = 1e9;
  for (let i = 1; i < p.length; i += 3) { top = Math.max(top, p[i]); }
  for (let i = 0; i < c.length; i += 3) if (c[i + 1] >= c[i]) y0 = Math.min(y0, p[i + 1]);
  for (let i = 0; i < c.length; i += 3) {
    const y = p[i + 1];
    if (c[i + 1] >= c[i]) { const t = Math.min(1, Math.max(0, (y - y0) / (top - y0 || 1))), l = leaf(pal, 0.12 + t * 0.8); c[i] = l[0]; c[i + 1] = l[1]; c[i + 2] = l[2]; }
    else { const t = Math.min(1, Math.max(0, y / (top || 1))), l = mix(B[0], B[1], t); c[i] = l[0]; c[i + 1] = l[1]; c[i + 2] = l[2]; }
  }
  recolourFar(kit, key);
}
function recolourFar(kit, key) {
  const f = kit.far, fp = f.pos, pal = G[key]; let fy = -1e9; for (let i = 1; i < fp.length; i += 3) fy = Math.max(fy, fp[i]);
  for (let i = 0; i < fp.length; i += 3) { const l = fp[i + 1] >= fy - 1e-4 ? pal[2] : pal[1]; f.col[i] = l[0]; f.col[i + 1] = l[1]; f.col[i + 2] = l[2]; }
}

// all the kits, in place. kits: islandTrees readKits(); -> kits
export function restyle(kits) {
  kits.forEach((k, i) => {
    if (k.restyled) return; k.restyled = true;
    if (BUSH[k.name]) { k.near = bush(k.name, 700 + i); return; }
    if (TREE[k.name]) { k.near = broadleaf(k.name, k.trunk, 300 + i); recolourFar(k, TREE[k.name].kind); return; }
    if (/palm/.test(k.name)) { recolour(k, 'palm'); return; }
    if (/pine/.test(k.name)) recolour(k, 'pine');
  });
  return kits;
}
// a tree's tint, by where it stands: a yellower or a bluer green and a little lighter or darker, so no two neighbours match. -> out [r, g, b] multipliers
export function tint(x, z, out) {
  const h = (a, b) => { const s = Math.sin(x * a + z * b) * 43758.5453; return s - Math.floor(s); }, hue = h(12.9898, 78.233), v = 0.9 + h(39.346, 11.135) * 0.22;
  out[0] = v * (0.9 + hue * 0.26); out[1] = v * (1.0 + (0.5 - Math.abs(hue - 0.5)) * 0.06); out[2] = v * (1.1 - hue * 0.3);
  return out;
}
