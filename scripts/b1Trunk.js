// B4 browser case (card docs/cards/B4.md): the walk camera with a tree trunk or a cliff at your back, beside low rocks on flat ground, and standing still. Run by scripts/b1Checks.mjs.
// "Can the camera see her" is asked of the drawn geometry (a ray from her head to the lens against the meshes on screen), not of the camera's own colliders.
const { colliders } = await import('/src/world/colliders.js');
const { C } = await import('/src/config.js');
const THREE = g.THREE;
await g.loadPitch?.(); await g.loadHike?.(); await g.loadBoards?.(); await g.loadTrain?.();
for (const z of g.zones.keys()) { g.goto(z); g.step(2); g.flushExtras(true); g.step(2); }
await new Promise(r => setTimeout(r, 2500));   // the far rocks' circles are made after the start
const gh = g.groundHeight, D = Math.hypot(C.cam.dist, C.cam.up - 1.25), PI0 = Math.atan2(C.cam.up - 1.25, C.cam.dist);
const cols = colliders.filter(c => c.h > 1).map(c => ({ x: c.x, z: c.z, r: c.r, h: c.h })).sort((a, b) => a.x - b.x || a.z - b.z || a.r - b.r);   // a copy in a fixed order: the list moves (people, the camp) while we measure
// those colliders by 8 m cell (a collider is in every cell it can be met from), so a point asks a handful
const cells = new Map(), near = (x, z) => cells.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) || [];
for (const c of cols) for (let i = Math.floor((c.x - c.r - 1) / 8); i <= Math.floor((c.x + c.r + 1) / 8); i++) for (let j = Math.floor((c.z - c.r - 1) / 8); j <= Math.floor((c.z + c.r + 1) / 8); j++) { const k = i * 4096 + j; (cells.get(k) || cells.set(k, []).get(k)).push(c); }
const solidMeshes = []; g.scene.updateMatrixWorld(true);
g.scene.traverse(o => {
  if (!o.isMesh || o.isSkinnedMesh || o === g.rig.mesh || o === g.backdrop || !o.geometry?.attributes?.position) return;
  if (o.isInstancedMesh && !o.name.startsWith('trees-')) return;   // trunks and crowns block; grass, pebbles and sparkles do not
  const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.transparent || m.colorWrite === false) return;
  solidMeshes.push(o);
});
const rc = new THREE.Raycaster(); rc.camera = g.camera;
const head = new THREE.Vector3(), dir = new THREE.Vector3();
// what is on screen: no hidden zone, and the backdrop without the triangles its zone cut-outs discard (its own raycast sees them all; mesh.cull with a view of everything indexes the live ones)
const drawn = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const ALL = { projectionMatrix: new THREE.Matrix4().makeOrthographic(-1e4, 1e4, 1e4, -1e4, -1e4, 1e4), matrixWorldInverse: new THREE.Matrix4() };
const hidden = p => { head.set(g.state.x, g.state.y + 1.45, g.state.z); dir.subVectors(p, head); const len = dir.length(); rc.set(head, dir.normalize()); rc.near = 0.35; rc.far = len - 0.05;
  if (rc.intersectObjects(solidMeshes.filter(drawn), false).length) return true;
  g.backdrop.cull(ALL); const hits = []; Object.getPrototypeOf(g.backdrop).raycast.call(g.backdrop, rc, hits); return hits.length > 0; };
const go = (x, z, yaw) => { g.teleport(x, z, yaw); g.step(1); };   // a step: the zones round her are shown, as in play
const dist = () => Math.hypot(g.camera.position.x - g.state.x, g.camera.position.y - (g.state.y + 1.25), g.camera.position.z - g.state.z);
const stand = (x, z, yaw, gy) => { g.teleport(x, z, yaw); return Math.hypot(g.state.x - x, g.state.z - z) < 0.3 && Math.abs(g.state.y - gy) < 3; };
const snap = yaw => { g.cam.st.yaw = yaw; g.cam.st.pitch = 0; g.cam.update(1, g.hero, 0); };
const R = {}, took = {}; let tick = performance.now(); const lap = k => { took[k] = Math.round((performance.now() - tick) / 1000); tick = performance.now(); };

// ---- the straight boom as B1 left it (the "before" of this card): how far back along your own yaw and pitch, nothing else tried
const blocked = (x, y, z, pad) => near(x, z).some(c => Math.hypot(x - c.x, z - c.z) < c.r + pad && y < gh(c.x, c.z) + (c.h <= 2 ? 1.5 : c.h + 0.2));
const at = (yaw, a, k) => new THREE.Vector3(g.state.x - Math.sin(yaw) * Math.cos(a) * D * k, g.state.y + 1.25 + Math.sin(a) * D * k, g.state.z - Math.cos(yaw) * Math.cos(a) * D * k);
function straight(yaw) {
  const march = a => { let best = 0; for (let k = 0.4; k <= 1.001; k += 0.05) { const p = at(yaw, a, k); if (p.y < gh(p.x, p.z) + 0.45 || blocked(p.x, p.y, p.z, 0.7)) break; best = k; } return best; };
  const sees = a => { for (let k = 0.1; k < 0.39; k += 0.05) { const p = at(yaw, a, k); if (blocked(p.x, p.y, p.z, 0)) return false; } return true; };
  let a = PI0, best = march(a);
  if (!best) { while (a < 1.35) { a = Math.min(1.35, a + 0.15); best = sees(a) ? march(a) : 0; if (best) break; } if (!best) { a = PI0; best = 0.4; } }
  const p = at(yaw, a, best); p.y = Math.max(p.y, gh(p.x, p.z) + 0.45); return p;
}

