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
  const tgt = new THREE.Vector3(), p = new THREE.Vector3(), mix = new THREE.Vector3(), dlg = { k: 0, yaw: 0, on: false, head: new THREE.Vector3() };
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
  const pitch0 = Math.atan2(C.cam.up - 1.25, C.cam.dist);
  function setAspect(a) {
    const v = a >= 1 ? C.cam.fov : Math.min(135, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(C.cam.minHFov / 2)) / a) * 180 / Math.PI);
    camera.fov = Math.max(C.cam.fov, v); camera.aspect = a; camera.updateProjectionMatrix();
    st.dist = a >= 1 ? C.cam.dist : C.cam.distPortrait;
  }
  // talk: {x, z, head} of the NPC you are speaking to, or null. The camera eases to a 3/4 view from behind-and-beside the hero so the NPC face and bubble stay clear of the hero.
  function update(dt, hero, t, talk = null) {
    st.yaw -= input.orbit.dx * C.cam.orbitSpeed; st.pitch = clamp(st.pitch + input.orbit.dy * C.cam.orbitSpeed, -0.3 - pitch0, 0.9);
    input.orbit.dx = input.orbit.dy = 0;
    // auto-follow (yaw only) when moving and not dragging
    if (hero.s.speed > 0.6 && t - input.lastOrbitT > C.cam.followDelay && ![...input.pointers.values()].some(q => q.role === 'orbit')) {
      let d = hero.s.yaw - st.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); st.yaw += d * Math.min(1, dt * 1.6);
      st.pitch += (0 - st.pitch) * Math.min(1, dt * 0.8);
    }
    if (talk && !dlg.on) { // dialogue opens: pick the side nearest to where the camera already is
      const a = Math.atan2(talk.x - hero.s.x, talk.z - hero.s.z), c1 = a + C.cam.talkAngle, c2 = a - C.cam.talkAngle;
      dlg.yaw = Math.abs(wrap(c1 - st.yaw)) <= Math.abs(wrap(c2 - st.yaw)) ? c1 : c2;
    }
    dlg.on = !!talk; if (talk) dlg.head.copy(talk.head);
    dlg.k = calm ? (talk ? 1 : 0) : dlg.k + ((talk ? 1 : 0) - dlg.k) * Math.min(1, dt * C.cam.talkEase); if (dlg.k < 0.001) dlg.k = 0;
    const yaw = st.yaw + dlg.k * wrap(dlg.yaw - st.yaw), kk = dlg.k * dlg.k * (3 - 2 * dlg.k);
    tgt.set(hero.s.x, hero.s.y + 1.25, hero.s.z);
    if (dlg.k > 0) { mix.set(hero.s.x * 0.5 + dlg.head.x * 0.5, (hero.s.y + 1.25) * 0.5 + dlg.head.y * 0.5, hero.s.z * 0.5 + dlg.head.z * 0.5); tgt.lerp(mix, kk); }
    const pi = clamp(pitch0 + st.pitch, -0.2, 1.2), D = Math.hypot(st.dist, C.cam.up - 1.25) * (1 + (camera.aspect < 1 ? 0.18 : 0.05) * kk), fx = Math.sin(yaw), fz = Math.cos(yaw);
    const boom = (a, d) => p.set(tgt.x - fx * Math.cos(a) * d, tgt.y + Math.sin(a) * d, tgt.z - fz * Math.cos(a) * d);
    const march = a => { // march out from the target until blocked; 0: no room even at the shortest boom
      let best = 0;
      for (let k = 0.4; k <= 1.001; k += 0.05) { boom(a, D * k); if (p.y < groundHeight(p.x, p.z) + 0.45 || blockedAt(p.x, p.y, p.z, 0.7)) break; best = k; }
      return best;
    };
    // B1: no room (your back to a boulder): tilt up and look over it, not sit inside it. Nothing to look over (a trunk, a cliff): the short boom as before
    const sees = a => { for (let k = 0.1; k < 0.39; k += 0.05) { boom(a, D * k); if (blockedAt(p.x, p.y, p.z, 0)) return false; } return true; };   // the near end of the line, to her
    let a = pi, best = march(a);
    if (!best) {
      while (a < 1.35) { a = Math.min(1.35, a + 0.15); best = sees(a) ? march(a) : 0; if (best) break; }
      if (!best) { a = pi; best = 0.4; }
    }
    boom(a, D * best);
    p.y = Math.max(p.y, groundHeight(p.x, p.z) + 0.45);
    camera.position.lerp(p, Math.min(1, dt * 14)); if (dt > 0.2 || camera.position.distanceTo(p) > 8) camera.position.copy(p);
    camera.lookAt(tgt.x, tgt.y + (C.cam.aim ?? 0.15) * (1 - kk) + 0.15 * kk, tgt.z);   // N20: looks a little over the hero (it sits lower, more world above); a talk keeps the old aim camera.updateMatrixWorld();
  }
  return { camera, st, setAspect, update };
}
