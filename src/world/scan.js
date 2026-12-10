// N17: the surface scan and crash pads put down anywhere at a boulder. A lazy chunk (world/scanLazy.js), loaded when the game is idle.
// Scan: hold Q or tap the grid pebble. A grid of 0.5 m tiles (world/scanLook.js) grows out from the hero over the ground and the rock within SC.r metres and fades after a few seconds.
// Each tile says what is there: flat (stand or place), steep (walk only, steeper than SC.flat), no (steeper than the walk limit C.open.slope = N1's 65 degrees, water, something solid),
// hold (a hold on a boulder's face, or the lip of a rock top you could grab). The ground is the island's walk height (groundHeight), the rock is the rock's own triangles seen from above
// (the Blender rocks of N2 and the boulders' meshes) and the boulders' faces (climb/wall.js surf + holds), the solid things are the island's colliders.
// Pads: at a boulder, "Crash pads" puts you in pad mode: the scan stays on, a ghost pad snaps to the 0.5 m tiles, green on flat tiles, red when blocked. How many you have comes from
// the N9 pad you wear (PADS). A placed pad belongs to its boulder: the body lands on it (wall.floor), a fall onto it is softer (padHook: less pump carried into the next try, a small camera
// bump, the pad squashes) and it is saved per boulder (save.js `pads`).
import { gridMesh } from './scanLook.js';
// (THREE, mergeGeometries, toon, screenToRay, load, save, C and padHook come from islandMain in env.kit: importing `three` or start-chunk modules here split them out of the start chunk, +1.3 KB gzip)

// r: scan radius (m), cell: tile size (1 m tiles past `fine` m), flat: steepest flat tile (deg), speed: the front (m/s), hold: how long it stays after it reached r (s), fade (s), edge: a lip this much higher than a neighbour is grabbable
export const SC = { r: 12, cell: 0.5, fine: 6.5, flat: 20, speed: 18, hold: 3.2, fade: 0.8, edge: 0.9, max: 3400, move: 1.5 };
// pads: size (m), how far from a boulder's face a pad still counts as its own, the pads each N9 pad item gives, the landing: pump carried / camera bump (m) / words by layers under you (0, 1, 2+)
export const PADS = { w: 1.2, d: 0.9, h: 0.16, reach: 6.5, near: 9, n: { pd0: 2, foam: 3 }, jar: [18, 8, 2], bump: [0.16, 0.07, 0.03], say: ['oofHard', 'oof', 'oofPads'], decay: 0.5, margin: 0.25 };
const deg = a => a * 180 / Math.PI, snap = v => (Math.floor(v / SC.cell) + 0.5) * SC.cell;

