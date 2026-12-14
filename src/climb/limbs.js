// G14c grab the limb you touch (replaces the G14 foot mode). At touch-down the finger takes the free limb nearest on screen (2 hands, 2 feet, hips) within K.limbs.touch px;
// nothing near = the old rule (left half = left hand, right = right). F3 (owner 2026-12-14): with the mouse the button names the hand, wherever the cursor is (left button =
// left hand, right = right); Shift+click takes the free limb nearest the cursor within K.limbs.mouse px, as before (feet, hips). The drag is relative, as before.
// A foot or the hips only start to move once the pointer has travelled `slop` px, so a tap changes nothing. Also here: the hips drag (COG shift) and how long a placed foot is kept.
import * as THREE from 'three';
import { C } from '../config.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { screenToRay, worldToScreen } from '../render/lens.js';
import { JK, bodyJoints } from './ik.js';
import { newPose } from '../char/rig.js';

const K = C.climb.limbs, FT = C.climb.feet, SIDES = ['L', 'R'], isG = h => h.state === 'grip' || h.state === 'snap', V = () => new THREE.Vector3();
const ALL = [['hand', 'L'], ['hand', 'R'], ['foot', 'L'], ['foot', 'R'], ['hips', 'H']];

// c: the climber's insides {S, pose, camera, begin(h, src), beginFoot(F, src), release(h), releaseFoot(F), dragBy, hipOf, resetFoot, toAuto, eats(e)}
export function createLimbs(c) {
  const { S, pose } = c, hips = { src: null }, pend = new Map(), sp = new THREE.Vector2(), plane = new THREE.Plane(), hit = V(), was = V(), n = V(), A = { p: V(), n: V(), t: V() }, root = V(), body = newPose(), want = new THREE.Vector2();
  S.shift = { u: 0, y: 0 };   // the hips drag: an offset from the stance, at most K.climb.lean long

  const point = (kind, k) => (kind === 'hips' ? pose.hips : pose[JK[k] + (kind === 'hand' ? 'Hand' : 'Foot')]);
  const pending = F => [...pend.values()].some(q => q.F === F);
  const free = (kind, k) => (kind === 'hand' ? S.hands[k].src === null : kind === 'foot' ? S.feet[k].src === null && !pending(S.feet[k]) : hips.src === null && SIDES.some(q => isG(S.hands[q])));
  function limbAt(x, y, mouse) {
    let best = null, bd = mouse ? K.mouse : K.touch;
    for (const [kind, k] of ALL) { if (!free(kind, k)) continue; worldToScreen(point(kind, k), c.camera, sp); const d = Math.hypot(sp.x - x, sp.y - y); if (d <= bd) { bd = d; best = { kind, k, d }; } }
    return best;
  }
  function pick(x, y, mouse, side, src, shift) {
    const q = (mouse && !shift ? null : limbAt(x, y, mouse)) ?? { kind: 'hand', k: side };   // F3: a plain click = the button's hand
    S.last.grab = { kind: q.kind, k: q.k, d: q.d ?? null };
    if (q.kind === 'hand') c.begin(S.hands[q.k], src); else if (q.kind === 'foot') pend.set(src, { F: S.feet[q.k], dx: 0, dy: 0 }); else { hips.src = src; pend.set(src, { F: null, dx: 0, dy: 0 }); }
  }
  const dragFoot = (F, dx, dy) => c.dragBy(F, dx, dy, c.hipOf(F.k, root), FT.reach);
  function clampShift() { const s = S.shift, l = Math.hypot(s.u, s.y); if (l > C.climb.lean) { s.u *= C.climb.lean / l; s.y *= C.climb.lean / l; } }
  // pointer delta -> hips shift, 1:1 on screen: find the stance whose hips appear where they did plus the delta. The step is measured on the plane of the wall through the hips and
  // corrected against the solved body (the hips stand off a curved face, so one step alone runs short or long).
  const hipsAt = () => { bodyJoints(S.wall, S.fu + S.lean.u + S.shift.u, S.fy + S.lean.y + S.shift.y, body); return body.hips; };
  function onPlane(x, y, out) { return screenToRay(x, y, c.camera).intersectPlane(plane, out); }
  function shiftBy(dx, dy) {
    const w = S.wall, p = hipsAt(), q = w.uy(p); w.surf(q.u, q.y, A); n.copy(A.n); if (n.y > 0.3) { n.y = 0.3; n.normalize(); }
    plane.setFromNormalAndCoplanarPoint(n, p); worldToScreen(p, c.camera, want); want.x += dx; want.y += dy;
    for (let it = 0; it < 4; it++) {
      worldToScreen(hipsAt(), c.camera, sp); if (!onPlane(sp.x, sp.y, was) || !onPlane(want.x, want.y, hit)) return;
      hit.sub(was); S.shift.u += hit.dot(w.right); S.shift.y += w.along(hit, q.y); clampShift();
    }
  }
  const held = src => hips.src === src || pend.has(src) || SIDES.some(k => S.hands[k].src === src || S.feet[k].src === src);
  function move(src, dx, dy) {
    const q = pend.get(src);
    if (q) { q.dx += dx; q.dy += dy; if (Math.hypot(q.dx, q.dy) < K.slop) return; pend.delete(src); if (!q.F) shiftBy(q.dx, q.dy); else if (c.beginFoot(q.F, src)) dragFoot(q.F, q.dx, q.dy); return; }
    if (hips.src === src) shiftBy(dx, dy);
    for (const k of SIDES) { if (S.hands[k].src === src) c.dragBy(S.hands[k], dx, dy); if (S.feet[k].src === src) dragFoot(S.feet[k], dx, dy); }
  }
  function drop(src) {
    pend.delete(src); if (hips.src === src) hips.src = null;
    for (const k of SIDES) { if (S.hands[k].src === src) c.release(S.hands[k]); if (S.feet[k].src === src) c.releaseFoot(S.feet[k]); }
  }
  // desktop: each button takes its own hand as it goes down (F3); with Shift held, the limb nearest the cursor. Both buttons together = two fingers.
  let bits = 0;
  function mouseSync(e) {
    if (c.eats(e)) { bits = e.buttons; return; }
    for (const [bit, k] of [[1, 'L'], [2, 'R']]) { const src = 'mouse' + k; if (e.buttons & bit) { if (!(bits & bit) && !held(src)) pick(e.clientX, e.clientY, true, k, src, e.shiftKey); } else if (held(src)) drop(src); }
    bits = e.buttons;
  }
  const on = () => modes.mode === 'climb' && S.phase === 'climb';
  input.on('down', (p, e) => { if (!on()) return; if (p.type === 'mouse') { bits = 0; mouseSync(e); } else pick(p.x, p.y, false, p.x < innerWidth / 2 ? 'L' : 'R', p.id); });
  input.on('move', (p, e) => { if (!on()) return; if (p.type !== 'mouse') { move(p.id, p.dx, p.dy); return; } mouseSync(e); for (const k of SIDES) move('mouse' + k, p.dx, p.dy); });
  input.on('up', p => { if (p.type === 'mouse') { bits = 0; drop('mouseL'); drop('mouseR'); } else drop(p.id); });

  // fold the hips shift into the stance: nothing moves now, and the stance eases on from there
  function bake() { S.fu += S.shift.u; S.fy += S.shift.y; S.shift.u = S.shift.y = 0; }

  return {
    limbAt, point, bake,
    get hipsHeld() { return hips.src !== null; },
    // before the stance is solved
    update() {
      if (S.phase !== 'climb') { hips.src = null; pend.clear(); if (S.phase !== 'top' && S.phase !== 'exit') S.shift.u = S.shift.y = 0; return; }
      if (!SIDES.some(k => isG(S.hands[k]))) { hips.src = null; bake(); }
    },
    // after the arms have pulled the hips back: a drag past what the arms allow does not wind up
    after(sink) { if (hips.src === null) return; S.shift.u = S.hu - S.fu - S.lean.u; S.shift.y = S.hy - S.fy - S.lean.y + sink; clampShift(); },
    // a hand has taken a new hold: the hips go back to the stance; a foot the player set is kept for K.limbs.keep such moves, then auto-feet may have it again
    handMove() {
      bake();
      for (const k of SIDES) {
        const F = S.feet[k]; if (!(F.state === 'set' || F.state === 'flag') || !(F.keep >= 0) || --F.keep >= 0) continue;
        if (F.state === 'flag') c.toAuto(F, pose.hips); else { c.resetFoot(F); F.cur = F.hold; }
      }
    },
  };
}
