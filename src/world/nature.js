// N18: nature that reacts to you (a lazy chunk, loaded when the game is idle; islandMain.js loadNature). Nothing here adds a draw call: everything that is drawn goes into
// N7's one life mesh (world/life.js: a hook writes after the leaves, birds, butterflies and fireflies, into the room C.n7.life.extra keeps at the end of its buffer).
//   bend      the bushes (Kenney plant_bush*) get their own copy of the trees' material with the hero's push (world/wind.js windPatch); the grass, flowers and bushes keep
//             a wake: a second push point follows the hero 0.5 s behind (WIND.trail) and lets go when the hero stands
//   water     wading at the coast: a splash when you walk in, a ring and drops at each step (fewer when you walk, more when you run), a slow ring when you stand;
//             swimming (DWS) leaves a wake; every DWS splash (a fall, the jump, the boat) gets a burst of drops and rings on top of its own. Pooled rings and drops.
//   animals   birds on the ground go when you run near (the scare radius of N7's flock grows while you run), butterflies drift up and away from you,
//             crabs on the coast's wet sand scuttle off sideways and come back to their spot when you have gone
//   details   leaves fall from the near trees' crowns (not the palms); now and then a gust front runs downwind over the grass (it bends and catches the light: WIND.front),
//             and the guiding gust (G) sends one towards its target; fireflies at My Camp and in the woods in the evening (the W1 clock's slot 2)
//   vines     V2: vines hanging from the cliffs' top edges and small bushes on their ledges (world/vines.js, its own chunk; one mesh a zone with cliffs, no shadow), built a few strands a frame
//   low       ?low=1, localStorage 'peendiwa.low' = '1' or prefers-reduced-motion: no falling leaves, no gust front, no wake, the bushes back on the plain material,
//             fewer drops and rings, one crab. setLow(v) switches it at any time.
import * as THREE from 'three';
import { C } from '../config.js';
import { groundHeight } from './terrain.js';
import { colliders } from './colliders.js';
import { WIND, windPatch, windUniforms, WIND_GLSL } from './wind.js';
import { clock } from './conditions.js';
import { rng, smoothstep } from './noise.js';

