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
  // the tuft 3-9 m from the camera that is nearest to the middle of the picture. VL1: V2 thinned the tufts near the spawn (clumps), and at 1920x1080 (the wide lens) the old window (every third tuft, |x| < 0.5,
  // y -0.6 .. 0.1) held none, so the case found no tuft (0 of 0 pixels) though the grass does bend. Every tuft is looked at now, the window widens in steps (still on the screen, 3 - 9 m away). The bend itself is
  // measured as before, and the 40 px bar is the same.
  let best = -1, bd = 1e9; for (const [wx, wy0, wy1] of [[0.5, 0.1, -0.6], [0.8, 0.3, -0.8], [0.95, 0.6, -0.95]]) { if (best >= 0) break; for (let i = 0; i < tuft.count; i++) { V.set(arr[i * 16 + 12], arr[i * 16 + 13], arr[i * 16 + 14]); const d3 = V.distanceTo(g.camera.position); if (d3 < 3 || d3 > 9) continue; V.project(g.camera); if (V.z > 1 || Math.abs(V.x) > wx || V.y > wy0 || V.y < wy1) continue; const d = Math.hypot(V.x, V.y + 0.25); if (d < bd) { bd = d; best = i; } } }
  const tx = arr[best * 16 + 12], ty = arr[best * 16 + 13], tz = arr[best * 16 + 14];
  const take = () => { g.draw(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
  g.worldToScreen(V.set(tx, ty + 0.2, tz), g.camera, P); const px = P.x * (cv.width / innerWidth), py = P.y * (cv.height / innerHeight), W = 60;
  U.set(tx, ty, tz, U.w); const A = take(); U.set(tx + 900, ty, tz, U.w); const B = take(); let diff = 0, tot = 0;
  for (let y = Math.max(0, Math.round(py - W)); y < Math.min(A.height, Math.round(py + W)); y++) for (let x = Math.max(0, Math.round(px - W)); x < Math.min(A.width, Math.round(px + W)); x++) { const i = (y * A.width + x) * 4; tot++; if (Math.abs(A.data[i] - B.data[i]) + Math.abs(A.data[i + 1] - B.data[i + 1]) + Math.abs(A.data[i + 2] - B.data[i + 2]) > 24) diff++; }
  return { tuft: [tx, tz], screen: [Math.round(px), Math.round(py)], diffPx: diff, boxPx: tot, onScreen: best >= 0 && tot > 0 };
}

if (CASE.name === 'guide') {   // O3 (owner 2026-12-11): the guiding gust is gone. Hold G while walking: the wind stays the ambient one, no streak, no G line on the place card
  g.goto('woods'); g.teleport(60, 70, 0); sim(0.5);
  const amb = t => 0.55 + 0.35 * Math.sin(t * 0.045) + 0.18 * Math.sin(t * 0.13 + 1);   // (world/wind.js's ambient angle at time t; C.n7.wind.dir 0.55)
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', bubbles: true })); const a0 = L.WIND.ang; sim(2); const a1 = L.WIND.ang, gust = L.WIND.gust, t1 = L.WIND.t.value;
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyG', bubbles: true })); sim(0.2);
  const lang = await import('/src/data/lang.js');
  return { setGuide: typeof L.setGuide, streak: L.leaves.filter(l => l.g).length, guideK: L.guide?.k ?? 0, turned: +Math.abs(Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0))).toFixed(3), gust: +gust.toFixed(2),
    kh: !!document.querySelector('#placecard .kh'), hint: typeof lang.t('gustHint') === 'string' && lang.t('gustHint') !== 'gustHint' ? lang.t('gustHint') : null, ambOk: Math.abs(Math.atan2(Math.sin(a1 - amb(t1)), Math.cos(a1 - amb(t1)))) < 0.01 };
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
