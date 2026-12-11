// O4 checks (owner 2026-12-11 item 2: one open world): node scripts/o4Checks.mjs [--only walk|budget|marks|rappel]
// Env: G7URL=http://localhost:<port>/?debug to use a dev server that is already running; otherwise a fresh one is started on port 5243 (and stopped again).
// In headless Edge (scripts/g7Shot.mjs):
//   walk    (1180x820) the seven land zones (Basecamp, Sunlit Coast, My Camp, Mossy Woods, Canopy Crags, Azure Cliffs, the Monolith foot): from every zone's spawn to every
//           other one (42 ordered pairs) a path over a 1 m grid of the walkable ground (the game's own rule: sea deeper than C.open.deep, ground steeper than C.open.slope,
//           every collider), gentlest first (slope <= 0.5, 0.7, 0.8, 1.0, then the limit; with a 1 m margin, then without; from and to the spawn or, where the spawn's own
//           spot is steeper, the nearest cell within 8 m that is not). The hero is then driven along it, from spawn to spawn, with the
//           game's own hero.update and zone streaming: it must arrive, never stand in a collider, and never move more than 3 m in one frame (no warp: no gate, no fade,
//           no teleport). Coast <-> Azure (the boardwalk) also run the whole game loop. Reported: the path's length, the gentlest slope it needed, the sim time.
//   budget  (1180x820 and 1920x1080) along every path, a spot every 30 m (none within 20 m of another): <= 100 draw calls and <= 120k triangles, shadows included, 4 headings
//   marks   (1180x820) every hike mark (cairns, the places' posts, the camp spots' rings and signs; world/trails.js), item by item as scripts/o1/meshes.js measures:
//           float over 5 cm = 0, sink over 15 cm = 0. The boardwalk (world/walkways.js): the planks' top is the walk height within 2 cm, no hole over the water.
//   rappel  (1180x820, O6) the rope on the cliff over the Azure ledge (link crags-azure): walked to from Mossy Woods on foot (the path as in walk), then the whole game
//           loop walks onto the rim: the rappel starts there, runs to its end and leaves you on the ledge below, Azure all the way, no frame moving the hero over 50 m.
import { guardPort, guardAlive } from './viteGuard.mjs';
const fs = await import('node:fs'), { spawn, spawnSync } = await import('node:child_process'), { createRequire } = await import('node:module'), os = await import('node:os'), path = await import('node:path');
const ROOT = new URL('..', import.meta.url), root = path.resolve(ROOT.pathname.replace(/^\/([A-Za-z]:)/, '$1')), req = createRequire(import.meta.url), sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const only = (process.argv.find(a => a === '--only') && process.argv[process.argv.indexOf('--only') + 1]) || null, want = k => !only || only === k;

