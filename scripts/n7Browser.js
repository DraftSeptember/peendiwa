// N7 browser cases (run by scripts/n7Checks.mjs through scripts/g7Shot.mjs; the body is async and has `g = __game` and `CASE`). Each case returns JSON.
const sleep = ms => new Promise(r => setTimeout(r, ms)), L = g.life, sim = (sec, dt = 1 / 30) => g.step(Math.round(sec / dt), dt);
const settle = async () => { g.draw(); await sleep(300); g.draw(); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), ground = (x, z) => g.groundHeight(x, z);

if (CASE.name === 'look') {   // a view for the before / after shots: a zone spawn, or the hero view (the whole island)
  if (CASE.zone === 'hero') g.heroView(true); else g.goto(CASE.zone);
  sim(1.2); await settle(); return { calls: g.stats.calls, tris: g.stats.tris, zone: g.here };
}

if (CASE.name === 'life') {   // the life objects exist and move: leaves, butterflies, fireflies, clouds, the wind itself
  const R = {}; g.goto('camp'); sim(3);
  const snap = () => ({ leaves: L.leaves.filter(l => !l.g && l.on).slice(0, 12).map(l => [l.x, l.y, l.z]), fl: L.fireflies.slice(0, 6).map(f => f.ax), cloud: g.scene.children.find(o => o.drift)?.children[1]?.rotation.y, wind: [L.WIND.ang, L.WIND.gust], t: g.scene.children.length });
  const a = snap(); const ffMesh = L.meshes[0], ffPos = () => [...L.verts.slice(L.seg.f * 3, L.seg.f * 3 + 36)]; /* the first two fireflies' corners (all in the one life mesh) */ const f0 = ffPos(); sim(2); const b = snap(), f1 = ffPos();
  R.leaves = { count: a.leaves.length, moved: a.leaves.filter((p, i) => b.leaves[i] && Math.hypot(p[0] - b.leaves[i][0], p[2] - b.leaves[i][2]) > 0.5).length };
  R.fireflies = { visible: ffMesh.visible && L.seg.g > L.seg.f, night: L.night.v, moved: f0.length > 0 && f0.some((v, i) => Math.abs(v - f1[i]) > 0.01) };
  R.cloudTurn = Math.abs(b.cloud - a.cloud); R.windChanged = Math.abs(b.wind[0] - a.wind[0]) + Math.abs(b.wind[1] - a.wind[1]);
  g.goto('woods'); sim(1); await settle(); sim(5); const bm = L.meshes[0], bpos = () => [...L.verts.slice(L.seg.b * 3, Math.min(L.seg.f, L.seg.b + 36) * 3)]; /* the first four butterflies' wing vertices */ const p0 = bpos(); sim(1); const p1 = bpos();
  R.butterflies = { on: L.butterflies.filter(x => x.on).length, visible: bm.visible && L.seg.f > L.seg.b, moved: p0.filter((v, i) => Math.abs(v - p1[i]) > 0.05).length };
  R.meshes = L.meshes.map(m => ({ name: m.name, count: m.geometry.drawRange.count, tris: m.geometry.drawRange.count / 3, visible: m.visible, shadow: m.castShadow }));
  return R;
}

if (CASE.name === 'birds') {   // a flock sits on the ground; the hero comes within scare m and it lifts off; far away again and it comes home
  g.goto('woods'); sim(1); const F = L.flock, B = L.birds, up = () => B.map(b => b.y - ground(b.x, b.z)), R = {};
  g.teleport(F.x - 24, F.z, 0); sim(1.5); R.far = { state: F.state, maxHeight: Math.max(...up()), perched: B.filter(b => b.st === 'perch').length, n: B.length };
  g.teleport(F.x - 6, F.z, 0); sim(0.1); R.near0 = { state: F.state };
  sim(2.5); R.up = { state: F.state, heights: up().map(h => +h.toFixed(1)), flying: B.filter(b => b.st !== 'perch').length, from: Math.min(...B.map(b => dist(b, F))) };
  g.teleport(F.x + 90, F.z + 60, 0); sim(60, 0.05); R.home = { state: F.state, perched: B.filter(b => b.st === 'perch').length, maxDist: Math.max(...B.map(b => Math.hypot(b.x - b.px, b.z - b.pz))) };
  return R;
}

