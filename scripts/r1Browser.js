// R1 browser checks: the body scripts/r1Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug). It has `g = __game` and, put in front by r1Checks.mjs, `const FALLS = <falls per bolt>`.
// Returns one JSON object; the node side turns it into PASS / FAIL lines. Wipes the save first (ticks, attempts).
const KEY = 'peendiwa.v1', r2 = v => (v == null ? v : +v.toFixed(2)), step = n => g.step(n, 1 / 60), L1 = window.__l1, L1b = window.__l1b;
const C = () => g.climb, M = () => C().leadMode, K = () => g.crag, wall = id => C().walls[id];
const R = {};
L1.fresh(); localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY) || '{}'), ticks: {}, attempts: {} }));
g.goto('crags'); step(30);
const routes = K().routes.filter(r => /^c\d$/.test(r.id)); R.ids = routes.map(r => r.id);
R.routes = routes.map(r => ({ id: r.id, grade: r.grade, bolts: r.bolts.length, h: r2(r.h) }));
R.allBuiltAtLoad = K().faces.every(f => f.routes?.length > 0) && K().routes.length >= 5;

// ---- the rock as a solid, for the checks below: the crags' cliffs, one mesh, world positions (g.crags.mesh)
const rg = g.crags.mesh.geometry, P = rg.attributes.position.array, I = rg.index.array, NT = I.length / 3;
const tv = t => [0, 1, 2].map(k => [P[I[t * 3 + k] * 3], P[I[t * 3 + k] * 3 + 1], P[I[t * 3 + k] * 3 + 2]]);
const bins = new Map(), cell = 2, key = (i, j) => i * 100003 + j;
const solidT = new Uint8Array(NT); for (const [a0, b0] of g.crags.mesh.userData.solid || [[0, NT]]) for (let t = a0; t < b0; t++) solidT[t] = 1;
const sbins = new Map();
for (let t = 0; t < NT; t++) { const v = tv(t), xs = v.map(p => p[0]), zs = v.map(p => p[2]); for (let i = Math.floor(Math.min(...xs) / cell); i <= Math.floor(Math.max(...xs) / cell); i++) for (let j = Math.floor(Math.min(...zs) / cell); j <= Math.floor(Math.max(...zs) / cell); j++) { const k = key(i, j); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(v); if (solidT[t]) { if (!sbins.has(k)) sbins.set(k, []); sbins.get(k).push(v); } } }
const inside = (x, y, z) => {   // parity of the faces above the point (the cliffs are closed solids)
  x += 1.3e-4; z += 0.9e-4; let n = 0;
  for (const [a, b, c] of sbins.get(key(Math.floor(x / cell), Math.floor(z / cell))) || []) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-9) continue;
    const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, l3 = 1 - l1 - l2;
    if (l1 < 0 || l2 < 0 || l3 < 0) continue; if (l1 * a[1] + l2 * b[1] + l3 * c[1] > y) n++;
  }
  return n % 2 === 1;
};
// the distance from a point to the nearest face of the rock (closest point on each triangle of the bins round it)
function distTri(p, a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const d1 = dot(ab, ap), d2 = dot(ac, ap), res = q => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), at = (s, t) => [a[0] + ab[0] * s + ac[0] * t, a[1] + ab[1] * s + ac[1] * t, a[2] + ab[2] * s + ac[2] * t];
  if (d1 <= 0 && d2 <= 0) return res(a);
  const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]], d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return res(b);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return res(at(d1 / (d1 - d3), 0));
  const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return res(c);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return res(at(0, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return res([b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]); }
  const den = 1 / (va + vb + vc); return res(at(vb * den, vc * den));
}
const rockDist = p => { let best = 9; for (const [a, b, c] of bins.get(key(Math.floor(p[0] / cell), Math.floor(p[2] / cell))) || []) best = Math.min(best, distTri(p, a, b, c)); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const [a, b, c] of bins.get(key(Math.floor(p[0] / cell) + dx, Math.floor(p[2] / cell) + dz)) || []) best = Math.min(best, distTri(p, a, b, c)); return best; };

// ---- holds within 5 cm of the rock (every hold of every route and the decoys)
R.holdDist = routes.map(r => { const w = wall(r.id); let worst = 0, n = 0; for (const h of [...w.holds, ...(w.decoys || [])]) { worst = Math.max(worst, rockDist([h.pos.x, h.pos.y, h.pos.z])); n++; } return { id: r.id, n, maxCm: r2(worst * 100) }; });

