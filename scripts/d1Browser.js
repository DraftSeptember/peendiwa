// D1 browser checks (deep water solo): the body scripts/d1Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug), with `const PART = ..., IDS = ...;` put in front.
// Parts: world (steepness, water under every metre, no walking start, swim + boat start, tops and the jump, budget) · release (a release at every metre: where you land,
// the camera on you, the pose, the splash, the label) · camera (the share of water on screen at 25 / 50 / 90 % of every route). Has `g = __game`; returns JSON.
const modUrl = name => performance.getEntriesByType('resource').map(e => e.name).find(n => n.split('?')[0].endsWith('/src/' + name)) ?? '/src/' + name;
const { C: CFG } = await import(modUrl('config.js')), D = g.dws, C = g.climb, drv = window.__climbDriver, SEA = CFG.world.seaLevel, V = g.THREE.Vector3, r2 = v => +(+v).toFixed(2);
const step = n => g.step(n, 1 / 60), key = (code, up = false) => dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code, bubbles: true }));
g.goto('azure'); step(30); g.flushExtras(true); step(10);
const routes = g.azSet.routes.filter(r => !IDS || IDS.includes(r.id));
const rc = new g.THREE.Raycaster(); rc.camera = g.camera;
const solids = () => { const out = []; g.scene.traverseVisible(o => { if (o.isMesh && /^(islandBackdrop|cliffs-azure|rock-dws)$/.test(o.name)) out.push(o); }); return out; };
const everything = () => { const out = []; g.scene.traverseVisible(o => { if (o.isMesh) out.push(o); }); return out; };
const DOWN = new V(0, -1, 0);
// water at least 3 m deep under a point: the ground is, and no rock stands in the column
function openWater(p, list = solids()) {
  const ground = g.groundHeight(p.x, p.z); rc.set(p, DOWN); rc.near = 0; rc.far = p.y - (SEA - 3);
  const hit = rc.intersectObjects(list, false)[0];
  return { ok: ground <= SEA - 3 && !hit, ground: r2(ground), hit: hit ? [hit.object.name, r2(hit.point.y)] : null };
}
const onRoute = (r, x, s) => r.mesh.localToWorld(r.dev.point(x, Math.min(r.h - 0.05, s), new V()));
const budget = [], look = name => { g.draw(); budget.push({ name, calls: g.stats.calls, tris: g.stats.tris }); };
// out of whatever you are in: let a fall run out until you swim
function settle() {
  if (g.journal.sent) g.journal.hideSent();
  if (C.phase === 'climb') key('Escape');
  for (let f = 0; f < 60 * 12 && (C.phase !== 'idle'); f++) step(1);
  step(5); if (g.journal.sent) g.journal.hideSent();
}
const R = { sea: SEA };

// climb to the hold `stop` (a fresh try from the water)
async function climbTo(r, stop, preset = 'fast') { settle(); const o = await drv.run(r.id, { preset, stop }); step(30); return o; }
const holdsOf = r => C.walls[r.id].holds;
// the first hold at or above the share k of the line's height
const holdAt = (r, k) => { const h = holdsOf(r), y0 = h[0].y, y1 = h[h.length - 1].y; const i = h.findIndex(q => q.y >= y0 + (y1 - y0) * k); return Math.max(2, i < 0 ? h.length - 2 : i); };

