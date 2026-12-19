// C7 browser case (card docs/cards/C7.md): the gameplay camera like the reference (close low follow, very wide curved lens). Run by scripts/c7Checks.mjs through g7Shot.mjs (FREEZE=1), one headless Edge a size.
// Returns { size, walk: [{id, h, cx, cy}], horizon, corners, project, camera } for the checks to judge:
//  walk     the hero's box on screen (share of the screen height, centre x / y) at three places, standing and after a stride
//  horizon  how far the (level) horizon line bends on screen: y at the middle and at 4 % in from the left / right edge, as shares of the screen height
//  corners  the mean brightness (0..255) of the four 10 px corners of the drawn picture: not black
//  project  a bright ball is drawn at 9 world points chosen to land on a 3x3 grid of the screen (corners at 4 %): where the picture really has it (centroid of the ball's pixels, through the post pass's lens)
//           against where worldToScreen says it is (the DOM labels, bubbles and rings all use that): the distance in px
//  camera   along a walk of 400 steps the camera is never inside a collider's solid part nor under the ground
// (the game's own functions through g: a module imported here from the same path can be another copy of the module, with its own lens.size)
const L = { lens: g.lens, worldToScreen: g.worldToScreen, screenToRay: g.screenToRay }, colliders = g.colliders;
const blockedAt = (x, y, z, pad, list) => list.some(c => c.h > 1 && Math.hypot(x - c.x, z - c.z) < c.r + pad && y < g.groundHeight(c.x, c.z) + (c.h <= 2 ? 1.5 : c.h + 0.2));   // colliders.js blockedAt
const THREE = g.THREE, step = n => g.step(n, 1 / 60), W = L.lens.size.w, H = L.lens.size.h, out = { size: `${innerWidth}x${innerHeight}`, fov: +g.camera.fov.toFixed(1), k: L.lens.k };
const ui = document.getElementById('ui'); if (ui) ui.style.display = 'none';
const box = () => { const p = g.hero.pose, xs = [], ys = []; for (const k of ['head', 'lFoot', 'rFoot', 'lHand', 'rHand', 'hips']) { const s = L.worldToScreen(p[k], g.camera); xs.push(s.x); ys.push(s.y); }
  return { h: +((Math.max(...ys) - Math.min(...ys)) / H).toFixed(3), cx: +((Math.min(...xs) + Math.max(...xs)) / 2 / W).toFixed(3), cy: +((Math.min(...ys) + Math.max(...ys)) / 2 / H).toFixed(3) }; };
const face = (yaw) => { g.cam.st.yaw = yaw; g.cam.st.pitch = 0; };

// ---- walk: three open places, the camera behind the hero
out.walk = [];
for (const id of ['coast', 'woods', 'camp']) {
  g.goto(id); step(4); const s = g.hero.s; if (id === 'camp') { g.teleport(9, 168, 0.3); step(4); }
  const y = g.hero.s.yaw; face(y); step(60); out.walk.push({ id, ...box() });
}

// ---- horizon: a far level line of points all round, the camera as it is. The points are 2000 m off at the camera's own height; their y on screen at the middle and near each side
{
  g.goto('coast'); step(4); face(g.hero.s.yaw); step(60); const cp = g.camera.position, f = new THREE.Vector3(); g.camera.getWorldDirection(f); const yaw0 = Math.atan2(f.x, f.z), r = new THREE.Vector2();
  // level points that land at x = 0.04, 0.5, 0.96 of the width: walk the yaw until the point's screen x is there
  const yAt = want => { let lo = -1.15, hi = 1.15; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, v = new THREE.Vector3(cp.x + Math.sin(yaw0 + m) * 2000, cp.y, cp.z + Math.cos(yaw0 + m) * 2000); L.worldToScreen(v, g.camera, r); if (r.x / W > want) lo = m; else hi = m; } const m = (lo + hi) / 2; L.worldToScreen(new THREE.Vector3(cp.x + Math.sin(yaw0 + m) * 2000, cp.y, cp.z + Math.cos(yaw0 + m) * 2000), g.camera, r); return { x: +(r.x / W).toFixed(3), y: +(r.y / H).toFixed(3) }; };
  out.horizon = { l: yAt(0.04), m: yAt(0.5), r: yAt(0.96) };
}

// ---- corners: the picture, drawn and read back at once (the drawing buffer is cleared after the frame)
{
  g.goto('coast'); step(4); face(g.hero.s.yaw); step(30); g.draw();
  const cv = g.renderer.domElement, t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height; const c2 = t.getContext('2d', { willReadFrequently: true }); c2.drawImage(cv, 0, 0);
  const n = 10, lum = (x, y) => { const d = c2.getImageData(x, y, n, n).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3; return s / (d.length / 4); };
  out.corners = [lum(0, 0), lum(t.width - n, 0), lum(0, t.height - n), lum(t.width - n, t.height - n)].map(v => +v.toFixed(1)); out.canvas = [t.width, t.height];
}

