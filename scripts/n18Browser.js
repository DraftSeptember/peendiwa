// N18 browser cases (run by scripts/n18Checks.mjs through scripts/g7Shot.mjs with FREEZE=1; the body is async and has `g = __game` and `CASE`). Each case returns JSON.
const sleep = ms => new Promise(r => setTimeout(r, ms)), L = g.life, sim = (sec, dt = 1 / 30) => g.step(Math.round(sec / dt), dt);
const settle = async () => { g.draw(); await sleep(250); g.draw(); };
const ground = (x, z) => g.groundHeight(x, z), SEA = -0.12;
const nat = async () => { if (!g.nature && g.loadNature) await g.loadNature(); return g.nature; };
const counts = N => ({ rings: N.rings.filter(r => r.on).length, drops: N.drops.filter(d => d.on).length });

// the budget at every zone: the spawn, the centre, up to five walls, up to three gates, four inner points (the N7 spread), after the life has run a moment
if (CASE.name === 'budget') {
  if (CASE.nature) { const N = await nat(); if (CASE.low) N.setLow(true); }
  if (CASE.eve) (await import('/src/world/conditions.js')).clock.slot = 2;   // the evening: N18's fireflies at My Camp and in the woods
  const R = []; for (const [id, Z] of g.zones) {
    if (CASE.only && !CASE.only.includes(id)) continue;
    const spots = [{ n: 'spawn', p: Z.z.spawn.pos }, { n: 'centre', p: Z.z.center }, ...Z.walls.slice(0, 5).map(w => ({ n: w.id, p: [w.marker.x, w.marker.z] })), ...Z.gates.slice(0, 3).map(q => ({ n: 'gate-' + q.id, p: q.pos })),
      ...[[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([u, v], i) => ({ n: 'in' + i, p: [Z.z.rect[0] + (Z.z.rect[2] - Z.z.rect[0]) * u, Z.z.rect[1] + (Z.z.rect[3] - Z.z.rect[1]) * v] }))];
    g.goto(id); for (const s of spots) { g.teleport(s.p[0], s.p[1], 0.7); sim(0.6); await settle(); R.push({ zone: id, spot: s.n, calls: g.stats.calls, tris: g.stats.tris }); }
  }
  return R;
}

// a view for a shot: a zone spawn (or a named place) with the life going
if (CASE.name === 'look') {
  const N = await nat(); g.goto(CASE.zone); if (CASE.at) g.teleport(CASE.at[0], CASE.at[1], CASE.yaw ?? 0); sim(CASE.sim ?? 2); await settle(); return { calls: g.stats.calls, tris: g.stats.tris, zone: g.here, n: N ? counts(N) : null };
}

// 1 bushes and grass bend round the hero: the bushes have the push (their own material), the grass keeps a wake behind the hero
if (CASE.name === 'bend') {
  const N = await nat(); g.goto('woods'); sim(1); await settle();
  const Z = g.zones.get('woods'), bushes = Z.trees.group.children.filter(m => m.isInstancedMesh && /plant_bush/.test(m.name)), V = new g.THREE.Vector3(), P = new g.THREE.Vector2(), cv = g.renderer.domElement;
  const R = { bushMeshes: bushes.length, patched: bushes.filter(m => m.material.userData.n18).length, trees: Z.trees.group.children.filter(m => m.isInstancedMesh && !/plant_bush/.test(m.name)).every(m => !m.material.userData.n18) };
  // a bush seen from 5 m (the camera looks at it over the hero): drawn with the hero's push on it and far away, the pixels round it differ. The first bush (of up to 12) in clear view.
  const take = () => { g.draw(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
  const U = L.WIND.hero.value, T = L.WIND.trail.value, keep = [U.x, U.y, U.z, U.w], keepT = [T.x, T.y, T.z, T.w], W = 80;
  const diff = (A, B, px, py) => { let d = 0, tot = 0; for (let y = Math.max(0, Math.round(py - W)); y < Math.min(A.height, Math.round(py + W)); y++) for (let x = Math.max(0, Math.round(px - W)); x < Math.min(A.width, Math.round(px + W)); x++) { const i = (y * A.width + x) * 4; tot++; if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) d++; } return [d, tot]; };
  const cand = []; for (const m of bushes) { const a = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) cand.push([a[i * 16 + 12], a[i * 16 + 13], a[i * 16 + 14]]); }
  const sp = Z.z.spawn.pos; cand.sort((p, q) => Math.hypot(p[0] - sp[0], p[2] - sp[2]) - Math.hypot(q[0] - sp[0], q[2] - sp[2]));
  R.bushDiff = 0; R.wakeDiff = 0; R.tried = 0;
  for (const best of cand.slice(0, 12)) {
    for (const a of [0, 1.57, 3.14, 4.71]) {
      const dx = Math.sin(a), dz = Math.cos(a); g.teleport(best[0] - dx * 5, best[2] - dz * 5, a); if (Math.hypot(g.state.x - best[0], g.state.z - best[2]) < 4) continue;
      g.cam.st.yaw = Math.atan2(best[0] - g.state.x, best[2] - g.state.z); sim(0.4); await settle(); R.tried++;
      g.worldToScreen(V.set(best[0], best[1] + 0.6, best[2]), g.camera, P); const px = P.x * (cv.width / innerWidth), py = P.y * (cv.height / innerHeight);
      if (px < W || py < W || px > cv.width - W || py > cv.height - W) continue;
      T.set(0, -999, 0, 0); U.set(best[0] + 0.6, best[1], best[2], keep[3]); const A = take(); U.set(best[0] + 900, best[1], best[2], keep[3]); const B = take();
      T.set(best[0] + 0.6, best[1], best[2], 1.95); const C2 = take(); const d1 = diff(A, B, px, py), d2 = diff(C2, B, px, py);
      if (d1[0] > R.bushDiff) { R.bushDiff = d1[0]; R.boxPx = d1[1]; R.wakeDiff = d2[0]; R.bush = best.map(v => +v.toFixed(1)); }
      break;
    }
    if (R.bushDiff >= 200) break;
  }
  U.set(...keep); T.set(...keepT);
  // the trail point follows the hero with a lag while walking
  g.teleport(Z.z.spawn.pos[0], Z.z.spawn.pos[1], 0); sim(0.5); const s = g.state; s.vx = 0; s.vz = 3; for (let i = 0; i < 40; i++) { g.hero.update(1 / 30, { x: 0, y: 1, mag: 1, run: false }, 0); L.update(1 / 30, 100 + i / 30); }
  R.trail = { lag: +Math.hypot(T.x - s.x, T.z - s.z).toFixed(2), r: +T.w.toFixed(2) };
  return R;
}

// 2 the water: wading in the shallows at the coast (rings and droplets at the steps), the DWS splash (extra drops, rings), the swim's wake
if (CASE.name === 'water') {
  const N = await nat(); g.goto('coast'); sim(1);
  const Z = g.zones.get('coast'), [x0, z0, x1, z1] = Z.z.rect, R = {};
  // a shallow spot (sea 0.15-0.7 m deep) the hero can stand in, with dry land 3 m one way
  let spot = null; for (let k = 0; k < 4000 && !spot; k++) { const x = x0 - 20 + Math.random() * (x1 - x0 + 40), z = z0 - 20 + Math.random() * (z1 - z0 + 40), d = SEA - ground(x, z); if (d < 0.15 || d > 0.7) continue; for (let a = 0; a < 6.28; a += 0.4) { const lx = x + Math.cos(a) * 4, lz = z + Math.sin(a) * 4; if (ground(lx, lz) > SEA + 0.1) { spot = { x, z, lx, lz }; break; } } }
  R.spot = spot && [+spot.x.toFixed(1), +spot.z.toFixed(1), +(SEA - ground(spot.x, spot.z)).toFixed(2)];
  if (!spot) return R;
  const walk = (sec, run) => { const yaw = Math.atan2(spot.x - spot.lx, spot.z - spot.lz); for (let i = 0; i < sec * 30; i++) { g.hero.update(1 / 30, { x: 0, y: 1, mag: 1, run }, yaw); L.update(1 / 30, 200 + i / 30); } };
  // dry: no water fx
  g.teleport(spot.lx, spot.lz, 0); sim(1); const s0 = N.stats.steps; walk(0.01); R.dry = { wet: N.wet, steps: N.stats.steps - s0 };
  // walk into the water from the land
  const st0 = N.stats.steps, e0 = N.stats.entries; walk(2.2, true); R.wade = { wet: N.wet, depth: +N.depth.toFixed(2), steps: N.stats.steps - st0, entries: N.stats.entries - e0, ...counts(N) };
  await settle(); R.calls = g.stats.calls; R.tris = g.stats.tris;
  // standing still: a slow ring now and then, no droplets
  sim(3); R.still = counts(N);
  // DWS: a splash in the sea (dws.splash) brings N18's extra droplets and rings; the swim leaves a wake
  g.goto('azure'); sim(1); const dw = g.dws, sp0 = N.stats.dws; const lad = dw.ladders[0]; dw.splash(lad[0] + 6, lad[1], 1.1); sim(0.15);
  R.dws = { extra: N.stats.dws - sp0, ...counts(N) };
  dw.startSwim(lad[0] + 8, lad[1], Math.PI * 1.5, 'boat'); const w0 = N.stats.wake; for (let i = 0; i < 90; i++) { const s = g.state; s.vx = -1.2; s.vz = 0; s.x -= 1.2 / 30; s.speed = 1.2; L.update(1 / 30, 300 + i / 30); }
  R.swim = { mode: dw.mode, wake: N.stats.wake - w0 }; dw.climbOut(0); g.setMode('walk');
  return R;
}

// 3 the animals: birds go when you run near (at a distance where walking does not scare them), butterflies drift away from the hero, the coast's crabs scuttle off
if (CASE.name === 'animals') {
  const N = await nat(), R = {}; g.goto('woods'); sim(1); const F = L.flock, B = L.birds;
  const go = (run, sec) => { for (let i = 0; i < sec * 30; i++) { g.state.speed = run ? 5 : 2.5; L.update(1 / 30, 400 + i / 30); } };
  g.teleport(F.x - 13, F.z, 0); go(false, 1.5); R.walk13 = { state: F.state, scare: N.scare() };
  go(true, 0.4); R.run13 = { state: F.state, scare: N.scare() };
  // butterflies: the hero right beside one; a moment later it is farther away and higher
  g.teleport(...g.zones.get('woods').z.spawn.pos, 0); for (let k = 0; k < 4; k++) { await settle(); sim(1.5); }   // (the flowers fill on idle callbacks: real waits)
  const b = L.butterflies.find(q => q.on); R.butterfly = { found: !!b };
  if (b) { g.teleport(b.x + 0.8, b.z + 0.3, 0); g.state.speed = 2.5; const d0 = Math.hypot(b.x - g.state.x, b.z - g.state.z), y0 = b.y - ground(b.x, b.z); for (let i = 0; i < 45; i++) { L.update(1 / 30, 500 + i / 30); }
    R.butterfly = { found: true, d0: +d0.toFixed(2), d1: +Math.hypot(b.x - g.state.x, b.z - g.state.z).toFixed(2), y0: +y0.toFixed(2), y1: +(b.y - ground(b.x, b.z)).toFixed(2), fled: N.stats.flee }; }
  // crabs on the coast: sitting while the hero is away; the hero walks up, they scuttle off sideways
  g.goto('coast'); sim(1.5); const cr = N.crabs; R.crabs = { n: cr.length, onSand: cr.every(c => { const h = ground(c.hx, c.hz) - SEA; return h > -0.05 && h < 1.2; }) };
  if (cr.length) { const c = cr[0]; g.teleport(c.x + 12, c.z, 0); sim(1); R.crabs.idle = c.st; const x0 = c.x, z0 = c.z; g.teleport(c.x + 2.5, c.z, 0); g.state.speed = 2.5; for (let i = 0; i < 45; i++) { L.update(1 / 30, 600 + i / 30); }
    R.crabs.fled = c.flees; R.crabs.st = c.st; R.crabs.moved = +Math.hypot(c.x - x0, c.z - z0).toFixed(2); R.crabs.away = +(Math.hypot(c.x - g.state.x, c.z - g.state.z) - 2.5).toFixed(2); R.crabs.drawn = N.seg.crab > 0;
    g.teleport(c.hx + 60, c.hz, 0); for (let i = 0; i < 30 * 25; i++) { L.update(1 / 30, 700 + i / 30); } R.crabs.back = c.st; R.crabs.home = +Math.hypot(c.x - c.hx, c.z - c.hz).toFixed(2); }
  return R;
}

// 4 the small things: leaves fall from the trees, the breeze's gust front runs over the grass, fireflies at My Camp and in the woods in the evening
if (CASE.name === 'details') {
  const N = await nat(), R = {}, cond = await import('/src/world/conditions.js');
  g.goto('woods'); sim(4); const fall = N.falls.filter(f => f.on), y0 = fall.slice(0, 10).map(f => f.y), up = fall.slice(0, 10).map(f => f.y - ground(f.x, f.z)); sim(1); const y1 = fall.slice(0, 10).map(f => f.y);
  R.falls = { on: fall.length, sources: N.crowns.length, fell: y0.filter((y, i) => y1[i] < y - 0.1 || fall[i].landed).length, high: up.filter(h => h > 1.5).length };
  // the gust front: triggered (as the timer does), it runs downwind over the hero, the grass shader sees it, then it is gone
  const G = L.WIND.front.value; N.gust(); const g0 = N.stats.gusts, seen = []; let endW = null; for (let i = 0; i < 12 * 30; i++) { L.update(1 / 30, 800 + i / 30); if (i % 30 === 0 && N.stats.gusts === g0) seen.push([+G.z.toFixed(1), +G.w.toFixed(2)]); if (endW === null && !N.front.on) endW = G.w; }
  R.gust = { seen, peak: Math.max(...seen.map(s => s[1])), end: endW, moved: seen[seen.length - 1][0] - seen[0][0] };
  // the gust's grass: the same frame with the front on the hero and off
  await settle(); const cv = g.renderer.domElement, take = () => { g.draw(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
  const s = g.state, wd = L.WIND.d.value; G.set(wd.x, wd.y, wd.x * s.x + wd.y * s.z + 4, 1); const A = take(); G.w = 0; const B = take(); let d = 0; for (let i = 0; i < A.data.length; i += 4) if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) d++;
  R.gust.diffPx = d;
  // O3 (owner 2026-12-11): the guiding gust is gone: holding G sends no front
  const n0 = N.stats.gusts; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', bubbles: true })); for (let i = 0; i < 45; i++) { s.speed = 2; L.update(1 / 30, 900 + i / 30); } window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', bubbles: true })); R.guideGust = { fronts: N.stats.gusts - n0, setGuide: typeof L.setGuide };
  sim(8);
  // fireflies: the evening (clock slot 2) lights them at My Camp and in the woods; the morning does not
  const ff = async (zone, slot) => { cond.clock.slot = slot; g.goto(zone); sim(3); return { night: +L.night.v.toFixed(2), glows: (L.seg.g - L.seg.f) / 6 }; };
  const s0 = cond.clock.slot; R.ff = { homeEve: await ff('home', 2), woodsEve: await ff('woods', 2), homeMorn: await ff('home', 0), woodsMorn: await ff('woods', 0), campMorn: await ff('camp', 0) }; cond.clock.slot = s0;
  return R;
}

