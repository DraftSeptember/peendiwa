// L1b karst-ring lead routes (browser, ?debug; after climbDriver and l1Checks).
// await __l1b.data() | .walkable() | .routes() | .drive(ids?, preset?) | .anchorReach() | .fall(id) | .nok(id) | .signJournal(id) | .seed() | .budget(ids?) | .show(id, hold)
(() => {
  const G = () => window.__game, C = () => G().climb, M = () => C().leadMode, L = () => M().L, K = () => G().crag, step = n => G().step(n, 1 / 60), SIDES = ['L', 'R'], KEY = 'peendiwa.v1';
  const r2 = v => (v == null ? v : +v.toFixed(2)), V = () => new (G().THREE.Vector3)(), route = id => K().routes.find(r => r.id === id), ids = () => K().routes.map(r => r.id);
  const fresh = (extra = {}) => window.__l1.fresh(extra), leave = () => window.__l1.leave();
  const wall = id => C().walls[id], grips = () => SIDES.filter(k => ['grip', 'snap'].includes(C().hands[k].state));
  const toFoot = (r, n = 30) => { const g = G(), yaw = Math.atan2(-r.front.x, -r.front.z); g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; step(n); };
  async function enter(id) { leave(); toFoot(route(id)); G().modes.enterClimb(id); for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1); delete C().last.complete; delete C().last.hang; if (C().phase !== 'climb') throw new Error('no climb ' + id); }
  // faces, routes per face, grades, lengths
  function data() {
    const per = Object.fromEntries(K().faces.map(f => [f.id, f.routes.length])), camp = G().leads.map(b => b.id), grades = {};
    for (const r of K().routes) grades[r.grade] = (grades[r.grade] || 0) + 1;
    const len = K().routes.map(r => r2(r.anchor[1] - 0.15));
    return { karstFaces: K().faces.length, karstRoutes: K().routes.length, perFace: per, perFaceRange: [Math.min(...Object.values(per)), Math.max(...Object.values(per))], campWallRoutes: camp, grades, lengthM: [Math.min(...len), Math.max(...len)], angleDeg: [Math.min(...K().routes.map(r => r.angle)), Math.max(...K().routes.map(r => r.angle))], names: new Set(K().routes.map(r => r.name)).size };
  }
  // every marker and belay spot reachable on foot from the camp (grid flood with the game's own collision resolve)
  async function walkable() {
    leave(); const { resolve } = await import('/src/world/colliders.js'), S = 0.4, seen = new Set(), key = (i, j) => i + ',' + j, Q = [[4, 21]]; seen.add(key(4, 21));
    const free = (x, z) => { const [a, b] = resolve(x, z, 0.35); return Math.hypot(a - x, b - z) < 0.06; };
    while (Q.length) { const [i, j] = Q.pop(); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj, k = key(a, b); if (seen.has(k) || !free(a * S, b * S)) continue; seen.add(k); Q.push([a, b]); } }
    const near = p => { const i0 = Math.round(p.x / S), j0 = Math.round(p.z / S); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (seen.has(key(i0 + i, j0 + j)) && Math.hypot((i0 + i) * S - p.x, (j0 + j) * S - p.z) < 0.9) return true; return false; };
    return { markersUnreachable: K().routes.filter(r => !near(r.marker)).map(r => r.id), markersBlocked: K().routes.filter(r => !free(r.marker.x, r.marker.z)).map(r => r.id), belayUnreachable: K().routes.filter(r => !near(r.belay)).map(r => r.id), cells: seen.size };
  }
  // geometry of every route as built: bolts (first height over the floor, spacing between clip points), anchor from the top holds, holds on the rock, reach rule
  async function routes() {
    const rows = [], A = { p: V(), n: V(), t: V() };
    for (const f of K().faces) { toFoot(f.routes[0], 3);
      for (const r of f.routes) {
        const w = wall(r.id), bolts = M().walls.get(r.id).bolts, floor = G().groundHeight(w.surf(0, 0.2, A).p.x, A.p.z), first = bolts[0].pos.y - floor;
        const gaps = bolts.slice(1).map((b, i) => b.pos.distanceTo(bolts[i].pos)), hs = w.holds, top = hs.at(-1), anchor = bolts.at(-1);
        const gp = w.gripPos(top, 0, V()), d = (a, b) => w.gripPos(a, 0, V()).distanceTo(w.gripPos(b, 0, V()));
        let far = 0; for (let i = 2; i < hs.length; i++) far = Math.max(far, d(hs[i], hs[i - 1]), d(hs[i], hs[i - 2]));
        rows.push({ id: r.id, face: f.id, name: r.name, grade: r.grade, lenM: r2(anchor.pos.y - floor), angle: r.angle, bolts: bolts.length - 1, firstM: r2(first), gapM: [r2(Math.min(...gaps)), r2(Math.max(...gaps))], anchorOverTopM: r2(anchor.pos.y - top.pos.y), anchorFromTopGrip: r2(anchor.pos.distanceTo(gp)), maxMoveM: r2(far), holds: hs.length, anchors2: bolts.at(-1).anchor });
      } }
    const bad = rows.filter(r => r.firstM < 2.5 || r.firstM > 3.0 || r.gapM[0] < 1.5 || r.gapM[1] > 2.0 || r.lenM < 10 || r.lenM > 15.2 || r.maxMoveM > 0.95 || !r.anchors2);
    return { n: rows.length, bad: bad.map(r => r.id), firstM: [Math.min(...rows.map(r => r.firstM)), Math.max(...rows.map(r => r.firstM))], gapM: [Math.min(...rows.map(r => r.gapM[0])), Math.max(...rows.map(r => r.gapM[1]))], lenM: [Math.min(...rows.map(r => r.lenM)), Math.max(...rows.map(r => r.lenM))], maxMoveM: Math.max(...rows.map(r => r.maxMoveM)), buildMs: K().ms, rows };
  }
  // one go by real drags, clipping every draw (and the anchor) from a stance whose keeping hand is on a jug / tufa / pocket
  async function climbOnce(id, preset = 'average', hooks = {}) {
    await enter(id); const c = C(), log = []; let n = 0;
    const clipNow = () => { for (let t = 0; t < 2; t++) { const q = c.lead?.can; if (!q || c.phase !== 'climb') return; const keep = c.hands[q.k === 'L' ? 'R' : 'L'].hold?.type; if (!['jug', 'tufa', 'pocket'].includes(keep) && !L().bolts[q.i].anchor) return; log.push(q.i); M().startClip(); for (let f = 0; f < 120 && L()?.clip; f++) step(1); step(20); hooks.clipped?.(q.i); } };
    const res = await window.__climbDriver.run(id, { preset, before: i => { n = i; clipNow(); hooks.move?.(i); }, atTop: () => { step(20); clipNow(); } });
    const done = !!c.last.complete, total = route(id).bolts.length + 1;
    const out = { id, grade: route(id).grade, done, fail: res.fail, atMove: done ? undefined : n, holds: res.N, clips: `${new Set(log).size}/${total}`, peak: res.peak, pops: res.pops, core: res.core, style: c.last.complete?.style };
    for (let f = 0; f < 1500 && c.phase !== 'idle'; f++) { if (c.phase === 'climb' && c.lead?.hang) M().lower(); else if (c.phase === 'climb') window.__l1.dropHands(); step(1); }
    leave(); return out;
  }
  async function drive(list = ids(), preset = 'average', tries = 1, extra = {}) { const out = []; for (const id of list) { fresh(extra); let r; for (let a = 1; a <= tries; a++) { r = await climbOnce(id, preset); r.attempt = a; if (r.done) break; } out.push(r); } return { done: out.filter(r => r.done).length, of: out.length, failed: out.filter(r => !r.done).map(r => r.id), rows: out }; }
  function stance(id, i, clips, settle = 60) {
    const w = wall(id), c = C(), hs = [w.holds[i - 1], w.holds[i]].sort((a, b) => a.u - b.u);
    L().clipped.splice(0, 99, ...clips); L().hang = false; c.S.pump = 0; c.S.core = 100;
    const set = () => SIDES.forEach((k, n) => { const h = c.hands[k]; h.state = 'grip'; h.hold = hs[n]; h.slot = 0; h.src = null; h.lastHold = hs[n].i; w.gripPos(hs[n], 0, h.grip); h.pos.copy(h.grip); h.aim.copy(h.grip); h.crimpT = h.slipT = 0; });
    set(); c.S.fu = (hs[0].u + hs[1].u) / 2; c.S.fy = (hs[0].y + hs[1].y) / 2 - 0.75;
    for (let f = 0; f < settle; f++) { set(); c.S.pump = 0; step(1); }
  }
  // a fall after clips on a new route: caught, then Take and Lower to the ground
  async function fall(id = 'k41', i = 22) {
    fresh(); await enter(id); const y = wall(id).holds[i].pos.y, clips = M().walls.get(id).bolts.filter(b => !b.anchor && b.pos.y < y - 0.2).map(b => b.i); stance(id, i, clips);
    const out = window.__l1.fallNow(); step(90); const c = C(); c.S.pump = 50; document.getElementById('climbtake').click(); step(120); const take = r2((50 - c.pump) / 2);
    M().lower(); let n = 0; while (c.phase === 'lower' && n++ < 1500) step(1); step(60); return { id, clips: clips.length, ...out, takePerS: take, loweredS: r2(n / 60), end: c.phase, mode: G().modes.mode };
  }
  // anchor clip from hands on the top two holds sends the route and records it
  async function anchorReach(list = ids()) {
    const out = [];
    for (const id of list) { fresh(); await enter(id); const w = wall(id), n = w.holds.length, b = M().walls.get(id).bolts; stance(id, n - 1, b.filter(q => !q.anchor).map(q => q.i)); const can = C().lead.can; let sent = false;
      if (can) { M().startClip(); for (let f = 0; f < 200 && C().phase === 'climb'; f++) step(1); sent = C().last.complete?.id === id; }
      out.push({ id, can: !!can, anchor: !!can && !!b[can.i].anchor, d: r2(can?.d), sent }); leave(); }
    return { sent: out.filter(r => r.sent).length, of: out.length, bad: out.filter(r => !r.sent).map(r => r.id), maxShoulderM: Math.max(...out.map(r => r.d || 9)) };
  }
  // Nok: walking to a foot makes her walk there; she belays the climb from beside it; back at the Camp Pillar she walks home
  async function nok(id = 'k41') {
    fresh(); leave(); const g = G(), npc = g.npcs.byId.nok, r = route(id), home = [r2(npc.x), r2(npc.z)];
    g.teleport(0, 6, 0); step(10); const before = g.npcs.nokSpot.wall;
    g.teleport(r.marker.x + r.front.x * 2, r.marker.z + r.front.z * 2, 0); step(2); const target = g.npcs.nokSpot.wall, left = r2(g.npcs.nokSpot.left); let n = 0, maxStep = 0, jumps = 0, lx = npc.x, lz = npc.z;
    while (g.npcs.nokSpot.left > 0.01 && n < 3600) { step(1); n++; const s = Math.hypot(npc.x - lx, npc.z - lz); maxStep = Math.max(maxStep, s); if (s > 0.2) jumps++; lx = npc.x; lz = npc.z; }
    const walkS = r2(n / 60), offSpot = r2(Math.hypot(npc.x - r.belay.x, npc.z - r.belay.z)), fromMarker = r2(Math.hypot(npc.x - r.marker.x, npc.z - r.marker.z));
    await enter(id); stance(id, 12, [0, 1]); step(30); const w = wall(id), rope = M().rope.pts.at(-1).p, ropeToNok = r2(Math.hypot(rope.x - npc.x, rope.z - npc.z)), facing = r2(Math.cos(npc.yaw - Math.atan2(w.surf(0, 2, { p: V(), n: V(), t: V() }).p.x - npc.x, r.pos[1] - npc.z)));
    leave();
    // a climb started while she is far away: she is brought close
    g.teleport(0, 6, 0); const lb = g.leads[0]; g.teleport(lb.marker.x, lb.marker.z, 0); step(1800); const atHome = [r2(npc.x), r2(npc.z)];
    toFoot(r, 1); g.modes.enterClimb(id); step(2); const leftAtStart = r2(g.npcs.nokSpot.left); step(90); const leftAfter = r2(g.npcs.nokSpot.left); leave();
    g.teleport(lb.marker.x, lb.marker.z, 0); step(1800); const back = { wall: g.npcs.nokSpot.wall, at: [r2(npc.x), r2(npc.z)] };
    return { home, before, target, wayM: left, walkS, jumps, maxStepM: r2(maxStep), offSpot, fromMarker, ropeToNok, atHome, farStart: { leftAtStart, leftAfter }, back };
  }
  async function signJournal(id = 'k149a') {
    fresh(); leave(); const g = G(), r = route(id), f = K().faces.find(q => q.id === r.karst);
    g.teleport(r.marker.x + r.front.x * 3.5, r.marker.z + r.front.z * 3.5, Math.atan2(-r.front.x, -r.front.z)); g.cam.st.yaw = Math.atan2(-r.front.x, -r.front.z); step(60);
    const lb = document.querySelector('.routesign'), sign = lb && lb.style.display !== 'none' ? lb.innerText : null;
    g.journal.show(); const jb = g.journal.el; jb.querySelector('.mp-hub').dispatchEvent(new MouseEvent('click', { bubbles: true })); step(1);
    const rows = [...jb.querySelectorAll('.row')].map(e => e.innerText.replace(/\s+/g, ' ')); const mine = rows.findIndex(t => t.includes(r.name) || t.includes(r.nameTh));
    jb.querySelectorAll('.row')[mine]?.click(); step(1); const dots = jb.querySelectorAll('.jt .ends').length; g.journal.hide();
    return { face: f.id, sign, rows: rows.length, karstRows: rows.filter(t => K().routes.some(q => t.includes(q.grade))).length, mine: rows[mine], topo: dots };
  }
  // the same layout every load: a hash of every route's data (compare two page loads)
  function seed() { const s = JSON.stringify(K().routes.map(r => [r.id, r.name, r.grade, r.pos.map(r2), r2(r.base), r.holds, r.bolts, r.anchor, r2(r.marker.x), r2(r.marker.z)])); let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return { hash: (h >>> 0).toString(16), bytes: s.length }; }
  const shot = () => { const g = G(), r = g.renderer; r.info.reset(); r.render(g.scene, g.camera); return [r.info.render.triangles + 2, r.info.render.calls]; };
  // L3: standing at route feet (all faces around already built, yaw sweep) and while climbing the highest routes
  async function budget(n = 20, climbList) {
    fresh(); leave(); const g = G(); for (const r of K().routes) toFoot(r, 3);   // everything built: the worst case
    const feet = []; for (const r of K().routes) { let max = 0, calls = 0, at = 0; for (let i = 0; i < n; i++) { const yaw = i / n * Math.PI * 2; g.teleport(r.marker.x, r.marker.z, 0); g.cam.st.yaw = yaw; step(24); const [t, c] = shot(); if (t > max) { max = t; at = r2(yaw); } calls = Math.max(calls, c); } feet.push({ id: r.id, tris: max, calls, yaw: at }); }
    const tall = climbList || [...K().routes].sort((a, b) => b.anchor[1] - a.anchor[1]).slice(0, 3).map(r => r.id), climbs = [];
    for (const id of tall) { let max = 0, calls = 0, k = 0, hi = 0; const orig = g.step; g.step = (m = 1, dt = 1 / 60) => { for (let i = 0; i < m; i++) { orig(1, dt); if (++k % 10 === 0 && g.modes.mode === 'climb') { const [t, c] = shot(); max = Math.max(max, t); calls = Math.max(calls, c); hi = Math.max(hi, C().pose.hips.y - route(id).base); } } };
      const res = await climbOnce(id, 'practised', {}); await enter(id); const w = wall(id), cl = M().walls.get(id).bolts.filter(b => !b.anchor).map(b => b.i); stance(id, w.holds.length - 3, cl); window.__l1.fallNow(); step(90); M().lower(); step(600); g.step = orig; leave(); climbs.push({ id, tris: max, calls, hipsUpM: r2(hi), done: res.done }); }
    const worst = a => ({ tris: Math.max(...a.map(r => r.tris)), calls: Math.max(...a.map(r => r.calls)) });
    return { feet: worst(feet), busiestFeet: feet.sort((a, b) => b.tris - a.tris).slice(0, 5), mostCalls: [...feet].sort((a, b) => b.calls - a.calls)[0], climbing: worst(climbs), climbs };
  }
  // hands on holds i-1 / i with the draws below clipped, for the screenshots
  async function show(id, i, clipped = true) { fresh(); await enter(id); const y = wall(id).holds[i].pos.y; stance(id, i, clipped ? M().walls.get(id).bolts.filter(b => !b.anchor && b.pos.y < y).map(b => b.i) : [], 90); step(60); return C().lead.height; }
  window.__l1b = { data, walkable, routes, drive, climbOnce, fall, anchorReach, nok, signJournal, seed, budget, show, enter, toFoot, stance };
})();
