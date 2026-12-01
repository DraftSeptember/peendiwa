// Climb camera: swings from the walk camera to face the wall (C.climb.camSwing s), then follows the stance (not the lean) so hand drags stay 1:1 on screen.
import * as THREE from 'three';
import { C } from '../config.js';
import { groundHeight } from '../world/terrain.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _t = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export function createClimbCam(camera) {
  const st = { t: 1, from: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, focus: new THREE.Vector3(), wall: null, aimUp: 0.5 };
  function desired(pos, quat) {
    const w = st.wall, D = camera.aspect < 1 ? C.climb.camDistPortrait : C.climb.camDist;
    pos.copy(st.focus).addScaledVector(w.front, D); pos.y = st.focus.y + 0.15; pos.y = Math.max(pos.y, groundHeight(pos.x, pos.z) + 0.5);
    _t.copy(st.focus); _t.y += st.aimUp;
    _m.lookAt(pos, _t, UP); quat.setFromRotationMatrix(_m);
  }
  return {
    st,
    begin(wall, focus) { st.wall = wall; st.focus.copy(focus); st.t = 0; st.from.p.copy(camera.position); st.from.q.copy(camera.quaternion); },
    // focus: world point to frame (hips on the wall). snap = jump instead of smoothing
    update(dt, focus, snap) {
      st.focus.lerp(focus, snap ? 1 : Math.min(1, dt * 4)); st.t = Math.min(st.t + dt, C.climb.camSwing);
      desired(_p, _q); const e = sstep(st.t / C.climb.camSwing);
      camera.position.lerpVectors(st.from.p, _p, e); camera.quaternion.slerpQuaternions(st.from.q, _q, e); camera.updateMatrixWorld();
    },
    get swung() { return st.t >= C.climb.camSwing; },
  };
}