// ---- project: a flat-lit ball (no light, no fog, seen through the ground) at nine world points that land on a 3x3 grid. One ball a picture, so the picture's only bright magenta is it
{
  g.goto('coast'); step(4); face(g.hero.s.yaw); step(30);
  const mat = new THREE.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false, depthTest: false }), ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), mat); ball.frustumCulled = false; ball.renderOrder = 999; g.scene.add(ball);
  const cv = g.renderer.domElement, t = document.createElement('canvas'), res = [];
  for (const [gx, gy] of [[0.04, 0.04], [0.5, 0.04], [0.96, 0.04], [0.04, 0.5], [0.5, 0.5], [0.96, 0.5], [0.04, 0.96], [0.5, 0.96], [0.96, 0.96]]) {
    const ray = L.screenToRay(gx * W, gy * H, g.camera); ball.position.copy(ray.origin).addScaledVector(ray.direction, 5);
    g.scene.updateMatrixWorld(true); g.draw(); t.width = cv.width; t.height = cv.height; const c2 = t.getContext('2d', { willReadFrequently: true }); c2.drawImage(cv, 0, 0);
    const d = c2.getImageData(0, 0, t.width, t.height).data; let sx = 0, sy = 0, m = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 190 && d[i + 2] > 190 && d[i + 1] < 90) { const p = i / 4; sx += p % t.width; sy += Math.floor(p / t.width); m++; }
    const e = L.worldToScreen(ball.position, g.camera), sc = W / t.width;   // (the canvas may hold more pixels than CSS px)
    res.push({ at: [gx, gy], px: m, err: m ? +Math.hypot(sx / m * sc - e.x, sy / m * sc - e.y).toFixed(2) : null });
  }
  g.scene.remove(ball); out.project = res;
}

// ---- camera: (1) a walk of 600 frames at 3 m/s round the woods and the camp, the game's own update; (2) the camera snapped (no easing) with the hero at every 2.5 m of a grid in each place. Never inside a solid collider or under the ground
{
  const bad = [], one = (tag) => { const p = g.camera.position, gy = g.groundHeight(p.x, p.z); n++; minUp = Math.min(minUp, p.y - gy); if (p.y < gy + 0.1 || blockedAt(p.x, p.y, p.z, 0, near(p.x, p.z))) { const c = near(p.x, p.z).find(c => c.h > 1 && Math.hypot(p.x - c.x, p.z - c.z) < c.r && p.y < g.groundHeight(c.x, c.z) + (c.h <= 2 ? 1.5 : c.h + 0.2)), h = g.hero.s; bad.push({ tag, cam: [+p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1)], hero: [+h.x.toFixed(1), +h.y.toFixed(1), +h.z.toFixed(1)], d: +Math.hypot(p.x - h.x, p.z - h.z).toFixed(2), len: +g.cam.st.len.toFixed(2), under: p.y < gy + 0.1, c: c && [+c.x.toFixed(1), +c.z.toFixed(1), +c.r.toFixed(2), +c.h.toFixed(1), +g.groundHeight(c.x, c.z).toFixed(1)] }); } };
  const near = (x, z) => colliders.filter(c => Math.hypot(x - c.x, z - c.z) < c.r + 1); let n = 0, minUp = 9, moved = 0;
  for (const id of ['woods', 'camp', 'coast']) {
    g.goto(id); step(4); const x0 = g.hero.s.x, z0 = g.hero.s.z;
    let yaw = g.hero.s.yaw; face(yaw);
    for (let i = 0; i < 200; i++) { yaw += Math.sin(i / 30) * 0.03; const s = g.hero.s, nx = s.x + Math.sin(yaw) * 0.05, nz = s.z + Math.cos(yaw) * 0.05; g.teleport(nx, nz, yaw); g.cam.st.yaw += Math.atan2(Math.sin(yaw - g.cam.st.yaw), Math.cos(yaw - g.cam.st.yaw)) * 0.1; step(1); one('walk'); }
    moved += Math.hypot(g.hero.s.x - x0, g.hero.s.z - z0);
    const c = { x: g.hero.s.x, z: g.hero.s.z };
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const x = c.x + i * 2.5, z = c.z + j * 2.5; g.teleport(x, z, (i * 7 + j * 3) * 0.5); if (Math.hypot(g.hero.s.x - x, g.hero.s.z - z) > 0.3) continue; face(g.hero.s.yaw); g.cam.update(1, g.hero, 0); one('grid'); }
  }
  out.camera = { n, bad: bad.length, minUp: +minUp.toFixed(2), moved: +moved.toFixed(0), ex: bad.slice(0, 5) };
}
return out;
