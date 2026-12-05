// L6 Drip Cave roof lines (browser, ?debug; after climbDriver, l1Checks, l1bChecks, l1cChecks).
// await __l6.data() | .drive(preset, practised?) | .clipRoof() | .anchor() | .falls() | .take() | .lower() | .nok() | .camera() | .fixed() | .project() | .shade() | .budget() | .show(what, id)
(() => {
  const G = () => window.__game, C = () => G().climb, M = () => C().leadMode, L = () => M().L, step = (n = 1) => G().step(n, 1 / 60), SIDES = ['L', 'R'];
  const r2 = v => (v == null ? v : +v.toFixed(2)), V = () => new (G().THREE.Vector3)(), IDS = ['drip-r1', 'drip-r2'];
  const fresh = (extra = {}) => window.__l1.fresh({ proj: {}, ...extra });
  const leave = () => { if (G().inspect.S.on) G().inspect.exit(); window.__l1.leave(); };
  const place = (id = 'drip') => { if (G().place.id !== id) { leave(); G().goTo(id); step(5); } };
  const route = id => { place(); return G().place.cave.routes.find(r => r.id === id); }, wall = id => C().walls[id], bolts = id => M().walls.get(id).bolts;
  const toFoot = (id, n = 40) => { const g = G(), r = route(id); g.teleport(r.marker.x, r.marker.z, Math.PI); g.cam.st.yaw = Math.PI; step(n); return r; };
  async function enter(id) { leave(); place(); toFoot(id); G().modes.enterClimb(id); for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1); delete C().last.complete; delete C().last.hang; delete C().last.lowered; if (C().phase !== 'climb') throw new Error('no climb ' + id); }
  const stance = (id, i, clips, settle = 90) => window.__l1b.stance(id, i, clips, settle);
  const dropHands = () => window.__l1.dropHands();
  const grips = () => SIDES.filter(k => ['grip', 'snap'].includes(C().hands[k].state));
  const full = id => ({ [id]: Object.fromEntries(route(id).holds.map(h => [h.i, 9])) });
  const angleOf = (id, s) => wall(id).b.dev.angle(s);
  const clipsBelow = (id, i) => bolts(id).filter(b => !b.anchor && b.y < wall(id).holds[i].y - 0.1).map(b => b.i);
  const roofHolds = (id, min = 75) => wall(id).holds.filter(h => h.i > 2 && angleOf(id, h.y) >= min).map(h => h.i);
  const JOINTS = ['head', 'chest', 'hips', 'lHand', 'rHand', 'lFoot', 'rFoot', 'lKnee', 'rKnee', 'lEl', 'rEl'];
  const clear = id => { const w = wall(id), o = { p: V(), n: V(), t: V() }; let min = 9, at = null; for (const j of JOINTS) { const d = w.clearance(C().pose[j], o); if (d < min) { min = d; at = j; } } return { min, at, hips: w.clearance(C().pose.hips, o) }; };
  const runOut = (n = 3000) => { for (let f = 0; f < n && C().phase !== 'idle'; f++) { if (C().phase === 'climb' && C().lead?.hang) M().lower(); else if (C().phase === 'climb') dropHands(); step(1); } leave(); };

  function data() {
    place(); return IDS.map(id => {
      const r = route(id), w = wall(id), b = bolts(id), pt = q => w.surf(q.u, q.y, { p: V(), n: V(), t: V() }).p.clone(), floor = w.base.y + 0.15, gaps = b.slice(1).map((q, i) => pt(q).distanceTo(pt(b[i]))), hs = w.holds;
      const d = (a, c) => w.gripPos(a, 0, V()).distanceTo(w.gripPos(c, 0, V())); let far = 0; for (let i = 2; i < hs.length; i++) far = Math.max(far, d(hs[i], hs[i - 1]), d(hs[i], hs[i - 2]));
      const anchor = b.at(-1), prof = [1.5, 3, 5, 7, 8.4, 9.5, 10.6, 12, r.anchor[1]].map(s => [r2(s), Math.round(angleOf(id, s))]);
      return { id, name: r.name, th: r.nameTh, grade: r.grade, alongM: r2(r.anchor[1] - 0.15), risesM: r2(anchor.pos.y - floor), reachesOutM: r2(pt(anchor).z - pt(b[0]).z), startAngle: Math.round(angleOf(id, 1.5)), endAngle: Math.round(angleOf(id, r.anchor[1])), roofM: r2(r.anchor[1] - r.roofFrom), profile: prof, bolts: b.length - 1, boltsUnderRoof: b.filter(q => angleOf(id, q.y) >= 75).length, firstBoltM: r2(b[0].pos.y - floor), gapM: [r2(Math.min(...gaps)), r2(Math.max(...gaps))], anchorTwo: anchor.anchor, holds: hs.length, slopers: hs.filter(h => h.type === 'sloper').length, maxMoveM: r2(far), anchorFromTopGripM: r2(anchor.pos.distanceTo(w.gripPos(hs.at(-1), 0, V()))) };
    });
  }
  // a whole line by real drags, clipping from a good stance, then the lower
  async function climbOnce(id, preset) {
    await enter(id); const c = C(), log = new Set(), r = route(id), info = {};
    const clipNow = () => { for (let t = 0; t < 2; t++) { const q = c.lead?.can; if (!q || c.phase !== 'climb') return; const keep = c.hands[q.k === 'L' ? 'R' : 'L'].hold?.type; if (!['jug', 'tufa', 'pocket'].includes(keep) && !L().bolts[q.i].anchor) return; log.add(q.i); M().startClip(); for (let f = 0; f < 120 && L()?.clip; f++) step(1); if (!c.last.complete) step(20); } };
    // a patient climber: on a two-jug rest it stays until the core is back too (it is spent three and a half times as fast under a roof)
    const wait = () => { let f = 0; while (c.rest && (c.core < 80 || c.pump > 15) && f < 1500) { step(1); f++; } info.restS = r2((info.restS || 0) + f / 60); };
    const before = () => { if (c.rest) { wait(); clipNow(); wait(); } else clipNow(); };
    const res = await window.__climbDriver.run(id, { preset, before, atTop: () => { step(20); clipNow(); } });
    const done = !!c.last.complete; runOut();
    return { id, grade: r.grade, preset, done, fail: res.fail, moves: res.moves, retries: res.retries, holds: r.holds.length, clips: `${log.size}/${r.nBolts + 1}`, peak: res.peak, pops: res.pops, core: res.core, coreMin: res.coreMin, style: c.last.complete?.style, lowered: c.last.lowered && { fromSpotM: r2(c.last.lowered.fromSpot), minClearM: r2(c.last.lowered.minClear) }, ...info };
  }
  async function drive(preset = 'average', practised = false, list = IDS) {
    const out = [];
    for (const id of list) { fresh(practised ? { mastery: full(id), attempts: { [id]: 4 } } : {}); out.push({ practised, ...await climbOnce(id, preset) }); }
    return { done: out.filter(r => r.done).length, of: out.length, rows: out };
  }
  // the HUD over both lines climbed by the practised driver: the gauges never over the climber or a hold, hint / rope word / chip never over a hold
  async function overlap(list = IDS) {
    const out = [];
    for (const id of list) {
      fresh({ mastery: full(id), attempts: { [id]: 4 } }); const hits = { hint: 0, rope: 0, chip: 0 };
      const g1 = await window.__gauge.watch(id, async () => {
        const g = G(), inner = g.step; let n = 0;
        g.step = (m = 1, dt = 1 / 60) => { for (let i = 0; i < m; i++) { inner(1, dt); if (++n % 3 || C().phase !== 'climb') continue; const hr = window.__g7.holdRects(); for (const [k, el] of [['hint', 'climbhint'], ['rope', 'rope'], ['chip', 'climbchip']]) { const e = window.__g7.el(el); if (e && hr.some(h => Math.min(e[2], h.r[2]) - Math.max(e[0], h.r[0]) > 0.7 && Math.min(e[3], h.r[3]) - Math.max(e[1], h.r[1]) > 0.7)) hits[k]++; } } };
        try { return await climbOnce(id, 'practised'); } finally { g.step = inner; }
      });
      out.push({ id, done: g1.done, samples: g1.samples, gaugeOverClimber: g1.over, gaugeOverHold: g1.holdOver, hudOverHold: hits, err: g1.err });
    }
    return { size: [innerWidth, innerHeight], out };
  }
  // under the roof: from hands on holds i-1 and i, every roof draw is clipped by a free hand within 0.6 m of it
  async function clipRoof(list = IDS) {
    const out = [];
    for (const id of list) {
      fresh(); place(); const rows = [], b = bolts(id);
      for (const q of b.filter(q => angleOf(id, q.y) >= 75 && !q.anchor)) {
        let got = null;
        for (const h of wall(id).holds) { if (h.i < 3 || Math.abs(h.y - q.y) > 0.9) continue; await enter(id); stance(id, h.i, b.filter(x => x.i < q.i).map(x => x.i), 60); const can = C().lead.can; if (can && can.i === q.i) { const clipPhase = (M().startClip(), step(20), !!L().clip), mid = clear(id); for (let f = 0; f < 120 && L().clip; f++) step(1); got = { hold: h.i, shoulderM: r2(can.d), clipping: clipPhase, clipped: L().clipped.includes(q.i), stayedOn: C().phase === 'climb', hands: grips().length, clearM: r2(mid.min) }; break; } }
        rows.push({ bolt: q.i, angle: Math.round(angleOf(id, q.y)), ...(got || { none: true }) });
      }
      out.push({ id, rows, pass: rows.every(r => r.clipped && r.shoulderM <= 0.6 && r.stayedOn) }); leave();
    }
    return { out, pass: out.every(o => o.pass) };
  }
  async function anchor(list = IDS) {
    const out = [];
    for (const id of list) { fresh(); await enter(id); const n = wall(id).holds.length, b = bolts(id); stance(id, n - 1, b.filter(q => !q.anchor).map(q => q.i)); const can = C().lead.can; let sent = false; if (can) { M().startClip(); for (let f = 0; f < 200 && !C().last.complete; f++) step(1); sent = C().last.complete?.id === id; } out.push({ id, can: !!can, anchor: !!can && b[can.i].anchor, shoulderM: r2(can?.d), sent, then: C().phase }); runOut(); }
    return { out, pass: out.every(o => o.sent && o.anchor) };
  }
  // let go at hold i with the draws below clipped: watch the catch and the hang, with every joint's clearance from the rock
  function fallNow(id) {
    const y0 = C().pose.hips.y, x0 = C().pose.hips.clone(); dropHands(); let n = 0, caught = false, min = 9, at = null, hipsMin = 9, floorMin = 9, swingZ = [], hit = 0;
    for (; n < 600; n++) {
      step(1); if (C().phase === 'catch') caught = true; if (!caught) continue;
      const k = clear(id); if (n > 3) { if (k.min < min) { min = k.min; at = k.at; } hipsMin = Math.min(hipsMin, k.hips); if (k.hips < 0.3) hit++; }
      floorMin = Math.min(floorMin, C().pose.hips.y - wall(id).floor(C().pose.hips.x, C().pose.hips.z)); swingZ.push(C().pose.hips.z);
      if (C().phase === 'climb' && n > 420) break;
    }
    const h = C().last.hang; let turns = 0; for (let i = 2; i < swingZ.length; i++) if ((swingZ[i] - swingZ[i - 1]) * (swingZ[i - 1] - swingZ[i - 2]) < -1e-8) turns++;
    return { caught, hang: !!C().lead?.hang, air: M().air, aboveClipM: r2(h?.above), droppedM: r2(h && y0 - h.y), hipsFromRockM: r2(h?.rock), belowDrawM: r2(h?.belowDraw), minHipsRockM: r2(hipsMin), minJointRockM: r2(min), minJoint: at, lowestOverFloorM: r2(floorMin), guardSteps: h?.guarded, swingRangeM: r2(Math.max(...swingZ) - Math.min(...swingZ)), swingTurns: turns, movedOutM: r2(Math.max(...swingZ) - x0.z) };
  }
  async function falls(list = IDS) {
    const out = [];
    for (const id of list) {
      fresh(); place(); const hs = wall(id).holds, low = hs.filter(h => h.y > 4.5 && angleOf(id, h.y) < 45).map(h => h.i), roof = roofHolds(id), picks = [low[0], low[Math.floor(low.length / 2)], low.at(-1), roof[0], roof[Math.floor(roof.length / 3)], roof[Math.floor(roof.length * 2 / 3)], roof.at(-1)];
      for (const i of picks) {
        for (const skip of [0, 1]) {
          await enter(id); let clips = clipsBelow(id, i); if (skip) clips = clips.slice(0, -1); if (!clips.length) continue; stance(id, i, clips, 60);
          out.push({ id, hold: i, angle: Math.round(angleOf(id, hs[i].y)), clips: clips.length, skipped: skip, ...fallNow(id) }); leave();
        }
      }
    }
    const bad = out.filter(r => !r.caught || !r.hang || !r.air || r.minHipsRockM < 0.3 || r.lowestOverFloorM < 0.6);
    return { n: out.length, bad: bad.length, minHipsRockM: Math.min(...out.map(r => r.minHipsRockM)), minJointRockM: Math.min(...out.map(r => r.minJointRockM)), lowestOverFloorM: Math.min(...out.map(r => r.lowestOverFloorM)), guarded: out.filter(r => r.guardSteps).length, rows: out };
  }
  // fall under the roof, Take (hauled back to the rock under the draw), grab on again
  async function take(id = IDS[0]) {
    fresh(); await enter(id); const roof = roofHolds(id), i = roof[Math.floor(roof.length / 2)]; stance(id, i, clipsBelow(id, i), 60); fallNow(id); const c = C(), a0 = clear(id).hips; c.S.pump = 60; const btn = document.getElementById('climbtake'), shown = btn.style.display !== 'none'; btn.click(); step(150);
    const out = { shown, airBefore: true, airAfter: M().air, fromRockM: [r2(a0), r2(clear(id).hips)], pump: r2(c.pump), hang: !!c.lead?.hang };
    const w = wall(id), o = { mouse: false, pxPerFrame: 8, settle: 10 }, sh = c.pose.chest, near = w.holds.map(h => [h.i, w.gripPos(h, 0, V()).distanceTo(sh)]).filter(q => q[1] < 0.8).map(q => q[0]).sort((a, b) => b - a);
    out.inReach = near.length; const got = [];
    for (const [k, j] of [['L', near[0]], ['R', near[1]]]) { const ok = await window.__climbDriver.dragTo(k, () => { const v = c.holdScreen(j, 0); return [v.x, v.y]; }, 0, { ...o }); got.push([k, j, ok]); }
    step(90); out.grab = got; out.back = { grips: grips().length, hang: !!c.lead?.hang, air: M().air, phase: c.phase }; runOut(); return out;
  }
  // fall from the roof, then Lower: out in space, Nok swings you to the ground spot
  async function lower(list = IDS) {
    const out = [];
    for (const id of list) {
      for (const how of ['fall', 'anchor']) {
        fresh(); await enter(id); const w = wall(id), r = route(id), nok = G().npcs.byId.nok;
        if (how === 'fall') { const roof = roofHolds(id), i = roof.at(-3); stance(id, i, clipsBelow(id, i), 60); fallNow(id); M().lower(); }
        else { const n = w.holds.length; stance(id, n - 1, bolts(id).filter(q => !q.anchor).map(q => q.i)); M().startClip(); for (let f = 0; f < 200 && C().phase !== 'lower'; f++) step(1); }
        let n = 0, min = 9, hipsMin = 9, steer = 0, haulBack = 0, lines = new Set(), air = null, y0 = C().pose.hips.y, maxStep = 0, last = C().pose.hips.clone(), endAt = null;
        while (C().phase === 'lower' && n++ < 2400) {
          step(1); const k = clear(id); min = Math.min(min, k.min); hipsMin = Math.min(hipsMin, k.hips); steer = Math.max(steer, L()?.steer || 0); if (L()?.line) lines.add(L().line.key);
          maxStep = Math.max(maxStep, C().pose.hips.distanceTo(last)); last.copy(C().pose.hips); if (n === 150) air = r2(k.hips);
          haulBack = Math.max(haulBack, (nok.pose.hips.z - nok.pose.chest.z) * Math.cos(nok.yaw) * -1);
          endAt = C().pose.hips.clone();
        }
        const lw = C().last.lowered; for (let f = 0; f < 300 && C().phase !== 'idle'; f++) step(1); step(30);
        out.push({ id, from: how, startHeightM: r2(y0 - w.base.y), seconds: r2(n / 60), inSpaceRockM: air, swungAcrossM: r2(lw?.swung), endFromSpotM: r2(lw?.fromSpot), endHipsOverFloorM: r2(lw?.y), minHipsRockM: r2(hipsMin), minJointRockM: r2(min), maxFrameStepM: r2(maxStep), nokHaul: r2(steer), lines: [...lines], endFromMarkerM: r2(endAt && Math.hypot(endAt.x - r.marker.x, endAt.z - r.marker.z)), mode: G().modes.mode, heroFromMarkerM: r2(Math.hypot(G().state.x - r.marker.x, G().state.z - r.marker.z)) });
        leave();
      }
    }
    return { out, pass: out.every(o => o.mode === 'walk' && o.endFromSpotM < 0.2 && o.nokHaul > 0.9 && o.minHipsRockM > 0.3 && o.lines.includes('steer')) };
  }
  // Nok in the cave: waits, walks to a marker's belay spot, holds the rope, and is back in the camp afterwards
  async function nok() {
    leave(); place('hub'); const n = G().npcs.byId.nok, was = [r2(n.x), r2(n.z)], cols = G().colliders.length; place(); step(2); const out = { camp: was, wait: [r2(n.x), r2(n.z)] };
    for (const id of IDS) { const r = toFoot(id, 2); let f = 0; while (G().npcs.nokSpot.left > 0.01 && f++ < 1200) step(1); step(30); out[id] = { walkS: r2(f / 60), offBelayM: r2(Math.hypot(n.x - r.belay.x, n.z - r.belay.z)), fromMarkerM: r2(Math.hypot(n.x - r.marker.x, n.z - r.marker.z)) }; }
    await enter(IDS[1]); stance(IDS[1], 12, [0, 1], 60); step(60); const end = M().rope.pts.at(-1).p; out.belaying = { ropeToNokM: r2(Math.hypot(end.x - n.x, end.z - n.z)) }; runOut(); G().goTo('hub');
    out.back = [r2(n.x), r2(n.z)]; step(5); out.collidersCamp = [cols, G().colliders.length]; step(5); const w2 = [r2(n.x), r2(n.z)]; place(); G().goTo('hub'); out.again = [w2, [r2(n.x), r2(n.z)], G().colliders.length]; step(5);
    const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05; out.pass = same(out.back, was) && same(out.again[1], w2) && cols === out.again[2] && IDS.every(id => out[id].offBelayM < 0.1) && out.belaying.ropeToNokM < 0.6; return out;
  }
  // under the roof (and hanging in the air after a fall): head, hands, hips and the next draw are in the picture
  function framed(id) {
    const g = G(), pts = M().frame(), names = ['head', 'hips', 'handL', 'handR', 'nextBolt']; let worst = 9, who = null;
    pts.forEach((p, i) => { const s = g.worldToScreen(p, g.camera), d = Math.min(s.x / innerWidth, 1 - s.x / innerWidth, s.y / innerHeight, 1 - s.y / innerHeight); if (d < worst) { worst = d; who = names[i]; } });
    const cam = g.camera.position, o = { p: V(), n: V(), t: V() }, camRock = wall(id).clearance(cam, o), bolt = pts[4] ? (() => { const d = pts[4].clone().sub(cam), len = d.length(), ray = new g.THREE.Raycaster(cam.clone(), d.normalize(), 0.05, len - 0.12); const hit = ray.intersectObject(route(id).mesh, false)[0]; return hit ? 'behind rock' : 'seen'; })() : null;
    // the next draw against the climber's body on screen (px from the nearest of head / chest / hips and the middle of the back)
    let past = null; if (pts[4]) { const q = g.worldToScreen(pts[4], g.camera).clone(), P = C().pose, mid = P.chest.clone().lerp(P.hips, 0.5); past = Math.round(Math.min(...[P.head, P.chest, P.hips, mid].map(p => g.worldToScreen(p, g.camera).distanceTo(q)))); }
    return { boltPastBodyPx: past, margin: r2(worst), worst: who, camRockM: r2(camRock), camOverFloorM: r2(cam.y - g.groundHeight(cam.x, cam.z)), nextBolt: bolt, distM: r2(cam.distanceTo(C().pose.hips)) };
  }
  async function camera(list = IDS) {
    const out = [];
    for (const id of list) {
      fresh(); place(); const roof = wall(id).holds.filter(h => angleOf(id, h.y) >= 65).map(h => h.i), all = [8, 14, ...roof.filter((_, k) => k % 2 === 0), roof.at(-1)];
      for (const i of all) { await enter(id); stance(id, i, clipsBelow(id, i), 150); out.push({ id, hold: i, angle: Math.round(angleOf(id, wall(id).holds[i].y)), ...framed(id) }); leave(); }
      await enter(id); const i = roof[Math.floor(roof.length / 2)]; stance(id, i, clipsBelow(id, i), 60); fallNow(id); step(60); out.push({ id, hold: i, angle: 'air', ...framed(id) }); runOut();
    }
    const bad = out.filter(r => r.margin < 0.02);
    return { size: [innerWidth, innerHeight], n: out.length, outOfFrame: bad.length, minMargin: Math.min(...out.map(r => r.margin)), boltHidden: out.filter(r => r.nextBolt === 'behind rock').length, boltOnBody: out.filter(r => r.boltPastBodyPx !== null && r.boltPastBodyPx !== undefined && r.boltPastBodyPx < Math.min(innerWidth, innerHeight) * 0.05).length, rows: out };
  }
  // L1c: walking all round the cave, none of its fixed meshes is shown, hidden, rebuilt or uploaded again
  function fixed() {
    leave(); place(); fresh(); const g = G(), all = () => { const o = []; g.place.sector.group.traverse(m => { if (m.isMesh) o.push(m); }); return o; };
    const watched = all().filter(m => /^(rock-|karst-|act-|bolts-)/.test(m.name) || m.geometry.attributes.fc);
    const big = all().filter(m => /^(rock-|karst-)/.test(m.name)), shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const state = o => [shown(o), o.geometry.uuid, o.geometry.drawRange.count, o.geometry.index?.version ?? 0, Object.values(o.geometry.attributes).reduce((a, k) => a + k.version, 0)].join();
    step(2); g.draw(); const was = new Map(big.map(m => [m, state(m)])), n0 = all().length; let changes = 0, frames = 0, tris = 0, calls = 0, worstMs = 0, at = null;
    for (let x = -15; x <= 4; x += 0.8) for (const z of [-14, -12, -9, -6, -2]) for (let k = 0; k < 4; k++) { const yaw = k * Math.PI / 2 + 0.3; g.teleport(x, z, yaw); g.cam.st.yaw = yaw; const t0 = performance.now(); step(1); g.draw(); worstMs = Math.max(worstMs, performance.now() - t0); frames++; if (g.stats.tris > tris) { tris = g.stats.tris; at = [r2(x), z, r2(yaw)]; } calls = Math.max(calls, g.stats.calls); for (const [m, s] of was) if (state(m) !== s) { changes++; was.set(m, state(m)); } if (g.place.id !== 'drip') throw new Error('left the cave'); }
    return { frames, watched: big.map(m => m.name), meshes: [n0, all().length], changes, frameTrisMax: tris, trisAt: at, frameCallsMax: calls, worstFrameMs: r2(worstMs), pass: !changes && n0 === all().length };
  }
  // P1: Start here on a roof line hangs at the draw below the chosen hold
  async function project(list = IDS) {
    const out = [];
    for (const id of list) {
      leave(); place(); fresh({ mastery: full(id), attempts: { [id]: 3 } }); toFoot(id); G().inspect.enter(id); step(30); const spots = G().inspect.S.spots.slice(), from = spots.at(-1), entered = G().inspect.startAt(from); step(60);
      const c = C(), w = wall(id), H = w.holds[from], b = bolts(id)[c.last.hung?.clip]; const o = { id, spots, from, angle: Math.round(angleOf(id, H.y)), entered, phase: c.phase, hang: !!c.lead?.hang, air: M().air, clipped: L()?.clipped.length, boltUnderHold: b && b.y <= H.y, hipsFromRockM: r2(clear(id).hips), holdFromChestM: r2(w.gripPos(H, 0, V()).distanceTo(c.pose.chest)), cam: framed(id) };
      const near = w.holds.map(h => [h.i, w.gripPos(h, 0, V()).distanceTo(c.pose.chest)]).filter(q => q[1] < 0.8 && q[0] <= from + 1).map(q => q[0]).sort((a, z) => z - a), got = [];
      for (const [k, j] of [['L', near[0]], ['R', near[1]]]) got.push(await window.__climbDriver.dragTo(k, () => { const v = c.holdScreen(j, 0); return [v.x, v.y]; }, 0, { mouse: false, pxPerFrame: 8, settle: 10 }));
      step(60); o.grab = { near: near.slice(0, 2), got, grips: grips().length, hang: !!c.lead?.hang, sentSection: c.section }; out.push(o); runOut();
    }
    return { out, pass: out.every(o => o.entered && o.hang && !o.air && o.boltUnderHold && o.grab.got.some(Boolean)) };
  }
  async function shade() {
    const { shaded, wallF, friction } = await import('/src/world/conditions.js'); place(); G().cond.fix?.(null); return IDS.map(id => ({ id, shade: shaded(wall(id)), f: r2(wallF(wall(id))), shadeNow: r2(G().cond.now(true).f), sunNow: r2(G().cond.now().f) }));
  }
  // draw calls / triangles: the sector measure (L3, scene render), the real frame (post and shadows) on foot at the lines, and while looking at / climbing them
  async function budget() {
    leave(); fresh(); const sector = window.__g6b.budget().drip; place(); const g = G(), out = { sector }, shot = () => { g.renderer.info.reset(); g.renderer.render(g.scene, g.camera); return [g.renderer.info.render.calls, g.renderer.info.render.triangles + 2]; };
    for (const id of IDS) {
      const r = toFoot(id); let c = 0, t = 0; for (let i = 0; i < 16; i++) { g.cam.st.yaw = i / 16 * Math.PI * 2; step(15); const [a, b] = shot(); c = Math.max(c, a); t = Math.max(t, b); }
      const m = { foot: [c, t] }; g.teleport(r.marker.x, r.marker.z, Math.PI); g.cam.st.yaw = Math.PI; step(30); g.draw(); m.footFrame = [g.stats.calls, g.stats.tris];
      fresh({ mastery: full(id) }); g.inspect.enter(id); step(90); g.draw(); m.look = shot(); m.lookFrame = [g.stats.calls, g.stats.tris]; g.inspect.exit(); step(5);
      await enter(id); const hs = wall(id).holds; let cc = [0, 0], cf = [0, 0]; for (let i = 3; i < hs.length; i += 5) { stance(id, i, clipsBelow(id, i), 45); const s = shot(); cc = [Math.max(cc[0], s[0]), Math.max(cc[1], s[1])]; g.draw(); cf = [Math.max(cf[0], g.stats.calls), Math.max(cf[1], g.stats.tris)]; }
      m.climb = cc; m.climbFrame = cf; out[id] = m; runOut(); fresh();
    }
    return out;
  }
  // pictures: 'cave' (the lines from the clearing) | 'clip' (clipping under the roof) | 'swing' (after a fall) | 'lip' (at the anchor) | 'lower' | 'look'
  async function show(what = 'cave', id = IDS[0], lng = 'en') {
    const { setLang } = await import('/src/data/lang.js'); setLang(lng); leave(); place(); fresh({ mastery: full(id) }); const g = G(), w = wall(id), roof = roofHolds(id);
    if (what === 'cave') { g.teleport(-0.5, -6.5, 0); g.cam.st.yaw = Math.PI - 0.0; const yaw = Math.atan2(-6.5 + 0.5, -12 + 6.5); g.teleport(-0.5, -6.5, yaw); g.cam.st.yaw = yaw; g.cam.st.pitch = 0.25; step(90); return { what }; }
    if (what === 'look') { toFoot(id); g.inspect.enter(id); step(90); return { what }; }
    await enter(id); const b = bolts(id);
    if (what === 'clip') { const q = b.find(q => angleOf(id, q.y) >= 85 && !q.anchor); for (const h of w.holds) { if (h.i < 3 || Math.abs(h.y - q.y) > 0.9) continue; await enter(id); stance(id, h.i, b.filter(x => x.i < q.i).map(x => x.i), 150); if (C().lead.can?.i === q.i) { M().startClip(); step(44); return { what, hold: h.i, bolt: q.i }; } } }
    if (what === 'swing') { const i = roof[Math.floor(roof.length / 2)]; stance(id, i, clipsBelow(id, i), 90); dropHands(); step(150); return { what, hold: i, air: M().air }; }
    if (what === 'lip') { const n = w.holds.length; stance(id, n - 1, b.filter(q => !q.anchor).map(q => q.i), 150); return { what }; }
    if (what === 'lower') { const i = roof.at(-3); stance(id, i, clipsBelow(id, i), 60); dropHands(); step(300); M().lower(); for (let f = 0; f < 900 && !(L()?.steer > 0.9); f++) step(1); return { what, steer: L()?.steer }; }
    return { what };
  }
  window.__l6 = { data, drive, overlap, clipRoof, anchor, falls, take, lower, nok, camera, framed, fixed, project, shade, budget, show, enter, stance, fallNow, leave };
})();
