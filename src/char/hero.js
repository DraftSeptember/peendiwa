import * as THREE from 'three';
import { C } from '../config.js';
import { newPose } from './rig.js';
import { walkPose } from './walk.js';
import { groundHeight } from '../world/terrain.js';
import { resolve } from '../world/colliders.js';

export function createHero() {
  const W = C.walk, s = { x: C.world.camp[0] + 1.5, z: C.world.camp[1] + 7.5, y: 0, yaw: Math.PI, vx: 0, vz: 0, speed: 0, phase: 0, t: 0 };
  s.y = groundHeight(s.x, s.z);
  const pose = newPose();
  return {
    s, pose,
    teleport(x, z, yaw) { [s.x, s.z] = resolve(x, z, W.radius); s.y = groundHeight(s.x, s.z); s.vx = s.vz = 0; if (yaw !== undefined) s.yaw = yaw; },
    // mv: {x,y,mag,run} relative to camera yaw camYaw
    update(dt, mv, camYaw) {
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -fz, rz = fx;
      const sp = mv.mag > 0 ? (mv.run ? W.run : W.speed) * Math.min(1, mv.mag > 0.85 ? 1 : mv.mag / 0.85) : 0;
      const tx = (fx * mv.y + rx * mv.x) * sp, tz = (fz * mv.y + rz * mv.x) * sp;
      let ddx = tx - s.vx, ddz = tz - s.vz; const dl = Math.hypot(ddx, ddz), mx = W.accel * dt;
      if (dl > mx) { ddx *= mx / dl; ddz *= mx / dl; } s.vx += ddx; s.vz += ddz;
      const nx = s.x + s.vx * dt, nz = s.z + s.vz * dt, [px, pz] = resolve(nx, nz, W.radius);
      const moved = Math.hypot(px - s.x, pz - s.z); s.x = px; s.z = pz;
      s.speed = Math.min(Math.hypot(s.vx, s.vz), moved / Math.max(dt, 1e-4) + 0.3);
      if (s.speed > 0.3 && Math.hypot(s.vx, s.vz) > 0.3) {
        const want = Math.atan2(s.vx, s.vz); let d = want - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        s.yaw += Math.sign(d) * Math.min(Math.abs(d), W.turn * dt);
      }
      s.y += (groundHeight(s.x, s.z) - s.y) * Math.min(1, dt * 18);
      s.t += dt; s.phase += moved / (s.speed > 3.4 ? 2.4 : 1.7) * Math.PI * 2;
      walkPose(s, pose);
    },
  };
}