// ---- 1: a trunk or a cliff at your back. Spots found here: a tall thing (a trunk, a cliff, a steep slope) on the line to the full boom, and the straight boom at its shortest
const tallOnLine = yaw => { for (let k = 0.05; k <= 1.001; k += 0.025) { const p = at(yaw, PI0, k); if (p.y < gh(p.x, p.z) + 0.1) return 'cliff'; for (const c of near(p.x, p.z)) if (c.h >= 4 && Math.hypot(p.x - c.x, p.z - c.z) < c.r + 0.1 && p.y < gh(c.x, c.z) + c.h) return c.r < 0.8 && c.h >= 50 ? 'trunk' : 'cliff'; } return null; };
{
  const found = [], seen = new Set();
  for (const c of cols.filter(c => c.h >= 4)) {
    const key = Math.round(c.x / 3) + ',' + Math.round(c.z / 3); if (seen.has(key)) continue; seen.add(key);
    const gy = gh(c.x, c.z); if (gy < 0) continue;
    for (let k = 0; k < 8; k++) for (const gap of [1.2, 2.0]) {
      const yaw = k * Math.PI / 4, x = c.x + Math.sin(yaw) * (c.r + gap), z = c.z + Math.cos(yaw) * (c.r + gap);
      if (!stand(x, z, yaw, gh(x, z))) continue;
      const kind = tallOnLine(yaw); if (!kind) continue;
      if (straight(yaw).distanceTo(head.set(g.state.x, g.state.y + 1.25, g.state.z)) > 0.5 * D) continue;
      found.push({ x, z, yaw, kind });
    }
  }
  lap('find');
  const take = k => { const l = found.filter(s => s.kind === k), step = Math.max(1, l.length / 80); return Array.from({ length: Math.min(80, l.length) }, (_, i) => l[Math.floor(i * step)]); };
  const S = [...take('trunk'), ...take('cliff')];
  const sum = () => ({ n: 0, clearOld: 0, clear: 0, dOld: 0, d: 0 }), T = { all: sum(), trunk: sum(), cliff: sum() }, bad = [];
  let ms = 0, msMax = 0;
  for (const s of S) {
    go(s.x, s.z, s.yaw); const old = straight(s.yaw), dOld = old.distanceTo(head.set(g.state.x, g.state.y + 1.25, g.state.z)), cOld = !hidden(old);
    const t0 = performance.now(); snap(s.yaw); const one = performance.now() - t0; ms += one; msMax = Math.max(msMax, one);
    const d = dist(), c = !hidden(g.camera.position.clone());
    for (const q of [T.all, T[s.kind]]) { q.n++; q.clearOld += cOld; q.clear += c; q.dOld += dOld; q.d += d; }
    if (!c && bad.length < 6) bad.push([+s.x.toFixed(1), +s.z.toFixed(1), +s.yaw.toFixed(2), s.kind]);
    s.gain = c && !cOld; s.d = d;
  }
  for (const q of Object.values(T)) if (q.n) { q.dOld = +(q.dOld / q.n).toFixed(2); q.d = +(q.d / q.n).toFixed(2); }
  R.tall = { found: found.length, ...T, bad, ms: +(ms / S.length).toFixed(2), msMax: +msMax.toFixed(1) };
  R.shots = S.filter(s => s.gain).map(s => [+s.x.toFixed(2), +s.z.toFixed(2), +s.yaw.toFixed(3), s.kind, +s.d.toFixed(1)]);

  lap('tall');
  // ---- 4: stand still 3 s where the camera had to look for room: after the first second it holds still; then step out and it is back on your own angle
  const pick = S.filter((s, i) => i % Math.max(1, Math.floor(S.length / 24)) === 0);
  let worst = 0;
  for (const s of pick) {
    g.teleport(0, 150, 0); g.cam.st.yaw = 0; g.cam.st.pitch = 0; g.cam.update(1, g.hero, 0);
    g.teleport(s.x, s.z, s.yaw); g.cam.st.yaw = s.yaw; g.cam.st.pitch = 0; g.step(60);
    let prev = g.camera.position.clone();
    for (let i = 0; i < 120; i++) { g.step(1); worst = Math.max(worst, g.camera.position.distanceTo(prev)); prev.copy(g.camera.position); }
  }
  // walking out: from a spot with room found to the side, to open ground (by a zone's start, the full straight boom is free); the player's angle was never touched and the camera is back behind it
  const starts = (await import('/src/data/island.json')).default.zones.map(z => z.spawn.pos);
  const openFor = yaw => { for (const [sx, sz] of starts) for (let r = 0; r <= 12; r += 2) for (const [x, z] of [[sx + r, sz], [sx, sz + r], [sx - r, sz], [sx, sz - r]]) { if (stand(x, z, yaw, gh(x, z)) && straight(yaw).distanceTo(head.set(g.state.x, g.state.y + 1.25, g.state.z)) > 0.99 * D) return [x, z]; } };
  let turned = 0, back = 0, out = 0;
  for (const s of pick) {
    g.teleport(s.x, s.z, s.yaw); g.cam.st.yaw = s.yaw; g.cam.st.pitch = 0; g.step(60); turned = Math.max(turned, Math.abs(g.cam.st.yaw - s.yaw));
    const o = openFor(s.yaw); if (!o) continue; out++; g.teleport(s.x, s.z, s.yaw); g.step(60); g.teleport(o[0], o[1], s.yaw); g.step(90); const p = g.camera.position, a = Math.atan2(g.state.x - p.x, g.state.z - p.z); back = Math.max(back, Math.abs(Math.atan2(Math.sin(a - g.cam.st.yaw), Math.cos(a - g.cam.st.yaw))));
  }
  // walking past (1.5 m/s sideways, 4 m): the biggest step the camera makes in one frame, to see that stepping round does not flick
  let jerk = 0; const steps = [];
  for (const s of pick) {
    const rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw);
    g.teleport(s.x - rx * 2, s.z - rz * 2, s.yaw); g.cam.st.yaw = s.yaw; g.cam.st.pitch = 0; g.step(60); let prev = g.camera.position.clone();
    let hx = g.state.x, hy = g.state.y, hz = g.state.z;
    for (let i = 1; i <= 160; i++) {
      g.teleport(s.x - rx * 2 + rx * i * 0.025, s.z - rz * 2 + rz * i * 0.025, s.yaw); g.step(1);
      const m = g.camera.position.distanceTo(prev), own = Math.hypot(g.state.x - hx, g.state.y - hy, g.state.z - hz) < 0.06; prev.copy(g.camera.position); hx = g.state.x; hy = g.state.y; hz = g.state.z;
      if (own) { jerk = Math.max(jerk, m); steps.push(m); }
    }
  }
  steps.sort((a, b) => b - a); R.walkPast = { frames: steps.length, max: +jerk.toFixed(3), over06: steps.filter(v => v > 0.6).length, p99: +steps[Math.floor(steps.length * 0.01)].toFixed(3) };
  R.still = { spots: pick.length, maxMove: +worst.toFixed(4), walkedOut: out, yawTouched: +turned.toFixed(4), backErr: +back.toFixed(3) };
}