if (CASE.name === 'grass') {   // the grass bends away from the hero: the same frame drawn with the hero's uniform far away and on top of a tuft; the pixels in a box round the tuft differ
  g.goto('woods'); sim(2.5); await settle(); const U = L.WIND.hero.value, tuft = g.zones.get('woods').ground.getObjectByName('tuft-woods'), arr = tuft.instanceMatrix.array, cv = g.renderer.domElement, V = new g.THREE.Vector3(), P = new g.THREE.Vector2();
  // the tuft 3-9 m from the camera that is nearest to the middle of the picture
  let best = -1, bd = 1e9; for (let i = 0; i < tuft.count; i += 3) { V.set(arr[i * 16 + 12], arr[i * 16 + 13], arr[i * 16 + 14]); const d3 = V.distanceTo(g.camera.position); if (d3 < 3 || d3 > 9) continue; V.project(g.camera); if (V.z > 1 || Math.abs(V.x) > 0.5 || V.y > 0.1 || V.y < -0.6) continue; const d = Math.hypot(V.x, V.y + 0.25); if (d < bd) { bd = d; best = i; } }
  const tx = arr[best * 16 + 12], ty = arr[best * 16 + 13], tz = arr[best * 16 + 14];
  const take = () => { g.draw(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
  g.worldToScreen(V.set(tx, ty + 0.2, tz), g.camera, P); const px = P.x * (cv.width / innerWidth), py = P.y * (cv.height / innerHeight), W = 60;
  U.set(tx, ty, tz, U.w); const A = take(); U.set(tx + 900, ty, tz, U.w); const B = take(); let diff = 0, tot = 0;
  for (let y = Math.max(0, Math.round(py - W)); y < Math.min(A.height, Math.round(py + W)); y++) for (let x = Math.max(0, Math.round(px - W)); x < Math.min(A.width, Math.round(px + W)); x++) { const i = (y * A.width + x) * 4; tot++; if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) diff++; }
  return { tuft: [tx, tz], screen: [Math.round(px), Math.round(py)], diffPx: diff, boxPx: tot, onScreen: best >= 0 && tot > 0 };
}

if (CASE.name === 'guide') {   // hold G: the wind turns to the nearest unclimbed problem and leaves stream that way; after a tick the next one is chosen
  const S = await import('/src/core/save.js'), s0 = S.load(), all = [];
  for (const [, Z] of g.zones) for (const w of Z.walls) all.push({ id: w.id, x: w.marker.x, z: w.marker.z });   // every problem: the walls, the crags' routes and (N2) the boulders (g.XDEF, built or not)
  for (const w of g.XDEF) if (!all.some(q => q.id === w.id)) all.push({ id: w.id, x: w.marker.x, z: w.marker.z });
  const want = (x, z, ticked) => { let b = null, bd = 1e9; for (const q of all) { if (ticked[q.id]) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; b = q; } } return b && { id: b.id, ang: Math.atan2(b.z - z, b.x - x), d: bd }; };
  const R = { cases: [] }, run = async (zone, x, z, ticked) => {
    const sv = S.load(); sv.ticks = ticked; S.save(sv); g.goto(zone); g.teleport(x, z, 0); sim(0.3);
    const W0 = [L.WIND.ang]; L.setGuide(true); sim(1.5); const w = want(x, z, ticked), hero = g.state;
    const out = L.leaves.filter(l => l.g && l.on), ahead = out.filter(l => { const dx = l.x - hero.x, dz = l.z - hero.z, h = Math.hypot(dx, dz) || 1; return (dx * Math.cos(w.ang) + dz * Math.sin(w.ang)) / h > 0.9; });
    const windErr = Math.abs(Math.atan2(Math.sin(L.WIND.ang - w.ang), Math.cos(L.WIND.ang - w.ang)));
    const gErr = Math.abs(Math.atan2(Math.sin(L.guide.ang - w.ang), Math.cos(L.guide.ang - w.ang)));
    const strength = L.WIND.gust, gid = L.guide.id; L.setGuide(false); sim(3);
    R.cases.push({ zone, expected: w.id, got: gid ?? null, releasedClear: L.guide.id === null, guideErrDeg: +(gErr * 180 / Math.PI).toFixed(1), windErrDeg: +(windErr * 180 / Math.PI).toFixed(1), leaves: out.length, ahead: ahead.length, strength: +strength.toFixed(2), afterRelease: +L.WIND.gust.toFixed(2) });
    return w;
  };
  const w1 = await run('woods', 60, 70, {});   // nearest of all
  await run('woods', 60, 70, { [w1.id]: true });   // that one climbed: the next
  await run('crags', -120, 25, {});
  const sv = S.load(); sv.ticks = s0.ticks || {}; S.save(sv);   // put the saved ticks back
  // no key held: no streak, no target
  g.goto('woods'); g.teleport(60, 70, 0); sim(2); R.idle = { id: L.guide.id ?? null, streak: L.leaves.filter(l => l.g && l.on).length };
  return R;
}

if (CASE.name === 'budget') {   // draw calls and triangles at every zone spawn and a spread of spots (zone centre, each wall's marker, each gate)
  const R = []; for (const [id, Z] of g.zones) {
    const spots = [{ n: 'spawn', p: Z.z.spawn.pos }, { n: 'centre', p: Z.z.center }, ...Z.walls.slice(0, 5).map(w => ({ n: w.id, p: [w.marker.x, w.marker.z] })), ...Z.gates.slice(0, 3).map(q => ({ n: 'gate-' + q.id, p: q.pos })),
      ...[[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].map(([u, v], i) => ({ n: 'in' + i, p: [Z.z.rect[0] + (Z.z.rect[2] - Z.z.rect[0]) * u, Z.z.rect[1] + (Z.z.rect[3] - Z.z.rect[1]) * v] }))];
    g.goto(id); for (const s of spots) { g.teleport(s.p[0], s.p[1], 0.7); sim(0.5); await settle(); R.push({ zone: id, spot: s.n, calls: g.stats.calls, tris: g.stats.tris }); }
  }
  return R;
}

if (CASE.name === 'sample') {   // a single view for a screenshot with the life going: the woods, hero walking among grass
  g.goto('woods'); const F = L.flock; g.teleport(F.x - 12, F.z - 8, 0.6); sim(2); await settle(); return { calls: g.stats.calls };
}

if (CASE.name === 'sbs') {   // before | after side by side (a jpeg), from the two shots already on disk
  const load = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('no image ' + u)); i.src = u + '?' + Date.now(); });
  const [a, b] = await Promise.all(['before', 'after'].map(k => load(`/docs/cards/shots-n7/${k}-${CASE.zone}-${CASE.size}.png`))), w = 960, h = Math.round(w * a.height / a.width), c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = w * 2 + 8; c.height = h; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, h); x.drawImage(a, 0, 0, w, h); x.drawImage(b, w + 8, 0, w, h);
  return { jpg: c.toDataURL('image/jpeg', 0.88).split(',')[1] };
}