const BODY = `
const { C } = await import('/src/config.js'), D = (await import('/src/data/island.json')).default, THREE = g.THREE;
const SEA = C.world.seaLevel, TAN = Math.tan(C.open.slope * Math.PI / 180), HR = C.walk.radius, R = {}, want = k => WANT.includes(k), DT = 1 / 60;
const X0 = -330, Z0 = -330, N = 660, ground = g.ground, cols = g.colliders;
const HC = 8, hash = new Map(); cols.forEach(c => { for (let i = Math.floor((c.x - c.r) / HC); i <= Math.floor((c.x + c.r) / HC); i++) for (let j = Math.floor((c.z - c.r) / HC); j <= Math.floor((c.z + c.r) / HC); j++) { const k = i * 4096 + j; (hash.get(k) || hash.set(k, []).get(k)).push(c); } });
const near = (x, z) => hash.get(Math.floor(x / HC) * 4096 + Math.floor(z / HC)) || [];
const inside = (x, z, rad) => { for (const c of near(x, z)) if (Math.hypot(x - c.x, z - c.z) < c.r + rad) return c; return null; };
const cell = (x, z) => Math.floor(z - Z0) * N + Math.floor(x - X0);
// the walkable grid: base = above the deep sea and clear of every collider (with the hero's radius + 0.3 m); sl = the slope there
const base = new Uint8Array(N * N), sl = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X0 + i + 0.5, z = Z0 + j + 0.5; if (ground(x, z) < SEA - C.open.deep) continue; if (inside(x, z, HR + 0.3)) continue; base[j * N + i] = 1; sl[j * N + i] = g.slopeAt(x, z); }
const views = {}, view = (th, er) => { const k = th + '/' + er; if (views[k]) return views[k]; const o = new Uint8Array(N * N); for (let q = 0; q < N * N; q++) o[q] = base[q] && sl[q] <= th ? 1 : 0; if (!er) return (views[k] = o); const e = new Uint8Array(N * N); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { let all = 1; for (let dj = -1; dj <= 1 && all; dj++) for (let di = -1; di <= 1; di++) if (!o[(j + dj) * N + i + di]) { all = 0; break; } e[j * N + i] = all; } return (views[k] = e); };
function pathOn(ok, a, b, th) {   // BFS over the 8-neighbour grid (no corner cutting), then string-pulled: a shortcut is kept only if every 0.25 m of it is on a walkable cell, under the slope and clear of the colliders
  const s = cell(a[0], a[1]), t = cell(b[0], b[1]); if (!ok[s] || !ok[t]) return null;
  const prev = new Int32Array(N * N).fill(-1), q = new Int32Array(N * N); let h = 0, e = 0; q[e++] = s; prev[s] = s;
  while (h < e && prev[t] < 0) { const c = q[h++], ci = c % N, cj = (c / N) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= N || nj >= N || (!di && !dj)) continue; const n = nj * N + ni; if (!ok[n] || prev[n] >= 0) continue; if (di && dj && (!ok[cj * N + ni] || !ok[nj * N + ci])) continue; prev[n] = c; q[e++] = n; } }
  if (prev[t] < 0) return null;
  const cells = []; for (let c = t; c !== s; c = prev[c]) cells.push(c); cells.push(s); cells.reverse();
  const pt = c => [X0 + (c % N) + 0.5, Z0 + ((c / N) | 0) + 0.5], clear = (p, r) => { const d = Math.hypot(r[0] - p[0], r[1] - p[1]), n = Math.ceil(d / 0.25); for (let k = 1; k < n; k++) { const x = p[0] + (r[0] - p[0]) * k / n, z = p[1] + (r[1] - p[1]) * k / n; if (!ok[cell(x, z)] || g.slopeAt(x, z) > th || inside(x, z, HR + 0.1)) return false; } return true; };
  const pts = cells.map(pt), out = [pts[0]]; let a0 = 0; while (a0 < pts.length - 1) { let b0 = pts.length - 1; while (b0 > a0 + 1 && !clear(pts[a0], pts[b0])) b0--; out.push(pts[b0]); a0 = b0; }
  out[out.length - 1] = b; return out;
}
const TH = [0.5, 0.7, 0.8, 1.0, TAN];
function path(a, b) {   // the gentlest: from and to the nearest cell within 8 m of each spawn that is walkable at that slope (the Monolith foot's spawn stands on a > 45 deg flank)
  for (const th of TH) { const sa = snap(a, th), sb = snap(b, th); if (!sa || !sb) continue; for (const er of [true, false]) { const r = pathOn(view(th, er), sa, sb, th); if (r) { r.th = th; r.er = er; r.snap = [Math.hypot(sa[0] - a[0], sa[1] - a[1]), Math.hypot(sb[0] - b[0], sb[1] - b[1])].map(v => +v.toFixed(1)); if (sa !== a) r.unshift(a); if (sb !== b) r.push(b); return r; } } }
  return null;
}
function snap(p, th) {   // the spawn itself if it is walkable at slope th, else the nearest such cell within 8 m (null: none)
  const ok = view(th, false); if (ok[cell(p[0], p[1])]) return p;
  for (let r = 1; r <= 8; r++) { let best = null, bd = 1e9; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; const x = p[0] + dx, z = p[1] + dz; if (!ok[cell(x, z)]) continue; const d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = [Math.floor(x) + 0.5, Math.floor(z) + 0.5]; } } if (best) return best; }
  return null;
}
const veil = document.getElementById('gatefade');
function drive(wp, full) {   // the hero along the waypoints; full = the whole game loop (g.step) with the input faked, else hero.update + streaming
  const r = { sec: 0, stuck: false, viol: 0, fade: 0, jump: 0, trip: false }; let wi = 1, hist = [], mv = { x: 0, y: 0, mag: 0, run: true }, px = g.hero.s.x, pz = g.hero.s.z;
  const oldMove = g.input.move; if (full) g.input.move = () => mv;
  try {
    for (let f = 0; f < 60 * 900 && wi < wp.length; f++) {
      const s = g.hero.s, tx = wp[wi][0], tz = wp[wi][1], dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
      if (d < 1.0) { wi++; continue; }
      const yaw = full ? g.cam.st.yaw : 0, fx = Math.sin(yaw), fz = Math.cos(yaw), ux = dx / d, uz = dz / d;
      mv.y = ux * fx + uz * fz; mv.x = ux * -fz + uz * fx; mv.mag = 1;
      if (full) g.step(1, DT); else { g.hero.update(DT, mv, yaw); g.stream(); }
      r.sec += DT; r.jump = Math.max(r.jump, Math.hypot(s.x - px, s.z - pz)); px = s.x; pz = s.z;
      if (veil && +veil.style.opacity > 0) r.fade = Math.max(r.fade, +veil.style.opacity); if (g.trip.phase !== 'idle') r.trip = true;
      for (const c of near(s.x, s.z)) if (Math.hypot(s.x - c.x, s.z - c.z) < c.r + HR - 0.04) { r.viol++; break; }
      if (f % 120 === 0) { hist.push([s.x, s.z]); if (hist.length > 2 && Math.hypot(s.x - hist.at(-3)[0], s.z - hist.at(-3)[1]) < 2) { r.stuck = [+s.x.toFixed(1), +s.z.toFixed(1)]; r.to = wp[wi].map(Math.round); break; } }
    }
    r.done = wi >= wp.length && !r.stuck;
  } finally { g.input.move = oldMove; }
  return r;
}
const ZONES = D.zones.filter(z => z.id !== 'summit').map(z => [z.id, z.spawn.pos]);
const paths = {};
if (want('walk') || want('budget')) for (const [a, pa] of ZONES) for (const [b, pb] of ZONES) { if (a === b) continue; paths[a + '>' + b] = path(pa, pb); }
if (want('walk')) {
  R.walk = []; const FULL = new Set(['coast>azure', 'azure>coast']);
  for (const [a, pa] of ZONES) for (const [b] of ZONES) {
    if (a === b) continue; const p = paths[a + '>' + b];
    if (!p) { R.walk.push({ a, b, noPath: true }); continue; }
    g.goto(a); g.teleport(pa[0], pa[1], 0); g.stream();
    let len = 0, maxSl = 0, hiY = -1e9; for (let i = 1; i < p.length; i++) { const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); len += L; for (let k = 0; k <= L; k += 1) { const t = L ? k / L : 0, x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t; maxSl = Math.max(maxSl, g.slopeAt(x, z)); hiY = Math.max(hiY, ground(x, z)); } }
    const r = drive(p, FULL.has(a + '>' + b)), s = g.hero.s;
    R.walk.push({ a, b, th: +p.th.toFixed(2), margin: p.er, snap: p.snap, len: Math.round(len), maxSlope: +maxSl.toFixed(2), sec: +r.sec.toFixed(1), done: r.done, stuck: r.stuck, to: r.to, viol: r.viol, fade: r.fade, trip: r.trip, jump: +r.jump.toFixed(2), full: FULL.has(a + '>' + b), end: [Math.round(s.x), Math.round(s.z)], here: g.here });
  }
}
if (want('budget')) {
  const spots = []; for (const p of Object.values(paths)) if (p) for (let i = 1; i < p.length; i++) { const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); for (let k = 0; k < L; k += 30) { const t = k / L, x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t; if (!spots.some(q => Math.hypot(q[0] - x, q[1] - z) < 20)) spots.push([x, z]); } }
  R.budget = [];
  for (const [x, z] of spots) {
    g.teleport(x, z, 0); g.stream(); g.flushExtras(true); let tris = 0, calls = 0;
    for (let k = 0; k < 4; k++) { g.cam.st.yaw = k / 4 * Math.PI * 2; g.step(20, DT); g.renderer.info.reset(); g.renderer.render(g.scene, g.camera); tris = Math.max(tris, g.renderer.info.render.triangles); calls = Math.max(calls, g.renderer.info.render.calls); }
    R.budget.push({ at: [Math.round(x), Math.round(z)], tris, calls, live: g.live.size, here: g.here });
  }
}
if (want('marks')) {
  const { splitItems } = await import('/src/world/islandProps.js'), v = new THREE.Vector3();
  for (let i = 0; i < 200 && !g.scene.getObjectByName('hike-marks'); i++) { g.step(1, DT); await new Promise(r => setTimeout(r, 50)); }
  const measure = o => {   // items of a mesh: float = highest base contact over the walk height, sink = minus that (as scripts/o1/meshes.js)
    o.updateMatrixWorld(true); const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, a = geo.attributes.position, pos = new Float32Array(a.count * 3);
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); pos.set([v.x, v.y, v.z], i * 3); }
    const out = { items: 0, float: [], sink: [], maxFloat: 0, maxSink: 0 };
    for (const it of splitItems(pos.subarray(0, Math.floor(a.count / 3) * 9))) {
      const cx = (it.b[0] + it.b[3]) / 2, cz = (it.b[2] + it.b[5]) / 2, w = Math.max(it.b[3] - it.b[0], it.b[5] - it.b[2]);
      let hi = -1e9; for (const t of it.ts) for (let k = 0; k < 9; k += 3) { const p = t * 9 + k; if (pos[p + 1] > it.b[1] + 0.05) continue; hi = Math.max(hi, pos[p + 1] - ground(pos[p], pos[p + 2])); }
      if ((w < 1.2 && hi > 0.15) || hi > 0.6) continue;   // not on the ground (the places' plates on their posts)
      out.items++; out.maxFloat = Math.max(out.maxFloat, hi); out.maxSink = Math.max(out.maxSink, -hi);
      if (hi > 0.05) out.float.push([+cx.toFixed(1), +cz.toFixed(1), +hi.toFixed(2)]); if (-hi > 0.15) out.sink.push([+cx.toFixed(1), +cz.toFixed(1), +(-hi).toFixed(2)]);
    }
    out.maxFloat = +out.maxFloat.toFixed(3); out.maxSink = +out.maxSink.toFixed(3); return out;
  };
  const hm = g.scene.getObjectByName('hike-marks'); R.marks = hm ? { cells: hm.children.length, ...hm.children.map(m => measure(m)).reduce((s, q) => ({ items: s.items + q.items, float: s.float.concat(q.float), sink: s.sink.concat(q.sink), maxFloat: Math.max(s.maxFloat, q.maxFloat), maxSink: Math.max(s.maxSink, q.maxSink) }), { items: 0, float: [], sink: [], maxFloat: -1, maxSink: -1 }) } : null;
  // the walkways: down onto their planks at every plank's middle, 5 points across (1 at a bend): the plank's top = the walk height (the hero stands on what is drawn), no hole
  const wm = g.walkways.mesh, { WALKWAYS } = await import('/src/world/walkways.js'), ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0);
  if (wm) { wm.visible = true; wm.updateMatrixWorld(true); R.deck = { n: 0, maxOff: 0, holes: [], off: [] };
    for (const w of WALKWAYS) {
      const P = w.pts ?? D.trails.find(t => t.id === w.trail).points, S = []; let L = 0;
      for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); S.push({ a: P[i - 1], dx: (P[i][0] - P[i - 1][0]) / l, dz: (P[i][1] - P[i - 1][1]) / l, l, s0: L }); L += l; }
      for (let s = 0.25; s < L; s += 0.5) {   // the planks' middles
        const q = S.find(q => s <= q.s0 + q.l) ?? S.at(-1), t = s - q.s0, bend = Math.min(t, q.l - t) < w.hw + 1.5;
        for (const o of bend ? [0] : [-0.8, -0.4, 0, 0.4, 0.8]) {
          const x = q.a[0] + q.dx * t + q.dz * o * w.hw, z = q.a[1] + q.dz * t - q.dx * o * w.hw, top = g.walkways.top(x, z), gy = ground(x, z);
          if (top === -Infinity || Math.abs(gy - top) > 1e-3) continue;   // no deck here, or the island is higher (the plank's end in the slope)
          ray.set(new THREE.Vector3(x, gy + 30, z), DOWN); const h = ray.intersectObject(wm)[0];
          if (!h) { R.deck.holes.push([+x.toFixed(1), +z.toFixed(1)]); continue; }
          R.deck.n++; const off = h.point.y - gy; R.deck.maxOff = Math.max(R.deck.maxOff, Math.abs(off)); if (Math.abs(off) > 0.02) R.deck.off.push([+x.toFixed(1), +z.toFixed(1), +off.toFixed(3)]);
        }
      }
    }
    R.deck.maxOff = +R.deck.maxOff.toFixed(4); }
}
if (want('rappel')) {
  const sv = await import('/src/core/save.js'), keep = JSON.stringify(sv.load()), s0 = sv.load(); s0.ticks = s0.ticks || {};
  for (const id of [...g.leads.map(b => b.id), ...D.routes.filter(r => r.kind === 'lead').map(r => r.id)]) s0.ticks[id] = 1; sv.save(s0);   // the rope opens after a lead in the Crags
  const L = D.links.find(l => l.id === 'crags-azure'), wsp = D.zones.find(z => z.id === 'woods').spawn.pos, p = path(wsp, L.a.pos), r = { path: !!p };
  try {
    if (p) {
      g.goto('woods'); g.teleport(wsp[0], wsp[1], 0); g.stream(); const w = drive(p.slice(0, -1), false); r.walk = { done: w.done, sec: +w.sec.toFixed(1), th: p.th, stuck: w.stuck };
      let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); r.walk.len = Math.round(len);
      const mv = { x: 0, y: 0, mag: 0, run: false }, old = g.input.move; g.input.move = () => mv; let px = g.hero.s.x, pz = g.hero.s.z, jump = 0, f = 0, on = -1, zones = new Set(), veil = 0;
      try {
        for (; f < 60 * 120; f++) {
          const s = g.hero.s;
          if (on < 0) { const dx = L.a.pos[0] - s.x, dz = L.a.pos[1] - s.z, d = Math.hypot(dx, dz) || 1, yaw = g.cam.st.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw); mv.y = (dx * fx + dz * fz) / d; mv.x = (dx * -fz + dz * fx) / d; mv.mag = 1; } else { mv.x = mv.y = mv.mag = 0; }
          g.step(1, DT); jump = Math.max(jump, Math.hypot(s.x - px, s.z - pz)); px = s.x; pz = s.z; zones.add(g.here); veil = Math.max(veil, +(document.getElementById('gatefade')?.style.opacity || 0));
          if (on < 0 && g.modes.mode === 'rappel') on = f;
          if (on >= 0 && g.modes.mode === 'walk' && g.trip.phase === 'idle') break;
          if (on < 0 && f > 60 * 20) break;
        }
      } finally { g.input.move = old; }
      const s = g.hero.s; Object.assign(r, { started: on >= 0, sec: on >= 0 ? +((f - on) / 60).toFixed(1) : 0, mode: g.modes.mode, jump: +jump.toFixed(2), veil: +veil.toFixed(2), zones: [...zones], end: [+s.x.toFixed(1), +s.z.toFixed(1), +s.y.toFixed(2)], ledgeY: +g.azWall.ledgeY.toFixed(2), topY: +g.azWall.topY.toFixed(2), log: g.rappelLog && { maxV: +g.rappelLog.maxV.toFixed(2), time: +g.rappelLog.time.toFixed(1) } });
    }
  } finally { localStorage.clear(); sv.save(JSON.parse(keep)); }
  R.rappel = r;
}
return R;`;