// 5 low power: every effect steps down (no falling leaves, no gust front, no wake, plain grass push only on the grass, fewer drops and rings), and back up
if (CASE.name === 'low') {
  const N = await nat(), R = {}; g.goto('woods'); sim(3); R.high = { falls: N.falls.filter(f => f.on).length, bushes: N.patched(), maxDrops: N.drops.length, maxRings: N.rings.length, low: N.low };
  N.setLow(true); sim(3); N.gust(); sim(2); R.low = { falls: N.falls.filter(f => f.on).length, bushes: N.patched(), front: L.WIND.front.value.w, trail: L.WIND.trail.value.w, cap: N.cap(), low: N.low };
  g.goto('coast'); sim(1); N.burst(g.state.x, g.state.z, 1); R.low.burst = counts(N);
  N.setLow(false); g.goto('woods'); sim(3); R.back = { falls: N.falls.filter(f => f.on).length, bushes: N.patched(), low: N.low };
  return R;
}

// shots of each thing at work
if (CASE.name === 'scene') {
  const N = await nat(), k = CASE.k, look = (x, z) => { g.cam.st.yaw = Math.atan2(x - g.state.x, z - g.state.z); };
  if (k === 'wade') {   // walking into the shallows at the coast: the entry splash, rings at the steps
    g.goto('coast'); sim(1); const Z = g.zones.get('coast'), [x0, z0, x1, z1] = Z.z.rect; let spot = null;
    for (let q = 0; q < 4000 && !spot; q++) { const x = x0 - 20 + Math.random() * (x1 - x0 + 40), z = z0 - 20 + Math.random() * (z1 - z0 + 40), d = SEA - ground(x, z); if (d < 0.25 || d > 0.6) continue; for (let a = 0; a < 6.28; a += 0.4) { const lx = x + Math.cos(a) * 5, lz = z + Math.sin(a) * 5; if (ground(lx, lz) > SEA + 0.1) { spot = { x, z, lx, lz }; break; } } }
    const yaw = Math.atan2(spot.x - spot.lx, spot.z - spot.lz); g.teleport(spot.lx, spot.lz, yaw); g.cam.st.yaw = yaw; sim(1); await settle();
    const K = g.input.keys; K.add('KeyW'); K.add('ShiftLeft'); let t = 0; while (!N.wet && t < 3) { sim(0.1); t += 0.1; } sim(0.45); K.clear();
    g.cam.st.yaw = yaw + 1.6; sim(0.25);
    var extra = { hero: [g.state.x, g.state.z].map(v => +v.toFixed(1)), wet: N.wet, depth: +N.depth.toFixed(2) };
  } else if (k === 'crab') {   // a crab running off along the sand
    g.goto('coast'); sim(1); const c = N.crabs[0]; let best = null;
    for (let a = 0; a < 6.28 && !best; a += 0.5) { g.teleport(c.x - Math.sin(a) * 4.6, c.z - Math.cos(a) * 4.6, a); if (Math.abs(Math.hypot(g.state.x - c.x, g.state.z - c.z) - 4.6) < 0.4) best = a; }
    look(c.x, c.z); g.cam.st.yaw += 0.35; sim(0.6); await settle(); g.state.speed = 5; for (let i = 0; i < 12; i++) L.update(1 / 30, 60 + i / 30);
    g.draw(); const P2 = new g.THREE.Vector2(); g.worldToScreen(new g.THREE.Vector3(c.x, g.groundHeight(c.x, c.z), c.z), g.camera, P2);
    var extra = { crab: [c.x, c.z, c.st], hero: [g.state.x, g.state.z], px: [Math.round(P2.x), Math.round(P2.y)], seg: N.seg.crab, y: g.groundHeight(c.x, c.z), nv: L.meshes[0].geometry.drawRange.count, max: L.maxV };
  } else if (k === 'gust') {   // the gust front running over the woods' grass just ahead of the hero
    g.goto('woods'); sim(2); await settle(); const G = L.WIND.front.value, wd = L.WIND.d.value; g.cam.st.yaw = Math.atan2(wd.x, wd.y); sim(0.3); G.set(wd.x, wd.y, wd.x * g.state.x + wd.y * g.state.z + 7, 1);
  } else if (k === 'evening') {   // fireflies at My Camp in the evening
    const cond = await import('/src/world/conditions.js'); cond.clock.slot = 2; g.goto('home'); sim(3);
  } else if (k === 'falls') {   // leaves coming down under the woods' trees
    g.goto('woods'); g.cam.st.pitch = 0.15; sim(6);
  }
  if (k === 'evening') { await settle(); sim(1); }
  g.draw(); await sleep(200); g.draw();
  return { calls: g.stats.calls, tris: g.stats.tris, n: counts(N), ...(typeof extra === 'object' ? extra : {}) };
}
