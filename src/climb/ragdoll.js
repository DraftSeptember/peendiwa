// Verlet ragdoll: 15 joint points, distance constraints (4 iterations, fixed 60 Hz step), ground + crash pad + boulder face collision, pad bounce.
import * as THREE from 'three';
import { JOINTS } from '../char/rig.js';
import { C } from '../config.js';
import { resolve, colliders } from '../world/colliders.js';

const PAIRS = [['head', 'neck'], ['neck', 'chest'], ['chest', 'hips'], ['hips', 'tail'], ['chest', 'lSh'], ['chest', 'rSh'], ['lSh', 'rSh'], ['lSh', 'lEl'], ['lEl', 'lHand'], ['rSh', 'rEl'], ['rEl', 'rHand'],
  ['hips', 'lKnee'], ['lKnee', 'lFoot'], ['hips', 'rKnee'], ['rKnee', 'rFoot'],
  ['lSh', 'hips'], ['rSh', 'hips'], ['neck', 'lSh'], ['neck', 'rSh'], ['lKnee', 'rKnee'], ['chest', 'lKnee'], ['chest', 'rKnee'], ['neck', 'hips']];
// one-sided limits (never closer than): keep a leg or arm from folding its foot/hand into the body, and the two legs from passing through each other
const MINS = [['hips', 'lFoot', 0.55], ['hips', 'rFoot', 0.55], ['lSh', 'lHand', 0.32], ['rSh', 'rHand', 0.32], ['lFoot', 'rFoot', 0.16], ['lKnee', 'rKnee', 0.22], ['chest', 'lFoot', 0.6], ['chest', 'rFoot', 0.6]];
const R = { head: 0.15, hips: 0.14, chest: 0.12, neck: 0.08, tail: 0.1, lFoot: 0.07, rFoot: 0.07 };
const H = 1 / 60, G = -9.8, o = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };

