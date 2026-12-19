// B5: getting on or off a boat is a walk, not a warp. The figure goes from where it stands to the seat (or from the seat to the shore) at a walking pace with a small hop over the gunwale,
// so no frame moves it more than a few cm (it was 5-7 m in one frame at the rowboat and up to 11 m at a kayak). Shared by climb/dws.js (the rowboat) and world/paddle.js (the kayaks).
import * as THREE from 'three';
import { walkPose } from '../char/walk.js';
import { ik2 } from '../char/rig.js';
import { groundHeight } from '../world/terrain.js';

export const STEP = { speed: 2.6, min: 0.5, max: 3.2, hop: 0.2, still: 0.6, turn: 1.5 };   // m/s of the walk; s (shortest, longest); m of the hop; m: nearer than this there is no walk to show; rad/s the heading a camera follows may turn
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const pole = new THREE.Vector3(), hip = new THREE.Vector3(), rr = new THREE.Vector3();

export function createStep() {
  const S = { on: false, t: 0, T: 0, from: { x: 0, y: 0, z: 0 }, maxStep: 0, n: 0 }, sim = { x: 0, y: 0, z: 0, yaw: 0, hd: 0, phase: 0, speed: 0, t: 0 };
  let lx = 0, lz = 0, ly = 0;
  return {
    S, sim,
    // from: {x, y, z} where the feet are now; to: {x, y, z} where they will be (read again every frame, a boat moves); yaw: how the figure faces at the start
    start(from, to, yaw = 0) {
      const d = Math.hypot(to.x - from.x, to.z - from.z); if (d < STEP.still) { S.on = false; return false; }
      S.on = true; S.t = 0; S.T = Math.min(STEP.max, Math.max(STEP.min, d / STEP.speed)); Object.assign(S.from, from); S.maxStep = 0; S.n = 0;
      sim.x = lx = from.x; sim.y = ly = from.y; sim.z = lz = from.z; sim.yaw = sim.hd = yaw; sim.phase = 0; sim.speed = 0; return true;
    },
    // one frame: sim is where the figure is now; returns true while the walk goes on (false on the frame it arrives: sim is then exactly `to`)
    advance(dt, to, t) {
      if (!S.on) return false;
      S.t += dt; const k = Math.min(1, S.t / S.T), e = sstep(k);
      sim.x = S.from.x + (to.x - S.from.x) * e; sim.z = S.from.z + (to.z - S.from.z) * e; sim.y = S.from.y + (to.y - S.from.y) * e + Math.sin(Math.PI * e) * STEP.hop * Math.min(1, e * 6) * Math.min(1, (1 - e) * 6);
      const moved = Math.hypot(sim.x - lx, sim.z - lz), vy = sim.y - ly; lx = sim.x; lz = sim.z; ly = sim.y; S.maxStep = Math.max(S.maxStep, Math.hypot(moved, vy)); S.n++;
      if (moved > 1e-4) { let d = Math.atan2(to.x - S.from.x, to.z - S.from.z) - sim.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); sim.yaw += d * Math.min(1, dt * 10); }
      { const d = Math.atan2(Math.sin(sim.yaw - sim.hd), Math.cos(sim.yaw - sim.hd)), m = STEP.turn * dt; sim.hd += Math.max(-m, Math.min(m, d)); }   // hd: the heading for a camera that follows (hero.s.yaw): the figure turns to its way at once, the camera's follow must not
      sim.speed = dt > 0 ? Math.min(3.2, moved / dt) : 0; sim.phase += moved / 1.7 * Math.PI * 2; sim.t = t;
      if (k >= 1) { S.on = false; return false; }
      return true;
    },
    // the pose of the walk, feet on the deck's height (walkPose puts them on the sea floor)
    pose(pose) {
      walkPose(sim, pose);
      for (const k of ['l', 'r']) {
        const f = pose[k + 'Foot'], lift = Math.max(0, f.y - groundHeight(f.x, f.z) - 0.07), sd = k === 'l' ? 1 : -1; f.y = sim.y + 0.07 + lift;
        rr.set(-Math.cos(sim.yaw), 0, Math.sin(sim.yaw)); hip.copy(pose.hips).addScaledVector(rr, sd * 0.1); pole.set(Math.sin(sim.yaw), 0.15, Math.cos(sim.yaw)); ik2(hip, f, 0.46, 0.46, pole, pose[k + 'Knee']);
      }
    },
  };
}
