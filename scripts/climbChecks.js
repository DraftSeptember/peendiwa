// G2 criterion checks (browser, ?debug). Real PointerEvents only. await import('/scripts/climbDriver.js'); await import('/scripts/climbChecks.js');
// await __climbChecks.grips(20) | .displacement(20) | .twoPointers() | .falls(10)
(() => {
  const D = () => window.__climbDriver, G = () => window.__game, C = () => G().climb, step = n => G().step(n, 1 / 60), TH = () => G().THREE;
  const send = (type, o) => document.getElementById('c').dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, ...o }));
  async function enter(id) {
    const g = G(), b = g.boulders.find(q => q.id === id); if (C().phase !== 'idle') { C().S.phase = 'exit'; C().S.t = 1; step(30); }
    g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); step(30); g.modes.enterClimb(id); for (let i = 0; i < 240 && C().phase !== 'climb'; i++) step(1);
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  // pick up hand k, drag its aim to world point P (via screen), settle, release. returns grip result
  async function dragToWorld(k, P, o = {}) { return D().dragTo(k, () => { const v = G().worldToScreen(P, G().camera); return [v.x, v.y]; }, 0, { pxPerFrame: 14, settle: 20, ...o }); }   // screen target re-read every step (camera may still ease)
  async function regrip(k, i) { const c = C(); const v = c.holdScreen(i, 0); await D().dragTo(k, v.x, v.y, { pxPerFrame: 14, settle: 20 }); }

  // same metric as the game: the view ray through P meets the hold's depth plane; distance to the grip point in that plane
  const lat = (gp, P, n) => { const g = G(), T = TH(), v = g.worldToScreen(P, g.camera), ray = g.screenToRay(v.x, v.y, g.camera), pl = new T.Plane().setFromNormalAndCoplanarPoint(n, gp), hit = new T.Vector3(); return ray.intersectPlane(pl, hit) ? hit.distanceTo(gp) : 9; };
  const g0 = h => { const o = new (TH().Vector3)(); C().walls[C().id].gripPos(h, 0, o); return o; };
  async function grips(n = 20, id = 'easy', ia = 2, ib = 3) {
    await enter(id); const c = C(), w = c.walls[id], TH_ = TH(), res = { inside: 0, outside: 0, nIn: 0, nOut: 0, outInfo: [] };
    for (let t = 0; t < n; t++) {          // inside: P within 0.03..0.2 m of a hold's grip point that is itself within reach (0.78) of the shoulder, and P within reach too
      await enter(id); const stop = 2 + (t % 7); if (stop > 2) await D().run(id, { stop });   // a different stance each trial: climber is part-way up the route
      const k = t % 2 ? 'R' : 'L', sh = c.shoulder(k), cands = [], oh = c.hands[k === 'L' ? 'R' : 'L'];
      for (let hi = 0; hi < w.holds.length; hi++) { const g = new TH_.Vector3(); w.gripPos(w.holds[hi], 0, g); if (g.distanceTo(sh) <= 0.78 && !(oh.state === 'grip' && oh.hold === w.holds[hi] && oh.slot === 0)) cands.push(hi); }
      let P = null, hi = -1, r = 0;
      for (let tr = 0; tr < 60 && !P && cands.length; tr++) { hi = cands[Math.floor(Math.random() * cands.length)]; const h = w.holds[hi], q = new TH_.Vector3(); w.gripPos(h, 0, q); const a = rnd(0, Math.PI * 2); r = rnd(0.03, 0.2); q.addScaledVector(h.side, Math.cos(a) * r).addScaledVector(h.t, Math.sin(a) * r); if (q.distanceTo(sh) > 0.775) continue; const gg = new TH_.Vector3(); let nearest = true; for (const hd of w.holds) for (let sl = 0; sl < hd.slots.length; sl++) { if (hd === h && sl === 0) continue; if (oh.state === 'grip' && oh.hold === hd && oh.slot === sl) continue; w.gripPos(hd, sl, gg); if (lat(gg, q, hd.n) <= lat(g0(h), q, h.n) + 1e-3) nearest = false; } if (nearest) P = q; }
      if (!P) { res.skipIn = (res.skipIn || 0) + 1; continue; }
      const ok = await dragToWorld(k, P); res.nIn++; if (ok && c.hands[k].hold.i === hi) res.inside++; else (res.missIn ||= []).push({t, k, hi, type: w.holds[hi].type, r: +r.toFixed(3), shP: +P.distanceTo(c.shoulder(k)).toFixed(3), st: c.hands[k].state, hold: c.hands[k].hold?.i, handToP: +c.hands[k].pos.distanceTo(P).toFixed(3), phase: c.phase, other: c.hands[k === 'L' ? 'R' : 'L'].hold?.i});
    }
    for (let t = 0; t < n; t++) {          // outside: release >= 0.4 m from every hold, in 3D and in the game's own on-screen metric (past the largest grip radius, G13 0.34)
      await enter(id); { const stop = 2 + (t % 7); if (stop > 2) await D().run(id, { stop }); }
      const k = t % 2 ? 'R' : 'L', sh = c.shoulder(k), q = w.uy(sh), o = { p: new TH_.Vector3(), n: new TH_.Vector3(), t: new TH_.Vector3() };
      let P = null; for (let tr = 0; tr < 80 && !P; tr++) { const u = q.u + rnd(-0.6, 0.6), y = q.y + rnd(-0.1, 0.6); w.surf(u, y, o); const cand = o.p.clone().addScaledVector(o.n, 0.05); if (w.holds.every(hd => { const g = new TH_.Vector3(); for (let s = 0; s < hd.slots.length; s++) { w.gripPos(hd, s, g); if (g.distanceTo(cand) < 0.4 || lat(g, cand, hd.n) < 0.4) return false; } return true; }) && cand.distanceTo(sh) < 0.7) P = cand; }
      if (!P) { res.skipOut = (res.skipOut || 0) + 1; continue; }
      const ok = await dragToWorld(k, P); res.nOut++; if (ok) { res.outside++; res.outInfo.push(c.hands[k].hold.i); }
      await regrip(k, k === 'L' ? 0 : 1);
    }
    return res;
  }

  async function displacement(n = 20, id = 'easy') {
    await enter(id); const c = C(), out = []; let maxErr = 0;
    for (let t = 0; t < n; t++) {
      const k = t % 2 ? 'R' : 'L', id = 300 + t, sx = k === 'L' ? 300 : 880, sy = 400, dx = Math.round(rnd(-45, 45)), dy = Math.round(rnd(-50, 40));
      const before = c.handScreen(k).clone();
      send('pointerdown', { pointerId: id, pointerType: 'touch', clientX: sx, clientY: sy, button: 0, buttons: 1 }); step(2);
      const b0 = c.handScreen(k).clone(); let px = sx, py = sy; const N = Math.ceil(Math.hypot(dx, dy) / 6);
      for (let i = 1; i <= N; i++) { const nx = sx + dx * i / N, ny = sy + dy * i / N; send('pointermove', { pointerId: id, pointerType: 'touch', clientX: nx, clientY: ny, button: -1, buttons: 1 }); step(1); px = nx; py = ny; }
      step(25); const b1 = c.handScreen(k).clone(); const err = Math.hypot(b1.x - b0.x - dx, b1.y - b0.y - dy), lim = c.hands[k].aim.distanceTo(c.shoulder(k)) > 0.7 || c.hands[k].pos.distanceTo(c.hands[k].aim) > 0.02; maxErr = Math.max(maxErr, err); out.push([k, dx, dy, +(b1.x - b0.x).toFixed(1), +(b1.y - b0.y).toFixed(1), +err.toFixed(1), lim]);
      send('pointerup', { pointerId: id, pointerType: 'touch', clientX: px, clientY: py, button: 0, buttons: 0 }); step(15);
      await regrip(k, k === 'L' ? 0 : 1);
    }
    const free = out.filter(x => !x[6]), errs = free.map(x => x[5]).sort((a, b) => a - b); return { n, reachLimited: out.length - free.length, freeTrials: free.length, freeMax: errs[errs.length - 1], freeMedian: errs[errs.length >> 1], freeWithin12: errs.filter(e => e <= 12).length, allWithin12: out.filter(x => x[5] <= 12).length, worst: out.filter(x => x[5] > 12) };
  }

  async function twoPointers() {
    await enter('easy'); const c = C(), r = {};
    send('pointerdown', { pointerId: 401, pointerType: 'touch', clientX: 300, clientY: 400, button: 0, buttons: 1 });
    send('pointerdown', { pointerId: 402, pointerType: 'touch', clientX: 880, clientY: 400, button: 0, buttons: 1 }); step(2);
    const L0 = c.handScreen('L').clone(), R0 = c.handScreen('R').clone();
    for (let i = 1; i <= 6; i++) { send('pointermove', { pointerId: 401, pointerType: 'touch', clientX: 300 - 8 * i, clientY: 400 - 4 * i, button: -1, buttons: 1 }); send('pointermove', { pointerId: 402, pointerType: 'touch', clientX: 880 + 7 * i, clientY: 400 + 8 * i, button: -1, buttons: 1 }); step(1); }
    step(6); const L1 = c.handScreen('L'), R1 = c.handScreen('R');
    r.touch = { states: [c.hands.L.state, c.hands.R.state], dL: [+(L1.x - L0.x).toFixed(1), +(L1.y - L0.y).toFixed(1)], dR: [+(R1.x - R0.x).toFixed(1), +(R1.y - R0.y).toFixed(1)], pointerDelta: { L: [-48, -24], R: [42, 48] } };
    send('pointerup', { pointerId: 401, pointerType: 'touch', clientX: 252, clientY: 376, button: 0, buttons: 0 }); step(3); r.touch.afterLeftUp = [c.hands.L.state, c.hands.R.state];
    send('pointerup', { pointerId: 402, pointerType: 'touch', clientX: 920, clientY: 448, button: 0, buttons: 0 }); step(20);
    await enter('easy');
    // desktop mouse: LMB = left hand, RMB = right hand, chorded; contextmenu suppressed
    const cm = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.getElementById('c').dispatchEvent(cm); r.contextmenuPrevented = cm.defaultPrevented;
    const m = (type, bx, x, y, button) => send(type, { pointerId: 1, pointerType: 'mouse', clientX: x, clientY: y, button, buttons: bx });
    m('pointerdown', 1, 300, 400, 0); step(2); m('pointermove', 3, 300, 400, 2); step(2); r.mouseBoth = [c.hands.L.state, c.hands.R.state];
    const L2 = c.handScreen('L').clone(), R2 = c.handScreen('R').clone();
    for (let i = 1; i <= 6; i++) { m('pointermove', 3, 300 + 7 * i, 400 - 7 * i, -1); step(1); }
    step(6); const L3 = c.handScreen('L'), R3 = c.handScreen('R'); r.mouseMove = { expect: [42, -42], dL: [+(L3.x - L2.x).toFixed(1), +(L3.y - L2.y).toFixed(1)], dR: [+(R3.x - R2.x).toFixed(1), +(R3.y - R2.y).toFixed(1)] };
    m('pointermove', 2, 340, 360, -1); step(3); r.afterReleaseLMB = [c.hands.L.state, c.hands.R.state];   // LMB released: left hand lets go, right still dragged
    m('pointerup', 0, 340, 360, 2); step(20); r.afterAllUp = [c.hands.L.state, c.hands.R.state];
    return r;
  }

  // 10 falls: 5 by both hands off (real pointerdown on both halves, held), 5 by pump (hang on the wall until the hands pop)
  async function falls(n = 10) {
    const res = { runs: [], ok: 0 };
    for (let t = 0; t < n; t++) {
      const viaStamina = t % 2 === 1, id = viaStamina ? ['mid', 'hard'][(t >> 1) % 2] : ['easy', 'mid', 'hard'][(t >> 1) % 3], g = G(), c = C(), stopAt = viaStamina ? 4 + (t >> 1) % 2 : 2 + (t % 4) * 2;   // pump falls start from stances with no jug (one hand on a jug = shake out, never a fall)
      await enter(id); if (stopAt > 2) await D().run(id, { stop: Math.min(stopAt, c.holds.length - 1) });
      const w = c.walls[id], hold = { easy: 0, mid: 0, hard: 0 };
      if (!viaStamina) { send('pointerdown', { pointerId: 501, pointerType: 'touch', clientX: 300, clientY: 400, button: 0, buttons: 1 }); send('pointerdown', { pointerId: 502, pointerType: 'touch', clientX: 880, clientY: 400, button: 0, buttons: 1 }); for (const [pointerId, clientX] of [[501, 276], [502, 904]]) send('pointermove', { pointerId, pointerType: 'touch', clientX, clientY: 400, button: -1, buttons: 1 }); }   // G16a: the thumbs pull the hands off (two thumbs held still are a dyno charge)
      let f = 0, started = null, minAbove = 9, minClear = 9, finite = true, tEnd = null, maxJump = 0;
      const o = { p: new (TH().Vector3)(), n: new (TH().Vector3)(), t: new (TH().Vector3)() };
      for (f = 0; f < 4000 && tEnd === null; f++) {
        step(1);
        if (c.phase === 'fall' || c.phase === 'fallend') {
          if (started === null) started = f;
          for (const j of ['head', 'neck', 'chest', 'hips', 'tail', 'lSh', 'rSh', 'lEl', 'rEl', 'lHand', 'rHand', 'lKnee', 'rKnee', 'lFoot', 'rFoot']) {
            const p = c.pose[j]; if (!Number.isFinite(p.x + p.y + p.z)) finite = false;
            minAbove = Math.min(minAbove, p.y - w.floor(p.x, p.z));
            const q = w.uy(p); if (Math.abs(q.u) <= w.b.w / 2 && q.y > 0 && q.y < w.h) minClear = Math.min(minClear, w.clearance(p, o));
          }
        }
        if (started !== null && g.modes.mode === 'walk') tEnd = f;
      }
      if (send && !viaStamina) { send('pointerup', { pointerId: 501, pointerType: 'touch', clientX: 300, clientY: 400, button: 0, buttons: 0 }); send('pointerup', { pointerId: 502, pointerType: 'touch', clientX: 880, clientY: 400, button: 0, buttons: 0 }); }
      const dur = started !== null && tEnd !== null ? (tEnd - started) / 60 : null, run = { id, via: viaStamina ? 'pump' : 'hands-off', fell: started !== null, finite, minAboveFloor: +minAbove.toFixed(3), minClearRock: +minClear.toFixed(3), backToWalkSec: dur && +dur.toFixed(2), cause: c.last.fall };
      run.ok = run.fell && finite && minAbove >= -0.02 && minClear >= -0.06 && dur !== null && dur <= 3.5; if (run.ok) res.ok++; res.runs.push(run);
      step(30);
    }
    return res;
  }
  // contact: hand centre vs the drawn hold surface under it (ray along the hold normal, against the hold meshes). expect 0.03 above for every slot of every hold
  function contact() { const g = G(), T = TH(), rc = new T.Raycaster(), r = []; for (const id of ["easy", "mid", "hard"]) { const w = C().walls[id]; for (const h of w.holds) for (let s = 0; s < h.slots.length; s++) { const gp = new T.Vector3(); w.gripPos(h, s, gp); rc.set(gp.clone().addScaledVector(h.n, 0.4), h.n.clone().negate()); const hit = rc.intersectObject(w.holdMesh, false)[0]; r.push(hit ? +(gp.clone().sub(hit.point).dot(h.n)).toFixed(3) : null); } } const v = r.filter(x => x !== null); return { n: r.length, misses: r.length - v.length, min: Math.min(...v), max: Math.max(...v) }; }
  window.__climbChecks = { contact, grips, displacement, twoPointers, falls, enter };
})();
