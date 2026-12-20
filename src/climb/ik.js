// Climb pose solver: hips in face coords -> 15 joints wrapped on the wall surface; arms/legs by 2-bone IK; foot placement.
// Screen sides: 'L' = screen-left hand/foot = rig joints 'r' (rig +side is screen right when seen from the wall), 'R' = screen-right = rig 'l'.
import * as THREE from 'three';
import { ik2 } from '../char/rig.js';
import { C } from '../config.js';
import { B as BD } from '../char/body.js';   // HM2: the body being solved (the player's: the model's own limbs; Nok's: the old numbers)

const K = C.climb, A = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() }, B = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
const D = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() }, E = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };
const pole = new THREE.Vector3(), v = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
export const JK = { L: 'r', R: 'l' }, SD = { L: -1, R: 1 };

// torso, head, shoulders, hips and leg roots. Returns pose (joints) plus frame info in `info`.
export function bodyJoints(wall, hu, hy, p, info) {
  const right = wall.right;
  wall.surf(hu, hy, A); const hang = 0.27 + 0.2 * Math.max(0, -A.n.y);
  p.hips.copy(A.p).addScaledVector(A.n, hang);
  const rise = wall.dev ? 1 : 0, cy = hy + BD.hc * (rise || A.t.y); wall.surf(hu, cy, B); p.chest.copy(B.p).addScaledVector(B.n, 0.25);
  const ny = cy + BD.cn * (rise || B.t.y); wall.surf(hu, ny, D); p.neck.copy(D.p).addScaledVector(D.n, 0.26);
  wall.surf(hu, ny + BD.nh * (rise || D.t.y), E); p.head.copy(E.p).addScaledVector(E.n, 0.3);
  p.tail.copy(p.hips).addScaledVector(A.n, 0.22).addScaledVector(A.t, 0.04);
  p.lSh.copy(p.chest).addScaledVector(right, BD.shW).addScaledVector(B.t, BD.shUp);
  p.rSh.copy(p.chest).addScaledVector(right, -BD.shW).addScaledVector(B.t, BD.shUp);
  if (info) { info.n = B.n; info.t = B.t; info.hn = A.n; }
}
export function hipRoot(p, wall, key, out) { out.copy(p.hips).addScaledVector(wall.right, key === 'R' ? BD.hipW : -BD.hipW); out.y -= BD.hipDown; return out; }

// arms + legs from hand/foot positions (world). frame normal/tangent from info.
const wf = new THREE.Vector3(), wp = new THREE.Vector3(), pv = new THREE.Vector3();
// keep the elbow/knee on the side it was on last frame (continuous: no flips when the limb passes the pole direction); the desired pole pulls it 15% per frame of 1/60 s
function sticky(pole, prevJoint, root, f) {
  pv.subVectors(prevJoint, root); if (pv.lengthSq() < 1e-6) return; pole.normalize(); pv.normalize(); const keep = Math.pow(0.85, f); pole.multiplyScalar(1 - keep).addScaledVector(pv, keep);
}
// joint step cap: the folded limb (hand close to the shoulder) swings its elbow fast for a small hand move. Limit the per-frame step and
// slide the joint back onto the circle of valid joints (both bones keep their exact length).
const cp = new THREE.Vector3(), cc = new THREE.Vector3(), cd = new THREE.Vector3(), cq = new THREE.Vector3(), JSTEP = 0.1;
function capStep(out, prev, a, t, l, f) {
  cq.subVectors(out, prev); const m = cq.length(); if (m <= JSTEP * f || m > 0.6) return;
  cd.subVectors(t, a); let L = cd.length(); const max = 2 * l * 0.999; if (L > max) L = max; if (L < 1e-4) return; cd.normalize();
  const h = Math.sqrt(Math.max(0, l * l - L * L / 4)); cc.copy(a).addScaledVector(cd, L / 2);
  cp.copy(prev).addScaledVector(cq, JSTEP * f / m).sub(cc); cp.addScaledVector(cd, -cp.dot(cd)); if (cp.lengthSq() < 1e-8) return;
  out.copy(cc).addScaledVector(cp.setLength(h), 1);
}
const pe = new THREE.Vector3(), an = new THREE.Vector3();
export function limbs(wall, p, hands, feet, info, e = 1) {
  const f = info.dt ? info.dt * 60 : 1;   // (frames of 1/60 s that this one is)
  wf.copy(wall.front).negate();   // walk-pose forward (towards the wall), for the blend from the walk animation
  for (const k of ['L', 'R']) {
    const j = JK[k], sd = SD[k];
    p[j + 'Hand'].copy(hands[k]); pole.copy(info.t).multiplyScalar(-0.35).addScaledVector(wall.right, sd * 0.9).addScaledVector(info.n, 0.35);
    if (e < 1) { wp.copy(wf).multiplyScalar(-0.5).addScaledVector(wall.right, sd * 0.6); pole.lerpVectors(wp, pole, e); }
    sticky(pole, p[j + 'El'], p[j + 'Sh'], f);
    pe.copy(p[j + 'El']); ik2(p[j + 'Sh'], p[j + 'Hand'], BD.armU, BD.armF, pole, p[j + 'El']); if (e >= 1) capStep(p[j + 'El'], pe, p[j + 'Sh'], p[j + 'Hand'], (BD.armU + BD.armF) / 2, f);
    p[j + 'Foot'].copy(feet[k]); hipRoot(p, wall, k, v);
    pole.copy(wall.right).multiplyScalar(sd * 1.0).addScaledVector(info.n, 0.25).addScaledVector(info.t, 0.1);
    if (e < 1) { wp.copy(wf).addScaledVector(UPV, 0.15); pole.lerpVectors(wp, pole, e); }
    sticky(pole, p[j + 'Knee'], v, f);
    pe.copy(p[j + 'Knee']); an.copy(p[j + 'Foot']); an.y += BD.gap; ik2(v, an, BD.legU, BD.legL, pole, p[j + 'Knee']); if (e >= 1) capStep(p[j + 'Knee'], pe, v, an, (BD.legU + BD.legL) / 2, f);
  }
}