if (PART === 'world') {
  R.routes = routes.map(r => {
    const f = r.front, o = s => { const p = onRoute(r, 0, s); return [p.x * f.x + p.z * f.z, p.y]; };
    let sum = 0, len = 0, roof = 0, worst = null;
    for (let s = 0.6; s + 0.25 <= r.h - 0.05; s += 0.25) { const a = o(s), b = o(s + 0.25), d = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI; sum += ang * d; len += d; if (ang >= 45) roof += d; }
    let n = 0, wet = 0;
    const list = solids(), heights = []; for (let s = 1; s < r.h; s += 1) heights.push(s); heights.push(r.h - 0.1);
    for (const s of heights) for (const x of [-1.2, 0, 1.2]) { const p = onRoute(r, x, s).addScaledVector(f, 0.4); n++; const w = openWater(p, list); if (w.ok) wet++; else worst ??= { s, x, ...w }; }
    return { id: r.id, grade: r.grade.split(' ')[0], h: r2(r.h), avg: r2(sum / len), roof: r2(roof), points: n, wet, worst, markerGround: r2(g.groundHeight(r.marker.x, r.marker.z)) };
  });

  // no walking start: the lines are not among the walk prompts, their buoys are over deep water, and E on the nearest dry ledge does nothing
  R.spots = (g.active ?? []).filter(s => /^d\d$/.test(s.id)).length;
  R.walk = routes.map(r => {
    let x = r.marker.x; while (x > 225 && g.groundHeight(x, r.marker.z) < SEA + 0.2) x -= 0.2;
    g.goto('azure'); g.teleport(x - 0.3, r.marker.z, Math.PI / 2); step(30); key('KeyE'); step(60);
    const o = { id: r.id, ledge: r2(x), gap: r2(r.marker.x - x), phase: C.phase, mode: g.modes.mode }; settle(); return o;
  });

  // start from the water: swim to the buoy like a player, the pill shows, E climbs on
  const swimTo = r => {
    let f = 0; for (; f < 60 * 45 && D.st.route !== r.id && D.mode === 'swim'; f++) { const h = g.hero.s; g.cam.st.yaw = Math.atan2(r.marker.x - h.x, r.marker.z - h.z); g.input.keys.add('KeyW'); step(1); }
    g.input.keys.delete('KeyW'); step(2);
    return { sec: r2(f / 60), found: D.st.route === r.id, pill: !!D.tags.get(r.id)?.visible, text: D.tags.get(r.id)?.el.textContent };
  };
  const getOn = r => { key('KeyE'); for (let i = 0; i < 300 && C.phase !== 'climb'; i++) step(1); step(20); const p = g.hero.pose; return { phase: C.phase, hands: r2(Math.min(p.lHand.y, p.rHand.y) - SEA), hips: r2(p.hips.y - SEA) }; };
  R.swim = routes.map(r => { settle(); D.startSwim(r.marker.x + 6, r.marker.z + 1.5, -Math.PI / 2, 'exit'); step(30); const a = swimTo(r); if (r.id === 'd7') look('swim'); return { id: r.id, ...a, ...(a.found ? getOn(r) : {}) }; });
  settle(); if (D.mode === 'swim') { D.climbOut(D.ladderAt(g.hero.s.x, g.hero.s.z).i); step(30); }   // (back on the ledge before the boat)
  g.goto('azure'); for (let i = 0; i < 60 * 60 && !D.boat.moored; i++) step(1); g.teleport(250, 142, 0); step(30); look('mooring');
  { const ok = D.board(); for (let i = 0; i < 60 * 60 && D.mode !== 'out'; i++) step(1); g.cam.st.yaw = -Math.PI / 2; step(120); look('boat'); D.swimToWall(); step(20); const r = routes.find(q => q.id === 'd4'), a = swimTo(r); R.boat = { boarded: ok, ...a, ...(a.found ? getOn(r) : {}) }; }

  // every route to the top, then the jump: a bigger splash than a fall
  R.tops = [];
  for (const r of routes) {
    let o, tries = 0; const PR = ['fast', 'practised', 'average', 'practised'];
    do { settle(); o = await drv.run(r.id, { preset: PR[tries] }); tries++; } while (!o.done && tries < 4);
    const t = { id: r.id, done: o.done, tries, fail: o.fail, phase: C.phase };
    if (C.phase === 'top') {
      step(60); const sp = D.st.splashes | 0; t.from = r2(g.hero.pose.hips.y - SEA); key('Space'); let f = 0, spread = 0;
      for (; f < 600 && (D.st.splashes | 0) === sp; f++) { step(1); const p = g.hero.pose; if (C.phase === 'fall') spread = Math.max(spread, p.lHand.distanceTo(p.rHand)); if (f === 40) look('jump ' + r.id); }
      t.splashed = D.st.splashes > sp; t.big = r2(D.st.big); t.label = D.st.label; t.spread = r2(spread);
    }
    R.tops.push(t);
  }
  settle();
}

