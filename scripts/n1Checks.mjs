// N1 + N2 checks: the open island and the problems on every boulder. node scripts/n1Checks.mjs [--no-shots] [--only walk|rand|collide|budget|climb|cam]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5233 (and stopped again).
// In headless Edge at 1180x820 and 1920x1080 (scripts/g7Shot.mjs):
//   walk    from every zone's spawn to every other one: a path over a 1 m grid (the game's own walkable rule and every collider), then the hero is driven along it with the game's
//           own hero.update and zone streaming. No fade, no stop, no step through a collider; the sim time of each is reported. Four pairs also run the whole game loop (gates, camera).
//   rand    200 random land points: reachable from the camp spawn, or reported (blocked by slope when they join the rest once the slope rule is off)
//   collide the hero is walked into 300 colliders (trees, rocks, props, buildings) from 3 m away and may not end inside or beyond them
//   budget  40 sample spots (spawns, centres, corners, the corridors between zones): <= 100 draw calls and <= 120k triangles (shadows included), 4 headings each
//   climb   every problem of public/island/boulders.json is climbed to its top by scripts/climbDriver.js
//   cam     at the start of a boulder climb the top hold, the start holds and the pad are all in the picture
// Also: JS <= 320 KB gzip, gi1Check, gi2Check ALL OK. (gi3b1Checks and gi4Checks are run by their own scripts.)
import { guardPort, guardAlive } from './viteGuard.mjs';   // P3: never test another server on the port
const fs = await import('node:fs'), { spawn, spawnSync } = await import('node:child_process'), { createRequire } = await import('node:module'), os = await import('node:os'), path = await import('node:path'), zlib = await import('node:zlib');
const ROOT = new URL('..', import.meta.url), root = path.resolve(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1')), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const run = (args, opt = {}) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, ...opt });
const only = (process.argv.find(a => a === '--only') && process.argv[process.argv.indexOf('--only') + 1]) || null, want = k => !only || only === k;

const BODY = `
const { C } = await import('/src/config.js'), D = (await import('/src/data/island.json')).default, B = await (await fetch('/island/boulders.json')).json();
const SEA = C.world.seaLevel, TAN = Math.tan(C.open.slope * Math.PI / 180), HR = C.walk.radius, R = {}, only = ONLY, want = k => !only || only === k, DT = 1 / 60;
const X0 = -330, Z0 = -330, N = 660, ground = g.ground, cols = g.colliders;
// collider hash (8 m cells)
const HC = 8, hash = new Map(); cols.forEach(c => { for (let i = Math.floor((c.x - c.r) / HC); i <= Math.floor((c.x + c.r) / HC); i++) for (let j = Math.floor((c.z - c.r) / HC); j <= Math.floor((c.z + c.r) / HC); j++) { const k = i * 4096 + j; (hash.get(k) || hash.set(k, []).get(k)).push(c); } });
const near = (x, z) => hash.get(Math.floor(x / HC) * 4096 + Math.floor(z / HC)) || [];
const inside = (x, z, rad) => { for (const c of near(x, z)) if (Math.hypot(x - c.x, z - c.z) < c.r + rad) return c; return null; };
const grids = {};
function grid(useSlope) {
  if (grids[useSlope]) return grids[useSlope];
  const ok = new Uint8Array(N * N), sl = new Float32Array(N * N), base = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X0 + i + 0.5, z = Z0 + j + 0.5; if (ground(x, z) < SEA - C.open.deep) continue; const sv = g.slopeAt(x, z); sl[j * N + i] = sv; if (inside(x, z, HR + 0.3)) continue; base[j * N + i] = 1; if (useSlope && sv > TAN) continue; ok[j * N + i] = 1; }
  const comp = new Int32Array(N * N).fill(-1), sizes = []; let nc = 0; const q = new Int32Array(N * N);
  for (let s = 0; s < N * N; s++) { if (!ok[s] || comp[s] >= 0) continue; let h = 0, t = 0; q[t++] = s; comp[s] = nc; while (h < t) { const c = q[h++], ci = c % N, cj = (c / N) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= N || nj >= N || (!di && !dj)) continue; const n = nj * N + ni; if (!ok[n] || comp[n] >= 0) continue; if (di && dj && (!ok[cj * N + ni] || !ok[nj * N + ci])) continue; comp[n] = nc; q[t++] = n; } } sizes.push(t); nc++; }
  // okE: the same grid with a 1 m margin round every blocked cell, so a path keeps off the edges of steep ground
  const okE = new Uint8Array(N * N); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { let all = 1; for (let dj = -1; dj <= 1 && all; dj++) for (let di = -1; di <= 1; di++) if (!ok[(j + dj) * N + i + di]) { all = 0; break; } okE[j * N + i] = all; }
  const view = (th, er) => { const o = new Uint8Array(N * N); for (let k = 0; k < N * N; k++) o[k] = base[k] && sl[k] <= th ? 1 : 0; if (!er) return o; const e = new Uint8Array(N * N); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { let all = 1; for (let dj = -1; dj <= 1 && all; dj++) for (let di = -1; di <= 1; di++) if (!o[(j + dj) * N + i + di]) { all = 0; break; } e[j * N + i] = all; } return e; };
  return (grids[useSlope] = { ok, okE, comp, sizes, view });
}
const cell = (x, z) => Math.floor(z - Z0) * N + Math.floor(x - X0);
function snap(G, p) {   // a spawn on steep ground (the Monolith foot): the nearest walkable cell within 8 m (the hero leaves a steep cell by the ratchet, so this is what a player does)
  if (G.ok[cell(p[0], p[1])]) return p;
  for (let r = 1; r <= 8; r++) { let best = null, bd = 1e9; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const x = p[0] + dx, z = p[1] + dz; if (!G.ok[cell(x, z)]) continue; const d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = [Math.floor(x) + 0.5, Math.floor(z) + 0.5]; } } if (best) return best; }
  return p;
}
function path(G0, a, b) {   // gentle ground first (slope <= 0.8, then 1.0, then the full limit), each with a 1 m margin, then without
  for (const th of [0.8, 1.0, TAN]) for (const er of [true, false]) { const ok = G0.view(th, er), r = pathOn({ okX: ok, comp: null }, a, b); if (r) { r.th = th + (er ? "e" : ""); return r; } }
  return null;
}
function pathOn(G0, a, b) {   // BFS over the 8-neighbour grid, then string-pulled
  const G = { ok: G0.okX };
  const s = cell(a[0], a[1]), t = cell(b[0], b[1]); if (!G.ok[s] || !G.ok[t]) return null;
  const prev = new Int32Array(N * N).fill(-1), q = new Int32Array(N * N); let h = 0, e = 0; q[e++] = s; prev[s] = s;
  while (h < e && prev[t] < 0) { const c = q[h++], ci = c % N, cj = (c / N) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= N || nj >= N || (!di && !dj)) continue; const n = nj * N + ni; if (!G.ok[n] || prev[n] >= 0) continue; if (di && dj && (!G.ok[cj * N + ni] || !G.ok[nj * N + ci])) continue; prev[n] = c; q[e++] = n; } }
  if (prev[t] < 0) return null;
  const cells = []; for (let c = t; c !== s; c = prev[c]) cells.push(c); cells.push(s); cells.reverse();
  const pt = c => [X0 + (c % N) + 0.5, Z0 + ((c / N) | 0) + 0.5], clear = (p, r) => { const d = Math.hypot(r[0] - p[0], r[1] - p[1]), n = Math.ceil(d / 0.5); for (let k = 1; k < n; k++) { const x = p[0] + (r[0] - p[0]) * k / n, z = p[1] + (r[1] - p[1]) * k / n; if (!G.ok[cell(x, z)]) return false; } return true; };
  const pts = cells.map(pt), out = [pts[0]]; let a0 = 0; while (a0 < pts.length - 1) { let b0 = pts.length - 1; while (b0 > a0 + 1 && !clear(pts[a0], pts[b0])) b0--; out.push(pts[b0]); a0 = b0; }
  out[out.length - 1] = b; return out;
}
const veil = document.getElementById('gatefade');
// drive the hero along a path. full = the whole game loop (g.step) with the input faked; else only hero.update + streaming (fast)
function drive(wp, full) {
  const r = { sec: 0, stuck: false, viol: 0, fade: 0, maxLive: 0 }; let wi = 1, hist = [], mv = { x: 0, y: 0, mag: 0, run: true };
  const oldMove = g.input.move; if (full) g.input.move = () => mv;
  try {
    for (let f = 0; f < 60 * 900 && wi < wp.length; f++) {
      const s = g.hero.s, tx = wp[wi][0], tz = wp[wi][1], dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
      if (d < 1.0) { wi++; continue; }
      const yaw = full ? g.cam.st.yaw : 0, fx = Math.sin(yaw), fz = Math.cos(yaw), ux = dx / d, uz = dz / d;
      mv.y = ux * fx + uz * fz; mv.x = ux * -fz + uz * fx; mv.mag = 1;
      if (full) g.step(1, DT); else { g.hero.update(DT, mv, yaw); g.stream(); }
      r.sec += DT; if (veil && +veil.style.opacity > 0) r.fade = Math.max(r.fade, +veil.style.opacity); r.maxLive = Math.max(r.maxLive, g.live.size);
      for (const c of near(s.x, s.z)) if (Math.hypot(s.x - c.x, s.z - c.z) < c.r + HR - 0.04) { r.viol++; break; }
      if (f % 120 === 0) { hist.push([s.x, s.z]); if (hist.length > 2 && Math.hypot(s.x - hist.at(-3)[0], s.z - hist.at(-3)[1]) < 2) { r.stuck = [Math.round(s.x), Math.round(s.z)]; r.to = wp[wi].map(Math.round); r.wi = wi + "/" + wp.length; r.at = [+s.x.toFixed(2), +s.z.toFixed(2)]; break; } }
    }
    r.done = wi >= wp.length && !r.stuck;
  } finally { g.input.move = oldMove; }
  return r;
}
const spawns = D.zones.filter(z => z.id !== 'summit').map(z => [z.id, z.spawn.pos]);
if (want('walk') || want('rand')) { const t0 = performance.now(); grid(true); R.gridMs = Math.round(performance.now() - t0); R.comps = grid(true).sizes.slice().sort((a, b) => b - a).slice(0, 5); }
if (want('walk')) {
  R.walk = [];
  const G = grid(true), full = new Set(['coast>woods', 'camp>wallbase', 'wallbase>crags', 'crags>coast']);
  for (const [a, pa] of spawns) for (const [b, pb] of spawns) {
    if (a === b) continue;
    g.goto(a); const sa = snap(G, pa), sb = snap(G, pb), p = path(G, sa, sb);
    if (!p) { R.walk.push({ a, b, noPath: true, why: !G.ok[cell(pa[0], pa[1])] ? 'start blocked' : !G.ok[cell(pb[0], pb[1])] ? 'goal blocked' : 'not connected (grid)' }); continue; }
    g.teleport(pa[0], pa[1], 0); g.stream(); if (sa !== pa) p.unshift(pa);
    const len = p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0), r = drive(p, full.has(a + '>' + b));
    R.walk.push({ a, b, th: p.th, to: r.to, wi: r.wi, at: r.at, len: Math.round(len), sec: +r.sec.toFixed(1), done: r.done, stuck: r.stuck, viol: r.viol, fade: r.fade, maxLive: r.maxLive, full: full.has(a + '>' + b), tripIdle: g.trip.phase === 'idle', end: [Math.round(g.hero.s.x), Math.round(g.hero.s.z)] });
  }
}
if (want('rand')) {
  const G = grid(true), G2 = grid(false), main = G.comp[cell(...D.zones.find(z => z.id === 'camp').spawn.pos)]; let s = 12345; const rnd = () => ((s = s * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff);
  R.rand = { reach: 0, slope: 0, other: [], n: 0, azure: 0 };
  while (R.rand.n < 200) {
    const x = Math.floor(-300 + rnd() * 600) + 0.5, z = Math.floor(-280 + rnd() * 520) + 0.5; if (ground(x, z) < SEA + 0.2 || inside(x, z, HR + 0.3)) continue; R.rand.n++;
    const c = cell(x, z);
    if (G.ok[c] && G.comp[c] === main) { R.rand.reach++; continue; }
    if (G.ok[c] && G.sizes[G.comp[c]] > 400) { R.rand.azure++; continue; }   // a big region of its own: the Azure ledge below the cliffs (rappel and boat only)
    // blocked: by its own slope, or cut off by slopes (it joins the rest when the slope rule is off)?
    const own = g.slopeAt(x, z) > TAN, joins = G2.ok[c] && G2.comp[c] === G2.comp[cell(...D.zones.find(z => z.id === 'camp').spawn.pos)];
    if (own || joins) R.rand.slope++; else R.rand.other.push([Math.round(x), Math.round(z), G.ok[c] ? 'small pocket ' + G.sizes[G.comp[c]] : 'blocked cell']);
  }
}
if (want('collide')) {
  R.collide = { n: 0, bad: [] }; let s = 777; const rnd = () => ((s = s * 1103515245 + 12345 & 0x7fffffff) / 0x7fffffff), pick = cols.filter(c => ground(c.x, c.z) > SEA + 0.3 && c.r < 9);
  const oldMove = g.input.move;
  for (let k = 0; R.collide.n < 300 && k < 4000; k++) {
    const c = pick[Math.floor(rnd() * pick.length)], a = rnd() * Math.PI * 2, sx = c.x + Math.cos(a) * (c.r + 3), sz = c.z + Math.sin(a) * (c.r + 3);
    if (inside(sx, sz, HR + 0.2) || ground(sx, sz) < SEA + 0.2) continue;
    g.teleport(sx, sz, 0); g.stream(); const x0 = g.hero.s.x, z0 = g.hero.s.z; if (Math.hypot(x0 - sx, z0 - sz) > 0.5) continue; R.collide.n++;
    for (let f = 0; f < 240; f++) { const dx = c.x - g.hero.s.x, dz = c.z - g.hero.s.z, d = Math.hypot(dx, dz) || 1; g.hero.update(DT, { x: -dx / d, y: dz / d, mag: 1, run: true }, 0); g.stream(); }
    const d = Math.hypot(g.hero.s.x - c.x, g.hero.s.z - c.z), o = inside(g.hero.s.x, g.hero.s.z, HR - 0.04);
    if (d < c.r + HR - 0.04 || o) R.collide.bad.push([Math.round(c.x), Math.round(c.z), +c.r.toFixed(1), +d.toFixed(2)]);
  }
}
if (want('budget')) {
  const spots = []; const rect = id => D.zones.find(z => z.id === id), sp = Object.fromEntries(spawns);
  for (const [id, p] of spawns) spots.push([id + ' spawn', p]);
  for (const [id] of spawns) { const z = rect(id), c = z.center, h = [z.size[0] / 2 - 3, z.size[1] / 2 - 3]; spots.push([id + ' centre', c], [id + ' corner a', [c[0] - h[0], c[1] - h[1]]], [id + ' corner b', [c[0] + h[0], c[1] + h[1]]]); }
  const rr = (id) => { const z = rect(id); return [z.center[0] - z.size[0] / 2, z.center[1] - z.size[1] / 2, z.center[0] + z.size[0] / 2, z.center[1] + z.size[1] / 2]; };
  for (const [a, b] of [['coast', 'camp'], ['camp', 'woods'], ['woods', 'wallbase'], ['woods', 'crags']]) {   // between two zones: half way, and where the first one has just come in
    const A = spawns.find(q => q[0] === a)[1], Bp = spawns.find(q => q[0] === b)[1], G = grid(true);
    for (const t of [0.5, 0.35, 0.65]) { let x = A[0] + (Bp[0] - A[0]) * t, z = A[1] + (Bp[1] - A[1]) * t; spots.push([a + '-' + b + ' ' + t, [x, z]]); }
  }
  spots.length = Math.min(spots.length, 40); let kx = 0; while (spots.length < 40) { kx++; const x = -250 + (kx * 97) % 500, z = -200 + (kx * 131) % 400; if (ground(x, z) > SEA + 0.5 && !inside(x, z, 1)) spots.push(['land ' + kx, [x, z]]); }
  R.budget = []; const G = grid(true);
  for (const [name, p] of spots) {
    let q = p; if (!G.ok[cell(p[0], p[1])]) { let best = null; for (let d = 1; d < 12 && !best; d++) for (let a = 0; a < 16 && !best; a++) { const x = p[0] + Math.cos(a / 16 * 6.283) * d, z = p[1] + Math.sin(a / 16 * 6.283) * d; if (G.ok[cell(x, z)]) best = [x, z]; } q = best || p; }
    g.teleport(q[0], q[1], 0); g.stream(); g.flushExtras(true); let tris = 0, calls = 0, at = 0, live = g.live.size;
    for (let k = 0; k < 4; k++) { g.cam.st.yaw = k / 4 * Math.PI * 2; g.step(20, DT); g.renderer.info.reset(); g.renderer.render(g.scene, g.camera); const t = g.renderer.info.render.triangles; if (t > tris) { tris = t; at = k; } calls = Math.max(calls, g.renderer.info.render.calls); }
    R.budget.push({ name, at: q.map(Math.round), tris, calls, live, head: at });
  }
}
if (want('climb') || want('cam')) {
  R.climb = []; R.cam = [];
  const ids = B.boulders.map(b => b.id);
  for (const id of ids) {
    const b = g.XDEF.find(q => q.id === id); g.goto(b.zone); g.flushExtras(true); g.step(5, DT);
    if (want('cam')) {   // the first moment on the wall: the camera has swung in
      g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); g.step(30, DT); g.modes.enterClimb(id); for (let i = 0; i < 80 && g.climb.phase !== 'climb'; i++) g.step(1, DT); g.step(90, DT);
      const w = g.climb.walls[id], P = [], V = g.THREE.Vector3; w.holds.filter((h, i) => i < 2 || i === w.holds.length - 1).forEach(h => P.push(h.pos.clone())); const pd = w.pad; for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.push(new V(pd.x + w.right.x * sx * pd.hw + w.front.x * sz * pd.hd, pd.top, pd.z + w.right.z * sx * pd.hw + w.front.z * sz * pd.hd));
      let out = 0, min = 9; for (const p of P) { const v = g.worldToScreen(p, g.camera), x = v.x / innerWidth, y = v.y / innerHeight, m = Math.min(x, 1 - x, y, 1 - y); min = Math.min(min, m); if (m < 0.02) out++; }
      R.cam.push({ id, out, min: +min.toFixed(3) });
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true })); for (let i = 0; i < 300 && g.climb.phase !== 'idle'; i++) g.step(1, DT);
    }
  }
  if (want('climb')) {
    const D2 = window.__climbDriver;
    for (const id of ids) { const b = g.XDEF.find(q => q.id === id); g.goto(b.zone); g.flushExtras(true); g.step(5, DT); const t0 = performance.now(); let r; try { r = await D2.run(id, { preset: 'fast' }); } catch (e) { r = { id, fail: String(e.message || e) }; } R.climb.push({ id, done: !!r.done, fail: r.fail || null, moves: r.moves, N: r.N, retries: r.retries, ms: Math.round(performance.now() - t0), grade: b.grade }); }
  }
}
return R;`;

let server = null, url = process.env.G7URL;
if (!url) {
  const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), port = 5233;
  await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);   // P3: the server answering is this check's own
  await sleep(500);
}
try {
  for (const size of ['1180x820', '1920x1080']) {
    const tmp = path.join(os.tmpdir(), `n1-body-${process.pid}.js`); fs.writeFileSync(tmp, `const ONLY = ${JSON.stringify(only)};\n` + BODY);
    const b = run(['scripts/g7Shot.mjs', size, '-', tmp], { env: { ...process.env, G7URL: url, G7TIMEOUT: '900' } }); fs.rmSync(tmp, { force: true });
    const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines.find(l => l.startsWith('{'))); } catch { /* reported below */ }
    ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 800) + b.stderr.slice(0, 300)}`);
    ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300));
    if (!R) continue;
    if (R.walk) {
      const W = R.walk; console.log(`     nav grid ${R.gridMs} ms, biggest regions ${R.comps.join(', ')} cells`);
      const noPath = W.filter(w => w.noPath), walked = W.filter(w => !w.noPath), azure = x => x.a === 'azure' || x.b === 'azure';
      ok(walked.every(w => w.done && w.viol === 0 && w.fade === 0 && w.tripIdle), `${size} ${walked.length} spawn-to-spawn walks: no fade, no stop, no collider crossed: ` + walked.filter(w => !(w.done && w.viol === 0 && w.fade === 0 && w.tripIdle)).map(w => `${w.a}>${w.b} ${JSON.stringify(w)}`).join(' | '));
      ok(noPath.every(azure), `${size} every land spawn reaches every other land spawn on foot; no path only for Azure (rappel / boat): ${noPath.map(w => `${w.a}>${w.b} (${w.why})`).join(', ') || 'none'}`);
      console.log('     walk times (sim s, run speed): ' + walked.map(w => `${w.a}>${w.b} ${w.sec}s/${w.len}m${w.full ? '*' : ''}`).join(', ') + '   (* = whole game loop)');
    }
    if (R.rand) ok(R.rand.other.length === 0, `${size} 200 random land points: ${R.rand.reach} reachable, ${R.rand.slope} blocked by slope, ${R.rand.azure} on the Azure ledge (rappel / boat), ${R.rand.other.length} other ${JSON.stringify(R.rand.other.slice(0, 8))}`);
    if (R.collide) ok(R.collide.n >= 200 && R.collide.bad.length === 0, `${size} walked into ${R.collide.n} colliders from 3 m: ${R.collide.bad.length} got inside or through ${JSON.stringify(R.collide.bad.slice(0, 6))}`);
    if (R.budget) {
      const worst = R.budget.reduce((a, b) => (b.tris > a.tris ? b : a)), callsMax = R.budget.reduce((a, b) => (b.calls > a.calls ? b : a));
      ok(R.budget.length === 40 && R.budget.every(b => b.tris <= 120000 && b.calls <= 100), `${size} budget at ${R.budget.length} spots: worst ${(worst.tris / 1000).toFixed(1)}k tris (${worst.name}, ${worst.live} zones shown), worst ${callsMax.calls} calls (${callsMax.name}) · ${R.budget.filter(b => b.tris > 120000 || b.calls > 100).map(b => `${b.name} ${(b.tris / 1000).toFixed(0)}k/${b.calls}`).join(', ')}`);
      console.log('     ' + R.budget.map(b => `${b.name} ${(b.tris / 1000).toFixed(0)}k/${b.calls}/${b.live}`).join(' · '));
    }
    if (R.cam?.length) ok(R.cam.every(c => c.out === 0), `${size} climb camera at the start: ${R.cam.length} problems, top hold, start holds and pad all in the picture: ${R.cam.filter(c => c.out).map(c => `${c.id} (${c.out} out, margin ${c.min})`).join(', ') || 'all'}; smallest margin ${Math.min(...R.cam.map(c => c.min))}`);
    if (R.climb?.length) { ok(R.climb.every(c => c.done), `${size} ${R.climb.length} boulder problems climbed to the top: ${R.climb.filter(c => !c.done).map(c => `${c.id} ${c.fail}`).join(', ') || 'all'}`); console.log('     ' + R.climb.map(c => `${c.id} ${c.grade} ${c.done ? 'ok' : 'FAIL'} ${c.moves}/${c.N} ${(c.ms / 1000).toFixed(1)}s`).join(' · ')); }
  }
} finally { server?.kill(); }
if (!only) {
  for (const f of ['gi1Check.mjs', 'gi2Check.mjs']) { const r = run([`scripts/${f}`]); ok(r.status === 0 && /ALL OK\s*$/.test(r.stdout), `${f}: ${(r.stdout.trim().split('\n').pop() || r.stderr).trim()}`); }
  const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), out = fs.mkdtempSync(path.join(os.tmpdir(), 'n1-build-')), r = run([vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn']);
  const dir = path.join(out, 'assets'), js = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.js')) : [];
  // N1: the journal and the map are a lazy chunk: the limit is for the JS loaded at start (index.html's script and its static imports); the lazy chunks are printed beside it
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '', startJs = new Set([...html.matchAll(/assets\/([^"]+\.js)/g)].map(m => m[1])), gzk = fs_ => fs_.reduce((a, f) => a + zlib.gzipSync(fs.readFileSync(path.join(dir, f)), { level: 9 }).length, 0) / 1024;
  const kb = gzk(js.filter(f => startJs.has(f))), lazyKb = gzk(js.filter(f => !startJs.has(f))), lazyN = js.filter(f => !startJs.has(f)).length;
  ok(r.status === 0 && js.length > 0 && kb <= 320, `JS at start ${kb.toFixed(2)} KB gzip in ${js.length - lazyN} file(s), lazy ${lazyKb.toFixed(2)} KB in ${lazyN} (limit 320)${r.status ? '\n' + r.stderr : ''}`);
  fs.rmSync(out, { recursive: true, force: true });
}
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
