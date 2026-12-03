// Climb logic: enter/exit, relative hand drag (pointer ids), grip/snap, body solve, pump + core (G12), fall, top-out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { makeWall } from './wall.js';
import { bodyJoints, limbs, footTarget, hipRoot, JK, SD } from './ik.js';
import { createClimbCam } from './climbCam.js';
import { createRagdoll } from './ragdoll.js';
import { createClimbUI } from '../ui/stamina.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { recordAttempt, recordTick, recordMastery, holdTiers, getTickMarks } from '../core/save.js';
import { screenToRay, worldToScreen } from '../render/lens.js';
import { JOINTS, newPose, OUTFITS } from '../char/rig.js';
import { toon } from '../render/toon.js';
import { breathe, rub } from '../audio.js';

const K = C.climb, P = K.pump, CO = K.core, M = K.mastery, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const SIDES = ['L', 'R'], isG = h => h.state === 'grip' || h.state === 'snap';
const reachSet = new Set(), A = { p: V(), n: V(), t: V() }, tmp = V(), tmp2 = V(), plane = new THREE.Plane(), hit = V();

export function createClimb({ boulders, groundHeight, hero, cam, say }) {
  const group = new THREE.Group(), walls = {}, camera = cam.camera, ccam = createClimbCam(camera);
  // walls come and go with the location: addWalls(list) -> {group, dispose()}
  function addWalls(list) {
    const g = new THREE.Group(), made = list.map(b => (walls[b.id] = makeWall(b, groundHeight)));
    made.forEach(w => g.add(w.group));
    if (list[0]?.sector) { // one mesh for all the pads of a sector
      const geos = made.map(w => { const m = w.pad.mesh; m.updateMatrix(); m.geometry.applyMatrix4(m.matrix); m.removeFromParent(); return m.geometry; });
      const pads = new THREE.Mesh(mergeGeometries(geos), toon('vc')); pads.castShadow = true; geos.forEach(q => q.dispose()); g.add(pads);
    }
    group.add(g);
    function dispose() {
      g.removeFromParent(); g.traverse(o => o.geometry?.dispose()); for (const w of made) delete walls[w.id];
      if (made.includes(S.wall)) { if (S.phase !== 'idle') { S.phase = 'idle'; modes.setMode('walk'); ui.show(false); ui.fade(false); ring.visible = false; } S.wall = null; S.id = null; S.rd = null; for (const k of SIDES) { S.hands[k].hold = S.hands[k].cand = null; S.feet[k].hold = S.feet[k].cur = null; } }
    }
    return { group: g, dispose };
  }
  const first = addWalls(boulders);
  const ui = createClimbUI({ onBack: () => back(), onChalk: () => chalkUp() });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.18, 24), new THREE.MeshBasicMaterial({ color: C.pal.marigold, depthTest: false, transparent: true })); ring.renderOrder = 9; ring.visible = false; group.add(ring);
  const pose = hero.pose, prevPose = newPose(), walkSnap = newPose(), scratch = newPose(), info = {};
  const S = { phase: 'idle', wall: null, id: null, t: 0, pump: 0, core: CO.max, lowCore: false, peak: 0, coreMin: CO.max, pops: 0, shake: null, clock: 0, vibT: 0, offT: 0, topT: 0, hu: 0, hy: 0, fu: 0, fy: 0, lean: { u: 0, y: 0 }, hands: {}, feet: {}, moves: 0, falls: 0, lastDt: 1 / 60, rd: null, fallT: 0, rest: false, completed: 0, last: {}, tier: [], gripped: new Set(), bonus: new Set(), unfelt: 0, feels: 0, lastGrip: null };
  const mkHand = k => ({ k, pos: V(), aim: V(), state: 'dangle', hold: null, slot: 0, from: V(), snapT: 0, src: null, grip: V(), lastHold: -1, cand: null, hover: -1, hoverT: 0, felt: -1, risk: 0, crimpT: 0, slipT: 0, dangT: 0, chalking: -1, chalked: 0 });
  const resetHand = h => { h.crimpT = h.slipT = h.dangT = h.chalked = h.risk = 0; h.chalking = -1; resetFeel(h); };
  const resetFeel = h => { h.hover = h.felt = -1; h.hoverT = 0; };
  // G13 mastery: tiers are read once when the climb starts; a grip counts (once per attempt) towards the next climb
  const tierOf = hold => S.tier[hold.i] ?? 0;
  function note(i) { if (!S.attempted || S.gripped.has(i)) return; S.gripped.add(i); recordMastery(S.id, [i]); }
  // G13b: coming off a hold teaches it too (pop, slip, or falling while on it): one more, once per hold per attempt
  function slipped(i) { if (!S.gripped.has(i) || S.bonus.has(i)) return; S.bonus.add(i); recordMastery(S.id, [i]); }
  const reach = () => (S.lowCore ? CO.lowReach : K.reach);
  const leanMax = () => (SIDES.some(k => S.hands[k].state === 'drag') && SIDES.some(k => isG(S.hands[k]) && S.hands[k].hold.type === 'pinch') ? P.pinchLean : K.lean);   // pinch: side-pull stability
  const mkFoot = k => ({ k, pos: V(), from: V(), to: V(), t: 1, hold: null, cool: 0, cur: null });
  S.hands.L = mkHand('L'); S.hands.R = mkHand('R'); S.feet.L = mkFoot('L'); S.feet.R = mkFoot('R');
  const shoulder = k => pose[JK[k] + 'Sh'];

  // ---------- enter / exit
  function enter(id) {
    if (modes.mode !== 'walk' || S.phase !== 'idle') return;
    const w = walls[id]; if (!w) return;
    S.wall = w; S.id = id; S.phase = 'approach'; S.t = 0; S.headInit = false; S.pump = S.peak = 0; S.core = S.coreMin = CO.max; S.lowCore = false; S.pops = 0; S.shake = null; delete S.last.pop; S.offT = 0; S.topT = 0; S.moves = 0; S.rest = false; S.lean.u = S.lean.y = 0;
    S.attempted = false; S.tier = holdTiers(id, w.holds.length); S.gripped = new Set(); S.bonus = new Set(); S.unfelt = S.feels = 0; S.lastGrip = null; w.setTicks(getTickMarks(id)); modes.setMode('climb'); modes.lastProblem = id;
    // start stance: hands on the two start holds
    const st = w.holds.slice(0, 2).sort((a, b) => a.u - b.u);   // left hand on the left start hold (generated pairs come in either order)
    SIDES.forEach((k, i) => { const h = S.hands[k]; h.state = 'grip'; h.hold = st[i]; h.slot = 0; h.src = null; h.lastHold = st[i].i; w.gripPos(st[i], 0, h.grip); h.pos.copy(h.grip); h.aim.copy(h.grip); resetHand(h); });
    S.fu = (st[0].u + st[1].u) / 2; S.fy = (st[0].y + st[1].y) / 2 - 0.85; S.hu = S.fu; S.hy = S.fy;
    bodyJoints(w, S.hu, S.hy, scratch, info);
    for (const k of SIDES) { const F = S.feet[k]; footTarget(w, k, S.hu, S.hy, scratch.hips, () => false, F); F.from.copy(F.pos); F.t = 1; F.cur = F.hold; F.cool = 0; }
    solveStance(0, true); bodyJoints(w, S.hu, S.hy, scratch, info);
    cam.st.yaw = Math.atan2(-w.front.x, -w.front.z);
    ccam.begin(w, scratch.hips); ui.show(true); ui.hint('Left / right half of the screen = left / right hand. Drag a hand onto a hold and let go.', 6); ui.fade(false);
  }
  function endClimb() {
    const w = S.wall, b = w, yaw = Math.atan2(-w.front.x, -w.front.z); w.reach(null, 1);
    S.phase = 'idle'; for (const k of SIDES) { S.hands[k].src = null; S.hands[k].state = 'dangle'; S.hands[k].hold = null; }
    hero.teleport(b.b.marker.x, b.b.marker.z, yaw); hero.s.speed = 0; cam.st.yaw = yaw; cam.st.pitch = 0;
    modes.setMode('walk'); ui.show(false); ui.fade(false); ring.visible = false; S.rd = null;
  }
  function back() {
    if (S.phase !== 'climb') return;
    if (onGround()) { S.phase = 'exit'; S.t = 0; ui.fade(true, 200); } else for (const k of SIDES) { const h = S.hands[k]; if (isG(h)) slipped(h.hold.i); release(h, true); }
  }
  input.on('key', c => { if (c === 'Escape') back(); });
  const onGround = () => SIDES.every(k => S.feet[k].pos.y < S.wall.floor(S.feet[k].pos.x, S.feet[k].pos.z) + 0.14);

  // ---------- hands
  const stanceHipsPos = () => { bodyJoints(S.wall, S.fu, S.fy, scratch, info); return scratch; };
  function begin(h, src) { // pick the hand up
    if (h.src !== null || (S.phase !== 'climb')) return false;
    h.src = src; h.state = 'drag'; h.hold = null; h.chalking = -1; resetFeel(h); h.aim.copy(h.pos); h.moved = 0; return true;
  }
  // what the player points at: the view ray through the finger (the hand's aim on screen) meets each hold's own depth plane; the distance from there to the grip point
  // is measured in that plane (so a jug 0.15 proud and a pocket 0.07 deep are picked by where they APPEAR, also at wide angles)
  const cp = new THREE.Plane(), ch = V(), c0 = new THREE.Vector2();
  function candidate(h) {
    const w = S.wall; let best = null, bd = 9;
    worldToScreen(h.aim, camera, c0); const ray = screenToRay(c0.x, c0.y, camera);
    for (const hold of w.holds) for (let s = 0; s < hold.slots.length; s++) {
      if (!free(h, hold, s)) continue;
      w.gripPos(hold, s, tmp); cp.setFromNormalAndCoplanarPoint(hold.n, tmp); const d = ray.intersectPlane(cp, ch) ? ch.distanceTo(tmp) : 9;
      if (d < bd && d <= M.radius[tierOf(hold)]) { bd = d; best = { hold, slot: s, d }; }   // G13: the radius grows as the hold is learned
    }
    if (best && tierOf(best.hold) === 2) best.slot = bestSlot(h, best.hold, best.slot);
    return best;
  }
  // a slot this hand can take: not under the other hand, and within reach of the shoulder
  function free(h, hold, s) { const o = S.hands[h.k === 'L' ? 'R' : 'L']; if (isG(o) && o.hold === hold && o.slot === s) return false; return S.wall.gripPos(hold, s, tmp).distanceTo(shoulder(h.k)) <= reach(); }
  // a dialed-in hold is taken the right way: side-by-side slots by hand, stacked slots by the shorter pull
  function bestSlot(h, hold, s) {
    if (hold.slots.length < 2) return s;
    if (hold.slots[0][0] !== hold.slots[1][0]) { const own = h.k === 'L' ? 0 : 1; return free(h, hold, own) ? own : s; }
    let b = s, bd = 9; for (let i = 0; i < hold.slots.length; i++) if (free(h, hold, i)) { const d = S.wall.gripPos(hold, i, tmp).distanceTo(shoulder(h.k)); if (d < bd) { bd = d; b = i; } } return b;
  }
  // G13 feel: a dragged hand that stays within the radius of one hold for feelT feels it
  function feel(h, dt) {
    const i = h.cand ? h.cand.hold.i : -1;
    if (i !== h.hover) { h.hover = i; h.hoverT = 0; h.felt = -1; }
    if (i < 0) return;
    h.hoverT += dt;
    if (h.felt < 0 && h.hoverT >= M.feelT - 1e-6) { const hd = h.cand.hold, pat = M.vib[hd.type]; h.felt = i; S.feels++; S.last.feel = { k: h.k, i, t: S.clock, after: h.hoverT, type: hd.type, vib: pat }; vibrate(pat); rub(hd.shade, hd.type); }   // G13b: touch tells the type before the eye does
  }
  // G13 wheel: turn the wrist to the next free slot of the gripped hold (the hand that gripped last, else the other)
  function turn(dir) {
    const order = S.lastGrip === 'R' ? ['R', 'L'] : ['L', 'R'];
    for (const k of order) {
      const h = S.hands[k]; if (h.state !== 'grip' || h.hold.slots.length < 2) continue;
      const n = h.hold.slots.length;
      for (let j = 1; j < n; j++) { const s = ((h.slot + dir * j) % n + n) % n; if (!free(h, h.hold, s)) continue; h.slot = s; h.state = 'snap'; h.from.copy(h.pos); h.snapT = 0; S.wall.gripPos(h.hold, s, h.grip); return true; }
    }
    return false;
  }
  let wheelT = 0;
  addEventListener('wheel', e => { if (modes.mode !== 'climb' || S.phase !== 'climb' || !e.deltaY || e.timeStamp - wheelT < 120) return; if (turn(Math.sign(e.deltaY))) wheelT = e.timeStamp; }, { passive: true });
  function release(h, force) {
    if (h.state !== 'drag' && !force) return;
    const c = h.state === 'drag' ? candidate(h) : null; h.src = null;
    h.dangT = h.slipT = 0;
    if (c && !force && tierOf(c.hold) === 0 && h.felt !== c.hold.i) { S.pump += M.unfelt; S.unfelt++; }   // G13: grabbing an unknown hold blind costs the forearms
    resetFeel(h);
    if (c) { S.lastGrip = h.k; for (const k of SIDES) S.hands[k].crimpT = 0; h.state = 'snap'; h.hold = c.hold; h.slot = c.slot; h.from.copy(h.pos); h.snapT = 0; S.wall.gripPos(c.hold, c.slot, h.grip); if (c.hold.i !== h.lastHold) { S.core = Math.max(0, S.core - CO.cost * angleF()); S.moves++; h.lastHold = c.hold.i; if (!S.attempted) { S.attempted = true; recordAttempt(S.id); for (const hd of S.wall.holds.slice(0, 2)) note(hd.i); } } note(c.hold.i); }
    else { h.state = 'dangle'; h.hold = null; }
    h.cand = null;
  }
  // pointer delta -> world delta on the wall plane at the hand, 1:1 on screen through the lens
  // near the rounded top the skin normal tilts to the sky: the drag plane/slide would graze the view ray and the aim jumped 0.4 m. Keep the normal wall-like.
  const HOVER = 0.13;   // the dragged hand hovers where the holds stand (0.07-0.15 proud): a view ray to a hold front then meets the hand plane at the hold, not 0.1-0.4 m beside it at wide angles
  const flatN = n => { if (n.y > 0.3) { n.y = 0.3; n.normalize(); } return n; };
  const s0 = new THREE.Vector2(), s1 = new THREE.Vector2();
  function dragBy(h, dx, dy) {
    const w = S.wall, q = w.uy(h.aim); w.surf(q.u, q.y, A); flatN(A.n);
    worldToScreen(h.aim, camera, s0); s1.set(s0.x + dx, s0.y + dy);
    plane.setFromNormalAndCoplanarPoint(A.n, h.aim);
    const r = screenToRay(s1.x, s1.y, camera); if (!r.intersectPlane(plane, hit)) return;
    const sh = shoulder(h.k); tmp.subVectors(hit, sh); const l = tmp.length(), mx = reach() + leanMax() + 0.05; if (l > mx) hit.copy(sh).addScaledVector(tmp, mx / l);
    for (let it = 0; it < 2; it++) {   // slide along the view ray onto the wall skin (keeps the on-screen position exact)
      const q2 = w.uy(hit); w.surf(q2.u, q2.y, A); flatN(A.n); const off = tmp.subVectors(hit, A.p).dot(A.n), dn = r.direction.dot(A.n);
      if (Math.abs(dn) > 0.25) hit.addScaledVector(r.direction, (HOVER - off) / dn); else hit.addScaledVector(A.n, HOVER - off);
    }
    h.aim.copy(hit); h.moved += Math.hypot(dx, dy);
  }
  const angleF = () => { const a = S.wall.b.angle; return a < 0 ? P.slab : 1 + a / P.angleDiv; };
  const bySrc = src => SIDES.map(k => S.hands[k]).filter(h => h.src === src);
  function mouseSync(e) { // desktop: LMB = left hand, RMB = right hand
    const want = { L: !!(e.buttons & 1), R: !!(e.buttons & 2) };
    for (const k of SIDES) { const h = S.hands[k]; if (want[k] && h.src === null) begin(h, 'mouse'); else if (!want[k] && h.src === 'mouse') release(h); }
  }
  input.on('down', (p, e) => {
    if (modes.mode !== 'climb' || S.phase !== 'climb') return;
    if (p.type === 'mouse') { mouseSync(e); return; }
    const w = innerWidth, k = p.x < w / 2 ? 'L' : 'R'; begin(S.hands[k], p.id);
  });
  input.on('move', (p, e) => {
    if (modes.mode !== 'climb' || S.phase !== 'climb') return;
    if (p.type === 'mouse') { mouseSync(e); for (const h of bySrc('mouse')) dragBy(h, p.dx, p.dy); return; }
    for (const h of bySrc(p.id)) dragBy(h, p.dx, p.dy);
  });
  input.on('up', (p, e) => { if (p.type === 'mouse') { for (const h of bySrc('mouse')) release(h); return; } for (const h of bySrc(p.id)) release(h); });

  // ---------- body solve
  const handFace = h => S.wall.uy(h.state === 'grip' || h.state === 'snap' ? h.grip : h.pos);
  function solveStance(dt, snap) {
    const w = S.wall, gr = SIDES.filter(k => isG(S.hands[k])), kk = snap ? 1 : Math.min(1, dt * 8);
    if (gr.length) {
      let au = 0, ay = 0; for (const k of gr) { const q = handFace(S.hands[k]); au += q.u - (gr.length === 1 ? SD[k] * 0.2 : 0); ay += q.y; } au /= gr.length; ay /= gr.length;
      const fl = (S.feet.L.pos.y + S.feet.R.pos.y) / 2 - w.base.y, fu = (w.uy(S.feet.L.pos).u + w.uy(S.feet.R.pos).u) / 2;
      S.wantUp = ay - 0.68 > fl + 0.92 + 0.03; const hy = Math.min(fl + 0.92, Math.max(fl + 0.5, ay - 0.68)), hu = Math.min(fu + 0.35, Math.max(fu - 0.35, au));
      S.fu += (hu - S.fu) * kk; S.fy += (hy - S.fy) * kk;
      // lean towards a dragged hand while the other hand is anchored
      let lu = 0, ly = 0; const lx = leanMax();
      bodyJoints(w, S.fu, S.fy, scratch, info);
      for (const k of SIDES) { const h = S.hands[k]; if (h.state !== 'drag') continue; tmp.subVectors(h.pos, scratch[JK[k] + 'Sh']).multiplyScalar(0.5); if (tmp.length() > lx) tmp.setLength(lx); lu += tmp.dot(w.right); ly += tmp.y; }
      const lm = Math.hypot(lu, ly); if (lm > lx) { lu *= lx / lm; ly *= lx / lm; }
      S.lean.u += (lu - S.lean.u) * Math.min(1, dt * 10 || 1); S.lean.y += (ly - S.lean.y) * Math.min(1, dt * 10 || 1);
    }
    S.hu = S.fu + S.lean.u; S.hy = S.fy + S.lean.y;
    for (let it = 0; it < 5; it++) {          // arms never over-stretch: pull the hips towards any gripped hold that is too far
      bodyJoints(w, S.hu, S.hy, scratch, info); let moved = false;
      for (const k of gr) { const sh = scratch[JK[k] + 'Sh'], g = S.hands[k].grip, d = sh.distanceTo(g); if (d > K.solveReach) { tmp.subVectors(g, sh).multiplyScalar(1 - K.solveReach / d); S.hu += tmp.dot(w.right); S.hy += tmp.y; moved = true; } }
      if (!moved) break;
    }
  }
  function updateHands(dt) {
    const w = S.wall;
    for (const k of SIDES) {
      const h = S.hands[k], sh = shoulder(k);
      if (h.state === 'grip') h.pos.copy(h.grip);
      else if (h.state === 'snap') { h.snapT += dt; h.pos.lerpVectors(h.from, h.grip, sstep(h.snapT / K.snapT)); if (h.snapT >= K.snapT) { h.state = 'grip'; h.pos.copy(h.grip); } }
      else {
        let tgt;
        if (h.state === 'drag') tgt = h.aim;
        else if (h.chalking >= 0) tgt = tmp2.copy(pose.tail).addScaledVector(info.n, 0.1).addScaledVector(w.right, SD[k] * 0.05);   // hand to the chalk bag
        else { tgt = tmp2.copy(sh).addScaledVector(w.b.angle > 0 ? UP : info.t, -0.68).addScaledVector(info.n, 0.12).addScaledVector(w.right, SD[k] * 0.1); }   // loose arm hangs nearly straight, by gravity under an overhang (elbow stays out of the rock)
        tmp.subVectors(tgt, h.pos); const l = tmp.length(), mx = (h.state === 'drag' ? K.handSpeed : 2.5) * dt; h.pos.addScaledVector(tmp, l > mx ? mx / l : 1);
        const q = w.uy(h.pos); w.surf(q.u, q.y, A); const off = tmp.subVectors(h.pos, A.p).dot(A.n); if (off < 0.05) h.pos.addScaledVector(A.n, 0.05 - off);   // skim the wall, never inside
        h.cand = h.state === 'drag' ? candidate(h) : null; if (h.state === 'drag' && S.phase === 'climb') feel(h, dt);
      }
    }
  }
  const clampHands = () => { for (const k of SIDES) { const sh = shoulder(k), h = S.hands[k], d = h.pos.distanceTo(sh), mx = (h.state === 'drag' ? reach() : K.reach) - 0.005; if (d > mx) { tmp.subVectors(h.pos, sh).multiplyScalar(mx / d); h.pos.copy(sh).add(tmp); } } };
  // hands as drawn: shake-out swing and crimp tremor are offsets on top of the hand position (the grip logic never sees them)
  const drawn = { L: V(), R: V() };
  function handPoses() {
    for (const k of SIDES) {
      const h = S.hands[k], p = drawn[k].copy(h.pos);
      if (S.shake === k) p.addScaledVector(S.wall.right, P.shakeAmp / 2 * Math.sin(S.clock * P.shakeHz * 2 * Math.PI));
      else if (isG(h) && h.crimpT >= P.tremorAt) p.addScaledVector(S.wall.right, P.jitter * 0.7 * Math.sin(S.clock * 95)).addScaledVector(info.t, P.jitter * 0.7 * Math.cos(S.clock * 73));
    }
    return drawn;
  }

  // ---------- feet
  function updateFeet(dt, hipsP) {
    const w = S.wall, busy = SIDES.some(k => S.feet[k].t < 1);
    for (const k of SIDES) {
      const F = S.feet[k]; F.cool -= dt;
      if (F.t < 1) { F.t = Math.min(1, F.t + dt / 0.28); const e = sstep(F.t); F.pos.lerpVectors(F.from, F.to, e); F.pos.addScaledVector(info.n, 0.12 * Math.sin(Math.PI * F.t)); F.cur = F.hold; }
    }
    if (!busy) {
      let bk = null, bn = 0;
      if (S.wantUp) { const lo = S.feet.L.pos.y <= S.feet.R.pos.y ? 'L' : 'R'; if (S.feet[lo].cool <= 0) { bk = lo; bn = 0.01; } }   // hips are held back by straight legs: bring a foot up
      if (!bk) for (const k of SIDES) { const F = S.feet[k]; if (F.cool > 0) continue; hipRoot({ hips: hipsP }, w, k, tmp); const d = F.pos.distanceTo(tmp), need = Math.max(d - 0.84, F.pos.y - (hipsP.y - 0.35)); if (need > bn) { bn = need; bk = k; } }
      if (bk) {
        const F = S.feet[bk], o = S.feet[bk === 'L' ? 'R' : 'L'], T = { pos: V(), hold: null };
        footTarget(w, bk, S.hu, S.hy, hipsP, h => SIDES.some(q => S.hands[q].hold === h && isG(S.hands[q])) || o.hold === h, T);
        if (T.pos.distanceTo(F.pos) > 0.12) { F.from.copy(F.pos); F.to.copy(T.pos); F.hold = T.hold; F.t = 0; } else F.cool = 0.4;
      }
    }
    for (const k of SIDES) { const F = S.feet[k]; hipRoot({ hips: hipsP }, w, k, tmp); const d = F.pos.distanceTo(tmp); if (d > 0.9) { tmp2.subVectors(F.pos, tmp).multiplyScalar(0.9 / d); F.pos.copy(tmp).add(tmp2); } }
  }

  // ---------- pose
  function buildPose(dt) {
    solveStance(dt, false);
    const hx = pose.head.clone(), nx = pose.neck.clone(), first = S.headInit; bodyJoints(S.wall, S.hu, S.hy, pose, info);
    if (first) { pose.head.lerp(hx, 0.6); pose.neck.lerp(nx, 0.5); } S.headInit = true;   // head/neck ride the bumpy surface samples: low-pass them (no bone constraint)
    updateHands(dt); updateFeet(dt, pose.hips); clampHands();
    limbs(S.wall, pose, handPoses(), { L: S.feet.L.pos, R: S.feet.R.pos }, info);
    for (const k of SIDES) { const h = S.hands[k]; OUT.fingers[JK[k]] = h.state === 'drag' && h.felt >= 0 ? info.t : null; }   // feel pose: fingers spread
  }
  // face direction while climbing: up and into the wall, turned towards the hand being dragged (smoothed)
  const OUT = { ...OUTFITS.hero, climb: true, look: V(0, 0, 1), fingers: { l: null, r: null } }, lookD = V();
  function updateLook(dt) {
    lookD.copy(info.n).multiplyScalar(-0.55).addScaledVector(info.t, 0.45);
    const dh = SIDES.map(k => S.hands[k]).find(h => h.state === 'drag');
    if (dh) { tmp.subVectors(dh.aim, pose.head); if (tmp.lengthSq() > 1e-4) lookD.multiplyScalar(0.35).addScaledVector(tmp.normalize(), 0.9); }
    lookD.normalize(); OUT.look.lerp(lookD, Math.min(1, dt * 8)).normalize();
  }
  const grips = () => SIDES.filter(k => isG(S.hands[k]));
  // ---------- G12: pump (forearms) + core
  const vibrate = ms => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); };
  function open(h, cause) {   // a hand comes off its hold (it dangles; only both hands off is a fall)
    S.pops++; S.last.pop = { k: h.k, cause, t: S.clock, i: h.hold?.i }; if (h.hold) slipped(h.hold.i); ui.puff(h.pos); vibrate(40);
    h.state = 'dangle'; h.hold = null; h.src = null; h.cand = null; h.dangT = h.crimpT = h.slipT = 0;
  }
  const chalkable = () => (S.phase === 'climb' && !SIDES.some(k => S.hands[k].chalking >= 0) && grips().length ? SIDES.find(k => S.hands[k].state === 'dangle') ?? null : null);
  function chalkUp() { const k = chalkable(); if (k) S.hands[k].chalking = 0; }
  input.on('key', c => { if (c === 'KeyC') chalkUp(); });
  const down = V(), pull = V();
  function gauges(dt) {
    const w = S.wall, ground = onGround(); S.clock += dt;
    for (const k of SIDES) {
      const h = S.hands[k]; h.chalked = Math.max(0, h.chalked - dt); h.dangT = h.state === 'dangle' ? h.dangT + dt : 0;
      if (!isG(h)) { h.crimpT = h.slipT = 0; continue; }
      if (h.hold.type === 'crimp' && !ground) { h.crimpT += dt; if (h.crimpT >= P.popAt - 1e-6) { open(h, 'crimp'); continue; } } else h.crimpT = 0;   // feet on the ground: nothing hangs on the fingers
      if (h.hold.type === 'sloper' && h.state === 'grip') {   // friction hold: hips high above it, or a pull far off its downward load axis, peels the hand
        pull.subVectors(shoulder(h.k), h.grip); down.copy(h.hold.t).negate();
        const bad = pose.hips.y - h.grip.y > P.sloperHips || pull.angleTo(down) > P.sloperDeg * Math.PI / 180;
        h.slipT = bad ? h.slipT + dt : 0; if (h.slipT >= P.sloperDelay - 1e-6) { open(h, 'sloper'); continue; }
        h.edge = Math.max(bad ? 1 : 0, (pull.angleTo(down) * 180 / Math.PI - M.ringSloper) / (P.sloperDeg - M.ringSloper), (pose.hips.y - h.grip.y) / P.sloperHips);
      } else { h.slipT = 0; h.edge = 0; }
    }
    S.vibT -= dt; if (SIDES.some(k => S.hands[k].crimpT >= P.tremorAt) && S.vibT <= 0) { vibrate(P.vibMs); S.vibT = P.vibEvery; }
    let gr = grips();
    S.rest = gr.length === 2 && gr.every(k => S.hands[k].state === 'grip' && S.hands[k].hold.type === 'jug');
    const one = gr.length === 1 && S.hands[gr[0]].state === 'grip' && S.hands[gr[0]].hold.type === 'jug' ? S.hands[gr[0] === 'L' ? 'R' : 'L'] : null;
    S.shake = one && one.state === 'dangle' && one.chalking < 0 && one.dangT >= P.shakeDelay ? one.k : null;
    for (const k of SIDES) { const h = S.hands[k]; if (h.chalking < 0) continue; h.chalking += dt; if (h.chalking >= P.chalkT - 1e-6) { h.chalking = -1; h.chalked = P.chalkDur; S.pump = Math.max(0, S.pump - P.chalk); ui.puff(h.pos); } }
    if (S.rest) S.pump -= P.rest * dt;
    else if (S.shake) S.pump -= P.shake * dt;
    else if (gr.length) {
      let r = gr.reduce((s, k) => s + P.rate[S.hands[k].hold.type] * (S.hands[k].chalked > 0 ? P.chalkMul : 1) * M.pump[tierOf(S.hands[k].hold)], 0) / gr.length * angleF() * (gr.length === 1 ? P.oneHand : 1);
      if (ground) r *= P.ground; else if (w.b.angle > P.smearDeg && SIDES.every(k => !S.feet[k].hold)) r *= P.smear;
      S.pump += r * dt;
    }
    S.pump = Math.max(0, S.pump); S.peak = Math.max(S.peak, Math.min(P.max, S.pump));
    if (S.pump >= P.max && gr.length) { const k = gr.reduce((a, b) => (P.rate[S.hands[b].hold.type] > P.rate[S.hands[a].hold.type] ? b : a)); open(S.hands[k], 'pump'); S.pump = P.drop; gr = grips(); }
    S.pump = Math.min(P.max, S.pump);
    for (const k of SIDES) { const h = S.hands[k]; h.risk = isG(h) ? Math.min(1, Math.max(0, S.pump / P.max, h.crimpT / P.popAt, h.edge || 0)) : 0; }   // slip risk, shown by the ring on the hand (G13)
    if (S.rest || S.shake) S.core = Math.min(CO.max, S.core + CO.rest * dt);
    S.coreMin = Math.min(S.coreMin, S.core);
    if (S.core < CO.low) S.lowCore = true; else if (S.core > CO.back) S.lowCore = false;
    S.offT = gr.length ? 0 : S.offT + dt;
    breathe(S.pump, dt);
  }
  function fall() {
    if (S.phase !== 'climb') return;
    for (const k of SIDES) if (isG(S.hands[k])) slipped(S.hands[k].hold.i);
    for (const k of SIDES) { S.hands[k].src = null; if (S.hands[k].state === 'drag') S.hands[k].state = 'dangle'; S.hands[k].hold = S.hands[k].state === 'dangle' ? null : S.hands[k].hold; }
    S.rd = createRagdoll(pose, prevPose, S.lastDt, { wall: S.wall }); S.phase = 'fall'; S.fallT = 0; S.falls++; modes.setMode('fall'); ring.visible = false;
    S.shake = null; S.last.fall = { pump: S.pump, core: S.core, off: S.offT };
  }
  function complete() {
    S.phase = 'top'; S.t = 0; S.completed++; recordTick(S.id);
    window.dispatchEvent(new CustomEvent('climb:complete', { detail: { id: S.id, pump: S.pump, core: S.core, moves: S.moves } }));
    S.last.complete = { id: S.id, pump: S.pump, peak: S.peak, pops: S.pops, core: S.core, coreMin: S.coreMin, moves: S.moves }; S.shake = null; ui.fade(true, 800); ring.visible = false;
  }

  // ---------- per frame (called only while mode != walk)
  function update(dt, t) {
    dt = Math.min(dt, 0.05); S.lastDt = dt; S.t += dt; const w = S.wall; if (!w) return;
    if (S.phase !== 'approach' && S.phase !== 'blend') w.morph(dt);   // G13b: learned holds grow their new look once the climb has begun
    // in-reach cue (G11): the chalk of holds a hand could take brightens a little; it fades back when the climb ends
    if (S.phase === 'climb') { reachSet.clear(); for (const hold of w.holds) { w.gripPos(hold, 0, tmp); for (const k of SIDES) { const hd = S.hands[k]; if (!(isG(hd) && hd.hold === hold) && shoulder(k).distanceTo(tmp) <= reach()) reachSet.add(hold.i); } } w.reach(reachSet, dt); }
    else if (S.phase !== 'approach' && S.phase !== 'blend') w.reach(null, dt);
    if (S.phase === 'approach') {
      const st = w.holds[0], tg = w.surf((w.holds[0].u + w.holds[1].u) / 2, 0.3, A).p, fx = tg.x + w.front.x * 0.62 - hero.s.x, fz = tg.z + w.front.z * 0.62 - hero.s.z, l = Math.hypot(fx, fz);
      hero.update(dt, { x: -fx / (l || 1), y: fz / (l || 1), mag: l > 0.1 ? 1 : 0, run: false }, 0);
      ccam.update(dt, stanceHipsPos().hips);
      if (l < 0.12 || S.t > 1.1) { S.phase = 'blend'; S.t = 0; for (const j of JOINTS) walkSnap[j].copy(pose[j]); }
      return;
    }
    if (S.phase === 'blend') {
      solveStance(dt, true); bodyJoints(w, S.hu, S.hy, scratch, info);
      const e = sstep(S.t / 0.7);
      for (const k of SIDES) { S.hands[k].pos.copy(S.hands[k].grip); }
      limbs(w, scratch, { L: S.hands.L.pos, R: S.hands.R.pos }, { L: S.feet.L.pos, R: S.feet.R.pos }, info);
      for (const j of ['hips', 'tail', 'chest', 'neck', 'head', 'lSh', 'rSh', 'lHand', 'rHand', 'lFoot', 'rFoot']) pose[j].lerpVectors(walkSnap[j], scratch[j], e);
      limbs(w, pose, { L: pose.rHand, R: pose.lHand }, { L: pose.rFoot, R: pose.lFoot }, info, e);
      ccam.update(dt, scratch.hips);
      if (S.t >= 0.7) { S.phase = "climb"; S.t = 0; }
      return;
    }
    if (S.phase === 'climb') {
      for (const j of JOINTS) prevPose[j].copy(pose[j]);
      buildPose(dt); updateLook(dt); gauges(dt);
      ccam.update(dt, SIDES.some(k => S.hands[k].state === 'drag') ? ccam.st.focus : stanceHipsPos().hips);   // camera holds still while a hand is dragged: 1:1 on screen
      // highlight the hold that would grip
      const dh = SIDES.map(k => S.hands[k]).find(h => h.cand && h.felt < 0); ring.visible = !!dh;   // once felt, the spread fingers take over from the ring
      if (dh) { w.gripPos(dh.cand.hold, dh.cand.slot, ring.position); ring.position.addScaledVector(dh.cand.hold.n, 0.04); ring.quaternion.setFromUnitVectors(V(0, 0, 1), dh.cand.hold.n); ring.scale.setScalar(1 + 0.12 * Math.sin(t * 10)); }
      // finish
      const top = w.holds.length - 1, onTop = grips().filter(k => S.hands[k].state === 'grip' && S.hands[k].hold.i === top);
      S.topT = onTop.length ? S.topT + dt : 0; if (onTop.length === 2 || S.topT >= 1) { complete(); return; }
      if (S.offT > K.offT) fall();
      ui.set(onGround() ? 'Back' : 'Drop');
      return;
    }
    if (S.phase === 'fall') {
      S.fallT += dt; S.rd.update(dt, pose);
      tmp.set(0, 0, 0); for (const j of ['hips', 'chest', 'head']) tmp.add(pose[j]); tmp.multiplyScalar(1 / 3); ccam.update(dt, tmp);
      if (S.fallT > 2.5 || (S.rd.settled && S.fallT > 0.7)) { if (S.fallT < 2.5) S.fallT = 2.5; }
      if (S.fallT >= 2.5 && S.phase === 'fall') { S.phase = 'fallend'; S.t = 0; ui.fade(true, 220); S.last.fallDuration = S.rd.age; }
      return;
    }
    if (S.phase === 'fallend') { S.rd.update(dt, pose); if (S.t >= 0.25) { endClimb(); S.last.fallBack = S.fallT + S.t; } return; }
    if (S.phase === 'top') {
      buildPose(dt); updateLook(dt); ccam.update(dt, stanceHipsPos().hips);
      if (S.t >= 0.9) endClimb(); return;
    }
    if (S.phase === 'exit') { buildPose(dt); if (S.t >= 0.2) endClimb(); }
  }

  const debug = {
    get phase() { return S.phase; }, get id() { return S.id; }, get pump() { return S.pump; }, get core() { return S.core; }, get peak() { return S.peak; }, get coreMin() { return S.coreMin; }, get pops() { return S.pops; }, get shake() { return S.shake; }, get lowCore() { return S.lowCore; }, get chalkable() { return chalkable(); }, chalkUp, get moves() { return S.moves; }, get falls() { return S.falls; }, get unfelt() { return S.unfelt; }, get feels() { return S.feels; }, get tiers() { return S.tier; }, turn,
    tierOf: i => S.tier[i] ?? 0, get rest() { return S.rest; }, get last() { return S.last; },
    get holds() { return S.wall?.holds ?? []; }, get hands() { return S.hands; }, get feet() { return S.feet; }, get reach() { return reach(); }, walls, S, pose,
    get restPoseRd() { return S.rd; },
    handScreen: (k, out = new THREE.Vector2()) => worldToScreen(S.hands[k].pos, camera, out),
    holdScreen: (i, slot = 0, out = new THREE.Vector2()) => { S.wall.gripPos(S.wall.holds[i], slot, tmp); return worldToScreen(tmp, camera, out); },
    shoulder: k => shoulder(k),
  };
  modes.handlers.climb = enter;
  return { group, walls, firstWalls: first, addWalls, update, enter, debug, ui, get outfit() { return S.phase === 'climb' || S.phase === 'top' || S.phase === 'exit' ? OUT : undefined; } };
}