lap('still');

// ---- 2: beside low rocks on flat ground (B1's sampling: round every collider of 3 m or less, 3.2 m out, every fifth direction)
{
  const seen = new Set(); let idx = 0, n = 0, short = 0, shortOld = 0, inRock = 0, hid = 0, hidOld = 0, all = 0;
  for (const c of cols) {
    const key = Math.round(c.x / 3) + ',' + Math.round(c.z / 3); if (seen.has(key)) continue; seen.add(key);
    const gy = gh(c.x, c.z); if (gy < 0) continue;
    for (let k = 0; k < 8; k++) {
      if (idx++ % 5) continue;
      const yaw = k * Math.PI / 4, x = c.x + Math.sin(yaw) * (c.r + 3.2), z = c.z + Math.cos(yaw) * (c.r + 3.2);
      if (!stand(x, z, yaw, gy)) continue;
      g.step(1); const old = straight(yaw), oldShort = old.distanceTo(head.set(g.state.x, g.state.y + 1.25, g.state.z)) < 0.95 * D, oldHid = hidden(old);
      snap(yaw); const p = g.camera.position.clone(), h = hidden(p);
      all++; hid += h; hidOld += oldHid;
      if (Math.abs(g.state.y - gy) < 0.4 && c.h <= 3) { n++; if (oldShort) shortOld++; if (dist() < 0.95 * D) short++; if (near(p.x, p.z).some(o => Math.hypot(p.x - o.x, p.z - o.z) < o.r && p.y < gh(o.x, o.z) + Math.min(o.h, 1.5))) inRock++; }
    }
  }
  R.low = { n, short, shortOld, inRock, all, hidden: hid, hiddenOld: hidOld };
}

lap('low');
// ---- st.down is empty once a rappel is over (world/islandPitch.js): one leg, from the first ledge
{
  g.goto('wallbase'); g.step(5); const d = g.pitch.debug, s = d.stance(1);
  d.st.joined = true; d.st.mode = 'ready'; d.st.next = 2; g.teleport(s.x, s.z, s.yaw); g.step(5);
  const started = d.down(); g.input.keys.add('KeyS'); for (let i = 0; i < 60 * 90 && d.st.mode === 'down'; i++) g.step(1); g.input.keys.delete('KeyS'); g.step(60);
  R.rappel = { started, mode: d.st.mode, down: d.st.down, legs: d.st.downLog?.legs.length ?? 0 };
}
lap('rappel'); R.took = took;
return R;
