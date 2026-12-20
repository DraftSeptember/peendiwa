import * as THREE from 'three';
import { C } from '../config.js';
import { newPose, JOINTS } from './rig.js';
import { walkPose } from './walk.js';
import { HERO } from './body.js';
import { groundHeight } from '../world/terrain.js';
import { resolve, forgetStep } from '../world/colliders.js';
import { damp } from '../core/ease.js';

export function createHero() {
  const W = C.walk, s = { x: C.world.camp[0] + 1.5, z: C.world.camp[1] + 7.5, y: 0, yaw: Math.PI, vx: 0, vz: 0, speed: 0, phase: 0, t: 0 };
  s.y = groundHeight(s.x, s.z);
  const pose = newPose();
  let ease = null;   // F4: settle()
  return {
    s, pose,
    teleport(x, z, yaw) { forgetStep(); [s.x, s.z] = resolve(x, z, W.radius); s.y = groundHeight(s.x, s.z); s.vx = s.vz = 0; if (yaw !== undefined) s.yaw = yaw; },
    // mv: {x,y,mag,run} relative to camera yaw camYaw
    update(dt, mv, camYaw) {
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -fz, rz = fx;
      const sp = mv.mag > 0 ? (mv.run ? W.run : W.speed) * Math.min(1, mv.mag > 0.85 ? 1 : mv.mag / 0.85) : 0;
      const tx = (fx * mv.y + rx * mv.x) * sp, tz = (fz * mv.y + rz * mv.x) * sp;
      let ddx = tx - s.vx, ddz = tz - s.vz; const dl = Math.hypot(ddx, ddz), mx = W.accel * dt;
      if (dl > mx) { ddx *= mx / dl; ddz *= mx / dl; } const ox = s.vx, oz = s.vz; s.vx += ddx; s.vz += ddz;
      const nx = s.x + (ox + s.vx) / 2 * dt, nz = s.z + (oz + s.vz) / 2 * dt, [px, pz] = resolve(nx, nz, W.radius);
      const moved = Math.hypot(px - s.x, pz - s.z); s.x = px; s.z = pz;
      s.speed = Math.min(Math.hypot(s.vx, s.vz), moved / Math.max(dt, 1e-4) + 0.3);
      if (s.speed > 0.3 && Math.hypot(s.vx, s.vz) > 0.3) {
        const want = Math.atan2(s.vx, s.vz); let d = want - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        s.yaw += Math.sign(d) * Math.min(Math.abs(d), W.turn * dt);
      }
      s.y += (groundHeight(s.x, s.z) - s.y) * damp(18, dt);
      s.t += dt; s.phase += moved / (s.speed > 3.4 ? 2.4 : 1.7) * Math.PI * 2;
      walkPose(s, pose, HERO);   // HM2: the player's body is the model's
      if (ease && ease.from.hips.distanceToSquared(pose.hips) < 9 && (ease.t += dt) < ease.T) { const x = ease.t / ease.T, e = x * x * x * (x * (x * 6 - 15) + 10); for (const j of JOINTS) pose[j].lerpVectors(ease.from[j], pose[j], e); } else ease = null;
    },
    // F4: go from the pose shown now into the walking one over T s, not at once (call before the body is put somewhere near)
    settle(T) { ease = { from: Object.fromEntries(JOINTS.map(j => [j, pose[j].clone()])), t: 0, T }; },
  };
}