// ---- feet
const S1 = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() }, root = new THREE.Vector3(), gp = new THREE.Vector3();
export const TOE = 0.2;
// smear/ground target for a foot of side k below hips (face coords hu, hy)
export function footTarget(wall, k, hu, hy, hipsPos, occupied, out) {
  const sd = SD[k], rootP = hipRoot({ hips: hipsPos }, wall, k, root), kl = BD.kl;   // (kl: this body's leg against the old 0.92 m: the windows below were made for that)
  let best = null, bs = 1e9;
  const at = wall.dev ? wall.uy(hipsPos).y : 0;
  for (const h of wall.holds) {      // real footholds: any hold 0.55..0.95 below the hips on this side
    const dy = wall.dev ? at - h.y : hipsPos.y - h.pos.y; if (dy < 0.55 * kl || dy > 0.95 * kl) continue;
    if (sd * (h.u - hu) < -0.15 || Math.abs(h.u - hu) > 0.5) continue;
    if (occupied(h)) continue;
    gp.copy(h.pos).addScaledVector(h.n, h.depth + TOE * 0.7); const d3 = gp.distanceTo(rootP); if (d3 > 0.88 * kl) continue;
    const s = Math.abs(dy - 0.8 * kl) / kl + Math.abs(h.u - (hu + sd * 0.14)) * 0.6; if (s < bs) { bs = s; best = h; }
  }
  if (best && bs < 0.5) { out.pos.copy(best.pos).addScaledVector(best.n, best.depth + TOE * 0.7); out.hold = best; return out; }
  const uf = hu + sd * 0.14; let bd = null, bsc = 1e9;
  for (let d = 0.5 * kl; d <= 0.96 * kl + 1e-6; d += 0.04 * kl) {
    wall.surf(uf, hy - d, S1); const fl = wall.floor(S1.p.x, S1.p.z) - wall.base.y;
    let pos;
    if ((wall.dev ? S1.p.y - wall.base.y : hy - d) < fl + 0.1) { wall.surf(uf, fl + 0.12, S1); pos = new THREE.Vector3().copy(S1.p).addScaledVector(S1.n, 0.3); pos.y = wall.floor(pos.x, pos.z) + 0.07; }
    else pos = new THREE.Vector3().copy(S1.p).addScaledVector(S1.n, TOE);
    const d3 = pos.distanceTo(rootP), sc = Math.abs(d - 0.8 * kl) / kl + (d3 > 0.86 * kl ? 4 + d3 : 0); if (sc < bsc) { bsc = sc; bd = pos; }
  }
  out.pos.copy(bd); out.hold = null; return out;
}