// ---- walking: points inside the rock at hero height, put there with the debug teleport, are pushed out; open ground near the rock is not touched
{
  const rng = (() => { let s = 12345; return () => ((s = s * 1664525 + 1013904223 >>> 0) / 4294967296); })(), gh = (x, z) => g.groundHeight(x, z), hero = g.hero.s;
  let pushedOut = 0, wasIn = 0, stillIn = 0, free = 0, stuck = 0; const bad = [], badFree = [];
  for (const p of g.crags.rock) {
    for (let n = 0; n < 400; n++) {
      const x = p.x + (rng() - 0.5) * p.rad * 3.6, z = p.z + (rng() - 0.5) * p.rad * 3.6, y = gh(x, z), isIn = [0.5, 1, 1.6].some(h => inside(x, y + h, z)) && [0.5, 1, 1.6].some(h => rockDist([x, y + h, z]) < 0.45);   // (a spot inside the rock and within 45 cm of its face: the shallow ones, as a step into the rock gets you; a teleport to the heart of the rock is not a walk)
      if (isIn) { wasIn++; g.teleport(x, z, 0); step(4); if ([0.5, 1, 1.6].some(h => inside(hero.x, gh(hero.x, hero.z) + h, hero.z))) { stillIn++; if (bad.length < 3) bad.push([p.deg, r2(x), r2(z), r2(hero.x), r2(hero.z)]); } else pushedOut++; }
      else if (![0.5, 1, 1.6].some(h => inside(x, y + h, z)) && rockDist([x, y + 1, z]) > 1.25 && rockDist([x, y + 1, z]) < 1.8) { free++; g.teleport(x, z, 0); step(4); if (Math.hypot(hero.x - x, hero.z - z) > 0.05) { stuck++; if (badFree.length < 6) badFree.push([p.deg, r2(x), r2(z), r2(rockDist([x, y + 1, z])), r2(Math.hypot(hero.x - x, hero.z - z))]); } }
    }
  }
  R.walk = { wasIn, pushedOut, stillIn, free, stuck, bad, badFree };
}

// ---- every route: climbDriver to the anchor (up to 3 tries, like __l1b.drive), lowered to the ground
L1.fresh(); R.climbs = [];
for (const r of routes) {
  let o, tries = 0; do { o = await L1b.climbOnce(r.id, 'average'); tries++; } while (!o.done && tries < 3); const c = C();
  R.climbs.push({ id: r.id, grade: r.grade, done: o.done, tries, clips: o.clips, style: o.style, phase: c.phase, mode: g.modes.mode, groundErr: r2(Math.abs(g.hero.s.y - g.groundHeight(g.hero.s.x, g.hero.s.z))) });
}
R.allClimbed = R.climbs.every(c => c.done && c.phase === 'idle' && c.mode === 'walk' && c.groundErr < 0.6);

// ---- FALLS falls from every bolt: the hands about to clip it (a hold above it, a few of them, a few swings), the bolts below clipped: caught, never the ground
g.goto('crags'); step(30); R.falls = []; const island = (await import('/src/data/island.json')).default, ledgeRoute = island.routes.find(r => r.ledge);
for (const r of routes) {
  L1.fresh(); await L1b.enter(r.id); const bolts = M().walls.get(r.id).bolts, w = wall(r.id), n = bolts.length; let worst = 9, missed = 0, count = 0, at = null, onLedge = 0;
  for (let k = 1; k < n; k++) {
    await L1b.enter(r.id); const y = bolts[k].pos.y, up = w.holds.findIndex(h => h.pos.y > y + 0.2), clips = bolts.filter(b => !b.anchor && b.i < k).map(b => b.i);
    for (let rep = 0; rep < FALLS; rep++) {
      if (rep) { L1.dropHands?.(); await L1b.enter(r.id); }
      const i = Math.min(w.holds.length - 1, (up < 1 ? w.holds.length - 1 : up) + (rep % 3)); L1b.stance(r.id, i, clips, 40 + 10 * (rep % 5)); const f = L1.fallNow(); count++;
      if (!f.caught) { if (r.id === ledgeRoute?.id && k === ledgeRoute.ledge && C().pose.hips.y - w.base.y > 3) { onLedge++; continue; } missed++; continue; } if (f.minHipsUp < worst) { worst = f.minHipsUp; at = k; }
    }
  }
  R.falls.push({ id: r.id, bolts: n - 1, falls: count, missed, onLedge, lowestHipsOverFloorM: r2(worst), atBolt: at });
  await L1b.enter(r.id); L1.dropHands(); for (let f = 0; f < 1500 && C().phase !== 'idle'; f++) { if (C().phase === 'climb' && C().lead?.hang) M().lower(); else if (C().phase === 'climb') L1.dropHands(); step(1); } L1.leave();
}
R.noGroundFall = R.falls.every(f => f.missed === 0 && f.lowestHipsOverFloorM > 0.4);

// ---- budget in the crags: calls and triangles with the shadow pass (renderer.info is not auto-reset)
const shot = () => { const r = g.renderer; r.info.reset(); r.render(g.scene, g.camera); return [r.info.render.triangles + 2, r.info.render.calls]; };
L1.leave(); g.goto('crags'); step(20); let maxT = 0, maxC = 0, where = null; const feet = [];
for (const r of K().routes) feet.push([r.marker.x, r.marker.z]);
for (const [x, z] of [...feet, [-140, 12], [-170, 0], [-185, 45], [-125, -6]]) for (let k = 0; k < 8; k++) { g.teleport(x, z, 0); g.cam.st.yaw = k / 8 * Math.PI * 2; step(20); const [t, c] = shot(); if (t > maxT || c > maxC) where = [r2(x), r2(z), k]; maxT = Math.max(maxT, t); maxC = Math.max(maxC, c); }
for (const [x, z] of [[-125, -6], [-130, -8], [-165, 22]]) { g.teleport(x, z, Math.PI); g.cam.st.yaw = Math.PI; step(40); const [t, c] = shot(); maxT = Math.max(maxT, t); maxC = Math.max(maxC, c); }
R.budget = { tris: maxT, calls: maxC, at: where, cliffTris: NT };
R.size = [innerWidth, innerHeight];
return R;