// pose: joint map (written every step); prev: joint map of the previous frame (velocity seed); dt: that frame step. ctx: {wall, pin?}
// L1: pin() = where the harness is held (a rope catch): the hips follow it, and the torso is buoyed so the climber sits up under the rope instead of hanging head down
export function createRagdoll(pose, prev, dt, ctx) {
  const wall = ctx.wall, push = new THREE.Vector3(), K = C.climb, swing = K.fallSwing * Math.max(0, Math.sin(wall.b.angle * Math.PI / 180));
  const pts = JOINTS.map(name => {
    const p = pose[name].clone(), v = prev ? p.clone().sub(prev[name]).divideScalar(Math.max(dt, 1e-3)) : new THREE.Vector3(); if (v.length() > 4) v.setLength(4);
    wall.surf(wall.uy(p).u, wall.uy(p).y, o); push.copy(o.n).multiplyScalar(ctx.air ?? K.fallPush); v.add(push); if (swing && ctx.air === undefined) v.addScaledVector(wall.front, -swing);   // let go: a little push away from the rock; on an overhang the body swings back in under it
    return { name, p, q: p.clone().addScaledVector(v, -H), r: R[name] ?? 0.08 };
  });
  // the walk circles of this boulder (a chain along its width, radius d/2 + 0.2) reach past the rock face: a point hanging on the face is inside them and was thrown out sideways at 10+ m/s.
  // In front of the face the rock itself is the wall (wall.clearance), so those circles are switched off there.
  const bb = wall.b, own = colliders.filter(c => Math.abs(c.r - (bb.d / 2 + 0.2)) < 1e-6 && Math.abs((c.x - wall.base.x) * wall.front.x + (c.z - wall.base.z) * wall.front.z) < 0.02 && Math.abs((c.x - wall.base.x) * wall.right.x + (c.z - wall.base.z) * wall.right.z) <= bb.w / 2);
  const by = Object.fromEntries(pts.map(x => [x.name, x])), cons = PAIRS.map(([a, b]) => ({ a: by[a], b: by[b], d: by[a].p.distanceTo(by[b].p) }));
  const mins = MINS.map(([a, b, d]) => ({ a: by[a], b: by[b], d }));
  const rd = { age: 0, acc: 0, settled: false, quiet: 0, pts, touched: false, maxStep: 0 };
  function collide(x) {
    const p = x.p, fl = wall.floor(p.x, p.z), onPad = wall.onPad(p.x, p.z);
    if (p.y < fl + x.r) { const vy = p.y - x.q.y; p.y = fl + x.r; x.q.y = p.y + vy * (onPad ? 0.45 : 0.12); x.q.x += (p.x - x.q.x) * 0.2; x.q.z += (p.z - x.q.z) * 0.2; rd.touched = true; }
    const q = wall.uy(p);
    if (Math.abs(q.u) <= wall.b.w / 2 && q.y > -0.3 && q.y < wall.h + 0.3) {
      const c = wall.clearance(p, o);
      if (c < x.r && c > -1.2) { p.addScaledVector(o.n, x.r - c); x.q.lerp(p, 0.3); }
    }
    const faceSide = Math.abs(q.u) <= wall.b.w / 2 + 0.3 && (p.x - wall.base.x) * wall.front.x + (p.z - wall.base.z) * wall.front.z > 0;
    if (faceSide) for (const c of own) { c.keep = c.r; c.r = -9; }
    const [rx, rz] = (ctx.air !== undefined && p.y > fl + 1.6) || wall.b.dws ? [p.x, p.z] : resolve(p.x, p.z, x.r * 0.6);   // (G-I3b2: over the sea only the rock face stops the body: the pillar's footprint circles would throw it out)
      // L6: high in the air under a roof, the walk circles mean nothing
    if (faceSide) for (const c of own) c.r = c.keep; if (rx !== p.x || rz !== p.z) { p.x = rx; p.z = rz; x.q.lerp(p, 0.3); }
  }
  function step() {
    const pin = ctx.pin?.(), hips = pin && by.hips;
    for (const x of pts) { const vx = (x.p.x - x.q.x) * 0.996, vy = (x.p.y - x.q.y) * 0.996, vz = (x.p.z - x.q.z) * 0.996; x.q.copy(x.p); x.p.x += vx; x.p.y += vy + G * H * H; x.p.z += vz; }
    if (pin) { hips.p.copy(pin); for (const [j, k] of [['chest', 1.5], ['neck', 1.7], ['head', 1.8]]) by[j].p.y -= G * H * H * k; }
    for (let it = 0; it < 4; it++) {
      for (const c of mins) { const dx = c.b.p.x - c.a.p.x, dy = c.b.p.y - c.a.p.y, dz = c.b.p.z - c.a.p.z, l = Math.hypot(dx, dy, dz) || 1e-6; if (l >= c.d) continue; const k = (l - c.d) / l * 0.5; c.a.p.x += dx * k; c.a.p.y += dy * k; c.a.p.z += dz * k; c.b.p.x -= dx * k; c.b.p.y -= dy * k; c.b.p.z -= dz * k; }
      for (const c of cons) { const dx = c.b.p.x - c.a.p.x, dy = c.b.p.y - c.a.p.y, dz = c.b.p.z - c.a.p.z, l = Math.hypot(dx, dy, dz) || 1e-6, k = (l - c.d) / l * 0.5; c.a.p.x += dx * k; c.a.p.y += dy * k; c.a.p.z += dz * k; c.b.p.x -= dx * k; c.b.p.y -= dy * k; c.b.p.z -= dz * k; }
      for (const x of pts) if (x !== hips) collide(x);
      if (pin) hips.p.copy(pin);
    }
    for (const c of cons) { const dx = c.b.p.x - c.a.p.x, dy = c.b.p.y - c.a.p.y, dz = c.b.p.z - c.a.p.z, l = Math.hypot(dx, dy, dz) || 1e-6, k = (l - c.d) / l * 0.5; c.a.p.x += dx * k; c.a.p.y += dy * k; c.a.p.z += dz * k; c.b.p.x -= dx * k; c.b.p.y -= dy * k; c.b.p.z -= dz * k; }
    if (pin) hips.p.copy(pin);
    // last pass: bone lengths win over the contact pushes
    let mv = 0; for (const x of pts) { if (!Number.isFinite(x.p.x + x.p.y + x.p.z)) { x.p.copy(x.q); } mv = Math.max(mv, x.p.distanceTo(x.q) / H); }
    rd.age += H; rd.maxStep = Math.max(rd.maxStep, mv * H); rd.quiet = (rd.touched && mv < 0.45) ? rd.quiet + H : 0; if (rd.age > 0.7 && rd.quiet > 0.35) rd.settled = true;
  }
  rd.update = (dt, out) => { rd.acc += Math.min(dt, 0.1); while (rd.acc >= H) { rd.acc -= H; step(); } for (const x of pts) out[x.name].copy(x.p); };
  return rd;
}
