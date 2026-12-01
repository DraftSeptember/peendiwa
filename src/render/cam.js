// Third-person walk camera: orbit by drag, auto-follow after 1.5 s, pulled in by colliders and ground.
import * as THREE from 'three';
import { C } from '../config.js';
import { groundHeight } from '../world/terrain.js';
import { blockedAt } from '../world/colliders.js';
import { input } from '../core/input.js';
import { clamp } from '../world/noise.js';

export function createCam() {
  const camera = new THREE.PerspectiveCamera(C.cam.fov, 1, C.cam.near, C.cam.far);
  const st = { yaw: Math.PI, pitch: 0, dist: C.cam.dist, tgt: new THREE.Vector3() };
  const tgt = new THREE.Vector3(), p = new THREE.Vector3();
  const pitch0 = Math.atan2(C.cam.up - 1.25, C.cam.dist);
  function setAspect(a) {
    const v = a >= 1 ? C.cam.fov : Math.min(135, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(C.cam.minHFov / 2)) / a) * 180 / Math.PI);
    camera.fov = Math.max(C.cam.fov, v); camera.aspect = a; camera.updateProjectionMatrix();
    st.dist = a >= 1 ? C.cam.dist : C.cam.distPortrait;
  }
  function update(dt, hero, t) {
    st.yaw -= input.orbit.dx * C.cam.orbitSpeed; st.pitch = clamp(st.pitch + input.orbit.dy * C.cam.orbitSpeed, -0.3 - pitch0, 0.9);
    input.orbit.dx = input.orbit.dy = 0;
    // auto-follow (yaw only) when moving and not dragging
    if (hero.s.speed > 0.6 && t - input.lastOrbitT > C.cam.followDelay && ![...input.pointers.values()].some(q => q.role === 'orbit')) {
      let d = hero.s.yaw - st.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); st.yaw += d * Math.min(1, dt * 1.6);
      st.pitch += (0 - st.pitch) * Math.min(1, dt * 0.8);
    }
    tgt.set(hero.s.x, hero.s.y + 1.25, hero.s.z);
    const pi = clamp(pitch0 + st.pitch, -0.2, 1.2), D = Math.hypot(st.dist, 0.65), fx = Math.sin(st.yaw), fz = Math.cos(st.yaw);
    let best = 0.4; // march out from the target until blocked
    for (let k = 0.4; k <= 1.001; k += 0.05) {
      const d = D * k; p.set(tgt.x - fx * Math.cos(pi) * d, tgt.y + Math.sin(pi) * d, tgt.z - fz * Math.cos(pi) * d);
      if (p.y < groundHeight(p.x, p.z) + 0.45 || blockedAt(p.x, p.y, p.z, 0.7)) break; best = k;
    }
    const d = D * best; p.set(tgt.x - fx * Math.cos(pi) * d, tgt.y + Math.sin(pi) * d, tgt.z - fz * Math.cos(pi) * d);
    p.y = Math.max(p.y, groundHeight(p.x, p.z) + 0.45);
    camera.position.lerp(p, Math.min(1, dt * 14)); if (dt > 0.2 || camera.position.distanceTo(p) > 8) camera.position.copy(p);
    camera.lookAt(tgt.x, tgt.y + 0.15, tgt.z); camera.updateMatrixWorld();
  }
  return { camera, st, setAspect, update };
}
