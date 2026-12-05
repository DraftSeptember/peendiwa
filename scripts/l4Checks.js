// L4 back-mountain long routes (browser, ?debug; after climbDriver, l1Checks, l1bChecks).
// await __l4.data() | .walkable() | .geometry() | .drive(preset, practised?) | .ledge(id) | .fall(id) | .anchor(id) | .nok(id) | .camera(id) | .seed() | .budget() | .show(id, hold) | .camp()
(() => {
  const G = () => window.__game, C = () => G().climb, M = () => C().leadMode, L = () => M().L, K = () => G().mount, step = n => G().step(n, 1 / 60), SIDES = ['L', 'R'];
  const r2 = v => (v == null ? v : +v.toFixed(2)), V = () => new (G().THREE.Vector3)(), route = id => K().routes.find(r => r.id === id), ids = () => K().routes.map(r => r.id);
  const fresh = (extra = {}) => window.__l1.fresh(extra), leave = () => window.__l1.leave(), wall = id => C().walls[id], grips = () => SIDES.filter(k => ['grip', 'snap'].includes(C().hands[k].state));
  const toFoot = (r, n = 30) => { const g = G(), yaw = Math.atan2(-r.front.x, -r.front.z); g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; step(n); };
  async function enter(id) { leave(); toFoot(route(id)); G().modes.enterClimb(id); for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1); delete C().last.complete; delete C().last.hang; if (C().phase !== 'climb') throw new Error('no climb ' + id); }
  const hipsOn = id => C().pose.hips.y - wall(id).base.y;
  const bolts = id => M().walls.get(id).bolts;
  const stance = (id, i, clips, settle) => window.__l1b.stance(id, i, clips, settle);
  const clipsBelow = (id, y) => bolts(id).filter(b => !b.anchor && b.pos.y < y - 0.2).map(b => b.i);
  const dropHands = () => window.__l1.dropHands();
  const runOut = (n = 3000) => { for (let f = 0; f < n && C().phase !== 'idle'; f++) { if (C().phase === 'climb' && C().lead?.hang) M().lower(); else if (C().phase === 'climb') dropHands(); step(1); } };

  function data() { return { faces: K().faces.length, routes: K().routes.map(r => ({ id: r.id, name: r.name, th: r.nameTh, grade: r.grade, lenM: r2(r.anchor[1] - 0.15), bolts: r.bolts.length, holds: r.holds.length, ledgeAtM: r.ledge && r2(r.ledge.y - 0.15), angleDeg: r.angle, stripM: r.w })), l1bFaces: G().crag.faces.length, l1bRoutes: G().crag.routes.length }; }
  // markers and belay spots reachable on foot from the camp (the game's own collision), without stepping into the Drip Cave gate's zone
  async function walkable() {
    leave(); const { resolve } = await import('/src/world/colliders.js'), { hubGates, GATE_R } = await import('/src/world/gen/layout.js'), S = 0.4, seen = new Set(['4,21']), Q = [[4, 21]], gates = hubGates();
    const free = (x, z) => { const [a, b] = resolve(x, z, 0.35); return Math.hypot(a - x, b - z) < 0.06 && gates.every(g => Math.hypot(g.pos[0] - x, g.pos[1] - z) > GATE_R + 0.3); };
    while (Q.length) { const [i, j] = Q.pop(); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj, k = a + ',' + b; if (seen.has(k) || !free(a * S, b * S)) continue; seen.add(k); Q.push([a, b]); } }
    const near = p => { const i0 = Math.round(p.x / S), j0 = Math.round(p.z / S); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (seen.has((i0 + i) + ',' + (j0 + j)) && Math.hypot((i0 + i) * S - p.x, (j0 + j) * S - p.z) < 0.9) return true; return false; };
    return K().routes.map(r => ({ id: r.id, marker: r.marker.toArray().map(r2), markerReached: near(r.marker), markerFree: free(r.marker.x, r.marker.z), belayReached: near(r.belay), nearestL1bMarkerM: r2(Math.min(...G().crag.routes.map(q => q.marker.distanceTo(r.marker)))) }));
  }
  // as built: first bolt, spacing, anchor, holds on the drawn rock, longest move, rest ledge (shelf under the standing feet, a hold and the next bolt in reach from standing)
  async function geometry() {
    const out = [];
    for (const f of K().faces) { toFoot(f.routes[0], 3);
      for (const r of f.routes) {
        const w = wall(r.id), bs = bolts(r.id), floor = G().groundHeight(w.surf(0, 0.2, { p: V(), n: V(), t: V() }).p.x, r.pos[1] + 9), fl = w.base.y + 0.15, gaps = bs.slice(1).map((b, i) => b.pos.distanceTo(bs[i].pos)), hs = w.holds, top = hs.at(-1), anc = bs.at(-1);
        const d = (a, b) => w.gripPos(a, 0, V()).distanceTo(w.gripPos(b, 0, V())); let far = 0; for (let i = 2; i < hs.length; i++) far = Math.max(far, d(hs[i], hs[i - 1]), d(hs[i], hs[i - 2]));
        const g = r.ledge; let ledge = null;
        if (g) { const A = { p: V(), n: V(), t: V() }, z = y => { w.surf(g.u, y, A); return (A.p.x - w.base.x) * w.front.x + (A.p.z - w.base.z) * w.front.z; }, sh = V().copy(w.surf(g.u, g.y + 1.23, A).p).addScaledVector(A.n, 0.25);
          const inReach = hs.filter(h => w.gripPos(h, 0, V()).distanceTo(sh) <= 0.78).length, bolt = Math.min(...bs.map(b => b.pos.distanceTo(sh)));
          ledge = { atM: r2(g.y - 0.15), fracOfRoute: r2(g.y / r.anchor[1]), swellM: r2(z(g.y - 0.14) - z(g.y + 0.3)), holdsInReachStanding: inReach, nearestBoltFromShoulderM: r2(bolt) }; }
        out.push({ id: r.id, lenM: r2(anc.pos.y - fl), angle: r.angle, bolts: bs.length - 1, firstM: r2(bs[0].pos.y - fl), gapM: [r2(Math.min(...gaps)), r2(Math.max(...gaps))], anchorTwo: anc.anchor, anchorOverTopM: r2(anc.pos.y - top.pos.y), anchorFromTopGripM: r2(anc.pos.distanceTo(w.gripPos(top, 0, V()))), maxMoveM: r2(far), holds: hs.length, ledge });
      } }
    return { rows: out, buildMs: K().ms };
  }
  // a whole route by real drags, clipping every draw from a good stance, resting on the ledge (both hands off, stand, wait for the pump, take the same holds again), then through the look-out and the lower
  async function climbOnce(id, preset = 'average') {
    await enter(id); const c = C(), log = new Set(), w = wall(id), r = route(id), info = { rested: false, ropeAtAnchorM: 0, ropeMaxM: 0, viewS: 0, camMaxDist: 0 };
    const clipNow = () => { for (let t = 0; t < 2; t++) { const q = c.lead?.can; if (!q || c.phase !== 'climb') return; const keep = c.hands[q.k === 'L' ? 'R' : 'L'].hold?.type; if (!c.lead.stand && !['jug', 'tufa', 'pocket'].includes(keep) && !L().bolts[q.i].anchor) return; log.add(q.i); M().startClip(); for (let f = 0; f < 120 && L()?.clip; f++) step(1); if (c.last.complete) return lookOut(); step(20); } };
    // the anchor has just gone in: rope out there, then the look-out until the lower starts
    const lookOut = () => { info.ropeAtAnchorM = r2(M().ropeUsed()); let f = 0; while (c.lead?.view && f < 900) { step(1); f++; info.camMaxDist = r2(Math.max(info.camMaxDist, G().camera.position.distanceTo(c.pose.hips))); } info.viewS = r2(f / 60); };
    const cvDrag = async (k, i, slot) => { const o = { mouse: false, pxPerFrame: 8, settle: 10 }; return window.__climbDriver.dragTo(k, () => { const v = C().holdScreen(i, slot); return [v.x, v.y]; }, 0, o); };
    async function rest() {
      if (info.rested || !r.ledge || !M().onLedge() || hipsOn(id) < r.ledge.y + 0.6 || grips().length < 1) return;
      const held = grips().map(k => [k, c.hands[k].hold.i, c.hands[k].slot]), p0 = c.pump, core0 = c.core, back = document.getElementById('climbback')?.textContent?.trim();
      dropHands(); step(60); info.rested = true; const stood = !!c.lead?.stand, phase = c.phase, p1 = c.pump, y0 = hipsOn(id); let f = 0; while (c.pump > 5 && f < 900) { step(1); f++; }
      clipNow(); step(120);
      info.rest = { stood, phase, pumpBefore: r2(p0), pumpAfter1s: r2(p1), pumpAfter: r2(c.pump), coreBefore: r2(core0), coreAfter: r2(c.core), seconds: r2((f + 180) / 60), hipsOverShelfM: r2(y0 - r.ledge.y), feetOverShelfM: SIDES.map(k => r2(c.feet[k].pos.y - w.base.y - r.ledge.y)), dist: r2(G().camera.position.distanceTo(c.pose.hips)) };
      const regrab = []; for (const [k, i, slot] of held) regrab.push(await cvDrag(k, i, slot)); info.rest.regrab = regrab; info.rest.standingAfter = !!c.lead?.stand;
    }
    let n = 0, busy = null;
    // the driver's before() hook is not awaited: rest between runs, by stopping the run at the first hold above the ledge's standing height
    const stopAt = r.ledge ? w.holds.findIndex((h, i) => i > 3 && h.y > r.ledge.y + 1.75) : -1;
    const opts = { preset, before: i => { n = i; clipNow(); }, atTop: () => { step(20); clipNow(); } };
    let res = await window.__climbDriver.run(id, stopAt > 0 ? { ...opts, stop: stopAt } : opts);
    if (res.stopped) { clipNow(); await rest(); res = await resume(id, preset, stopAt, opts); }
    const done = !!c.last.complete, total = r.bolts.length + 1;
    let low = null; for (let f = 0; f < 3000 && c.phase !== 'idle'; f++) { if (c.phase === 'lower') { info.ropeMaxM = Math.max(info.ropeMaxM, M().ropeUsed()); low = r2(hipsOn(id) - 0.15); } if (c.phase === 'climb' && c.lead?.hang) M().lower(); else if (c.phase === 'climb') dropHands(); step(1); }
    leave();
    return { id, grade: r.grade, preset, done, fail: res.fail, atMove: done ? undefined : n, holds: w.holds.length, clips: `${log.size}/${total}`, peak: res.peak, pops: res.pops, core: res.core, style: c.last.complete?.style, ...info, ropeMaxM: r2(info.ropeMaxM), loweredToHipsM: low };
  }
  // the driver's run() restarts at hold 2: from a stance in mid-route drive the remaining holds the same way
  async function resume(id, preset, from, opts) {
    const D = window.__climbDriver, o = { mouse: false, restPump: 15, wait: 0, ...D.PRESETS[preset] }, c = C(), holds = c.holds, N = holds.length, res = { moves: 0 };
    const hy = k => (c.hands[k].hold ? c.hands[k].hold.y : -1), slotOf = (i, k) => { const sl = holds[i].slots; if (sl.length < 2) return 0; if (sl[0][0] !== sl[1][0]) return k === 'L' ? 0 : 1; const q = c.hands[k === 'L' ? 'R' : 'L']; return q.hold && q.hold.i === i && q.slot === 0 ? 1 : 0; };
    const go = async (k, i) => { if (o.wait) step(o.wait); for (let t = 0; t < 4; t++) { if (c.phase !== 'climb') return false; const s = slotOf(i, k), ok = await D.dragTo(k, () => { const v = c.holdScreen(i, s); return [v.x, v.y]; }, 0, { ...o }); if (ok && c.hands[k].hold.i === i) return true; } return false; };
    for (let i = from; i < N && c.phase === 'climb'; i++) {
      opts.before(i); if (c.last.complete) break;
      const k = hy('L') < hy('R') - 0.01 ? 'L' : hy('R') < hy('L') - 0.01 ? 'R' : (holds[i].u < ((c.hands.L.hold?.u ?? holds[i].u) + (c.hands.R.hold?.u ?? holds[i].u)) / 2 ? 'L' : 'R');
      if (!await go(k, i)) { res.fail = 'move ' + i; break; }
      if (holds[i].rest) { if (!await go(k === 'L' ? 'R' : 'L', i)) { res.fail = 'rest ' + i; break; } for (let f = 0; f < 600 && c.pump > o.restPump && c.phase === 'climb'; f++) step(2); }
      if (i === N - 1 && c.phase === 'climb') await go(k === 'L' ? 'R' : 'L', i);
    }
    if (!res.fail && !c.last.complete && c.phase === 'climb') opts.atTop();
    for (let f = 0; f < 60; f++) step(2);
    const e = c.last.complete || c; res.peak = +e.peak.toFixed(1); res.pops = e.pops; res.core = +e.core.toFixed(1); return res;
  }
  // practised = every hold of the route already climbed enough to be Dialed-in (the save a returning player has)
  async function drive(preset = 'average', practised = false, list = ids()) {
    const out = [];
    for (const id of list) { fresh(practised ? { mastery: { [id]: Object.fromEntries(route(id).holds.map(h => [h.i, 9])) }, attempts: { [id]: 4 } } : {}); out.push({ practised, ...await climbOnce(id, preset) }); }
    return { done: out.filter(r => r.done).length, of: out.length, rows: out };
  }
  // a fall from high on the route with the draws below clipped: caught, Take, Lower to the ground; rope out at every stage
  async function fall(id = 'back2', i = -8, skip = 0) {
    fresh(); await enter(id); const w = wall(id), n = i < 0 ? w.holds.length + i : i, y = w.holds[n].pos.y; let clips = clipsBelow(id, y); if (skip) clips = clips.slice(0, -skip); stance(id, n, clips, 90);
    const upM = r2(hipsOn(id) - 0.15), ropeBefore = r2(M().ropeUsed()), out = window.__l1.fallNow(); step(60); const c = C(), hangM = r2(hipsOn(id) - 0.15), ropeHang = r2(M().ropeUsed()), camHang = r2(G().camera.position.distanceTo(c.pose.hips));
    c.S.pump = 50; document.getElementById('climbtake').click(); step(120); const take = r2((50 - c.pump) / 2);
    M().lower(); let f = 0, ropeMax = 0, low = 0; while (c.phase === 'lower' && f++ < 2000) { step(1); ropeMax = Math.max(ropeMax, M().ropeUsed()); low = hipsOn(id) - 0.15; } step(60);
    return { id, hold: n, fromM: upM, clips: clips.length, skipped: skip, ...out, hangM, ropeBeforeM: ropeBefore, ropeHangM: ropeHang, camHang, takePerS: take, loweredS: r2(f / 60), hipsAtEndM: r2(low), ropeMaxLoweringM: r2(ropeMax), spareM: r2(60 - ropeMax), end: c.phase, mode: G().modes.mode };
  }
  // anchor clip from the top two holds: sent, sits at the anchor looking out (camera over the top, sea in view), then lowered to the ground on a 60 m rope
  async function anchor(id) {
    fresh(); await enter(id); const w = wall(id), n = w.holds.length; stance(id, n - 1, bolts(id).filter(q => !q.anchor).map(q => q.i), 90); const c = C(), can = c.lead.can; if (!can) return { id, can };
    const rope0 = r2(M().ropeUsed()); M().startClip(); for (let f = 0; f < 200 && !c.last.complete; f++) step(1); const sent = c.last.complete?.id === id; step(240);
    const cam = G().camera, dir = cam.getWorldDirection(V()), sea = await seaOnScreen(), view = { view: !!c.lead?.view, hang: !!c.lead?.hang, camOverAnchorM: r2(cam.position.y - bolts(id).at(-1).pos.y), camDist: r2(cam.position.distanceTo(c.pose.hips)), lookingSouth: r2(dir.z), lookingDown: r2(dir.y), sea, hipsOnScreen: onScreen(c.pose.hips), headOnScreen: onScreen(c.pose.head), clearOfRock: r2(clearance(cam.position)) };
    for (let f = 0; f < 200 && c.phase === 'climb'; f++) step(1); const lowering = c.phase; let ropeMax = 0, f = 0, low = 0; while (c.phase === 'lower' && f++ < 2000) { step(1); ropeMax = Math.max(ropeMax, M().ropeUsed()); low = hipsOn(id) - 0.15; } step(90);
    return { id, can: true, sent, style: c.last.complete?.style, ropeAtAnchorM: rope0, view, lowering, loweredS: r2(f / 60), hipsAtEndM: r2(low), ropeMaxLoweringM: r2(ropeMax), spareM: r2(60 - ropeMax), mode: G().modes.mode };
  }
  const onScreen = p => { const s = G().worldToScreen(p, G().camera); return s.x > 0 && s.y > 0 && s.x < innerWidth && s.y < innerHeight ? [r2(s.x / innerWidth), r2(s.y / innerHeight)] : false; };
  // share of a screen grid whose view ray ends on the sea (nothing else in front)
  async function seaOnScreen() {
    const g = G(), T = g.THREE, rc = new T.Raycaster(), seaY = -0.12, solid = []; g.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.material?.type === 'MeshToonMaterial' && o.visible) { let p = o; while (p && p.visible) p = p.parent; if (!p) solid.push(o); } });
    let sea = 0, n = 0; for (let i = 1; i < 12; i++) for (let j = 1; j < 16; j++) { const ray = g.screenToRay(innerWidth * i / 12, innerHeight * j / 16, g.camera); n++; if (ray.direction.y >= -0.005) continue; const t = (seaY - ray.origin.y) / ray.direction.y, p = ray.at(t, V()); if (p.z < 24) continue; rc.set(ray.origin, ray.direction); rc.far = t - 0.5; if (!rc.intersectObjects(solid, false).length) sea++; }
    return { share: r2(sea / n), samples: n };
  }
  // distance from a point to the nearest rock triangle straight along -front (positive = in front of the rock, 99 = none behind it)
  function clearance(p) { const g = G(), rc = new g.THREE.Raycaster(p.clone(), new g.THREE.Vector3(0, 0, -1)), rocks = []; g.scene.traverse(o => { if (o.isMesh && o.material?.type === 'MeshToonMaterial' && (o.name.startsWith('rock-') || o.geometry.attributes.position.count > 3000)) rocks.push(o); }); const h = rc.intersectObjects(rocks, false)[0]; return h ? h.distance : 99; }
  // camera framing by height: distance to the hips and where they sit on screen, climbing and hanging
  async function camera(id = 'back2') {
    const rows = []; const w0 = () => wall(id);
    for (const at of [4, 8, 12, 16, 20, 24, 27]) {
      fresh(); await enter(id); const w = w0(); let i = w.holds.findIndex(h => h.y >= at + 0.6); if (i < 0) i = w.holds.length - 1; stance(id, Math.max(3, i), clipsBelow(id, w.holds[Math.max(3, i)].pos.y), 150);
      const c = C(), cam = G().camera, row = { hipsM: r2(hipsOn(id) - 0.15), dist: r2(cam.position.distanceTo(c.pose.hips)), hips: onScreen(c.pose.hips), head: onScreen(c.pose.head), feet: onScreen(c.pose.lFoot), handsOn: SIDES.every(k => onScreen(c.hands[k].pos)) };
      window.__l1.fallNow(); step(120); row.hangDist = r2(cam.position.distanceTo(c.pose.hips)); row.hangHips = onScreen(c.pose.hips); rows.push(row); runOut();
    }
    leave(); return { size: [innerWidth, innerHeight], rows };
  }
  // Nok: walks to each foot, belays from beside it, rope from her hands
  async function nok(id) {
    fresh(); leave(); const g = G(), npc = g.npcs.byId.nok, r = route(id);
    g.teleport(0, 6, 0); step(10); const lb = g.leads[0]; g.teleport(lb.marker.x, lb.marker.z, 0); step(1800);
    g.teleport(r.marker.x + r.front.x * 2, r.marker.z + 2, Math.PI); step(2); const target = g.npcs.nokSpot.wall, left = r2(g.npcs.nokSpot.left); let n = 0, maxStep = 0, jumps = 0, lx = npc.x, lz = npc.z;
    while (g.npcs.nokSpot.left > 0.01 && n < 3600) { step(1); n++; const s = Math.hypot(npc.x - lx, npc.z - lz); maxStep = Math.max(maxStep, s); if (s > 0.2) jumps++; lx = npc.x; lz = npc.z; }
    const offSpot = r2(Math.hypot(npc.x - r.belay.x, npc.z - r.belay.z)), fromMarker = r2(Math.hypot(npc.x - r.marker.x, npc.z - r.marker.z));
    await enter(id); stance(id, 14, [0, 1], 60); const rope = M().rope.pts.at(-1).p, ropeToNok = r2(Math.hypot(rope.x - npc.x, rope.z - npc.z)); leave();
    return { id, target, wayM: left, walkS: r2(n / 60), jumps, maxStepM: r2(maxStep), offSpot, fromMarker, ropeToNok };
  }
  function seed() { const s = JSON.stringify(K().routes.map(r => [r.id, r.name, r.grade, r.pos.map(r2), r2(r.base), r.angle, r.holds, r.bolts, r.anchor, r.ledge, r2(r.marker.x), r2(r.marker.z)])); let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return { hash: (h >>> 0).toString(16), bytes: s.length }; }
  const shot = () => { const g = G(), r = g.renderer; r.info.reset(); g.draw(); return [g.stats.tris, g.stats.calls]; };
  const count = () => { const g = G(); g.draw(); return [g.stats.tris, g.stats.calls]; };
  // L3: standing at the L4 feet (every face built, yaw sweep), high on the tall route with a fall, and at the top looking out to sea
  async function budget(n = 20, learned = false) {
    fresh(learned ? { mastery: Object.fromEntries([...K().routes, ...G().crag.routes].map(r => [r.id, Object.fromEntries(r.holds.map(h => [h.i, 9]))])) } : {}); leave(); const g = G();
    for (const r of [...G().crag.routes, ...K().routes]) toFoot(r, 3);
    const feet = []; for (const r of K().routes) { let max = 0, calls = 0, at = 0; for (let i = 0; i < n; i++) { const yaw = i / n * Math.PI * 2; g.teleport(r.marker.x, r.marker.z, 0); g.cam.st.yaw = yaw; step(24); const [t, c] = count(); if (t > max) { max = t; at = r2(yaw); } calls = Math.max(calls, c); } feet.push({ id: r.id, tris: max, calls, yaw: at }); }
    const camp = []; for (const yaw of [Math.PI, Math.PI * 0.8, Math.PI * 1.2, 0, Math.PI / 2, -Math.PI / 2]) { g.teleport(0, 3, yaw); g.cam.st.yaw = yaw; step(40); camp.push(count()); }
    const climbs = [];
    for (const id of K().routes.map(r => r.id)) {
      let max = 0, calls = 0, k = 0; const orig = g.step; const phases = {};
      g.step = (m = 1, dt = 1 / 60) => { for (let i = 0; i < m; i++) { orig(1, dt); if (++k % 6 === 0 && g.modes.mode !== 'walk') { const [t, c] = count(), p = C().lead?.view ? 'top' : C().phase; const q = phases[p] || (phases[p] = [0, 0]); q[0] = Math.max(q[0], t); q[1] = Math.max(q[1], c); max = Math.max(max, t); calls = Math.max(calls, c); } } };
      await enter(id); const w = wall(id), n0 = w.holds.length; stance(id, n0 - 10, clipsBelow(id, w.holds[n0 - 10].pos.y), 90); window.__l1.fallNow(); step(90); M().lower(); step(900); leave();
      await enter(id); stance(id, n0 - 1, bolts(id).filter(q => !q.anchor).map(q => q.i), 90); M().startClip(); step(330); for (let f = 0; f < 900 && C().phase !== 'idle'; f++) step(1); g.step = orig; leave(); climbs.push({ id, tris: max, calls, phases });
    }
    const worst = a => ({ tris: Math.max(...a.map(r => r.tris)), calls: Math.max(...a.map(r => r.calls)) });
    return { learned, feet, camp: { tris: Math.max(...camp.map(c => c[0])), calls: Math.max(...camp.map(c => c[1])) }, climbing: worst(climbs), climbs };
  }
  // pictures: mid-route on the ledge / climbing / hanging after a fall / at the anchor looking out
  async function show(what, id = 'back2') {
    fresh(); await enter(id); const w = wall(id), r = route(id), n = w.holds.length;
    if (what === 'ledge') { const i = w.holds.findIndex((h, j) => j > 3 && h.y > r.ledge.y + 1.45); stance(id, i, clipsBelow(id, w.holds[i].pos.y), 90); dropHands(); step(200); return { stand: !!C().lead?.stand, hipsM: r2(hipsOn(id)) }; }
    if (what === 'climb') { const i = Math.round(n * 0.78); stance(id, i, clipsBelow(id, w.holds[i].pos.y), 150); return { hipsM: r2(hipsOn(id)) }; }
    if (what === 'hang') { const i = n - 12; stance(id, i, clipsBelow(id, w.holds[i].pos.y).slice(0, -1), 90); window.__l1.fallNow(); step(150); return { hipsM: r2(hipsOn(id)), hang: !!C().lead?.hang }; }
    stance(id, n - 1, bolts(id).filter(q => !q.anchor).map(q => q.i), 90); M().startClip(); step(300); return { view: !!C().lead?.view };
  }
  window.__l4 = { data, walkable, geometry, climbOnce, drive, fall, anchor, nok, camera, seed, budget, show, enter, count };
})();