// a fall from low, half way and high on every line: how much of the picture something steep between the camera and you takes (a grid of rays through the screen), and
// what picking the fall's camera costs (the first frames of the fall)
if (PART === 'wall') {
  R.falls = [];
  const NX = 16, NY = 10, n = new V(), nm = new g.THREE.Matrix4();
  for (const r of routes) for (const k of [0.3, 0.6, 0.9]) {
    const stop = holdAt(r, k); let o = await climbTo(r, stop); if (C.phase !== 'climb') o = await climbTo(r, stop, 'practised');
    if (C.phase !== 'climb') { R.falls.push({ id: r.id, k, fail: o.fail ?? C.phase }); continue; }
    const from = r2(g.hero.pose.hips.y - SEA), sp = D.st.splashes | 0, who = {}; let max = 0, at = null, frames = 0, ms = 0;
    key('Escape');
    for (let f = 0; f < 60 * 8 && (D.st.splashes | 0) === sp; f++) {
      const t0 = performance.now(); step(1); if (f < 8) ms = Math.max(ms, performance.now() - t0);
      if (C.phase !== 'fall' || f % 3) continue;
      frames++; g.draw(); g.camera.updateMatrixWorld();   // (draw: step alone leaves the cliffs' near or far meshes as the last frame had them)
      const list = everything(), far = g.camera.position.distanceTo(g.hero.pose.hips) - 1.5, seen = {}; let hit = 0;
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const ray = g.screenToRay((i + 0.5) / NX * innerWidth, (j + 0.5) / NY * innerHeight, g.camera); rc.set(ray.origin, ray.direction); rc.near = 0.1; rc.far = far;
        const q = rc.intersectObjects(list, false)[0]; if (!q?.face) continue;
        n.copy(q.face.normal).transformDirection(q.object.matrixWorld); if (Math.abs(n.y) >= 0.7) continue;
        hit++; const name = q.object.name || q.object.parent?.name || q.object.type; seen[name] = (seen[name] || 0) + 1;
      }
      if (hit / (NX * NY) > max) { max = hit / (NX * NY); at = r2(g.hero.pose.hips.y - SEA); Object.assign(who, seen); }
    }
    R.falls.push({ id: r.id, k, from, frames, max: r2(max), at, who, ms: r2(ms) });
    for (let i = 0; i < 60 * 6 && C.phase !== 'idle'; i++) step(1);
  }
}

