// Verlet ragdoll: 15 joint points, distance constraints (4 iterations, fixed 60 Hz step), ground + crash pad + boulder face collision.
// O3 (owner 2026-12-11: "the body sinks into the rock and bounces too hard"): each point's radius is the drawn body's there (char/rig.js), every step ends on the contacts
// (nothing is left under the floor or inside the face between frames), a landing keeps almost none of its speed (floor 0, pad 0.15) and, once down, nothing is thrown
// back up faster than RISE m/s; in front of the face every walk circle of the rock is off (a Blender rock's grid of circles pushed the body into it).
import * as THREE from 'three';
import { JOINTS } from '../char/rig.js';
import { C } from '../config.js';
import { resolve, colliders } from '../world/colliders.js';

const PAIRS = [['head', 'neck'], ['neck', 'chest'], ['chest', 'hips'], ['hips', 'tail'], ['chest', 'lSh'], ['chest', 'rSh'], ['lSh', 'rSh'], ['lSh', 'lEl'], ['lEl', 'lHand'], ['rSh', 'rEl'], ['rEl', 'rHand'],
  ['hips', 'lKnee'], ['lKnee', 'lFoot'], ['hips', 'rKnee'], ['rKnee', 'rFoot'],
  ['lSh', 'hips'], ['rSh', 'hips'], ['neck', 'lSh'], ['neck', 'rSh'], ['lKnee', 'rKnee'], ['chest', 'lKnee'], ['chest', 'rKnee'], ['neck', 'hips']];
