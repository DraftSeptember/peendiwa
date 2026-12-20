// G16a dyno. Both hands on: hold two thumbs still (or Space) to sink and charge, drag one (desktop: the mouse) to aim, let go to jump 0.78 + 0.42 x charge m,
// tap / click / Space within `window` of the top of the flight to catch with the leading hand; else fall (pad or rope). The flight is its own climb phase 'dyno'.
// climb/climber.js calls the hooks; nothing here runs until both thumbs are held or Space is pressed.
import { gripK, handF } from '../world/conditions.js';
import * as THREE from 'three';
import { C } from '../config.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { screenToRay, worldToScreen } from '../render/lens.js';
import { JK, bodyJoints } from './ik.js';
import { B as BD } from '../char/body.js';
import { newPose } from '../char/rig.js';
import { damp } from '../core/ease.js';

const K = C.climb.dyno, M = C.climb.mastery, FT = C.climb.feet, SIDES = ['L', 'R'], V = () => new THREE.Vector3(), FAR = 4, A = { p: V(), n: V(), t: V() };
const isG = h => h.state === 'grip' || h.state === 'snap', other = k => (k === 'L' ? 'R' : 'L');

// c: the climber's insides {S, pose, camera, dragBy, tierOf, loosen, toAuto, cutLoose, attempt, caught(h, hold, slot), fall, vibrate, puff}
export function createDyno(c) {
  const { S, pose } = c, sp = new THREE.Vector2(), sq = new THREE.Vector2(), cp = new THREE.Plane(), ch = V(), gp = V(), probe = { aim: V(), moved: 0 }, body = newPose(), reachV = V();
  let D = null, swallow = false, sinkNow = 0, notice = 0;
  const grips = () => SIDES.every(k => isG(S.hands[k]));
  const ready = () => modes.mode === 'climb' && S.phase === 'climb';

  // ---------- charge
  // ids = the two touch pointers by hand, or null for Space
  function start(ids, since) {
    const p = ids && Object.fromEntries(SIDES.map(k => { const q = input.pointers.get(ids[k]); return [k, { id: ids[k], x0: q.x, y0: q.y, x: q.x, y: q.y, up: false }]; }));
    D = { state: 'charge', p, t0: S.clock - since, charge: 0, range: K.base, aim: V(), origin: V(), ok: false, k: null, cand: null, liftT: null, blocked: !(S.core > K.need) };
    if (D.blocked) { notice = K.noticeT; c.vibrate(8); }
  }
  // two thumbs just came down on two gripping hands and have not moved: give the hands back their holds and charge instead of dragging
  function arm() {
    const h = SIDES.map(k => S.hands[k]);
    if (!h.every(q => q.state === 'drag' && typeof q.src === 'number' && q.was && q.moved < K.still && input.pointers.has(q.src))) return;
    const since = S.clock - Math.max(h[0].pickT, h[1].pickT); if (since < K.armT - 1e-6) return;
    const ids = { L: h[0].src, R: h[1].src };
    for (const q of h) { q.state = 'grip'; q.hold = q.was.hold; q.slot = q.was.slot; q.crimpT = q.was.crimp; q.src = q.cand = null; q.hover = q.felt = -1; q.hoverT = 0; S.wall.gripPos(q.hold, q.slot, q.grip); q.pos.copy(q.grip); q.aim.copy(q.grip); }
    S.offT = 0; start(ids, since);
  }
  const range = () => K.base + K.extra * D.charge + S.mod.reachAdd + (S.mod.dynoAdd || 0);   // N16: the campus board adds dynoAdd
  // aim point on the wall: from `from`, towards screen point (x, y), the same way a hand is dragged there; past the jump it stops on the wall, exactly the jump away
  function aimAt(from, x, y) {
    worldToScreen(from, c.camera, sp); probe.aim.copy(from); c.dragBy(probe, x - sp.x, y - sp.y, from, FAR);
    if (probe.aim.distanceTo(from) <= D.range) return probe.aim;
    const w = S.wall, q = w.uy(from), u0 = q.u, y0 = q.y, r = w.uy(probe.aim), du = r.u - u0, dy = r.y - y0;
    let lo = 0, hi = 4;
    for (let it = 0; it < 24; it++) { const f = (lo + hi) / 2; w.surf(u0 + du * f, y0 + dy * f, A); probe.aim.copy(A.p).addScaledVector(A.n, K.hover); if (probe.aim.distanceTo(from) > D.range) hi = f; else lo = f; }
    probe.aim.sub(from).setLength(D.range).add(from);
    return probe.aim;
  }
  // the hold the leading hand would meet at the top: the same on-screen metric and radius as a dragged hand; any real hold (found or not), within the jump
  function target() {
    worldToScreen(D.aim, c.camera, sq); const ray = screenToRay(sq.x, sq.y, c.camera); let best = null, bd = 9;
    for (const hold of S.wall.holds) for (let s = 0; s < hold.slots.length; s++) {
      S.wall.gripPos(hold, s, gp); const far = gp.distanceTo(D.origin); if (far > D.range + K.slack || far < K.minGap) continue;
      cp.setFromNormalAndCoplanarPoint(hold.n, gp); const d = ray.intersectPlane(cp, ch) ? ch.distanceTo(gp) : 9;
      if (d < bd && d <= (M.radius[c.tierOf(hold)] + S.mod.gripAdd) * gripK(hold.type, handF(S, S.hands[D.k]))) { bd = d; best = { hold, slot: s, d }; }
    }
    return best;
  }
  function aim() {
    D.ok = false; D.cand = null; D.range = range();
    let x, y;
    if (D.p) {   // touch: the thumb that moved the most leads its hand; its drag from the hold (x aimGain) is the aim
      const q = SIDES.map(k => [k, D.p[k], Math.hypot(D.p[k].x - D.p[k].x0, D.p[k].y - D.p[k].y0)]).sort((a, b) => b[2] - a[2])[0];
      if (q[2] < K.still) return;
      D.k = q[0]; D.origin.copy(S.hands[D.k].grip); worldToScreen(D.origin, c.camera, sp); x = sp.x + (q[1].x - q[1].x0) * K.aimGain; y = sp.y + (q[1].y - q[1].y0) * K.aimGain;
    } else {   // desktop: the mouse is the aim; the hand on that side leads (straight up: the lower hand)
      if (!input.mouse) return; ({ x, y } = input.mouse);
      D.origin.copy(S.hands.L.grip).add(S.hands.R.grip).multiplyScalar(0.5);
      const du = S.wall.uy(aimAt(D.origin, x, y)).u - S.hu;
      D.k = du > K.side ? 'R' : du < -K.side ? 'L' : S.hands.L.grip.y <= S.hands.R.grip.y ? 'L' : 'R'; D.origin.copy(S.hands[D.k].grip);
    }
    D.aim.copy(aimAt(D.origin, x, y)); if (D.aim.distanceTo(D.origin) < K.minAim) return;
    D.ok = true; D.cand = target();
  }
  function charging(dt) {
    if (!grips() || !ready()) return cancel();
    let done = false;
    if (D.p) {
      const up = SIDES.filter(k => D.p[k].up);
      if (up.length === 2) done = true;
      else if (up.length) { D.liftT ??= S.clock; if (S.clock - D.liftT > K.liftT) return cancel(); }
    } else if (!input.keys.has('Space')) done = true;
    if (D.blocked) { if (done) cancel(); return; }
    if (!done && D.liftT === null) D.charge = Math.min(1, (S.clock - D.t0) / K.chargeT);   // the charge stops when the first thumb leaves
    sinkNow += (K.sink * D.charge - sinkNow) * damp(12, dt);
    if (D.liftT === null || done) aim();
    if (done) { if (D.ok) launch(); else cancel(); }
  }
  function cancel() { D = null; }

  // ---------- flight
  function launch() {
    const w = S.wall, a = w.uy(D.origin), a0 = { u: a.u, y: a.y }, b = w.uy(D.aim), k = D.k, move = V().subVectors(D.aim, D.origin);
    S.core = Math.max(0, S.core - K.cost); c.attempt(); c.bake();
    D = { ...D, state: 'flight', t: 0, tap: null, du: b.u - a0.u, dy: b.y - a0.y, fu: S.fu, fy: S.fy, sink: sinkNow,
      from: { L: S.hands.L.pos.clone(), R: S.hands.R.pos.clone() }, move };
    for (const q of SIDES) { const h = S.hands[q]; h.state = 'fly'; h.hold = null; h.src = h.cand = null; h.crimpT = h.slipT = h.dangT = h.slideT = 0; h.chalking = -1; c.loosen(S.feet[q]); S.feet[q].src = null; }
    S.shake = null; S.rest = false; S.lean.u = S.lean.y = 0; S.phase = 'dyno';
    S.last.dyno = { charge: D.charge, range: D.range, aimed: move.length(), k, target: D.cand?.hold.i ?? null, core: S.core, pump: S.pump, result: 'flight', tap: null };
    c.vibrate(20); c.puff(D.origin);
  }
  // phase 'dyno', before the pose is built: carry the body and the hands to the top, then let them drop until caught
  function flight(dt) {
    D.t += dt; const x = Math.min(1, D.t / K.apex), s = 1 - (1 - x) * (1 - x), fall = D.t > K.apex ? 0.5 * K.fallG * (D.t - K.apex) ** 2 : 0;
    S.fu = S.hu = D.fu + D.du * s; S.fy = D.fy + D.dy * s - fall; sinkNow = D.sink * (1 - s);
    for (const q of SIDES) { const h = S.hands[q]; h.pos.copy(D.from[q]).addScaledVector(D.move, q === D.k ? s : s * K.trail); h.pos.y -= fall; h.aim.copy(h.pos); }
    // the body follows the leading hand (on a bulging or leaning face face-coordinates alone would leave it out of the arm's length); the trailing hand stays within its own arm
    for (let it = 0; it < 5; it++) {
      bodyJoints(S.wall, S.fu, S.fy - sinkNow, body); reachV.subVectors(S.hands[D.k].pos, body[JK[D.k] + 'Sh']); const over = reachV.length() - C.climb.solveReach; if (over <= 0) break;
      reachV.setLength(over); S.fu += reachV.dot(S.wall.right); S.fy += S.wall.along(reachV, S.fy);
    }
    S.hu = S.fu; bodyJoints(S.wall, S.fu, S.fy - sinkNow, body);
    const o = other(D.k), sh = body[JK[o] + 'Sh'], d = S.hands[o].pos.distanceTo(sh); if (d > K.armMax * BD.ka) S.hands[o].pos.sub(sh).multiplyScalar(K.armMax * BD.ka / d).add(sh);
  }
  // after the pose: catch (a tap inside the window and a hold under the leading hand), else fall once the window has passed
  function settle() {
    const good = D.tap !== null && Math.abs(D.tap - K.apex) <= K.window + 1e-6;
    if (good && D.cand && D.t >= K.apex - 1e-6) return grab();
    if (D.t > K.apex + K.window + 1e-6) miss();
  }
  function grab() {
    const { k, cand, t, tap } = D, h = S.hands[k], o = S.hands[other(k)], at = h.pos.clone();
    S.last.dyno = { ...S.last.dyno, result: 'catch', tap, at: t, reached: at.distanceTo(D.from[k]), offHold: at.distanceTo(S.wall.gripPos(cand.hold, cand.slot, gp)) };
    D = null; sinkNow = 0; S.phase = 'climb'; S.offT = 0;
    h.state = 'snap'; h.hold = cand.hold; h.slot = cand.slot; h.from.copy(h.pos); h.snapT = 0; S.wall.gripPos(cand.hold, cand.slot, h.grip);
    o.state = 'dangle'; o.hold = null; o.aim.copy(o.pos);
    S.pump += K.pump; c.caught(h, cand.hold, cand.slot);
    const high = pose.hips.y - S.wall.floor(pose.hips.x, pose.hips.z) > FT.cutHigh;
    if (S.wall.b.angle > FT.cutDeg && high) c.cutLoose();   // G14: on a steep face the feet swing off at the catch
    else for (const q of SIDES) c.toAuto(S.feet[q]);
    S.last.dyno.pumpAfter = S.pump; S.last.dyno.coreAfter = S.core; c.vibrate(40); c.puff(h.grip);
  }
  function miss() {
    S.last.dyno = { ...S.last.dyno, result: 'miss', tap: D.tap, at: D.t, reached: S.hands[D.k].pos.distanceTo(D.from[D.k]) };
    D = null; sinkNow = 0; S.phase = 'climb'; S.offT = 9;
    for (const q of SIDES) { const h = S.hands[q]; h.state = 'dangle'; h.hold = null; }
    c.fall();
  }
  // one chance: the first tap of the flight counts
  const tap = () => { if (D?.state === 'flight' && D.tap === null) { D.tap = D.t; S.last.dyno.tap = D.t; } };

  // ---------- input
  const track = (p, up) => { if (D?.p) for (const k of SIDES) { const q = D.p[k]; if (q.id === p.id && !q.up) { q.x = p.x; q.y = p.y; q.up = up; } } };
  input.on('down', p => { if (modes.mode !== 'climb') return; if (D?.state === 'flight') { tap(); if (p.type === 'mouse') swallow = true; } else if (!D) swallow = false; });
  input.on('move', p => track(p, false));
  // B1: a touch the system took away (edge swipe, call, notification) is not a thumb let go: it must not launch her
  input.on('up', (p, e) => { if (e?.type === 'pointercancel' && D?.state === 'charge' && D.p && SIDES.some(k => D.p[k].id === p.id)) return cancel(); track(p, true); });
  input.on('key', code => {
    if (code !== 'Space' || modes.mode !== 'climb') return;
    if (D?.state === 'flight') tap(); else if (!D && ready() && grips() && SIDES.every(k => S.hands[k].src === null)) start(null, 0);
  });
  addEventListener('blur', () => { if (D?.state === 'charge') cancel(); });

  return {
    cancel() { if (D?.state === 'charge') cancel(); },
    reset() { D = null; sinkNow = 0; notice = 0; },
    // climb phase, once a frame before the pose
    update(dt) {
      notice = Math.max(0, notice - dt);
      if (!D) { if (ready()) arm(); }
      if (D?.state === 'charge') charging(dt);
      if (!D) sinkNow += -sinkNow * damp(12, dt);
    },
    flight, settle,
    sink: () => sinkNow,
    get charging() { return D?.state === 'charge'; },
    // mouse buttons never drag a hand while Space charges, nor does the click that was a catch
    eats(e) { if (!e.buttons) swallow = false; return swallow || !!D; },
    // what the HUD draws
    get info() {
      if (D?.state === 'charge') return { state: 'charge', charge: D.charge, range: D.range, ok: D.ok, k: D.k, aim: D.aim, origin: D.origin, cand: D.cand, blocked: D.blocked, hand: D.k && pose[JK[D.k] + 'Hand'] };
      if (D?.state === 'flight') return { state: 'flight', t: D.t, apex: K.apex, window: K.window, tap: D.tap, aim: D.aim, cand: D.cand, k: D.k };
      return notice > 0 ? { state: 'notice' } : null;
    },
  };
}