if (PART === 'release') {
  R.falls = [];
  for (const r of routes) {
    const h = holdsOf(r), levels = new Set(), stops = [];
    for (let i = 2; i < h.length; i++) { const m = Math.floor(h[i].y - h[0].y); if (!levels.has(m)) { levels.add(m); stops.push(i); } }
    let drawn = false;
    for (const stop of stops) {
      let o = await climbTo(r, stop); if (C.phase !== 'climb') o = await climbTo(r, stop, 'practised');
      if (C.phase !== 'climb') { R.falls.push({ id: r.id, stop, fail: o.fail ?? C.phase }); continue; }
      const from = g.hero.pose.hips.y - SEA, sp = D.st.splashes | 0, list = solids(), pos = [], flail = [];
      let frames = 0, seen = 0, air = 0, airWet = 0, tuck = null, f = 0;
      const sees = p => { const s = g.worldToScreen(p, g.camera); if (s.x < 0 || s.y < 0 || s.x > innerWidth || s.y > innerHeight || p.clone().project(g.camera).z > 1) return false;
        const d = p.clone().sub(g.camera.position), L = d.length(); rc.set(g.camera.position, d.normalize()); rc.near = 0.1; rc.far = L - 0.6; return !rc.intersectObjects(list, false).length; };
      key('Escape');
      for (; f < 60 * 8 && (D.st.splashes | 0) === sp; f++) {
        step(1); if (C.phase !== 'fall') continue;
        const p = g.hero.pose, above = p.hips.y - SEA; frames++; g.camera.updateMatrixWorld();
        if (sees(p.hips) || sees(p.head) || sees(p.chest)) seen++;
        if (above > 0.6) { air++; if (openWater(p.hips.clone(), list).ok) airWet++; }
        if (above > 3.5 && frames > 15) flail.push([p.lHand.x - p.chest.x, p.lHand.y - p.chest.y, p.lHand.z - p.chest.z, p.lFoot.y - p.hips.y]);
        if (above > 0.25 && above < 1.3) tuck = { hands: r2(Math.min(p.lHand.y, p.rHand.y) - p.head.y), feet: r2(p.hips.y - Math.max(p.lFoot.y, p.rFoot.y)), head: r2(p.head.y - p.hips.y) };
        if (!drawn && above < from * 0.6) { drawn = true; look('fall ' + r.id); }
      }
      const at = g.hero.pose.hips.clone(); step(2);   // (the label shows the frame after)
      const land = openWater(new V(at.x, SEA + 2, at.z), list);
      const range = k => (flail.length ? Math.max(...flail.map(q => q[k])) - Math.min(...flail.map(q => q[k])) : 0);
      const rec = { id: r.id, stop, from: r2(from), splashed: D.st.splashes > sp, frames, seen, air, airWet, land: land.ok, landAt: [r2(at.x), r2(at.z)], landWhy: land.ok ? null : land, big: r2(D.st.big), label: D.st.label,
        text: D.label.visible ? D.label.el.textContent : null, hands: r2(Math.max(range(0), range(1), range(2))), legs: r2(range(3)), tuck };
      for (let i = 0; i < 60 * 6 && C.phase !== 'idle'; i++) step(1);
      rec.swim = D.mode === 'swim'; rec.shake = r2(D.st.shake);
      if (rec.swim) { const x = []; for (let i = 0; i < 100; i++) { step(1); if (D.st.depth < 0.02 && D.st.shake > 0) { const s = g.hero.s, q = g.hero.pose.head; x.push((q.x - s.x) * Math.cos(s.yaw) - (q.z - s.z) * Math.sin(s.yaw)); } } rec.sway = x.length ? r2(Math.max(...x) - Math.min(...x)) : 0; }
      R.falls.push(rec);
    }
  }
  R.high = JSON.parse(localStorage.getItem('peendiwa.v1') || '{}').highSplash ?? null;
}

if (PART === 'camera') {
  const water = () => {
    const list = everything(), W = innerWidth, H = innerHeight, NX = 32, NY = 24; let wet = 0;
    g.camera.updateMatrixWorld();
    for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
      const ray = g.screenToRay((i + 0.5) / NX * W, (j + 0.5) / NY * H, g.camera); if (ray.direction.y >= -0.005) continue;
      const far = (SEA - ray.origin.y) / ray.direction.y; rc.set(ray.origin, ray.direction); rc.near = 0.1; rc.far = far;
      if (!rc.intersectObjects(list, false).some(q => q.point.y > SEA + 0.1)) wet++;
    }
    return wet / (NX * NY);
  };
  R.views = [];
  for (const r of routes) for (const k of [0.25, 0.5, 0.9]) {
    const stop = holdAt(r, k); let o = await climbTo(r, stop); if (C.phase !== 'climb') o = await climbTo(r, stop, 'practised');
    step(60);
    R.views.push({ id: r.id, k, phase: C.phase, height: r2(g.hero.pose.hips.y - SEA), water: r2(water()) }); look(`climb ${r.id} ${k}`);
  }
}
R.budget = budget;
return R;