let server = null, url = process.env.G7URL;
if (!url) {
  const vite = path.join(path.dirname(req.resolve('vite/package.json')), 'bin', 'vite.js'), port = 5243;
  await guardPort(port); server = spawn(process.execPath, [vite, '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' }); url = `http://localhost:${port}/?debug`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(`http://localhost:${port}/`)).ok) break; } catch { /* wait */ } await sleep(200); }
  guardAlive(server, port);
  await sleep(500);
}
const NAME = { camp: 'Basecamp', coast: 'Sunlit Coast', home: 'My Camp', woods: 'Mossy Woods', crags: 'Canopy Crags', azure: 'Azure Cliffs', wallbase: 'Monolith foot' };
try {
  for (const size of ['1180x820', '1920x1080']) {
    const W = [want('walk') && size === '1180x820' && 'walk', want('budget') && 'budget', want('marks') && size === '1180x820' && 'marks', want('rappel') && size === '1180x820' && 'rappel'].filter(Boolean); if (!W.length) continue;
    const tmp = path.join(os.tmpdir(), `o4-body-${process.pid}.js`); fs.writeFileSync(tmp, `const WANT = ${JSON.stringify(W)};\n` + BODY);
    const b = spawnSync(process.execPath, ['scripts/g7Shot.mjs', size, '-', tmp], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, G7URL: url, G7TIMEOUT: '1500' } }); fs.rmSync(tmp, { force: true });
    const lines = b.stdout.trim().split('\n'); let R = null; try { R = JSON.parse(lines.find(l => l.startsWith('{'))); } catch { /* reported below */ }
    ok(!!R, `${size} browser run${R ? '' : ': ' + b.stdout.slice(0, 800) + b.stderr.slice(0, 300)}`);
    ok(lines.some(l => l.trim() === 'errors: none'), `${size} page errors: ` + (lines.find(l => l.startsWith('errors:')) || 'no report').slice(0, 300));
    if (!R) continue;
    if (R.walk) {
      const W = R.walk, bad = W.filter(w => w.noPath || !(w.done && w.viol === 0 && w.fade === 0 && !w.trip && w.jump < 3 && w.here === w.b));
      ok(W.length === 42 && bad.length === 0, `${size} 42 zone-to-zone walks (7 zones, both ways): every one arrives on foot, no warp (largest step in one frame ${Math.max(...W.map(w => w.jump || 0)).toFixed(2)} m, no fade, no gate), no collider crossed: ${bad.map(w => `${w.a}>${w.b} ${JSON.stringify(w)}`).join(' | ') || 'all'}`);
      const steep = W.filter(w => !w.noPath && w.th > 1.0);
      ok(steep.length === 0, `${size} every route has a path no steeper than 1.0 (45 deg) over 1 m: ${steep.map(w => `${w.a}>${w.b} needs ${w.th}`).join(', ') || 'all'}`);
      console.log('     ' + W.filter(w => w.a < w.b).map(w => `${NAME[w.a]} > ${NAME[w.b]} ${w.len} m, ${w.sec} s, slope <= ${w.th}${w.margin ? '' : ' (no margin)'}${w.snap?.some(v => v > 0) ? ` (gentle ground ${w.snap.join(' / ')} m from the spawns)` : ''}`).join('\n     '));
    }
    if (R.budget) {
      const B = R.budget, worst = B.reduce((a, b) => (b.tris > a.tris ? b : a)), most = B.reduce((a, b) => (b.calls > a.calls ? b : a));
      ok(B.length >= 20 && B.every(b => b.tris <= 120000 && b.calls <= 100), `${size} budget at ${B.length} spots along the routes: worst ${(worst.tris / 1000).toFixed(1)}k tris at ${worst.at} (${worst.here}, ${worst.live} zones shown), worst ${most.calls} calls at ${most.at} (${most.here}) · over: ${B.filter(b => b.tris > 120000 || b.calls > 100).map(b => `${b.at} ${(b.tris / 1000).toFixed(0)}k/${b.calls}`).join(', ') || 'none'}`);
    }
    if (R.marks !== undefined) {
      ok(!!R.marks && R.marks.items > 50 && R.marks.float.length === 0 && R.marks.sink.length === 0, `${size} hike marks: ${R.marks?.items} items in ${R.marks?.cells} cells, float over 5 cm ${R.marks?.float.length} ${JSON.stringify(R.marks?.float.slice(0, 6))}, sink over 15 cm ${R.marks?.sink.length} ${JSON.stringify(R.marks?.sink.slice(0, 6))} (most ${R.marks?.maxFloat} up / ${R.marks?.maxSink} down)`);
      ok(!!R.deck && R.deck.n > 200 && R.deck.off.length === 0 && R.deck.holes.length === 0, `${size} walkways: the planks' top is the walk height at ${R.deck?.n} points (most ${R.deck?.maxOff} m off, over 2 cm: ${R.deck?.off.length} ${JSON.stringify(R.deck?.off.slice(0, 4))}), holes ${R.deck?.holes.length} ${JSON.stringify(R.deck?.holes.slice(0, 4))}`);
    }
    if (R.rappel) {
      const r = R.rappel, ok1 = r.path && r.walk?.done && r.started && r.mode === 'walk' && r.jump <= 50 && r.zones.length === 1 && r.zones[0] === 'azure' && Math.abs(r.end[2] - r.ledgeY) < 0.6;
      ok(ok1, `${size} rappel over the Azure ledge: walked to the rim from Mossy Woods (${r.walk?.len} m, slope <= ${r.walk?.th}, ${r.walk?.sec} s), down ${r.topY} -> ${r.ledgeY} m in ${r.sec} s, largest move in one frame ${r.jump} m (max 50), veil ${r.veil}, zones ${r.zones}, ends at ${r.end} ${JSON.stringify(r).slice(0, ok1 ? 0 : 500)}`);
    }
  }
} finally { server?.kill(); }
console.log(fail ? `${fail} FAILED` : 'ALL OK');
process.exit(fail ? 1 : 0);