export function createScan(env) {
  const { scene, hero, camera, modes, input, colliders, groundHeight, rocks, boulders, climbWalls } = env, { THREE, mergeGeometries, toon, screenToRay, load, save, C, padHook } = env.kit, SEA = C.world.seaLevel, SLOPE = C.open.slope;
  const api = { on: false, src: '', t: 0, center: [0, 0], counts: {}, SC, PADS, SLOPE };
  const mesh = gridMesh(THREE, SC.max, 'scan-grid'); scene.add(mesh); const U = mesh.material.uniforms; U.uMax.value = SC.r; U.uWave.value = 1;

  // ---- the rock seen from above: the triangles of every rock near the centre, rastered onto the tiles (the top-most surface wins)
  const meshTris = new Map();   // a boulder mesh's triangles in world space, made once
  function trisOf(b) {
    let t = meshTris.get(b.id); if (t) return t; const m = b.mesh; m.updateMatrixWorld(); const g = m.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, out = new Float32Array(n * 3), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < out.length; i += 3) { x0 = Math.min(x0, out[i]); x1 = Math.max(x1, out[i]); z0 = Math.min(z0, out[i + 2]); z1 = Math.max(z1, out[i + 2]); }
    t = { pos: out, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.max(x1 - x0, z1 - z0) / 2 }; meshTris.set(b.id, t); return t;
  }
  // the lattice: cells (i, j) with centres ((i0 + i + 0.5) cell, (j0 + j + 0.5) cell); n x n round the centre
  const L = { i0: 0, j0: 0, n: 0, kind: [], top: null, nx: null, nz: null, rock: null, face: null };
  const cellOf = (x, z) => { const i = Math.floor(x / SC.cell) - L.i0, j = Math.floor(z / SC.cell) - L.j0; return i < 0 || j < 0 || i >= L.n || j >= L.n ? -1 : j * L.n + i; };
  function raster(pos) {
    const n = L.n, cs = SC.cell;
    for (let t = 0; t < pos.length; t += 9) {
      const ax = pos[t], ay = pos[t + 1], az = pos[t + 2], bx = pos[t + 3], by = pos[t + 4], bz = pos[t + 5], cx = pos[t + 6], cy = pos[t + 7], cz = pos[t + 8];
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, nl = Math.hypot(nx, ny, nz);
      if (nl < 1e-9 || Math.abs(ny) / nl < 0.05) continue;   // seen edge-on from above: no area
      const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) / cs - 0.5) - L.i0), i1 = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx) / cs - 0.5) - L.i0), j0 = Math.max(0, Math.floor(Math.min(az, bz, cz) / cs - 0.5) - L.j0), j1 = Math.min(n - 1, Math.ceil(Math.max(az, bz, cz) / cs - 0.5) - L.j0);
      if (i0 > i1 || j0 > j1) continue; const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-12) continue;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = (L.i0 + i + 0.5) * cs, pz = (L.j0 + j + 0.5) * cs, l1 = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / d, l2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / d, l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue; const y = l1 * ay + l2 * by + l3 * cy, k = j * n + i;
        if (y > L.top[k]) { L.top[k] = y; L.nx[k] = nx / ny; L.nz[k] = nz / ny; L.sl[k] = deg(Math.acos(Math.min(1, Math.abs(ny) / nl))); }
      }
    }
  }
  const rel = [];   // the colliders near the centre (a scan reads only these)
  // ---- build the scan round (x, z): every tile's kind, then the mesh
  function build(x, z) {
    const R = SC.r, cs = SC.cell, n = Math.ceil(2 * R / cs) + 2; L.n = n; L.i0 = Math.floor(x / cs) - (n >> 1); L.j0 = Math.floor(z / cs) - (n >> 1); api.center = [x, z];
    const N = n * n; L.top = new Float32Array(N).fill(-1e9); L.nx = new Float32Array(N); L.nz = new Float32Array(N); L.sl = new Float32Array(N); L.kind = new Array(N).fill(null); L.y = new Float32Array(N); L.face = new Uint8Array(N); L.gk = new Array(N).fill(null); L.g = new Float32Array(N); L.c = new Array(N).fill(null);
    for (const r of rocks) if (Math.hypot(r.cx - x, r.cz - z) < R + r.r + 1) raster(r.pos);
    for (const b of boulders()) if (!b.onRock && b.mesh && !b.geo && Math.hypot(b.pos[0] - x, b.pos[1] - z) < R + 8) { const t = trisOf(b); if (Math.hypot(t.cx - x, t.cz - z) < R + t.r + 1) raster(t.pos); }
    rel.length = 0; for (const c of colliders) if (c.h > 0.15 && Math.abs(c.x - x) < R + c.r + 1 && Math.abs(c.z - z) < R + c.r + 1) rel.push(c);
    // the ground on the tile corners (one height per corner, shared by four tiles)
    const n1 = n + 1, G = new Float32Array(n1 * n1); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) G[j * n1 + i] = groundHeight((L.i0 + i) * cs, (L.j0 + j) * cs);
    L.G = G;
    // the boulders' faces: tiles stood up on the rock (a hold there, or plain rock too steep to stand on)
    const faces = [], o = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
    for (const b of boulders()) {
      const w = climbWalls[b.id]; if (!w || !w.group.visible || b.lead || b.dws || Math.hypot(w.base.x - x, w.base.z - z) > R + 4) continue;
      for (let u = -w.hw + cs / 2; u <= w.hw; u += cs) for (let y = w.y0 + cs / 2; y <= w.y1; y += cs) {
        w.surf(u, y, o); const d = Math.hypot(o.p.x - x, o.p.z - z); if (d > R) continue;
        const hold = w.holds.some(h => h.pos.distanceToSquared(o.p) < 0.1), s = cs * 0.47, sx = w.right.x * s, sz = w.right.z * s, tx = o.t.x * s, ty = o.t.y * s, tz = o.t.z * s, px = o.p.x + o.n.x * 0.05, py = o.p.y + o.n.y * 0.05, pz = o.p.z + o.n.z * 0.05;
        faces.push({ c: [[px - sx - tx, py - ty, pz - sz - tz], [px + sx - tx, py - ty, pz + sz - tz], [px + sx + tx, py + ty, pz + sz + tz], [px - sx + tx, py + ty, pz - sz + tz]], kind: hold ? 'hold' : 'no', d, a: hold ? 1 : 0.4 });
        const k = cellOf(o.p.x, o.p.z); if (k >= 0) L.face[k] = 1;
      }
    }
    // every tile: rock, water or ground
    const cnt = { flat: 0, steep: 0, no: 0, water: 0, hold: 0 }; let m = 0;
    const H = k => (L.top[k] > G[(Math.floor(k / n)) * n1 + k % n] + 0.25 ? L.top[k] : null);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i, cx = (L.i0 + i + 0.5) * cs, cz = (L.j0 + j + 0.5) * cs, d = Math.hypot(cx - x, cz - z); if (d > R) continue;
      const g00 = G[j * n1 + i], g10 = G[j * n1 + i + 1], g11 = G[(j + 1) * n1 + i + 1], g01 = G[(j + 1) * n1 + i], g = (g00 + g10 + g11 + g01) / 4, rt = L.top[k];
      let kind, c;
      // the ground itself (what a pad lies on, also under an overhang): water, or its slope
      const gsx = (g10 + g11 - g00 - g01) / (2 * cs), gsz = (g01 + g11 - g00 - g10) / (2 * cs), gs = deg(Math.atan(Math.hypot(gsx, gsz)));
      L.gk[k] = g < SEA - 0.05 ? 'water' : gs <= SC.flat ? 'flat' : gs <= SLOPE ? 'steep' : 'no'; L.g[k] = g;
      if (rt > g + 0.25) {   // rock
        if (L.face[k] && L.sl[k] > 50) { L.kind[k] = 'no'; continue; }   // a boulder's face is drawn stood up (above), not from above
        const s = L.sl[k]; kind = s <= SC.flat ? 'flat' : s <= SLOPE ? 'steep' : 'no';
        if (kind !== 'no') for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue; const kk = jj * n + ii, hh = H(kk) ?? G[jj * n1 + ii]; if (rt - hh > SC.edge) { kind = 'hold'; break; } }
        const e = cs * 0.48, ax = -L.nx[k], az = -L.nz[k]; L.y[k] = rt; c = [[-e, -e], [e, -e], [e, e], [-e, e]].map(([a, b]) => [cx + a, rt + a * ax + b * az + 0.06, cz + b]);
      } else if (g < SEA - 0.05) { kind = 'water'; const e = cs * 0.48; L.y[k] = SEA; c = [[-e, -e], [e, -e], [e, e], [-e, e]].map(([a, b]) => [cx + a, SEA + 0.04, cz + b]); }
      else {
        kind = L.gk[k]; if (rel.some(q => Math.hypot(cx - q.x, cz - q.z) < q.r)) kind = 'no';
        const e = 0.48 / 0.5, lerp = (a, b) => [cx + a * cs / 2 * e, ((g00 * (1 - (a + 1) / 2) + g10 * (a + 1) / 2) * (1 - (b + 1) / 2) + (g01 * (1 - (a + 1) / 2) + g11 * (a + 1) / 2) * (b + 1) / 2) + 0.06, cz + b * cs / 2 * e];
        L.y[k] = g; c = [lerp(-1, -1), lerp(1, -1), lerp(1, 1), lerp(-1, 1)];
      }
      L.kind[k] = kind; L.c[k] = c; cnt[kind]++;
    }
    // draw: 0.5 m tiles near the hero, past SC.fine one 1 m tile per 2 x 2 cells (the worst kind of the four wins; far tiles look small anyway: half the triangles)
    const PRI = ['hold', 'no', 'water', 'steep', 'flat'], e2 = cs * 0.96;
    for (let j = (L.j0 & 1) ? 1 : 0; j < n - 1; j += 2) for (let i = (L.i0 & 1) ? 1 : 0; i < n - 1; i += 2) {
      const ks = [j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i], bx = (L.i0 + i + 1) * cs, bz = (L.j0 + j + 1) * cs, d = Math.hypot(bx - x, bz - z);
      if (d <= SC.fine) { for (const k of ks) if (L.c[k] && m < SC.max) mesh.put(m++, L.c[k], L.kind[k], Math.hypot((L.i0 + k % n + 0.5) * cs - x, (L.j0 + Math.floor(k / n) + 0.5) * cs - z)); continue; }
      const got = ks.filter(k => L.c[k]); if (!got.length || m >= SC.max) continue;
      const kind = PRI.find(q => got.some(k => L.kind[k] === q)) ?? 'flat', yAvg = got.reduce((a, k) => a + L.y[k], 0) / got.length + 0.06;
      mesh.put(m++, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], q) => [bx + a * e2, L.c[ks[q]] ? L.c[ks[q]][q][1] : yAvg, bz + b * e2]), kind, d);
    }
    for (const f of faces) { cnt[f.kind]++; if (m < SC.max) mesh.put(m++, f.c, f.kind, f.d, f.a); }
    mesh.done(m); api.counts = cnt; api.cellCount = m; api.faceCount = faces.length;
  }
  // what the scan says at (x, z): a kind, or null outside it
  api.kindAt = (x, z) => { const k = cellOf(x, z); return k < 0 ? null : L.kind[k]; };
  api.heightAt = (x, z) => { const k = cellOf(x, z); return k < 0 ? null : L.y[k]; };
  api.groundKindAt = (x, z) => { const k = cellOf(x, z); return k < 0 ? null : L.gk[k]; };
  api.rockAt = (x, z, over = 0.55) => { const k = cellOf(x, z); return k >= 0 && L.top[k] > L.g[k] + 0.25 && L.top[k] < L.g[k] + over; };   // rock low over the ground there (a bulge higher than `over` m leaves room for a pad under it)

  // ---- on and off: the front grows at SC.speed, the grid stays SC.hold s (while Q is held, or in pad mode, as long as that lasts), then fades
  let built = null;
  api.start = (src = 'key') => { if (!env.can() && !pads.on) return false; api.on = true; api.src = src; api.t = 0; built = null; return true; };
  api.stop = () => { api.on = false; mesh.visible = false; };
  const held = () => input.keys.has('KeyQ') && modes.mode === 'walk';
  api.update = dt => {
    if (!api.on && pads.on) api.start('pads');
    if (!api.on) { mesh.visible = false; return; }
    if (modes.mode !== 'walk' && !pads.on) { api.stop(); return; }
    const x = hero.s.x, z = hero.s.z; if (!built || Math.hypot(x - built[0], z - built[1]) > SC.move) { build(x, z); built = [x, z]; }
    api.t += dt; const reach = SC.r / SC.speed, keep = pads.on || (held() && api.src !== 'tap') || env.placerOn?.();
    if (keep && api.t > reach + SC.hold) api.t = reach + SC.hold;
    const fade = api.t - reach - SC.hold; U.uR.value = SC.speed * api.t; U.uFade.value = fade > 0 ? Math.max(0, 1 - fade / SC.fade) : 1; mesh.visible = true;
    if (fade >= SC.fade) api.stop();
  };
  api.mesh = mesh; api.build = (x, z) => { build(x, z); built = [x, z]; };

  // ================= crash pads =================
  const padGeo = (() => {   // a folded pad: teal sides, marigold top, a darker fold across the middle; base at y = 0, long side along x
    const box = (w, h, d, y, top, side) => { const g = new THREE.BoxGeometry(w, h, d).translate(0, y, 0), t = new THREE.Color(top), s = new THREE.Color(side), cl = []; for (let i = 0; i < g.attributes.position.count; i++) { const c = g.attributes.normal.getY(i) > 0.5 ? t : s; cl.push(c.r, c.g, c.b); } g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.deleteAttribute('uv'); return g; };
    return mergeGeometries([box(PADS.w, PADS.h, PADS.d, PADS.h / 2, '#f2b441', '#2fa3a0'), box(0.05, PADS.h + 0.012, PADS.d + 0.01, (PADS.h + 0.012) / 2, '#1f7c79', '#1f7c79'), box(PADS.w * 0.3, 0.02, 0.05, PADS.h + 0.01, '#3b3a36', '#3b3a36').translate(0, 0, PADS.d / 2 - 0.08)]);
  })();
  const padsMesh = new THREE.Mesh(new THREE.BufferGeometry(), toon('vc')); padsMesh.castShadow = true; padsMesh.receiveShadow = true; padsMesh.visible = false; padsMesh.name = 'placed-pads'; scene.add(padsMesh);
  const green = new THREE.MeshBasicMaterial({ color: '#4fd16a', transparent: true, opacity: 0.55, depthWrite: false, fog: false }), red = new THREE.MeshBasicMaterial({ color: '#e5483b', transparent: true, opacity: 0.55, depthWrite: false, fog: false });
  const ghost = new THREE.Mesh(padGeo, green); ghost.visible = false; ghost.renderOrder = 5; ghost.name = 'pad-ghost'; scene.add(ghost);
  const list = [];   // placed: { id (the boulder), x, z, yaw, y, sq (squash 0..1) }
  const pads = { on: false, list, code: 'ok', aim: [0, 0], yaw: 0, wall: null, ghost, mesh: padsMesh, PADS };
  pads.max = () => PADS.n[env.gear()?.worn('pad')?.id] ?? PADS.n.pd0;
  const saveAll = () => { const s = load(), m = {}; for (const p of list) (m[p.id] ||= []).push({ x: p.x, z: p.z, yaw: Math.round(p.yaw * 1000) / 1000 }); s.pads = m; save(s); };
  { const m = load().pads; if (m && typeof m === 'object') for (const [id, a] of Object.entries(m)) if (Array.isArray(a)) for (const p of a) if (Number.isFinite(p?.x) && Number.isFinite(p?.z) && list.length < 9) list.push({ id, x: p.x, z: p.z, yaw: Number.isFinite(p.yaw) ? p.yaw : 0, y: null, sq: 0 }); }
  // the footprint of a pad: 3 x 3 points over it (and its corners, rotated by yaw)
  const foot = (x, z, yaw, m = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw), out = []; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const u = a * (PADS.w / 2 - 0.1 + m), v = b * (PADS.d / 2 - 0.1 + m); out.push([x + u * c + v * s, z - u * s + v * c]); } return out; };
  const inPad = (p, x, z, m = 0) => { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw), u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) <= PADS.w / 2 + m && Math.abs(v) <= PADS.d / 2 + m; };
  const inOwn = (w, x, z) => { const p = w.pad; if (!p || w.b.dws) return false; const dx = x - p.x, dz = z - p.z; return Math.abs(dx * w.right.x + dz * w.right.z) < p.hw && Math.abs(dx * w.front.x + dz * w.front.z) < p.hd; };
  // the height a pad lies at: on the ground, or on the boulder's own pad where it overlaps it (pads stack)
  function padY(p) { const w = climbWalls[p.id]; let y = -1e9; for (const [fx, fz] of foot(p.x, p.z, p.yaw)) { y = Math.max(y, groundHeight(fx, fz)); if (w && inOwn(w, fx, fz)) y = Math.max(y, w.pad.top); } return y; }
  // the boulders a pad can go to: on show, not a lead or deep water wall, not the system wall
  const padWalls = () => boulders().filter(b => !b.lead && !b.dws && !b.geo && climbWalls[b.id]?.group.visible && climbWalls[b.id].pad).map(b => climbWalls[b.id]);
  const faceDist = (w, x, z) => { const dx = x - w.base.x, dz = z - w.base.z, f = dx * w.front.x + dz * w.front.z, u = dx * w.right.x + dz * w.right.z; return f < -0.5 ? 1e9 : Math.hypot(Math.max(0, Math.abs(u) - w.hw), Math.max(0, f)); };
  pads.nearWall = (x = hero.s.x, z = hero.s.z) => { let best = null, bd = PADS.near; for (const w of padWalls()) { const d = Math.hypot(x - w.pad.x, z - w.pad.z); if (d < bd) { bd = d; best = w; } } return best; };
  // the check: 'ok' or why not. Tiles under it must be flat ground (the scan's kinds), nothing solid in the way (the boulder's own rock circles behind its face do not count), no other pad there
  pads.check = (x, z, yaw = pads.yaw, w = pads.wall) => {
    if (!w || faceDist(w, x, z) > PADS.reach) return 'far';
    if (list.length >= pads.max()) return 'none';
    for (const [fx, fz] of foot(x, z, yaw)) {
      const k = api.groundKindAt(fx, fz); if (k === null) return 'far';
      if (api.rockAt(fx, fz)) return 'rock'; if (k === 'water' || groundHeight(fx, fz) < SEA + 0.05) return 'water'; if (k !== 'flat') return 'slope';
      const solid = rel.some(c => Math.hypot(fx - c.x, fz - c.z) < c.r && !((c.x - w.base.x) * w.front.x + (c.z - w.base.z) * w.front.z < 0.6 && Math.abs((c.x - w.base.x) * w.right.x + (c.z - w.base.z) * w.right.z) < w.hw + 3));
      if (solid) return 'hit';
    }
    if (list.some(p => Math.hypot(p.x - x, p.z - z) < 0.9)) return 'hit';
    if (Math.hypot(hero.s.x - x, hero.s.z - z) < 0.55) return 'hit';
    return 'ok';
  };
  // the placed pads: one mesh (a pad squashes when you land on it)
  function rebuild() {
    const gs = []; for (const p of list) { if (p.y === null || p.fresh) { p.y = padY(p); p.fresh = !climbWalls[p.id]; } const g = padGeo.clone(); g.scale(1, 1 - 0.45 * p.sq, 1).rotateY(p.yaw).translate(p.x, p.y, p.z); gs.push(g); }
    padsMesh.geometry.dispose(); padsMesh.geometry = gs.length ? mergeGeometries(gs) : new THREE.BufferGeometry();
  }
  // a boulder with pads: its floor (the ragdoll, wall.onPad) knows them. Patched once per wall when it exists.
  function hook(w) {
    if (!w || w.n17) return; w.n17 = true; const f0 = w.floor;
    w.floor = (x, z) => { let y = f0(x, z); for (const p of list) if (p.id === w.id && p.y !== null && inPad(p, x, z)) y = Math.max(y, p.y + PADS.h * (1 - 0.45 * p.sq) - 0.01); return y; };
  }
  rebuild(); for (const p of list) hook(climbWalls[p.id]);
  pads.add = (id, x, z, yaw) => { const p = { id, x, z, yaw, y: null, sq: 0 }; list.push(p); hook(climbWalls[id]); rebuild(); saveAll(); return p; };
  pads.place = () => {
    if (!pads.on) return 'off'; const [x, z] = pads.aim, code = pads.check(x, z); pads.code = code; if (code !== 'ok') { env.toast?.(env.t('padWhy')[code]); return code; }
    pads.add(pads.wall.id, x, z, pads.yaw); env.toast?.(env.t('padPlaced')); return 'ok';
  };
  pads.take = () => {
    const [x, z] = pads.aim; let best = null, bd = 0.9; for (const p of list) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    if (!best && pads.wall) { bd = 4; for (const p of list) { const d = Math.hypot(p.x - hero.s.x, p.z - hero.s.z); if (p.id === pads.wall.id && d < bd) { bd = d; best = p; } } }
    if (!best) { env.toast?.(env.t('padNone')); return false; }
    list.splice(list.indexOf(best), 1); rebuild(); saveAll(); env.toast?.(env.t('padTaken')); return true;
  };
  pads.turn = () => { pads.yaw = (pads.yaw + Math.PI / 4) % (Math.PI * 2); return pads.yaw; };
  pads.canEnter = () => !pads.on && modes.mode === 'walk' && env.can() && !env.placerOn?.() && !!pads.nearWall();
  pads.enter = () => { if (!pads.canEnter()) return false; pads.wall = pads.nearWall(); pads.on = true; pads.fixed = false; pads.yaw = pads.wall.b.yaw ?? 0; api.start('pads'); env.hud?.pads(true); return true; };
  pads.exit = () => { if (!pads.on) return false; pads.on = false; ghost.visible = false; api.t = Math.max(api.t, SC.r / SC.speed + SC.hold); env.hud?.pads(false); return true; };
  // aim: 2.4 m in front of the hero, the ground under the mouse (after it moved), or where you tapped
  let lm = null, mouse = false;
  function groundUnder(sx, sy) {
    const ray = screenToRay(sx, sy, camera), p = new THREE.Vector3(); let prev = 0.3;
    for (let d = 0.3; d < 30; d += 0.25) { ray.at(d, p); if (p.y <= groundHeight(p.x, p.z)) { for (let k = 0; k < 5; k++) { const m = (prev + d) / 2; ray.at(m, p); if (p.y <= groundHeight(p.x, p.z)) d = m; else prev = m; } return [p.x, p.z]; } prev = d; }
    return null;
  }
  pads.aimAt = (x, z) => { pads.aim = [snap(x), snap(z)]; mouse = false; pads.fixed = true; };
  input.on('up', p => { if (!pads.on || p.type === 'mouse' || Math.hypot(p.x - p.sx, p.y - p.sy) > 10) return; const g = groundUnder(p.x, p.y); if (g && Math.hypot(g[0] - hero.s.x, g[1] - hero.s.z) < 11) pads.aimAt(g[0], g[1]); });   // a tap on the ground aims there
  pads.update = () => {
    if (!pads.on) { ghost.visible = false; return; }
    if (modes.mode !== 'walk' || !env.can(true) || !pads.wall?.group.visible || Math.hypot(hero.s.x - pads.wall.pad.x, hero.s.z - pads.wall.pad.z) > PADS.near + 6) { pads.exit(); return; }
    const m = input.mouse; if (m && (!lm || lm.x !== m.x || lm.y !== m.y)) { lm = { x: m.x, y: m.y }; mouse = true; pads.fixed = false; } if (hero.s.speed > 0.4) { mouse = false; pads.fixed = false; }
    if (!pads.fixed) {
      let x = hero.s.x + Math.sin(hero.s.yaw) * 2.4, z = hero.s.z + Math.cos(hero.s.yaw) * 2.4;
      if (mouse && lm) { const g = groundUnder(lm.x, lm.y); if (g && Math.hypot(g[0] - hero.s.x, g[1] - hero.s.z) < 11) [x, z] = g; }
      pads.aim = [snap(x), snap(z)];
    }
    const [x, z] = pads.aim; pads.code = pads.check(x, z);
    ghost.visible = true; ghost.material = pads.code === 'ok' ? green : red; ghost.position.set(x, padY({ id: pads.wall.id, x, z, yaw: pads.yaw }) + 0.01, z); ghost.rotation.y = pads.yaw;
  };
  input.on('key', c => {
    if (c === 'KeyQ' && modes.mode === 'walk' && !pads.on && (!api.on || api.src === 'tap' || U.uFade.value < 1)) api.start('key');
    if (!pads.on || env.blocked()) return;
    if (c === 'Enter') pads.place(); else if (c === 'KeyR') pads.turn(); else if (c === 'KeyX') pads.take(); else if (c === 'Escape') pads.exit();
  });

  // ---- the landing (climb/climber.js asks when a fall starts: where the hips are, the body comes down)
  const jar = {};
  padHook.land = (w, hips) => {
    if (!w || w.b.lead || w.b.dws || w.b.geo) return null;
    let n = inOwn(w, hips.x, hips.z) ? 1 : 0, pad = null; for (const p of list) if (p.id === w.id && p.y !== null && inPad(p, hips.x, hips.z, PADS.margin)) { n++; pad ??= p; }
    const k = Math.min(2, n); return { layers: n, jar: PADS.jar[k], bump: PADS.bump[k], say: PADS.say[k], pad, id: w.id };
  };
  padHook.landed = L => { jar[L.id] = { v: L.jar, at: performance.now() }; api.lastLanding = { layers: L.layers, jar: L.jar, bump: L.bump, id: L.id }; if (L.pad) L.pad.sq = 1; };
  padHook.start = id => { const j = jar[id]; if (!j) return 0; delete jar[id]; return Math.max(0, j.v - PADS.decay * (performance.now() - j.at) / 1000); };
  api.jar = jar;

  // ---- each frame
  api.frame = dt => {
    pads.update(); api.update(dt);
    let sq = false; for (const p of list) if (p.sq > 0) { p.sq = Math.max(0, p.sq - dt * 2.4); sq = true; }
    if (sq || list.some(p => p.fresh && climbWalls[p.id])) { for (const p of list) hook(climbWalls[p.id]); rebuild(); }
    padsMesh.visible = list.some(p => Math.hypot(p.x - hero.s.x, p.z - hero.s.z) < 70);   // (one draw call; off when none is near)
  };
  api.pads = pads;
  return api;
}
