// N7: life on the island. ONE dynamic mesh (one draw call, nothing casts a shadow): every frame the CPU writes the live leaves, birds, butterflies and fireflies into one vertex buffer
// (about a thousand vertices; only what is alive is drawn, so the triangle count follows the life that is on screen). Alpha 0 + (ONE, 1 - src alpha) blending makes the glows add, the rest is opaque:
//   leaves    ambient leaves blown along the wind, many of them starting on the trails (so they cross the paths), and the guiding gust: hold G and a soft streak of leaves
//             blows from the hero towards the nearest problem not yet climbed (the grass leans that way too: the wind itself turns, world/wind.js)
//   birds     a small flock on the ground in each zone; it lifts off when the hero comes within `scare` m, circles, and comes back to its spot when the hero has gone
//   butterflies  hover round the zone's flowers (the scatter's flower instances)
//   fireflies glow in the evening zones (C.n7.life.night)
// Also here: the sea gets the shore (foam, shallows), the sky's clouds drift, and the near trees sway in the wind (their shared material is patched once).
import * as THREE from 'three';
import { C } from '../config.js';
import { groundHeight } from './terrain.js';
import { colliders } from './colliders.js';
import { WIND, updateWind, windPatch } from './wind.js';
import { rng, smoothstep } from './noise.js';

const L7 = C.n7.life, TAU = Math.PI * 2, dummy = new THREE.Object3D(), col = new THREE.Color();
// local vertices [x, y, z, tint r, g, b]; the glow texture's centre texel is exactly 1 (33 texels), where every solid thing's uv points: rgb 1, alpha 1; a glow's vertex alpha is 0, so (ONE, ONE_MINUS_SRC_ALPHA) adds its rgb
const mk = (verts, tint = () => [1, 1, 1]) => verts.map((v, i) => [...v, ...tint(i)]);
const glowTex = () => { const N = 33, d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d.set([255, 255, 255, 255].map((v, k) => k < 3 ? Math.round(255 * Math.pow(Math.max(0, 1 - Math.hypot(x - 16, y - 16) / 16), 2.2)) : 255), (y * N + x) * 4); const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const QV = [[-0.5, -0.5, 0, 0], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 1], [-0.5, -0.5, 0, 0], [0.5, 0.5, 1, 1], [-0.5, 0.5, 0, 1]];

