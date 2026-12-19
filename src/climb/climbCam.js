// Climb camera: swings from the walk camera to face the wall (C.climb.camSwing s), then follows the stance (not the lean) so hand drags stay 1:1 on screen.
import * as THREE from 'three';
import { C } from '../config.js';
import { groundHeight } from '../world/terrain.js';
import { lens, worldToScreen } from '../render/lens.js';
import { input } from '../core/input.js';
import { damp, spring } from '../core/ease.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _p2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const _s = new THREE.Vector2(), _a = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
export function createClimbCam(camera) {
  const st = { t: 1, from: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, focus: new THREE.Vector3(), wall: null, aimUp: 0.5, tilt: 0 };
  // L6 under a roof: the camera stands out towards the mouth and looks up at the rock as far as the rock is past vertical; level, from further off, while the climber hangs in the air
  function under(pos, quat) {
    const w = st.wall, K = C.climb.lead.cave.cam, p = camera.aspect < 1, air = st.lead.air, D = (air ? (p ? K.airPortrait : K.air) : p ? K.distPortrait : K.dist) * st.fit, a = st.up * Math.PI / 180;
    pos.copy(st.focus).addScaledVector(w.front, D * Math.cos(a)); pos.y = Math.max(st.focus.y + 0.15 - D * Math.sin(a), groundHeight(pos.x, pos.z) + 0.4);
    if (air) _t.copy(st.focus).setY(st.focus.y + 0.6); else { const y = w.uy(st.focus); w.surf(y.u, y.y, _a); _t.copy(st.focus).addScaledVector(_a.t, K.aim); const n = st.lead.next(); if (n) _t.lerp(_p2.copy(n).add(st.focus).multiplyScalar(0.5), 0.35); }
    // a little from the side (towards the middle of the cave): the draws under the roof show past the climber's body
    const yaw = -Math.sign(w.b.u0) * K.side * Math.PI / 180; pos.sub(st.focus).applyAxisAngle(UP, yaw).add(st.focus); _t.sub(st.focus).applyAxisAngle(UP, yaw).add(st.focus);
    _m.lookAt(pos, _t, UP); quat.setFromRotationMatrix(_m);
    if (st.tilt) quat.multiply(_r.setFromAxisAngle(RIGHT, -st.tilt * C.climb.limbs.tilt * Math.PI / 180));
  }
  const upFor = () => { const w = st.wall, K = C.climb.lead.cave.cam; return st.lead.air ? K.airTilt : Math.min(K.tiltMax, Math.max(0, w.b.dev.angle(w.uy(st.focus).y) - K.tiltFrom)); };
  // ease the distance until head, hands, hips and the next quickdraw are in the picture
  function fit(dt) {
    const [mx, my] = C.climb.lead.cave.cam.margin; let out = false, roomy = true;
    for (const q of st.lead.frame()) { worldToScreen(q, camera, _s); const x = _s.x / lens.size.w, y = _s.y / lens.size.h, d = Math.min(x - mx, 1 - mx - x, y - my, 1 - my - y); if (d < 0) out = true; if (d < 0.07) roomy = false; }
    const rate = out ? 0.9 : roomy ? -0.2 : 0; st.fitV = (st.fitV || 0) + (rate - (st.fitV || 0)) * damp(5, dt);   // F4: it starts and stops pulling back gently (it was 0.12 m from the first frame after a release)
    st.fit = Math.max(1, Math.min(1.8, st.fit + st.fitV * dt));
  }
  function desired(pos, quat) {
    if (st.wall.b.eye) return st.wall.b.eye(st, pos, quat);   // D1: a deep water solo wall has its own (climb/dws.js)
    if (st.wall.dev) return under(pos, quat);
    const w = st.wall, D = st.dist || (camera.aspect < 1 ? C.climb.camDistPortrait : C.climb.camDist) * (w.b.lead ? 1 : C.open.boulderCam);   // N2: a boulder is framed from further off, so the whole problem and its pad are in the picture
    pos.copy(st.focus).addScaledVector(w.front, D); pos.y = st.focus.y + C.climb.camLow; pos.y = Math.max(pos.y, groundHeight(pos.x, pos.z) + 0.5);   // C7: a little under the climber, looking up (N20: +0.15)
    _t.copy(st.focus); _t.y += st.aimUp;
    _m.lookAt(pos, _t, UP); quat.setFromRotationMatrix(_m);
    if (st.look > 1e-3) {   // L4: at the anchor of a long line the camera swings out beside the climber and looks out past them to the sea
      const e = sstep(st.look), B = C.climb.lead.back, V = camera.aspect < 1 ? B.viewPortrait : B.view, s = w.b.side; _p2.copy(st.focus).addScaledVector(w.right, s * V[0]).addScaledVector(w.front, V[1]); _p2.y += V[2]; _t.copy(st.focus).addScaledVector(w.right, -s * V[3]).addScaledVector(w.front, V[4]); _t.y -= V[5];
      _m.lookAt(_p2, _t, UP); pos.lerp(_p2, e); quat.slerp(_r.setFromRotationMatrix(_m), e);
    }
    if (st.tilt) quat.multiply(_r.setFromAxisAngle(RIGHT, -st.tilt * C.climb.limbs.tilt * Math.PI / 180));   // G14c: look down a little while a foot is dragged
  }
  return {
    st,
    begin(wall, focus, lead) { st.wall = wall; st.lead = lead; st.fit = 1; st.fitV = 0; st.up = 0; st.focus.copy(focus); st.t = 0; st.tilt = 0; st.look = 0; st.dist = 0; st.aimUp = wall.b.lead ? C.climb.lead.camAim : 0.5; st.from.p.copy(camera.position); st.from.q.copy(camera.quaternion); },
    // focus: world point to frame (hips on the wall). snap = jump instead of smoothing
    // L1 pull: a tall wall frames the climber lower (more rock above), and pulls back when hanging on the rope
    // fall: the body can be shoved a metre in one step of the ragdoll (off the rock's footprint): the focus goes after it on a spring, not at full speed from the first frame
    update(dt, focus, snap, feet, hang, fall) {
      if (st.wall.b.lead) { const L = C.climb.lead, p = camera.aspect < 1, want = hang ? (p ? L.hangDistPortrait : L.hangDist) : (p ? L.camDistPortrait : L.camDist); // L4: on a long line it pulls back with height, further still resting on the rope or a ledge
        const B = L.back, up = st.wall.b.tall ? Math.max(0, st.focus.y - st.wall.base.y) : 0, rest = hang || st.wall.rest, far = want + (rest ? Math.min(B.restMax, up * B.restPull) + (hang ? 0 : L.hangDist - L.camDist) : Math.min(B.pullMax, Math.max(0, up - 5) * B.pull));
        if (st.dist) spring(st, 'dist', far, 4, dt); else { st.dist = far; st.distV = 0; } }   // F4: on a spring (both hands off the rock moved `far` by metres, and the first frame was 13 cm)
      st.look += ((st.wall.look || 0) - st.look) * damp(1.6, dt);
      st.tilt += ((feet ? 1 : 0) - st.tilt) * damp(8, dt); if (!feet && st.tilt < 1e-3) st.tilt = 0;
      const held = focus === st.focus;   // a limb is dragged: the camera holds still
      if (fall) { spring(st.focus, 'x', focus.x, 8, dt); spring(st.focus, 'y', focus.y, 8, dt); spring(st.focus, 'z', focus.z, 8, dt); }
      else { st.focus.lerp(focus, snap ? 1 : damp(4, dt)); st.focus.xV = st.focus.yV = st.focus.zV = 0; }
      st.t = Math.min(st.t + dt, C.climb.camSwing);
      if (st.wall.dev && !held) st.up += (upFor() - st.up) * damp(2.5, dt);
      desired(_p, _q); const e = sstep(st.t / C.climb.camSwing);
      camera.position.lerpVectors(st.from.p, _p, e); camera.quaternion.slerpQuaternions(st.from.q, _q, e); camera.updateMatrixWorld();
      if (st.wall.dev && !st.wall.b.eye && !held && e >= 1) fit(dt);
    },
    get swung() { return st.t >= C.climb.camSwing; },
  };
}
// B1 belay camera: behind and below the belayer (further out than her, so under a roof too) and to the side, looking up the line. She, the last clip, you and the rope's belly stay
// in the picture. B1b: it follows her; drag to look round, and it comes back to her when you let go.
export function createBelayCam(camera) {
  const st = { t: 0, from: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, pos: new THREE.Vector3(), at: new THREE.Vector3(), yaw: 0, pitch: 0, pull: 0, idle: 0, first: true, out: [] };
  const low = new THREE.Vector3(), p = new THREE.Vector3(), at = new THREE.Vector3(), q = new THREE.Quaternion(), you = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector2();
  // aim at the middle of the angles the points are seen under (a long line is seen far better that way than by a middle point)
  function aim(from, points, out) {
    let y0 = 9, y1 = -9, p0 = 9, p1 = -9, ref = null;
    for (const q of points) { d.subVectors(q, from); let yaw = Math.atan2(d.x, d.z); const pit = Math.atan2(d.y, Math.hypot(d.x, d.z)); ref ??= yaw; yaw = ref + Math.atan2(Math.sin(yaw - ref), Math.cos(yaw - ref)); y0 = Math.min(y0, yaw); y1 = Math.max(y1, yaw); p0 = Math.min(p0, pit); p1 = Math.max(p1, pit); }
    const yaw = (y0 + y1) / 2, pit = Math.min(1.35, (p0 + p1) / 2);
    return out.set(Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)).multiplyScalar(4).add(from);
  }
  return {
    st,
    begin() { st.t = 0; st.first = true; st.yaw = st.pitch = st.pull = st.idle = 0; st.from.p.copy(camera.position); st.from.q.copy(camera.quaternion); },
    // o = {wall, belayer {x, y, z}, hips, head, feet [2], clip, loop (lowest point of the hanging rope), drag (a look-round drag is held)}
    update(dt, o) {
      const K = C.belay.cam, w = o.wall, f = w.front, r = w.right, b = o.belayer, fwd = (x, z) => x * f.x + z * f.z, lat = (x, z) => x * r.x + z * r.z;
      st.idle = o.drag || input.orbit.dx || input.orbit.dy ? 0 : st.idle + dt;
      st.yaw = Math.max(-K.yaw, Math.min(K.yaw, st.yaw - input.orbit.dx * C.cam.orbitSpeed)); st.pitch = Math.max(-0.35, Math.min(1.2, st.pitch + input.orbit.dy * C.cam.orbitSpeed)); input.orbit.dx = input.orbit.dy = 0;
      if (st.idle > K.back) { const k = Math.max(0, 1 - dt * 2.5); st.yaw *= k; st.pitch *= k; }
      you.set(b.x, b.y + 1.35, b.z); low.set(b.x, b.y + 0.25, b.z); if (o.loop) low.lerp(o.loop, 0.5);
      const high = Math.max(0, o.hips.y - b.y), out = Math.max(fwd(b.x, b.z), fwd(o.hips.x, o.hips.z)) + K.dist + 0.22 * Math.max(0, high - 3) + st.pull;
      const side = Math.sign(lat(b.x, b.z) - lat(o.hips.x, o.hips.z)) || 1, across = lat(b.x, b.z) + side * K.side;
      p.set(f.x * out + r.x * across, b.y + K.up, f.z * out + r.z * across);
      p.sub(you).applyAxisAngle(UP, st.yaw).add(you); p.y = Math.max(p.y + st.pitch * 2.2, groundHeight(p.x, p.z) + 0.5);
      st.pos.lerp(p, st.first ? 1 : damp(3, dt));
      const must = [o.head, o.feet[0], o.feet[1], o.clip];
      aim(st.pos, [...must, you, low], at);
      st.at.lerp(at, st.first ? 1 : damp(5, dt)); st.first = false; st.t = Math.min(st.t + dt, C.climb.camSwing);
      _m.lookAt(st.pos, st.at, UP); q.setFromRotationMatrix(_m); const e = sstep(st.t / C.climb.camSwing);
      camera.position.lerpVectors(st.from.p, st.pos, e); camera.quaternion.slerpQuaternions(st.from.q, q, e); camera.updateMatrixWorld();
      // something is outside the margins: step back; plenty of room: come in again
      const [mx, my] = K.margin; let off = false, roomy = true;
      for (const v of [...must, you, low]) { worldToScreen(v, camera, s); const x = s.x / lens.size.w, y = s.y / lens.size.h, m = Math.min(x - mx, 1 - mx - x, y - my, 1 - my - y); if (m < 0) off = true; if (m < 0.08) roomy = false; }
      if (e >= 1) st.pull = off ? Math.min(14, st.pull + dt * 3) : roomy ? Math.max(0, st.pull - dt * 0.6) : st.pull;
    },
  };
}
// G13 inspect camera: looks at a point of the face from `dist` metres, swung round the face by `yaw`. Never closer than C.inspect.min to the rock nor under the ground.
export function createInspectCam(camera) {
  const st = { t: 0, from: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, pos: new THREE.Vector3(), at: new THREE.Vector3(), first: true };
  const A = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() }, B = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() }, dir = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Vector3();
  // distance from p to the face around it (the wall skin sampled every 8 cm within 96 cm)
  function nearest(wall, p) {
    const c = wall.uy(p, uv); let best = 9;
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { wall.surf(Math.max(-wall.hw, Math.min(wall.hw, c.u + i * 0.08)), Math.max(wall.y0, Math.min(wall.y1, c.y + j * 0.08)), B); best = Math.min(best, p.distanceTo(B.p)); }
    return wall.clearance(p, B) < 0 ? 0 : best;
  }
  const uv = {};
  return {
    st,
    begin() { st.t = 0; st.first = true; st.from.p.copy(camera.position); st.from.q.copy(camera.quaternion); },
    // v = {yaw, y, dist}
    update(dt, wall, v) {
      const I = C.climb.inspect, k = st.first ? 1 : damp(10, dt);
      wall.surf(v.yaw / I.yaw * wall.hw * 0.6, v.y, A);
      if (wall.dev) dir.copy(wall.front).multiplyScalar(0.35).addScaledVector(A.n, 0.8).normalize().applyAxisAngle(UP, v.yaw * 0.5);   // L6: from under the roof
      else { dir.copy(wall.front).multiplyScalar(0.6).addScaledVector(A.n, 0.4); dir.y = Math.max(-0.3, Math.min(0.3, A.n.y)); dir.normalize().applyAxisAngle(UP, v.yaw * 0.7); }
      p.copy(A.p).addScaledVector(dir, v.dist); p.y = Math.max(p.y, groundHeight(p.x, p.z) + 0.35);
      for (let i = 0; i < 30; i++) { const d = nearest(wall, p); if (d >= I.min + 0.03) break; p.addScaledVector(wall.dev ? A.n : wall.front, I.min + 0.04 - d); p.y = Math.max(p.y, groundHeight(p.x, p.z) + 0.35); }   // never closer than `min` to any part of the face
      if (p.distanceTo(A.p) > I.max) p.sub(A.p).setLength(I.max).add(A.p);
      st.pos.lerp(p, k); st.at.lerp(A.p, k); st.first = false; st.t = Math.min(st.t + dt, C.climb.camSwing);
      _m.lookAt(st.pos, st.at, UP); q.setFromRotationMatrix(_m); const e = sstep(st.t / C.climb.camSwing);
      camera.position.lerpVectors(st.from.p, st.pos, e); camera.quaternion.slerpQuaternions(st.from.q, q, e); camera.updateMatrixWorld();
    },
  };
}
