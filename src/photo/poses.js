// N14 selfie poses: the standing hero's arms only (the walk pose keeps the legs, hips and head). 1 wave, 2 thumbs-up, 3 chalk clap. The arms reach by the same two-bone IK as the walk.
import * as THREE from 'three';
import { ik2, JOINTS } from '../char/rig.js';

const UP = new THREE.Vector3(0, 1, 0), f = new THREE.Vector3(), r = new THREE.Vector3(), pole = new THREE.Vector3(), h = new THREE.Vector3();
export const POSES = 4;
// out: a pose (15 joints) made from `base` with the arms of pose `k` at time t (s); yaw: where the hero faces
export function posed(base, out, k, yaw, t) {
  for (const j of JOINTS) out[j].copy(base[j]);
  if (!k) return out;
  f.set(Math.sin(yaw), 0, Math.cos(yaw)); r.set(-f.z, 0, f.x);   // r points to the hero's left (as char/walk.js)
  const arm = (side, hand, poleOut) => { const sh = out[side + 'Sh']; out[side + 'Hand'].copy(hand); ik2(sh, hand, 0.39, 0.39, poleOut, out[side + 'El']); };
  if (k === 1) {   // wave: the right hand up beside the head, waving side to side
    const sh = out.rSh, s = Math.sin(t * 7);
    h.copy(sh).addScaledVector(UP, 0.5).addScaledVector(r, -0.22 + s * 0.13).addScaledVector(f, 0.12);
    pole.copy(r).multiplyScalar(-1).addScaledVector(UP, -0.6); arm('r', h, pole);
  } else if (k === 2) {   // thumbs-up: the right fist forward at chest height, a little bob
    const sh = out.rSh; h.copy(sh).addScaledVector(f, 0.46).addScaledVector(UP, 0.04 + Math.sin(t * 3) * 0.015).addScaledVector(r, 0.06);
    pole.copy(UP).multiplyScalar(-1).addScaledVector(r, -0.4); arm('r', h, pole);
  } else if (k === 3) {   // chalk clap: both hands meet in front of the chest and part again, twice a second
    const c = out.chest, gap = 0.035 + 0.11 * Math.abs(Math.sin(t * 6.3));
    for (const [side, sd] of [['l', 1], ['r', -1]]) { h.copy(c).addScaledVector(f, 0.34).addScaledVector(UP, -0.06).addScaledVector(r, sd * gap); pole.copy(r).multiplyScalar(sd).addScaledVector(UP, -0.7); arm(side, h.clone(), pole.clone()); }
  }
  return out;
}
