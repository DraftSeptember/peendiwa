// Walk animator: state -> joint world positions (procedural cycle, 2-bone IK for arms and legs).
import * as THREE from 'three';
import { ik2 } from './rig.js';
import { groundHeight } from '../world/terrain.js';
import { OLD } from './body.js';

const UP = new THREE.Vector3(0, 1, 0), f = new THREE.Vector3(), r = new THREE.Vector3(), t = new THREE.Vector3(), pole = new THREE.Vector3(), hip = new THREE.Vector3();
// s: {x,y,z,yaw,phase,speed,t}
// d: the body's numbers (char/body.js): OLD for everybody else, HERO for the player (the owner's model: its own limb lengths, no stretch)
export function walkPose(s, p, d = OLD) {
  const ra = (d.wU + d.wF) / 0.5;   // how long this body's walking arm is, against the old 0.5 m
  const amp = Math.min(1.4, s.speed / 3.2), run = Math.max(0, (s.speed - 3.2) / 1.8);
  f.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)); r.set(-f.z, 0, f.x);
  const lean = 0.04 + 0.14 * amp, bob = 0.03 * amp * Math.cos(2 * s.phase), br = Math.sin(s.t * 2) * 0.006;
  p.hips.set(s.x, s.y + d.hipH + bob, s.z);
  p.tail.copy(p.hips).addScaledVector(f, -0.2).addScaledVector(UP, 0.08);
  p.chest.copy(p.hips).addScaledVector(UP, d.hc + br).addScaledVector(f, lean * 0.45).addScaledVector(r, Math.sin(s.phase) * 0.02 * amp);
  p.neck.copy(p.chest).addScaledVector(UP, d.cn).addScaledVector(f, lean * 0.3);
  p.head.copy(p.neck).addScaledVector(UP, d.nh).addScaledVector(f, 0.03);
  for (const k of ['l', 'r']) {
    const sd = k === 'l' ? 1 : -1, ph = s.phase + (sd > 0 ? 0 : Math.PI), sw = Math.sin(ph), lift = Math.max(0, Math.cos(ph));
    const stride = (0.18 + 0.2 * Math.min(1, amp)) * (1 + 0.5 * run) * d.kl;
    hip.copy(p.hips).addScaledVector(r, sd * d.hipW).addScaledVector(UP, -d.hipDown);
    const fx = s.x + r.x * sd * d.hipW * 1.1 + f.x * sw * stride, fz = s.z + r.z * sd * d.hipW * 1.1 + f.z * sw * stride;
    const rest = amp < 0.05 ? 0 : 1; // planted in idle
    t.set(fx, groundHeight(fx, fz) + 0.07 + lift * (0.1 + 0.08 * run) * rest, fz);
    p[k + 'Foot'].copy(t);
    pole.copy(f).addScaledVector(UP, 0.15); t.y += d.gap; ik2(hip, t, d.legU, d.legL, pole, p[k + 'Knee']);   // (the ankle of the model is `gap` over the game's foot point)
    // arms swing opposite to the same-side leg
    const sh = p[k + 'Sh'].copy(p.chest).addScaledVector(r, sd * d.shW).addScaledVector(UP, d.shUp);
    const sa = -sw * (0.28 + 0.2 * run) * Math.min(1, amp) * ra;
    t.copy(sh).addScaledVector(UP, -0.44 * ra + 0.1 * run * Math.max(0, -sa * 2)).addScaledVector(f, sa).addScaledVector(r, sd * 0.05);
    pole.subVectors(t, sh); const reach = pole.length(); if (reach > (d.wU + d.wF) * 0.98) t.copy(sh).addScaledVector(pole, (d.wU + d.wF) * 0.98 / reach);   // CC1: a walking arm is a short one (shoulder to wrist ~0.5 m, the wrist at the hip: the fingertips were at the knee); the climb arm (C.climb.arm) is not changed
    p[k + 'Hand'].copy(t);
    pole.copy(f).multiplyScalar(-0.5).addScaledVector(r, sd * 0.6); ik2(sh, t, d.wU, d.wF, pole, p[k + "El"]);
  }
}