const TAU = Math.PI * 2, K = {
  scare: { walk: 9, run: 15, runAt: 3.8 },            // birds: N7's scare radius (m) walking / running (hero speed m/s above runAt)
  flee: { r: 2.6, run: 4.2, far: 5, up: 1.7 },        // butterflies: they go when the hero is within r (run: while running), far m away and up m above the ground
  crab: { n: 3, r: 4.2, run: 6.5, speed: 2.4, home: 15, back: 0.6 },   // crabs: scared within r (running: run) m, scuttle speed m/s, they go home when the hero is farther than home m
  rings: [12, 5], drops: [60, 20], falls: 28,         // pools [full, low]; falling leaves (0 in low)
  front: { every: [16, 32], speed: 9, len: 64, guide: 11 },   // the gust front: one every 16-32 s, 9 m/s over 64 m (the guiding gust's: 11 m/s from the hero)
  trail: { lag: 0.5, r: 0.75 },                       // the wake: s behind the hero, its radius x C.n7.pushR
};
const lowAtStart = () => { try { return /[?&]low(=1)?(&|$)/.test(location.search) || localStorage.getItem('peendiwa.low') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// ctx: { life (world/life.js), hero, zones, dws, camera, modes, here () -> zone id, SEA }
export function createNature(ctx) {
  const { life, hero, zones, dws, camera, SEA } = ctx, S = hero.s, r = rng(18), L7 = C.n7.life, P = life.verts, KC = life.cols, U = life.uvs, MAX = life.maxV;
  let n = 0, low = false; const stats = { steps: 0, entries: 0, dws: 0, wake: 0, flee: 0, gusts: 0, crabFlee: 0 }, seg = { crab: 0 }, col = new THREE.Color(), dummy = new THREE.Object3D();
  const room = k => n + k <= MAX;
  const vert = (x, y, z, c, a, u = 0.5, v = 0.5) => { const o = n++; P[o * 3] = x; P[o * 3 + 1] = y; P[o * 3 + 2] = z; KC[o * 4] = c.r * a; KC[o * 4 + 1] = c.g * a; KC[o * 4 + 2] = c.b * a; KC[o * 4 + 3] = a; U[o * 2] = u; U[o * 2 + 1] = v; };
  // V: local [x, y, z, shade] through dummy.matrix (premultiplied: the life mesh blends ONE, 1 - src alpha)
  const put = (V, c, a = 1) => { if (!room(V.length)) return; const E = dummy.matrix.elements; for (const [x, y, z, s] of V) vert(E[0] * x + E[4] * y + E[8] * z + E[12], E[1] * x + E[5] * y + E[9] * z + E[13], E[2] * x + E[6] * y + E[10] * z + E[14], col.copy(c).multiplyScalar(s), a); };

  // ---------- 1 bend: the bushes' own material (the hero's push and the wake), swapped back in low power
  let bushMat = null; const bushes = new Set();
  function bushMaterial(m0) {
    if (bushMat) return bushMat;
    bushMat = m0.clone(); bushMat.userData.n18 = 1; bushMat.onBeforeCompile = sh => windPatch(sh, { amp: 0.12, h0: 0.25, push: 0.9 }); bushMat.customProgramCacheKey = () => 'n18-bush';
    return bushMat;
  }
  function findBushes() { for (const Z of zones.values()) Z.trees?.group.children.forEach(m => { if (m.isInstancedMesh && /plant_bush/.test(m.name) && !bushes.has(m)) { bushes.add(m); m.userData.n18was = m.material; } }); }
  function setBushes(on) { findBushes(); for (const m of bushes) m.material = on ? bushMaterial(m.userData.n18was) : m.userData.n18was; }
  const patched = () => [...bushes].filter(m => m.material === bushMat).length;
  // the wake: where the hero was lag s ago (a short history), and how strong (it fades when the hero stands)
  const hist = [], TR = WIND.trail.value; let trailK = 0;
  function updateTrail(dt, t) {
    if (low) { TR.w = 0; return; }
    hist.push([t, S.x, S.y, S.z]); while (hist.length > 2 && hist[1][0] <= t - K.trail.lag) hist.shift(); if (hist.length && hist[0][0] > t) hist.length = 0;   // (the clock jumped back)
    const h = hist[0] || [t, S.x, S.y, S.z], moving = S.speed > 0.4; trailK = Math.min(1, Math.max(0, trailK + (moving ? dt * 3 : -dt / 1.5)));
    TR.set(h[1], h[2], h[3], trailK > 0.02 ? C.n7.pushR * K.trail.r * trailK : 0);
  }

  // ---------- 2 water: pooled rings (flat, on the sea) and drops (camera-facing), all in the life mesh
  const rings = Array.from({ length: K.rings[0] }, () => ({ on: false, x: 0, z: 0, age: 0, life: 1, r0: 0.2, r1: 1, a: 0.7 }));
  const drops = Array.from({ length: K.drops[0] }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.08 }));
  const cap = () => ({ rings: K.rings[low ? 1 : 0], drops: K.drops[low ? 1 : 0] });
  const free = (pool, k) => { for (let i = 0; i < k; i++) if (!pool[i].on) return pool[i]; return null; };
  function ring(x, z, size = 1, life = 1.1, a = 0.7) { const q = free(rings, cap().rings); if (q) Object.assign(q, { on: true, x, z, age: 0, life, r0: 0.15 * size, r1: 0.9 * size, a }); }
  function drop(x, z, sp, up) { const d = free(drops, cap().drops); if (!d) return; const a = r() * TAU, h = sp * (0.4 + r() * 0.6); Object.assign(d, { on: true, x, z, y: SEA + 0.05, vx: Math.cos(a) * h, vz: Math.sin(a) * h, vy: up * (0.6 + r() * 0.5), s: 0.07 + r() * 0.05 }); }
  function burst(x, z, big = 1, nd = 14, nr = 2) {
    for (let i = 0; i < nr; i++) ring(x, z, big * (1 + i * 0.5), 1.1 + i * 0.25, 0.75 - i * 0.15);
    for (let i = 0, k = Math.round(nd * (low ? 0.4 : 1)); i < k; i++) drop(x + (r() - 0.5) * 0.3, z + (r() - 0.5) * 0.3, 1.6 * big, 3.2 * big);
  }
  const W = { wet: false, depth: 0, step: 0, still: 0, wake: 0, dws: 0 };
  function updateWater(dt) {
    const swim = dws?.mode === 'swim', walk = ctx.modes.mode === 'walk' && !dws?.on;
    // DWS: every splash of climb/dws.js (a fall, the jump, the boat) gets N18's burst on top
    const sp = dws?.st.splashes | 0; if (sp !== W.dws) { if (sp > W.dws && dws.st.lastSplash) { const q = dws.st.lastSplash; burst(q.x, q.z, 1.2, 26, 3); stats.dws++; } W.dws = sp; }
    if (swim) { W.wet = false; if (S.speed > 0.3 && (W.wake -= dt) <= 0) { W.wake = 0.45; ring(S.x - Math.sin(S.yaw) * 0.4, S.z - Math.cos(S.yaw) * 0.4, 0.9, 1.4, 0.55); stats.wake++; } }
    else if (walk) {
      W.depth = SEA - groundHeight(S.x, S.z); const wet = W.depth > 0.03, step = Math.floor(S.phase / Math.PI);
      if (wet && !W.wet && S.speed > 1) { burst(S.x + Math.sin(S.yaw) * 0.3, S.z + Math.cos(S.yaw) * 0.3, 0.6 + S.speed * 0.08, 10, 2); stats.entries++; }
      if (wet && step !== W.step && S.speed > 0.5) {   // a footstep in the water: a ring at the foot, drops (more when running)
        const side = step & 1 ? 0.14 : -0.14, fx = S.x + Math.cos(S.yaw) * side + Math.sin(S.yaw) * 0.25, fz = S.z - Math.sin(S.yaw) * side + Math.cos(S.yaw) * 0.25;
        ring(fx, fz, 0.55 + S.speed * 0.06, 0.9, 0.6); for (let i = 0, k = Math.round(2 + S.speed * 1.2); i < k; i++) drop(fx, fz, 0.5 + S.speed * 0.15, 1.6 + S.speed * 0.25); stats.steps++;
      }
      if (wet && S.speed < 0.3 && (W.still -= dt) <= 0) { W.still = 1.6; ring(S.x, S.z, 0.8, 1.8, 0.4); }
      W.wet = wet; W.step = step;
    } else W.wet = false;
    for (const q of rings) if (q.on && (q.age += dt) > q.life) q.on = false;
    for (const d of drops) if (d.on) { d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < SEA && d.vy < 0) d.on = false; }
  }
  const RC = new THREE.Color('#eef8f6'), DC = new THREE.Color('#dff3f6'), NSEG = 12;
  function drawWater() {
    for (const q of rings) {
      if (!q.on || !room(NSEG * 6)) continue; const k = q.age / q.life, e = 1 - (1 - k) * (1 - k), rad = q.r0 + (q.r1 - q.r0) * e, w = 0.05 + 0.05 * (1 - k), a = q.a * (1 - k), y = SEA + 0.03;
      for (let i = 0; i < NSEG; i++) { const a0 = i / NSEG * TAU, a1 = (i + 1) / NSEG * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), ri = rad - w, ro = rad + w;
        vert(q.x + c0 * ri, y, q.z + s0 * ri, RC, a); vert(q.x + c0 * ro, y, q.z + s0 * ro, RC, a); vert(q.x + c1 * ro, y, q.z + s1 * ro, RC, a);
        vert(q.x + c0 * ri, y, q.z + s0 * ri, RC, a); vert(q.x + c1 * ro, y, q.z + s1 * ro, RC, a); vert(q.x + c1 * ri, y, q.z + s1 * ri, RC, a); }
    }
    const E = camera.matrixWorld.elements, rx = E[0], ry = E[1], rz = E[2], ux = E[4], uy = E[5], uz = E[6];
    // a drop: a soft round glow (alpha 0 adds its rgb; the glow texture's falloff is in the rgb, its corners are black)
    for (const d of drops) { if (!d.on || !room(6)) continue; const s = d.s; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { vert(d.x + (rx * a + ux * b) * s, d.y + (ry * a + uy * b) * s, d.z + (rz * a + uz * b) * s, DC, 1, (a + 1) / 2, (b + 1) / 2); KC[n * 4 - 1] = 0; } }
  }

  // ---------- 3 animals: the birds' scare radius, the butterflies, the crabs
  const running = () => S.speed > K.scare.runAt;
  function updateButterflies(t) {
    const R = running() ? K.flee.run : K.flee.r;
    for (const b of life.butterflies) {
      if (!b.on || (b.fleeT ?? -1) > t || t < (b.fleeT ?? -1) - 9) continue; const dx = b.x - S.x, dz = b.z - S.z, d = Math.hypot(dx, dz); if (d > R) continue;
      const ax = d > 0.05 ? dx / d : 1, az = d > 0.05 ? dz / d : 0, sw = (r() - 0.5) * 0.8, ox = ax - az * sw, oz = az + ax * sw;
      b.tx = b.x + ox * K.flee.far; b.tz = b.z + oz * K.flee.far; b.ty = groundHeight(b.tx, b.tz) + K.flee.up; b.next = t + 3 + r() * 2; b.fleeT = t + 1.5; stats.flee++;
    }
  }
  // crabs: on the coast's wet sand (0.08-0.6 m above the sea), within reach of the zone; idle (a small shuffle round their spot), run (sideways, away), wary, home
  const crabs = []; {
    const Z = zones.get('coast'), rr = rng(1804), [x0, z0, x1, z1] = Z?.z.rect ?? [0, 0, 0, 0];
    for (let k = 0; Z && k < 4000 && crabs.length < K.crab.n; k++) {
      const x = x0 - 25 + rr() * (x1 - x0 + 50), z = z0 - 25 + rr() * (z1 - z0 + 50), h = groundHeight(x, z) - SEA;
      if (h < 0.08 || h > 0.6 || colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 1.5) || crabs.some(c => Math.hypot(c.hx - x, c.hz - z) < 6)) continue;
      crabs.push({ hx: x, hz: z, x, z, yaw: rr() * TAU, st: 'idle', tx: x, tz: z, wait: rr() * 3, ph: rr() * TAU, dir: [1, 0], runT: 0, flees: 0, kind: 'n18crab' });
    }
  }
  const sand = (x, z) => { const h = groundHeight(x, z) - SEA; return h > -0.12 && h < 1.4; };
  function updateCrabs(dt, t) {
    const nOn = low ? 1 : crabs.length;
    for (let i = 0; i < nOn; i++) {
      const c = crabs[i]; if (Math.hypot(c.hx - S.x, c.hz - S.z) > 140) continue;
      const dx = c.x - S.x, dz = c.z - S.z, d = Math.hypot(dx, dz), R = running() ? K.crab.run : K.crab.r;
      if (d < R && c.st !== 'run') { c.st = 'run'; c.runT = 0; c.flees++; stats.crabFlee++; const ax = dx / (d || 1), az = dz / (d || 1); c.dir = [ax, az]; c.yaw = Math.atan2(-az, ax); }   // sideways: the crab's x axis along the way out
      let sp = 0;
      if (c.st === 'run') {
        c.runT += dt; sp = K.crab.speed * (running() ? 1.3 : 1);
        if (d > R + 2.5 || c.runT > 3) { c.st = 'wary'; c.wait = 2.5 + r() * 2; }
      } else if (c.st === 'wary') { if ((c.wait -= dt) <= 0) c.st = Math.hypot(c.hx - S.x, c.hz - S.z) > K.crab.home ? 'home' : 'wary', c.wait = 1; }
      else if (c.st === 'home') {
        const hx = c.hx - c.x, hz = c.hz - c.z, hd = Math.hypot(hx, hz); if (hd < 0.1) { c.st = 'idle'; c.x = c.hx; c.z = c.hz; }
        else { sp = Math.min(K.crab.back, hd / dt); c.dir = [hx / hd, hz / hd]; c.yaw = Math.atan2(-c.dir[1], c.dir[0]); }
      } else if ((c.wait -= dt) <= 0) { c.wait = 2 + r() * 3; c.tx = c.hx + (r() - 0.5) * 0.6; c.tz = c.hz + (r() - 0.5) * 0.6; }
      else { const ix = c.tx - c.x, iz = c.tz - c.z, id = Math.hypot(ix, iz); if (id > 0.02) { sp = Math.min(0.35, id / dt); c.dir = [ix / id, iz / id]; } }
      if (sp > 0) {   // a step that keeps to the sand: straight on, or turned up to 90 degrees either way
        let [ax, az] = c.dir; for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.57, -1.57]) { const cs = Math.cos(turn), sn = Math.sin(turn), bx = ax * cs - az * sn, bz = ax * sn + az * cs; if (sand(c.x + bx * sp * dt * 4, c.z + bz * sp * dt * 4)) { ax = bx; az = bz; break; } }
        c.x += ax * sp * dt; c.z += az * sp * dt; c.ph += sp * dt * 26;
      }
    }
  }
  const CB = new THREE.Color('#d9603b'), CL = new THREE.Color('#b8462c');
  const HEX = [[0.13, 0], [0.07, 0.09], [-0.07, 0.09], [-0.13, 0], [-0.07, -0.08], [0.07, -0.08]];
  function drawCrabs() {
    const n0 = n, nOn = low ? 1 : crabs.length;
    for (let i = 0; i < nOn; i++) {
      const c = crabs[i]; if (Math.hypot(c.x - S.x, c.z - S.z) > 45 || !room(42)) continue;
      const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), s = 1.3;
      const V = (x, y, z, cc, sh) => { const X = c.x + (x * cs + z * sn) * s, Z = c.z + (-x * sn + z * cs) * s; vert(X, groundHeight(X, Z) - 0.01 + y * s, Z, col.copy(cc).multiplyScalar(sh), 1); };   // O1b: along the sand under it
      for (let k = 0; k < 6; k++) { const [ax, az] = HEX[k], [bx, bz] = HEX[(k + 1) % 6]; V(0, 0.09, 0, CB, 1.08); V(ax, 0.05, az, CB, 0.9); V(bx, 0.05, bz, CB, 0.9); }
      for (const m of [1, -1]) { V(0.06 * m, 0.06, 0.08, CB, 1); V(0.16 * m, 0.06, 0.2, CB, 1.1); V(0.03 * m, 0.06, 0.18, CB, 1);
        for (let j = 0; j < 3; j++) { const z0 = -0.06 + j * 0.05, lift = Math.max(0, Math.sin(c.ph + j * 2.1 + (m > 0 ? 0 : Math.PI))) * 0.05; V(0.1 * m, 0.05, z0, CL, 1); V(0.1 * m, 0.05, z0 + 0.03, CL, 1); V(0.25 * m, lift, z0 - 0.03, CL, 0.85); } }
    }
    seg.crab = n - n0;
  }

  // ---------- 4 leaves falling from the near trees' crowns
  const crowns = []; let crownZone = null;
  function findCrowns(id) {
    crownZone = id; crowns.length = 0; const Z = zones.get(id), M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    Z?.trees?.group.children.forEach(m => {
      if (!m.isInstancedMesh || /plant_bush|palm/.test(m.name)) return; const g = m.geometry; g.boundingBox || g.computeBoundingBox(); const bb = g.boundingBox, top = bb.max.y, rad = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.32;
      for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.decompose(p, q, sc); crowns.push([p.x, p.y + top * sc.y * 0.62, p.z, rad * sc.x, top * sc.y * 0.3]); }
    });
  }
  const LC = ['#e8b34a', '#d9803a', '#9cbf4c', '#c9d65a', '#b8c94a', '#e0a040'].map(h => new THREE.Color(h));
  const LEAF = [[0, 0, 0.13, 1], [0.075, 0, 0, 0.92], [0, 0, -0.1, 0.85], [0, 0, 0.13, 1], [0, 0, -0.1, 0.85], [-0.075, 0, 0, 0.92]];
  const falls = Array.from({ length: K.falls }, (_, i) => ({ on: false, x: 0, y: 0, z: 0, vy: 0, age: 0, wait: r() * 6, landed: false, lie: 0, ph: r() * TAU, c: LC[i % LC.length], sz: 0.8 + r() * 0.5 }));
  function spawnFall(f) {
    for (let k = 0; k < 8; k++) {
      const cr = crowns[Math.floor(r() * crowns.length)]; if (!cr || Math.hypot(cr[0] - S.x, cr[2] - S.z) > 30) continue;
      const a = r() * TAU, d = Math.sqrt(r()) * cr[3]; Object.assign(f, { on: true, x: cr[0] + Math.cos(a) * d, z: cr[2] + Math.sin(a) * d, y: cr[1] + (r() - 0.5) * cr[4], vy: -(0.55 + r() * 0.4), age: 0, landed: false, lie: 3 + r() * 3 }); return;
    }
    f.wait = 1;
  }
  function updateFalls(dt) {
    const wd = WIND.d.value, g = WIND.gust;
    for (const f of falls) {
      if (low) { f.on = false; continue; }
      if (!f.on) { if ((f.wait -= dt) <= 0) spawnFall(f); continue; }
      f.age += dt; const gy = groundHeight(f.x, f.z);
      if (f.landed) { if ((f.lie -= dt) <= 0) { f.on = false; f.wait = r() * 3; } continue; }
      const sw = Math.sin(f.age * 2.3 + f.ph), drift = 0.35 + g * 0.45 + frontAt(f.x, f.z) * 3;
      f.x += (wd.x * drift + Math.cos(f.ph) * sw * 0.7) * dt; f.z += (wd.y * drift + Math.sin(f.ph) * sw * 0.7) * dt; f.y += f.vy * (0.75 + 0.35 * Math.abs(Math.cos(f.age * 2.3 + f.ph))) * dt;
      if (f.y <= gy + 0.03) { f.y = gy + 0.03; f.landed = true; }
      if (Math.hypot(f.x - S.x, f.z - S.z) > 40) f.on = false;
    }
  }
  function drawFalls() {
    for (const f of falls) {
      if (!f.on) continue; const fade = f.landed ? Math.min(1, f.lie / 0.8) : Math.min(1, f.age / 0.4);
      if (f.landed) dummy.rotation.set(0, f.ph, 0); else dummy.rotation.set(0.9 * Math.sin(f.age * 2.3 + f.ph), f.age * 1.3 + f.ph, 0.8 * Math.cos(f.age * 1.9 + f.ph));
      dummy.position.set(f.x, f.y, f.z); dummy.scale.setScalar(f.sz * 1.3 * Math.max(0.0001, fade)); dummy.updateMatrix(); put(LEAF, f.c, 1);
    }
  }

  // ---------- 4 the gust front: a band of stronger wind that runs over the grass (world/wind.js gustK); now and then, and when the guiding gust starts
  const FR = WIND.front.value, front = { on: false, age: 0, dur: 1, o: 0, sp: 9, next: -1, t: 0, gk: 0 };
  function gust(dir, from, speed = K.front.speed, len = K.front.len) {
    if (low) return; const [dx, dz] = dir || [WIND.d.value.x, WIND.d.value.y], [fx, fz] = from || [S.x - dx * len * 0.45, S.z - dz * len * 0.45];
    Object.assign(front, { on: true, age: 0, dur: len / speed, sp: speed, o: fx * dx + fz * dz }); FR.set(dx, dz, front.o, 0); stats.gusts++;
  }
  function frontAt(x, z) { if (!front.on) return 0; const gx = x * FR.x + z * FR.y - FR.z; return FR.w * Math.exp(-gx * gx * 0.03); }
  function updateFront(dt, t) {
    if (front.next < 0 || Math.abs(t - front.t) > 2) front.next = t + 6 + r() * 6;   // (the first frame, or the clock jumped)
    front.t = t;
    const gk = life.guide.k; if (gk > 0.5 && front.gk <= 0.5 && life.guide.id) gust(life.guide.dir, [S.x, S.z], K.front.guide, 40); front.gk = gk;
    if (!front.on && t >= front.next) { gust(); front.next = t + K.front.every[0] + r() * (K.front.every[1] - K.front.every[0]); }
    if (!front.on || low) { FR.w = 0; front.on = false; return; }
    front.age += dt; const k = front.age / front.dur; if (k >= 1) { front.on = false; FR.w = 0; return; }
    FR.z = front.o + front.sp * front.age; FR.w = Math.pow(Math.sin(Math.PI * k), 0.6);
    for (const l of life.leaves) { if (l.g || !l.on) continue; const f = frontAt(l.x, l.z); if (f > 0.05) { l.vx += FR.x * f * 9 * dt; l.vz += FR.y * f * 9 * dt; l.y += f * 1.5 * dt; } }   // the leaves on the ground whirl up with it
  }

  // ---------- fireflies: N7's, in the evening, at My Camp and in the woods too
  const night = L7.night, n7night = { ...night };
  function updateNight() { const eve = clock.slot === 2 ? 1 : 0; night.home = Math.max(n7night.home ?? 0, eve); night.woods = Math.max(n7night.woods ?? 0, eve); }

  // ---------- the hook: N7's life calls it every frame after its own things, with the vertex count so far
  const scareOf = () => (running() ? K.scare.run : K.scare.walk);
  life.hooks.push((dt, t, nv) => {
    n = nv; const id = ctx.here();
    L7.flock.scare = scareOf(); updateNight(); updateTrail(dt, t); updateFront(dt, t);
    if (id !== crownZone) findCrowns(id);
    updateButterflies(t); updateCrabs(dt, t); updateWater(dt); updateFalls(dt); vines?.update();
    drawWater(); drawFalls(); drawCrabs();
    return n;
  });
  function setLow(v) {
    low = !!v; setBushes(!low);
    if (low) { WIND.trail.value.w = 0; FR.w = 0; front.on = false; for (const f of falls) f.on = false; const c = cap(); rings.forEach((q, i) => { if (i >= c.rings) q.on = false; }); drops.forEach((d, i) => { if (i >= c.drops) d.on = false; }); }
  }
  setLow(lowAtStart());
  let vines = null; import('./vines.js').then(m => { vines = m.createVines({ zones, groundHeight, wind: { windUniforms, WIND_GLSL } }); }).catch(e => console.error('vines', e));   // V2
  return {
    get vines() { return vines; },
    get low() { return low; }, setLow, stats, seg, rings, drops, falls, crowns, crabs, front, burst, gust: () => gust(), patched, cap, scare: () => L7.flock.scare,
    get wet() { return W.wet; }, get depth() { return W.depth; }, refresh: () => setBushes(!low),
  };
}