// one-sided limits (never closer than): keep a leg or arm from folding its foot/hand into the body, and the two legs from passing through each other
const MINS = [['hips', 'lFoot', 0.55], ['hips', 'rFoot', 0.55], ['lSh', 'lHand', 0.32], ['rSh', 'rHand', 0.32], ['lFoot', 'rFoot', 0.16], ['lKnee', 'rKnee', 0.22], ['chest', 'lFoot', 0.6], ['chest', 'rFoot', 0.6]];
const R = { head: 0.165, neck: 0.08, chest: 0.12, hips: 0.15, tail: 0.12, lSh: 0.09, rSh: 0.09, lEl: 0.065, rEl: 0.065, lHand: 0.055, rHand: 0.055, lKnee: 0.125, rKnee: 0.125, lFoot: 0.08, rFoot: 0.08 };   // O3: the drawn body's radius at each joint (rig.js)
const BACK = { floor: 0, pad: 0.15 }, RISE = 0.6;   // O3: what a landing keeps of its downward speed (was 0.12 and 0.45); m/s a point may rise once the body is down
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
  // In front of the face the rock itself is the wall (wall.clearance), so those circles are switched off there. O3: every circle on the rock's footprint, within the face's width
  // (its centre less than its radius + 0.8 m in front of the face's foot): a Blender rock's grid of 1.2 m circles, some centred 1.7 m out, pushed a falling body 0.6 m into the
  // rock and then up it. And the face is the last push of a contact (then the floor): before, the circles came last and won over the face.
  const bb = wall.b, fd = c => (c.x - wall.base.x) * wall.front.x + (c.z - wall.base.z) * wall.front.z, ud = c => (c.x - wall.base.x) * wall.right.x + (c.z - wall.base.z) * wall.right.z;
  const own = colliders.filter(c => c.r > 0 && fd(c) < c.r + 0.8 && fd(c) > -(bb.d ?? 6) - c.r && Math.abs(ud(c)) <= bb.w / 2 + c.r + 0.3);
  const by = Object.fromEntries(pts.map(x => [x.name, x])), cons = PAIRS.map(([a, b]) => ({ a: by[a], b: by[b], d: by[a].p.distanceTo(by[b].p) }));
  const mins = MINS.map(([a, b, d]) => ({ a: by[a], b: by[b], d }));
  const rd = { age: 0, acc: 0, settled: false, quiet: 0, pts, touched: false, hit: false, maxStep: 0 };   // touched: the floor (N17 lands on it); hit: the floor or the face (O3)
  // F4: a step asks some 75 times where a point may be, and each ask went over every circle on the island (150-800 ms frames on a slow machine). Now over those round
  // the body: all that can touch a point within REACH of the middle, with REACH more to be pushed about in, and made again when a point leaves that square
  const REACH = 6; let near = [], nx = 1e9, nz = 1e9;
  const nearby = p => { if (Math.abs(p.x - nx) > REACH || Math.abs(p.z - nz) > REACH) { nx = p.x; nz = p.z; near = colliders.filter(c => Math.abs(c.x - nx) < c.r + 2 * REACH && Math.abs(c.z - nz) < c.r + 2 * REACH); } return near; };
  function collide(x) {
    const p = x.p, list = nearby(p); let q = wall.uy(p);   // (the list first: below, some circles are switched off for a moment)
    const faceSide = Math.abs(q.u) <= wall.b.w / 2 + 0.3 && (p.x - wall.base.x) * wall.front.x + (p.z - wall.base.z) * wall.front.z > 0;
    if (faceSide) for (const c of own) { c.keep = c.r; c.r = -9; }
    const [rx, rz] = (ctx.air !== undefined && p.y > wall.floor(p.x, p.z) + 1.6) || wall.b.dws ? [p.x, p.z] : resolve(p.x, p.z, x.r * 0.6, list);   // (G-I3b2: over the sea only the rock face stops the body: the pillar's footprint circles would throw it out)
      // L6: high in the air under a roof, the walk circles mean nothing
    if (faceSide) for (const c of own) c.r = c.keep; if (rx !== p.x || rz !== p.z) { p.x = rx; p.z = rz; x.q.lerp(p, 0.3); q = wall.uy(p); }
    if (Math.abs(q.u) <= wall.b.w / 2 && q.y > -0.3 && q.y < wall.h + 0.3) {
      for (let k = 0; k < 3; k++) {   // (O3: a curved face can want a second push: along one normal a point may come to the rock's next bulge)
        const c = wall.clearance(p, o); if (!(c < x.r - 1e-3 && c > -1.2)) break;
        p.addScaledVector(o.n, x.r - c); x.q.lerp(p, 0.5); rd.hit = true;
      }
    }
    const fl = wall.floor(p.x, p.z), onPad = wall.onPad(p.x, p.z);
    if (p.y < fl + x.r) { const vy = Math.min(0, p.y - x.q.y); p.y = fl + x.r; x.q.y = p.y + vy * (onPad ? BACK.pad : BACK.floor); x.q.x += (p.x - x.q.x) * 0.35; x.q.z += (p.z - x.q.z) * 0.35; rd.touched = rd.hit = true; }
  }
  function step() {
    const pin = ctx.pin?.(), hips = pin && by.hips;
    for (const x of pts) x.o.copy(x.p);
    for (const x of pts) { const vx = (x.p.x - x.q.x) * 0.996, vy = (x.p.y - x.q.y) * 0.996, vz = (x.p.z - x.q.z) * 0.996; x.q.copy(x.p); x.p.x += vx; x.p.y += vy + G * H * H; x.p.z += vz; }
    if (pin) { hips.p.copy(pin); for (const [j, k] of [['chest', 1.5], ['neck', 1.7], ['head', 1.8]]) by[j].p.y -= G * H * H * k; }
    for (let it = 0; it < 4; it++) {
      for (const c of mins) { const dx = c.b.p.x - c.a.p.x, dy = c.b.p.y - c.a.p.y, dz = c.b.p.z - c.a.p.z, l = Math.hypot(dx, dy, dz) || 1e-6; if (l >= c.d) continue; const k = (l - c.d) / l * 0.5; c.a.p.x += dx * k; c.a.p.y += dy * k; c.a.p.z += dz * k; c.b.p.x -= dx * k; c.b.p.y -= dy * k; c.b.p.z -= dz * k; }
      for (const c of cons) { const dx = c.b.p.x - c.a.p.x, dy = c.b.p.y - c.a.p.y, dz = c.b.p.z - c.a.p.z, l = Math.hypot(dx, dy, dz) || 1e-6, k = (l - c.d) / l * 0.5; c.a.p.x += dx * k; c.a.p.y += dy * k; c.a.p.z += dz * k; c.b.p.x -= dx * k; c.b.p.y -= dy * k; c.b.p.z -= dz * k; }
      for (const x of pts) if (x !== hips) collide(x);
      if (pin) hips.p.copy(pin);
    }
    for (const c of cons) { const dx = c.b.p.x - c.a.p.x, dy = c.b.p.y - c.a.p.y, dz = c.b.p.z - c.a.p.z, l = Math.hypot(dx, dy, dz) || 1e-6, k = (l - c.d) / l * 0.5; c.a.p.x += dx * k; c.a.p.y += dy * k; c.a.p.z += dz * k; c.b.p.x -= dx * k; c.b.p.y -= dy * k; c.b.p.z -= dz * k; }
    // O3: then the contacts once more, so what is drawn is never under the floor or in the rock (the bones' last pass used to leave a knee 12-17 cm in the ground)
    for (const x of pts) if (x !== hips) collide(x);
    if (pin) hips.p.copy(pin);
    // O3: once down, nothing rises faster than RISE (the bones' pushes off the floor were thrown back up as a bounce)
    if (rd.hit && !pin) for (const x of pts) if (x.p.y - x.q.y > RISE * H) x.q.y = x.p.y - RISE * H;
    let mv = 0; for (const x of pts) { if (!Number.isFinite(x.p.x + x.p.y + x.p.z)) { x.p.copy(x.q); } mv = Math.max(mv, x.p.distanceTo(x.q) / H); }
    rd.age += H; rd.maxStep = Math.max(rd.maxStep, mv * H); rd.quiet = (rd.touched && mv < 0.45) ? rd.quiet + H : 0; if (rd.age > 0.7 && rd.quiet > 0.35) rd.settled = true;
  }
  // O3: the pose it starts from (the climb's last frame) can have an elbow or a knee in the rock: out with it at once, its speed kept (the caller draws update(0, pose))
  { const pin = ctx.pin?.(); for (const x of pts) { if (pin && x === by.hips) continue; const ox = x.p.x, oy = x.p.y, oz = x.p.z, qx = x.q.x, qy = x.q.y, qz = x.q.z; collide(x); x.q.set(qx + x.p.x - ox, qy + x.p.y - oy, qz + x.p.z - oz); } rd.touched = rd.hit = false; }
  for (const x of pts) x.o = x.p.clone();
  // F4: drawn between the last two steps (a screen at 144 Hz saw a step, then nothing, then a step; a frame a hair short at 60 Hz saw none, then two)
  rd.update = (dt, out) => { rd.acc += Math.min(dt, 0.1); while (rd.acc >= H) { rd.acc -= H; step(); } for (const x of pts) out[x.name].lerpVectors(x.o, x.p, rd.acc / H); };
  return rd;
}
