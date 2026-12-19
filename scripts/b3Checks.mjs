// B3 checks (card docs/cards/B3.md: world, props, NPCs): node scripts/b3Checks.mjs
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5257 (and stopped again).
// One headless Edge run (scripts/g7Shot.mjs, 1180x820), each line a bug of B3.md:
//   traps    the directed walk graph over a 0.5 m grid (the game's own rule, deck sides, every collider): no spot reachable from a spawn without a way back
//   decks    the cliff camp's plank decks are floors: the walk height is their top, from lower ground you cannot walk into them, the handrails are solid
//   clutter  the cliff camp's tents and crates stand on their decks; clutter that stands out of the floor (cliff camp, ranger cabin, rental hut) is solid
//   rocks    the far rocks that stand out of a slope, and the cliff pillars' knobs, are solid (no rock between 0.5 and 1.6 m over the ground that the hero walks into)
//   ledge    the Azure ledge is drawn to its own edge (the ground mesh is at the walk height)
//   boulders the Monolith warm-ups' start is above ground (they stand downhill of the face)
//   pines    the two pines that hid the hero on the Crags stay cleared
//   grass    no grass, flowers or pebbles on a plank floor (pier, ramps, decks)
//   spots    every belay spot on the crag routes is level with its route's marker
//   plaza    200 s of the plaza's day: nobody walks through a bench
//   budget   the trail from Basecamp to the Woods, walked (not teleported into the Woods): <= 100 draw calls and <= 120k triangles all the way
import { guardPort, guardAlive } from './viteGuard.mjs';
const fs = await import('node:fs'), { spawn, spawnSync } = await import('node:child_process'), { createRequire } = await import('node:module'), os = await import('node:os'), path = await import('node:path');
const ROOT = new URL('..', import.meta.url), root = path.resolve(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1')), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };

const BODY = `
const { C } = await import('/src/config.js'), D = (await import('/src/data/island.json')).default, THREE = g.THREE;
const { walkBlocked, deckSlabList, walkTop } = await import('/src/world/walkways.js'), PM = await import('/src/world/islandProps.js'), { cliffRock } = await import('/src/world/islandCliffs.js'), { cragFace } = await import('/src/world/cragRock.js');
for (const f of ['loadTrain', 'loadBoards', 'loadSocial', 'loadHike', 'loadPitch']) try { await g[f]?.(); } catch (e) {}
try { await g.camp?.ready?.(); } catch (e) {}
for (const id of g.zones.keys()) { g.goto(id); g.step(5); g.flushExtras(true); }
g.step(30);
await new Promise(r => setTimeout(r, 2500));   // the far rocks' circles are made after the start
const R = {}, SEA = C.world.seaLevel, HR = C.walk.radius, TAN = Math.tan(C.open.slope * Math.PI / 180), gh = g.ground, v = new THREE.Vector3();
const cols = g.colliders, HC = 8, hash = new Map();
cols.forEach(c => { if (c.x > 500) return; for (let i = Math.floor((c.x - c.r - 1) / HC); i <= Math.floor((c.x + c.r + 1) / HC); i++) for (let j = Math.floor((c.z - c.r - 1) / HC); j <= Math.floor((c.z + c.r + 1) / HC); j++) { const k = i * 4096 + j; (hash.get(k) || hash.set(k, []).get(k)).push(c); } });
const near = (x, z) => hash.get(Math.floor(x / HC) * 4096 + Math.floor(z / HC)) || [];
const solid = (x, z, m = HR) => near(x, z).some(c => Math.hypot(x - c.x, z - c.z) < c.r + m - 1e-3);
// traps
{
  const STEP = 0.5, X0 = -300, Z0 = -300, N = 1200, H = new Float64Array(N * N), SL = new Float32Array(N * N).fill(-1), free = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i, x = X0 + i * STEP, z = Z0 + j * STEP; H[q] = gh(x, z); free[q] = solid(x, z) ? 0 : 1; }
  const sl = q => { if (SL[q] < 0) SL[q] = g.slopeAt(X0 + (q % N) * STEP, Z0 + ((q / N) | 0) * STEP); return SL[q]; };
  const can = (a, b) => { if (!free[b]) return false; if (H[b] < SEA - C.open.deep && H[b] < H[a]) return false; if (walkBlocked(X0 + (b % N) * STEP, Z0 + ((b / N) | 0) * STEP, H[a])) return false; const s = sl(b); return s <= TAN || s <= sl(a) + 0.01; };
  const seeds = D.zones.filter(z => z.id !== 'summit').map(z => Math.round((z.spawn.pos[1] - Z0) / STEP) * N + Math.round((z.spawn.pos[0] - X0) / STEP));
  const bfs = rev => { const seen = new Uint8Array(N * N), Q = new Int32Array(N * N); let h = 0, e = 0; for (const s of seeds) if (!seen[s]) { seen[s] = 1; Q[e++] = s; }
    while (h < e) { const c = Q[h++], ci = c % N, cj = (c / N) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const i = ci + di, j = cj + dj; if ((!di && !dj) || i < 1 || j < 1 || i >= N - 1 || j >= N - 1) continue; const n = j * N + i; if (seen[n] || !free[n] || !(rev ? can(n, c) : can(c, n))) continue; seen[n] = 1; Q[e++] = n; } }
    return { seen, count: e }; };
  const f = bfs(false), b = bfs(true); let n = 0, first = null;
  for (let q = 0; q < N * N; q++) if (f.seen[q] && !b.seen[q]) { n++; first ||= [X0 + (q % N) * STEP, Z0 + ((q / N) | 0) * STEP]; }
  R.traps = { reach: f.count, n, first };
}
// decks
{
  const S = deckSlabList(), bad = []; let sides = 0;
  for (const s of S) {
    if (gh(s.c[0], s.c[1]) < s.top - 1e-3) bad.push(['floor', s.c.map(Math.round)]);
    const u = s.u, w = [-u[1], u[0]];
    for (const [ax, h] of [[u, s.hu], [[-u[0], -u[1]], s.hu], [w, s.hv], [[-w[0], -w[1]], s.hv]]) {
      const ox = s.c[0] + ax[0] * (h + 0.3), oz = s.c[1] + ax[1] * (h + 0.3), ix = s.c[0] + ax[0] * (h - 0.1), iz = s.c[1] + ax[1] * (h - 0.1), y = gh(ox, oz);
      if (s.top - y <= 0.6) continue; sides++;
      if (!walkBlocked(ix, iz, y)) bad.push(['side', [+ox.toFixed(1), +oz.toFixed(1)], +(s.top - y).toFixed(2)]);
    }
  }
  R.decks = { n: S.length, sides, rails: cols.filter(c => c.r === 0.12 && c.h === 2).length, bad };
}
// clutter
{
  const PR = PM.loadProps(g.islandFiles.props), S = deckSlabList(), off = [], miss = []; let seated = 0, cells = 0;
  const has = new Set(cols.map(c => Math.round(c.x * 10) + ',' + Math.round(c.z * 10)));
  for (const p of PR) {
    if (p.name === 'Det_Crags_Camp') for (const it of PM.splitItems(p.block.pos)) {
      if (it.ts.length < 6) continue; const b = it.b, x = (b[0] + b[3]) / 2, z = (b[2] + b[5]) / 2, s = S.find(q => PM.onSlab(q, x, z)); if (!s) continue;
      seated++; const d = b[1] + PM.propOff(p) - s.top; if (Math.abs(d) > 0.03) off.push([+x.toFixed(1), +z.toFixed(1), +d.toFixed(2)]);
    }
    if (/^Det_(Crags_Camp|Woods_Cabin|Coast_Shack)/.test(p.name)) for (const c of PM.propColliders(p, gh)) { cells++; if (!has.has(Math.round(c.x * 10) + ',' + Math.round(c.z * 10))) miss.push([p.name, +c.x.toFixed(1), +c.z.toFixed(1)]); }
  }
  R.clutter = { seated, off: off.slice(0, 6), nOff: off.length, cells, miss: miss.slice(0, 6), nMiss: miss.length };
}
// rocks and pillar knobs
{
  // the three far-rock spots that were walked through: every point of the rock 0.5 to 1.6 m over the ground within 6 m of them is inside a collider
  const a = (await import('/src/world/islandBackdrop.js')).islandData().backdrop.blocks.find(b => b.name === 'rocks').block.pos, p3 = [0, 1, 2].map(() => new THREE.Vector3());
  const spots = [[212, 54], [160, 139], [226, -44]].map(([x, z]) => {
    let n = 0, out = 0;
    for (let t = 0; t < a.length; t += 9) {
      p3.forEach((p, k) => p.set(a[t + 3 * k], a[t + 3 * k + 1] + SEA, a[t + 3 * k + 2]));
      if (!p3.some(p => Math.hypot(p.x - x, p.z - z) < 8)) continue;
      const m = Math.max(1, Math.ceil(Math.max(p3[0].distanceTo(p3[1]), p3[0].distanceTo(p3[2])) / 0.8));
      for (let i = 0; i <= m; i++) for (let j = 0; i + j <= m; j++) { v.set(0, 0, 0).addScaledVector(p3[0], (m - i - j) / m).addScaledVector(p3[1], i / m).addScaledVector(p3[2], j / m);
        const h = v.y - gh(v.x, v.z); if (h < 0.6 || h > 1.5 || Math.hypot(v.x - x, v.z - z) > 6) continue; n++; if (!solid(v.x, v.z)) out++; }
    }
    return [x, z, n, out];
  });
  let pts = 0; const open = [];
  for (const id of [...g.zones.keys()]) {
    for (const p of cliffRock(D, id, gh, id === 'crags' ? cragFace : undefined)) { /* R1: the Crags cliffs are crag faces (cragRock.js), as in the game */ const a = p.g.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); const h = v.y - gh(v.x, v.z); if (h < 0.5 || h > 1.6) continue; pts++; if (!solid(v.x, v.z)) open.push([+v.x.toFixed(1), +v.z.toFixed(1), +h.toFixed(2)]); } }
  }
  // D1: the Azure cliffs are no longer pillars but sea cliffs (world/dwsCliffs.js): their rock at the same height over the ground or the water. Where one can walk or wade it has
  // to be solid for a walker; over deep water (no walker gets there) solid or closed to a swimmer
  let sea = 0; const dryAt = (x, z) => gh(x, z) >= SEA - C.open.deep;
  g.zones.get('azure').group.traverse(o => { if (o.name !== 'cliffs-azure' && o.name !== 'rock-dws') return; o.updateWorldMatrix(true, false); const a = o.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); const h = v.y - Math.max(gh(v.x, v.z), SEA); if (h < 0.5 || h > 1.6) continue; sea++; if (!solid(v.x, v.z) && (dryAt(v.x, v.z) || !g.az.blocked(v.x, v.z))) open.push([+v.x.toFixed(1), +v.z.toFixed(1), +h.toFixed(2)]); } });
  R.rocks = { spots, pts, sea, open: open.slice(0, 6), nOpen: open.length };
}
// ledge
{
  const Z = g.zones.get('azure'), z = D.zones.find(q => q.id === 'azure'), x1 = z.center[0] + z.size[0] / 2, ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), off = []; let n = 0;
  const wasShown = [Z.group.visible, Z.ground.visible];   // (put back below: left shown, the Azure zone was drawn in the budget walk of the Woods trail, 14.9k triangles of a zone that is 200 m off, seen at the edge of the wide lens)
  Z.group.visible = Z.ground.visible = true; Z.ground.updateMatrixWorld(true);
  for (let q = z.center[1] - z.size[1] / 2 + 1; q < z.center[1] + z.size[1] / 2; q += 4) for (const x of [0.2, 1, 1.8].map(k => (z.ledge && q > z.ledge.from && q < z.ledge.to ? z.ledge.x : x1) - k)) {   // D1: behind the sea cliffs the edge is the cut one (island.json zones[].ledge)
    const y = gh(x, q); if (Math.abs(y - (SEA + 0.4)) > 0.01 || walkTop(x, q) > -Infinity) continue;
    ray.set(new THREE.Vector3(x, y + 20, q), DOWN); const hit = ray.intersectObject(Z.ground, true).find(h => !h.object.isInstancedMesh); n++;
    if (!hit || Math.abs(hit.point.y - y) > 0.15) off.push([+x.toFixed(1), +q.toFixed(1), hit ? +(hit.point.y - y).toFixed(2) : null]);
  }
  R.ledge = { n, off: off.slice(0, 6), nOff: off.length };
  [Z.group.visible, Z.ground.visible] = wasShown;
}
// boulders: the Monolith warm-ups stand on ground level with their base in front of the face (their start holds were under the slope)
R.boulders = g.pitch.debug.boulders.map(b => ({ id: b.id, up: [0.3, 1].map(v => +(g.ground(b.pos[0] + b.front.x * (b.d / 2 + v), b.pos[1] + b.front.z * (b.d / 2 + v)) - b.mesh.position.y).toFixed(2)) }));
// pines: none stands where its crown hid the hero on the Crags (island.json treeClear)
{
  g.goto('crags'); g.step(30); g.flushExtras(true); const D = (await import('/src/data/island.json')).default, at = []; g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => { if (!o.isInstancedMesh || o.parent?.name !== 'nearTrees' || !o.name.startsWith('trees-')) return; const A = o.userData.all; if (!A) return;
    for (let i = 0; i < A.n; i++) { const x = A.mat[i * 16 + 12] + o.matrixWorld.elements[12], z = A.mat[i * 16 + 14] + o.matrixWorld.elements[14]; if (D.treeClear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)) at.push([+x.toFixed(1), +z.toFixed(1)]); } });
  R.pines = { n: D.treeClear.length, at };
}
// grass
{
  const m = new THREE.Matrix4(); let n = 0; const on = [];
  g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => {
    const A = o.isInstancedMesh && o.parent?.name?.startsWith('scatter-') && o.userData.all; if (!A) return;   // the full set (the mesh itself holds only what the camera sees)
    for (let i = 0; i < A.n; i++) { m.fromArray(A.mat, i * 16); v.setFromMatrixPosition(m).applyMatrix4(o.matrixWorld); n++; const t = walkTop(v.x, v.z); if (t > -Infinity && t >= v.y - 0.02) on.push([o.name, +v.x.toFixed(1), +v.z.toFixed(1)]); }
  });
  R.grass = { n, on: on.slice(0, 6), nOn: on.length };
}
// spots
R.spots = g.crags.faces.flatMap(f => f.routes).map(r => ({ id: r.id, dy: +(gh(r.belay.x, r.belay.z) - r.marker.y).toFixed(2), sl: +g.slopeAt(r.belay.x, r.belay.z).toFixed(2) }));
// plaza
{
  g.goto('camp'); const P = g.social.plaza; g.teleport(P.at[0] + 8, P.at[1] + 8, 0);
  const benches = g.colliders.filter(c => c.n12 === 'bench'), hit = {};
  for (let i = 0; i < 60 * 200; i += 6) { g.step(6, 1 / 60);
    for (const n of P.people) { if (n.hidden || n.act === 'sit') continue; for (const b of benches) { const d = b.r - Math.hypot(n.x - b.x, n.z - b.z); if (d > 0.3) hit[n.id] = [+n.x.toFixed(1), +n.z.toFixed(1), +d.toFixed(2)]; } } }
  R.plaza = { people: P.people.length, benches: benches.length, hit };
}
// budget: the trail into the Woods, the zones let go as you walk (a teleport to a far spot never has both zones up)
{
  const p = D.trails.find(t => t.id === 'camp-woods').points; let tris = 0, calls = 0; g.goto('camp'); g.teleport(p[0][0], p[0][1], 0); g.stream(); g.flushExtras(true); g.step(30);
  for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz); for (let k = 0; k < L; k += 0.5) { g.teleport(p[i - 1][0] + dx * k / L, p[i - 1][1] + dz * k / L, yaw); g.cam.st.yaw = yaw; g.step(2); g.draw(); tris = Math.max(tris, g.stats.tris); calls = Math.max(calls, g.stats.calls); } }
  R.budget = { tris, calls };
}
return R;`;

let server = null, url = process.env.G7URL;
if (!url) {
  const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), port = 5257;
  await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
  await sleep(500);
}
try {
  const tmp = path.join(os.tmpdir(), `b3-body-${process.pid}.js`); fs.writeFileSync(tmp, BODY);
  const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', '1180x820', '-', tmp], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, G7URL: url, G7TIMEOUT: '900' } }); fs.rmSync(tmp, { force: true });
  const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines.find(l => l.startsWith('{'))); } catch { /* reported below */ }
  ok(!!R, `browser run${R ? '' : ': ' + b.stdout.slice(0, 800) + b.stderr.slice(0, 300)}`);
  ok(lines.some(l => l.trim() === 'errors: none'), 'page errors: ' + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300));
  if (R) {
    const { traps: T, decks: K, clutter: U, rocks: O, ledge: L, grass: G, spots: S, plaza: P, boulders: B, pines: N } = R;
    ok(B.length === 2 && B.every(b => b.up.every(h => h <= 0.45)), `warm-up boulders: ground in front, over their base: ${B.map(b => `${b.id} ${b.up.join(' / ')} m`).join(', ')}`);
    ok(N.n >= 2 && N.at.length === 0, `pines over the Crags viewpoint: ${N.at.length} left in ${N.n} cleared spots ${JSON.stringify(N.at)}`);
    ok(T.reach > 400000 && T.n === 0, `traps: ${T.reach} spots reached on foot, ${T.n} with no way back ${T.n ? JSON.stringify(T.first) : ''}`);
    ok(K.n >= 10 && K.sides > 10 && K.rails > 20 && K.bad.length === 0, `decks: ${K.n} plank floors walked on, ${K.sides} raised sides closed, ${K.rails} handrail circles, wrong: ${JSON.stringify(K.bad.slice(0, 6))}`);
    ok(U.seated > 0 && U.nOff === 0, `clutter seated: ${U.seated} pieces on the decks, off their top: ${U.nOff} ${JSON.stringify(U.off)}`);
    ok(U.cells > 0 && U.nMiss === 0, `clutter solid: ${U.cells} circles of camp clutter in the colliders, missing ${U.nMiss} ${JSON.stringify(U.miss)}`);
    ok(O.spots.every(s => s[2] > 0 && s[3] === 0), `far rocks solid: [x, z, rock points 0.6 to 1.5 m over the ground, walked into] ${JSON.stringify(O.spots)}`);
    ok(O.pts + O.sea > 100 && O.pts > 0 && O.sea > 0 && O.nOpen === 0, `cliff pillars and sea cliffs: ${O.pts} + ${O.sea} rock points 0.5 to 1.6 m over the ground or the water, walked or swum into: ${O.nOpen} ${JSON.stringify(O.open)}`);
    ok(L.n > 5 && L.nOff === 0, `Azure ledge: drawn at the walk height at ${L.n} points by its edge, off: ${L.nOff} ${JSON.stringify(L.off)}`);
    ok(G.n > 1000 && G.nOn === 0, `grass: ${G.n} tufts and pebbles, on planks: ${G.nOn} ${JSON.stringify(G.on)}`);
    ok(S.length >= 3 && S.every(s => Math.abs(s.dy) < 1), `belay spots level with their route: ${S.map(s => `${s.id} ${s.dy} m`).join(', ')}`);
    ok(R.budget.tris > 0 && R.budget.tris <= 120000 && R.budget.calls <= 100, `budget on the trail Basecamp to the Woods: most ${(R.budget.tris / 1000).toFixed(1)}k triangles, ${R.budget.calls} draw calls`);
    ok(P.people > 0 && P.benches > 0 && Object.keys(P.hit).length === 0, `plaza, 200 s: ${P.people} people, ${P.benches} benches, walked through: ${JSON.stringify(P.hit)}`);
  }
} finally { server?.kill(); }
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
