// Climb camera: swings from the walk camera to face the wall (C.climb.camSwing s), then follows the stance (not the lean) so hand drags stay 1:1 on screen.
import * as THREE from 'three';
import { C } from '../config.js';
import { groundHeight } from '../world/terrain.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), _p2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export function createClimbCam(camera) {
  const st = { t: 1, from: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, focus: new THREE.Vector3(), wall: null, aimUp: 0.5, tilt: 0 };
  function desired(pos, quat) {
    const w = st.wall, D = st.dist || (camera.aspect < 1 ? C.climb.camDistPortrait : C.climb.camDist);
    pos.copy(st.focus).addScaledVector(w.front, D); pos.y = st.focus.y + 0.15; pos.y = Math.max(pos.y, groundHeight(pos.x, pos.z) + 0.5);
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
    begin(wall, focus) { st.wall = wall; st.focus.copy(focus); st.t = 0; st.tilt = 0; st.look = 0; st.dist = 0; st.aimUp = wall.b.lead ? C.climb.lead.camAim : 0.5; st.from.p.copy(camera.position); st.from.q.copy(camera.quaternion); },
    // focus: world point to frame (hips on the wall). snap = jump instead of smoothing
    // L1 pull: a tall wall frames the climber lower (more rock above), and pulls back when hanging on the rope
    update(dt, focus, snap, feet, hang) {
      if (st.wall.b.lead) { const L = C.climb.lead, p = camera.aspect < 1, want = hang ? (p ? L.hangDistPortrait : L.hangDist) : (p ? L.camDistPortrait : L.camDist); // L4: on a long line it pulls back with height, further still resting on the rope or a ledge
        const B = L.back, up = st.wall.b.tall ? Math.max(0, st.focus.y - st.wall.base.y) : 0, rest = hang || st.wall.rest, far = want + (rest ? Math.min(B.restMax, up * B.restPull) + (hang ? 0 : L.hangDist - L.camDist) : Math.min(B.pullMax, Math.max(0, up - 5) * B.pull));
        st.dist = st.dist ? st.dist + (far - st.dist) * Math.min(1, dt * 2.5) : far; }
      st.look += ((st.wall.look || 0) - st.look) * Math.min(1, dt * 1.6);
      st.tilt += ((feet ? 1 : 0) - st.tilt) * Math.min(1, dt * 8); if (!feet && st.tilt < 1e-3) st.tilt = 0;
      st.focus.lerp(focus, snap ? 1 : Math.min(1, dt * 4)); st.t = Math.min(st.t + dt, C.climb.camSwing);
      desired(_p, _q); const e = sstep(st.t / C.climb.camSwing);
      camera.position.lerpVectors(st.from.p, _p, e); camera.quaternion.slerpQuaternions(st.from.q, _q, e); camera.updateMatrixWorld();
    },
    get swung() { return st.t >= C.climb.camSwing; },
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
      const I = C.climb.inspect, k = st.first ? 1 : Math.min(1, dt * 10);
      wall.surf(v.yaw / I.yaw * wall.hw * 0.6, v.y, A);
      dir.copy(wall.front).multiplyScalar(0.6).addScaledVector(A.n, 0.4); dir.y = Math.max(-0.3, Math.min(0.3, A.n.y)); dir.normalize().applyAxisAngle(UP, v.yaw * 0.7);
      p.copy(A.p).addScaledVector(dir, v.dist); p.y = Math.max(p.y, groundHeight(p.x, p.z) + 0.35);
      for (let i = 0; i < 30; i++) { const d = nearest(wall, p); if (d >= I.min + 0.03) break; p.addScaledVector(wall.front, I.min + 0.04 - d); p.y = Math.max(p.y, groundHeight(p.x, p.z) + 0.35); }   // never closer than `min` to any part of the face
      if (p.distanceTo(A.p) > I.max) p.sub(A.p).setLength(I.max).add(A.p);
      st.pos.lerp(p, k); st.at.lerp(A.p, k); st.first = false; st.t = Math.min(st.t + dt, C.climb.camSwing);
      _m.lookAt(st.pos, st.at, UP); q.setFromRotationMatrix(_m); const e = sstep(st.t / C.climb.camSwing);
      camera.position.lerpVectors(st.from.p, st.pos, e); camera.quaternion.slerpQuaternions(st.from.q, q, e); camera.updateMatrixWorld();
    },
  };
}