// ctx: { scene, camera, hero (hero.s: x y z), sky, sea, D (island.json), zones (Map id -> { z, ground, trees }), islandHeight(D, x, z), SEA, here () -> zone id, goals () -> [{ id, x, z }] (problems not yet climbed),
//        walking () -> true while the hero walks (the guiding gust works only then), keys (a Set of held key codes) }
export function createLife(ctx) {
  const { scene, camera, hero, sky, sea, D, zones, SEA } = ctx, r = rng(7), S = hero.s;
  // ---- the sea's shore, from the island's own height
  const xs = D.outline.map(p => p[0]), zs = D.outline.map(p => p[1]);
  sea.setShore((x, z) => ctx.islandHeight(D, x, z), [Math.min(...xs) - 70, Math.min(...zs) - 70, Math.max(...xs) + 70, Math.max(...zs) + 70]);
  // ---- the near trees: one shared material, patched once: the crowns sway along the wind (the weight grows with the square of the height)
  for (const Z of zones.values()) Z.trees?.group.children.forEach(m => { const mt = m.material; if (m.isInstancedMesh && !mt.userData.n7) { mt.userData.n7 = 1; mt.onBeforeCompile = sh => windPatch(sh, { amp: 0.3, h0: 9, push: 0 }); mt.customProgramCacheKey = () => 'n7-trees'; mt.needsUpdate = true; } });

  // ---- the one buffer: positions, rgba and uv of everything alive this frame, in the order leaves, birds, butterflies, fireflies (seg: where each kind ends)
  const nA = L7.leaves, nG = L7.guide.n, nB = L7.birds, nF = L7.butterflies, nL = L7.fireflies, MAXV = (nA + nG) * 6 + nB * 9 + nF * 9 + nL * 6 + (L7.extra | 0), P = new Float32Array(MAXV * 3), K = new Float32Array(MAXV * 4), U = new Float32Array(MAXV * 2).fill(0.5);
  const geom = new THREE.BufferGeometry(), aP = new THREE.BufferAttribute(P, 3), aK = new THREE.BufferAttribute(K, 4), aU = new THREE.BufferAttribute(U, 2); [aP, aK, aU].forEach(a => a.setUsage(THREE.DynamicDrawUsage));
  geom.setAttribute('position', aP); geom.setAttribute('color', aK); geom.setAttribute('uv', aU);
  const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ vertexColors: true, map: glowTex(), side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = 'n7-life'; mesh.visible = false;
  let nv = 0, tNow = 0; const seg = { l: 0, b: 0, f: 0, g: 0 }, E = dummy.matrix.elements;
  // dummy.matrix is the pose; kind 1 = a bird (the wing-tips rise and fall with |x|, fp = how hard: 0 folded, 1 full flap), 2 = a butterfly; the phase comes from the place, as the clock does from the wind
  function emit(V, c, kind, fp) {
    const ph = E[12] * 1.7 + E[14] * 2.3, f1 = Math.sin(tNow * 13 + ph) * 1.1 * fp, f2 = Math.sin(tNow * 24 + ph) * 0.9 + 0.3;
    for (const v of V) {
      let x = v[0], y = v[1]; const z = v[2], sx = Math.abs(x), o = nv++;
      if (kind === 1) { y += f1 * sx - sx * (1 - fp) * 0.55; x *= 0.55 + 0.45 * fp; } else if (kind === 2) y += f2 * sx * 2.4;
      P[o * 3] = E[0] * x + E[4] * y + E[8] * z + E[12]; P[o * 3 + 1] = E[1] * x + E[5] * y + E[9] * z + E[13]; P[o * 3 + 2] = E[2] * x + E[6] * y + E[10] * z + E[14];
      K[o * 4] = v[3] * c.r; K[o * 4 + 1] = v[4] * c.g; K[o * 4 + 2] = v[5] * c.b; K[o * 4 + 3] = 1; U[o * 2] = U[o * 2 + 1] = 0.5;
    }
  }
  function emitGlow(c) {   // a quad (dummy faces the camera): alpha 0, the glow's falloff is in the texture's rgb
    for (const q of QV) { const o = nv++, x = q[0], y = q[1];
      P[o * 3] = E[0] * x + E[4] * y + E[12]; P[o * 3 + 1] = E[1] * x + E[5] * y + E[13]; P[o * 3 + 2] = E[2] * x + E[6] * y + E[14]; K[o * 4] = c.r; K[o * 4 + 1] = c.g; K[o * 4 + 2] = c.b; K[o * 4 + 3] = 0; U[o * 2] = q[2]; U[o * 2 + 1] = q[3]; }
  }
  const LEAF = mk([[0, 0, 0.14], [0.08, 0, 0], [0, 0, -0.11], [0, 0, 0.14], [0, 0, -0.11], [-0.08, 0, 0]]);

  // ---- leaves: [0, nA) ambient, [nA, nA + nG) the guiding gust
  const LC = ['#e8b34a', '#d9803a', '#9cbf4c', '#c9d65a', '#6fa84a', '#e2d27a'], GC = ['#f6e9a0', '#dff1a8', '#fff3c4'];
  const lf = Array.from({ length: nA + nG }, (_, i) => ({ x: 0, y: -99, z: 0, vx: 0, vz: 0, age: 0, life: 0, ph: r() * TAU, sz: 0.7 + r() * 0.7, on: false, g: i >= nA, c: new THREE.Color(i >= nA ? GC[i % GC.length] : LC[i % LC.length]) }));
  // trail points (every ~5 m): ambient leaves start on them, so they blow across the paths
  const trail = []; for (const t of D.trails || []) for (let i = 1; i < t.points.length; i++) { const [ax, az] = t.points[i - 1], [bx, bz] = t.points[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 5)); for (let k = 0; k < n; k++) trail.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
  const land = (x, z) => groundHeight(x, z) > SEA + 0.35;
  function spawnLeaf(l, first) {
    const R = L7.range; let x, z;
    for (let k = 0; k < 6; k++) {
      if (r() < 0.55 && trail.length) { const p = trail[Math.floor(r() * trail.length)]; if (Math.hypot(p[0] - S.x, p[1] - S.z) < R) { x = p[0] + (r() - 0.5) * 3; z = p[1] + (r() - 0.5) * 3; } }
      if (x === undefined) { const wd = WIND.d.value, a = r() * TAU, d = first ? Math.sqrt(r()) * R : R * (0.55 + 0.4 * r()); x = S.x + Math.cos(a) * d * 0.9 - wd.x * (first ? 0 : R * 0.45); z = S.z + Math.sin(a) * d * 0.9 - wd.y * (first ? 0 : R * 0.45); }
      if (land(x, z) && Math.hypot(x - S.x, z - S.z) < R * 1.05) break; x = undefined;
    }
    if (x === undefined) { l.on = false; return; }
    Object.assign(l, { x, z, y: groundHeight(x, z) + 0.3, age: 0, life: 14 + r() * 18, on: true, vx: 0, vz: 0, sz: 0.7 + r() * 0.7 });
  }
  lf.forEach((l, i) => { if (!l.g) spawnLeaf(l, true); });
  // ---- the guiding gust (G): the wind turns towards the nearest unclimbed problem while the key is held, and leaves stream that way
  const guide = { held: false, k: 0, id: null, ang: 0, dist: 0, dir: [0, 0], at: -9, emit: 0, tgt: null };
  const pickGoal = t => { if (t - guide.at < 0.4 && guide.tgt) return; guide.at = t; let best = null, bd = 1e9; for (const g of ctx.goals()) { const d = Math.hypot(g.x - S.x, g.z - S.z); if (d < bd) { bd = d; best = g; } } guide.tgt = best; guide.dist = bd; };
  function updateGuide(dt, t) {
    const on = (guide.held || ctx.keys.has('KeyG')) && ctx.walking();
    if (on) pickGoal(t); else guide.at = -9;
    if (on && guide.tgt) { guide.id = guide.tgt.id; guide.ang = Math.atan2(guide.tgt.z - S.z, guide.tgt.x - S.x); guide.dist = Math.hypot(guide.tgt.x - S.x, guide.tgt.z - S.z); guide.dir = [Math.cos(guide.ang), Math.sin(guide.ang)]; }
    guide.k = Math.min(1, Math.max(0, guide.k + (on && guide.tgt ? dt * 3 : -dt * 1.6)));
    if (!(on && guide.tgt) && guide.k <= 0) guide.id = null;
    // emit: guide.n leaves over guide.life s, from just ahead of the hero
    if (guide.k > 0.5 && on) { guide.emit += dt * nG / L7.guide.life; while (guide.emit >= 1) { guide.emit--; const l = lf.find((q, i) => q.g && !q.on); if (!l) break; const side = (r() - 0.5) * 1.4, [dx, dz] = guide.dir, f = 1 + r() * 1.5;
      Object.assign(l, { x: S.x + dx * f - dz * side, z: S.z + dz * f + dx * side, age: 0, life: L7.guide.life * (0.8 + 0.4 * r()), on: true, vx: dx * L7.guide.speed, vz: dz * L7.guide.speed, sz: 0.9 + r() * 0.6 }); l.y = groundHeight(l.x, l.z) + 0.5; } }
  }
  function updateLeaves(dt, t) {
    const wd = WIND.d.value, G = WIND.gust, R = L7.range;
    for (let i = 0; i < lf.length; i++) {
      const l = lf[i];
      if (!l.on) { if (!l.g) spawnLeaf(l, false); if (!l.on) continue; }
      l.age += dt;
      if (l.g) {   // a streak leaf: its own heading towards the target, a weave across it, it settles after its life
        const [dx, dz] = guide.dir, k = Math.min(1, dt * 1.2); if (guide.k > 0.3) { l.vx += (dx * L7.guide.speed - l.vx) * k; l.vz += (dz * L7.guide.speed - l.vz) * k; }
        const w = Math.sin(l.age * 4 + l.ph) * 1.3; l.x += (l.vx - l.vz * w * 0.2) * dt; l.z += (l.vz + l.vx * w * 0.2) * dt;
        l.y += (groundHeight(l.x, l.z) + 0.6 + 0.35 * Math.sin(l.age * 2.6 + l.ph) - l.y) * Math.min(1, dt * 4);
        if (l.age > l.life) l.on = false;
      } else {
        const sp = (0.9 + G * 1.5) * (0.7 + 0.5 * l.sz), cur = Math.sin(t * 0.7 + l.ph) * 0.5;
        l.vx += (wd.x * sp - wd.y * cur - l.vx) * Math.min(1, dt * 1.5); l.vz += (wd.y * sp + wd.x * cur - l.vz) * Math.min(1, dt * 1.5);
        l.x += l.vx * dt; l.z += l.vz * dt;
        const lift = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.7 + l.ph)) * (0.4 + G * 0.5); l.y += (groundHeight(l.x, l.z) + lift - l.y) * Math.min(1, dt * 3);
        if (l.age > l.life || Math.hypot(l.x - S.x, l.z - S.z) > R * 1.1 || !land(l.x, l.z)) l.on = false;
      }
      const d = Math.hypot(l.x - S.x, l.z - S.z), s = l.sz * (l.g ? 1.7 : 1.4) * smoothstep(0, 0.6, l.age) * (1 - smoothstep(l.g ? l.life - 0.9 : R * 0.7, l.g ? l.life : R, l.g ? l.age : d));
      dummy.rotation.set(0.7 * Math.sin(l.age * 3.1 + l.ph), l.age * 1.7 + l.ph, 0.7 * Math.cos(l.age * 2.3 + l.ph * 2)); dummy.position.set(l.x, l.y, l.z); dummy.scale.setScalar(Math.max(0.0001, s)); dummy.updateMatrix(); emit(LEAF, l.c, 0, 0);
    }
    seg.l = nv;
  }

  // ---- birds: one flock per zone, on the ground at a spot 14-34 m from the spawn
  const V = [[0, 0, 0.3], [-0.07, 0, -0.12], [0.07, 0, -0.12], [-0.04, 0, 0.12], [-0.6, 0, -0.04], [-0.04, 0, -0.16], [0.04, 0, 0.12], [0.6, 0, -0.04], [0.04, 0, -0.16]];
  const bird = mk(V, i => i === 4 || i === 7 ? [0.5, 0.5, 0.55] : [1, 1, 1]), BC = ['#f4f0e6', '#8a8680', '#3d4350', '#e8e2d2'];   // the wing tips darker
  const bd = Array.from({ length: nB }, (_, i) => ({ c: new THREE.Color(BC[i % BC.length]), x: 0, y: 0, z: 0, yaw: r() * TAU, st: 'perch', delay: 0, alt: 9 + r() * 7, turn: (r() < 0.5 ? -1 : 1) * (0.12 + r() * 0.12), px: 0, pz: 0, ph: r() * TAU, sp: 0, roll: 0 }));
  const flock = { zone: null, x: 0, z: 0, away: 0, state: 'perch' };
  function placeFlock(id) {
    const Z = zones.get(id), [sx, sz] = Z.z.spawn.pos, rr = rng([...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)); flock.zone = id; flock.state = 'perch'; flock.away = 0; flock.x = sx; flock.z = sz + 20;
    for (let k = 0; k < 60; k++) {
      const a = rr() * TAU, d = 14 + rr() * 20, x = sx + Math.cos(a) * d, z = sz + Math.sin(a) * d, [x0, z0, x1, z1] = Z.z.rect;
      if (x < x0 + 6 || x > x1 - 6 || z < z0 + 6 || z > z1 - 6 || groundHeight(x, z) < SEA + 0.9 || colliders.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 3)) continue;
      flock.x = x; flock.z = z; break;
    }
    bd.forEach(b => { const a = r() * TAU, d = Math.sqrt(r()) * 2.4; b.px = flock.x + Math.cos(a) * d; b.pz = flock.z + Math.sin(a) * d; Object.assign(b, { x: b.px, z: b.pz, y: groundHeight(b.px, b.pz) + 0.06, st: 'perch', yaw: r() * TAU, sp: 0 }); });
  }
  function updateBirds(dt, t) {
    const hd = Math.hypot(S.x - flock.x, S.z - flock.z);
    if (flock.state === 'perch') { if (hd < L7.flock.scare) { flock.state = 'fly'; flock.away = 0; bd.forEach((b, i) => { b.st = 'fly'; b.delay = i * 0.07 + r() * 0.3; b.sp = 6; b.yaw = Math.atan2(b.x - S.x, b.z - S.z) + (r() - 0.5) * 1.4; }); } }
    else if (flock.state === 'fly') { flock.away += dt; if (flock.away > L7.flock.away && hd > L7.flock.back) { flock.state = 'home'; bd.forEach(q => { q.st = 'home'; }); } }
    else if (bd.every(q => q.st === 'perch')) flock.state = 'perch';
    for (let i = 0; i < nB; i++) {
      const b = bd[i], gy = groundHeight(b.x, b.z); let sit = b.st === 'perch';
      if (b.st === 'fly' && b.delay > 0) { b.delay -= dt; sit = true; }   // each bird waits a moment after the first: the flock scatters, it does not jump as one
      if (sit) { b.y = groundHeight(b.px, b.pz) + 0.06; setBird(b, true, 0); continue; }
      const tx = b.st === 'fly' ? flock.x : b.px, tz = b.st === 'fly' ? flock.z : b.pz, dx = tx - b.x, dz = tz - b.z, far = Math.hypot(dx, dz), diff = Math.atan2(Math.sin(Math.atan2(dx, dz) - b.yaw), Math.cos(Math.atan2(dx, dz) - b.yaw));
      if (b.st === 'fly') { b.yaw += far > 40 ? Math.sign(diff) * Math.min(Math.abs(diff), 0.9 * dt) : b.turn * dt; b.sp += (6 - b.sp) * dt; b.y += (gy + b.alt + Math.sin(t * 0.6 + b.ph) * 1.5 - b.y) * Math.min(1, dt); }
      else {   // home: turn to its own spot, slow down, drop
        b.yaw += Math.sign(diff) * Math.min(Math.abs(diff), 1.6 * dt); b.sp += ((far > 12 ? 6 : 1.4 + far * 0.35) - b.sp) * dt * 1.5; b.y += (groundHeight(b.px, b.pz) + 0.06 + Math.min(b.alt, far * 0.45) - b.y) * Math.min(1, dt * 1.2);
        if (far < 0.6 && b.y - groundHeight(b.px, b.pz) < 0.5) { b.st = 'perch'; b.x = b.px; b.z = b.pz; b.sp = 0; }
      }
      b.x += Math.sin(b.yaw) * b.sp * dt; b.z += Math.cos(b.yaw) * b.sp * dt;
      setBird(b, false, b.st === 'home' && b.y - gy < 0.8 ? 0.8 : 1);
    }
    seg.b = nv;
  }
  const setBird = (b, sit, fp) => { dummy.rotation.set(0, b.yaw, 0); dummy.position.set(b.x, b.y, b.z); dummy.scale.setScalar(sit ? 0.62 : 1); dummy.updateMatrix(); emit(bird, b.c, 1, fp); };

  // ---- butterflies: each hovers round a flower of the zone's scatter and moves on to another now and then
  const wing = mk([[0, 0, 0.05], [-0.16, 0, 0.1], [-0.12, 0, -0.07], [0, 0, 0.05], [0.16, 0, 0.1], [0.12, 0, -0.07], [0, 0, 0.07], [-0.02, 0, -0.1], [0.02, 0, -0.1]], i => i > 5 ? [0.28, 0.24, 0.22] : [1, 1, 1]);
  const FC = ['#f3d34a', '#f7f3e6', '#f08a3c', '#7fb2ee', '#f7f3e6', '#e8a2c0'];
  const fl = Array.from({ length: nF }, (_, i) => ({ c: new THREE.Color(FC[i % FC.length]), x: 0, y: -99, z: 0, a: r() * TAU, rad: 0.5 + r() * 0.9, tx: 0, ty: 0, tz: 0, next: 0, ph: r() * TAU, on: false, yaw: 0, started: false }));
  let flowers = null;
  function updateButterflies(dt, t, id) {
    if (!flowers || flowers.name !== 'flower-' + id) { flowers = zones.get(id)?.ground.getObjectByName('flower-' + id) || null; fl.forEach(b => { b.next = 0; b.started = false; }); }
    const fm = flowers, all = fm?.userData.all, n = all ? all.n : fm ? fm.count : 0, arr = all ? all.mat : fm?.instanceMatrix.array;   // P3: every flower (the drawn ones are only those in view)
    for (let i = 0; i < nF; i++) {
      const b = fl[i];
      if (n && t >= b.next) {
        let ok = false; for (let k = 0; k < 14 && !ok; k++) { const j = Math.floor(r() * n) * 16, x = arr[j + 12], z = arr[j + 14], d = Math.hypot(x - S.x, z - S.z); if (d > 2 && d < 26) { b.tx = x; b.ty = arr[j + 13] + 0.35; b.tz = z; ok = true; } }
        b.on = ok; b.next = t + (ok ? 4 + r() * 6 : 1.5); if (ok && !b.started) { b.started = true; b.x = b.tx; b.y = b.ty; b.z = b.tz; }
      }
      if (!b.on) continue;
      b.a += dt * (1.1 + 0.5 * Math.sin(b.ph + t * 0.3));
      const ox = b.tx + Math.cos(b.a) * b.rad, oz = b.tz + Math.sin(b.a * 1.3) * b.rad, oy = b.ty + 0.25 + 0.2 * Math.sin(t * 2.6 + b.ph);
      let mx = ox - b.x, my = oy - b.y, mz = oz - b.z; const len = Math.hypot(mx, my, mz), step = Math.min(len, (2.2 + len * 0.6) * dt); if (len > 1e-4) { mx *= step / len; my *= step / len; mz *= step / len; }
      b.x += mx; b.y += my; b.z += mz; if (Math.hypot(mx, mz) > 1e-4) b.yaw = Math.atan2(mx, mz);
      dummy.rotation.set(0.25 * Math.sin(t * 5 + b.ph), b.yaw, 0.15 * Math.sin(t * 3 + b.ph)); dummy.position.set(b.x, b.y, b.z); dummy.scale.setScalar(0.95); dummy.updateMatrix(); emit(wing, b.c, 2, 1);
    }
    seg.f = nv;
  }

  // ---- fireflies: soft additive glows round the evening zone's rest place and spawn; they drift, rise and flicker
  const fa = Array.from({ length: nL }, () => ({ ax: 0, az: 0, ph: r() * TAU, sz: 0.34 + r() * 0.22 })); let ffZone = null; const night = { v: 0 };
  function updateFireflies(dt, t, id) {
    const goal = L7.night[id] ?? 0; night.v += (goal - night.v) * Math.min(1, dt * 2); const on = night.v > 0.01;
    if (id !== ffZone) { ffZone = id; const Z = zones.get(id), rest = Z.z.rest?.pos || Z.z.spawn.pos; fa.forEach((f, i) => { const c = i % 2 ? rest : Z.z.spawn.pos, a = r() * TAU, d = Math.sqrt(r()) * (i % 2 ? 11 : 15); f.ax = c[0] + Math.cos(a) * d; f.az = c[1] + Math.sin(a) * d; }); }
    if (!on) { seg.g = nv; return; }
    for (let i = 0; i < nL; i++) {
      const f = fa[i], p = f.ph, x = f.ax + Math.sin(t * 0.31 + p) * 1.6 + Math.sin(t * 0.73 + p * 2) * 0.6, z = f.az + Math.cos(t * 0.27 + p * 1.7) * 1.6 + Math.sin(t * 0.61 + p) * 0.6, y = groundHeight(f.ax, f.az) + 0.5 + (Math.sin(t * 0.4 + p * 3) + 1) * 0.9;
      const g = smoothstep(0.15, 0.9, 0.5 + 0.5 * Math.sin(t * 1.9 + p * 5)) * night.v;
      dummy.position.set(x, y, z); dummy.quaternion.copy(camera.quaternion); dummy.scale.setScalar(f.sz * (1 + 0.4 * g)); dummy.updateMatrix(); col.setRGB(1, 0.86, 0.42).multiplyScalar(0.15 + 0.85 * g); emitGlow(col);
    }
    seg.g = nv;
  }

  scene.add(mesh); const hooks = [];
  function update(dt, t) {
    const id = ctx.here(); if (!id) return;
    nv = 0; tNow = t;
    if (flock.zone !== id) placeFlock(id);
    updateGuide(dt, t); updateWind(t, { x: S.x, y: S.y, z: S.z }, { k: guide.k * guide.k * (3 - 2 * guide.k), ang: guide.ang });
    sky.drift?.(t); updateLeaves(dt, t); updateBirds(dt, t); updateButterflies(dt, t, id); updateFireflies(dt, t, id);
    for (const h of hooks) nv = h(dt, t, nv);   // N18 (world/nature.js, lazy): its splashes, crabs and falling leaves go in the room L7.extra keeps at the end
    aP.needsUpdate = aK.needsUpdate = aU.needsUpdate = true; geom.setDrawRange(0, nv); mesh.visible = nv > 0;   // aU too: the glows' corners (the others stay at the centre texel)
  }
  return { update, guide, flock, birds: bd, leaves: lf, butterflies: fl, fireflies: fa, night, meshes: [mesh], seg, verts: P, cols: K, uvs: U, maxV: MAXV, hooks, setGuide: v => { guide.held = !!v; }, WIND };
}
