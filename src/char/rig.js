// A pose is a map of 15 joint world positions. Walk animator, climb solver and ragdoll only output joints;
// createRig() draws tapered ellipsoid segments between them (one InstancedMesh, shared by hero and NPCs).
import * as THREE from 'three';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shadowRange } from '../world/boulders.js';

export const JOINTS = ['head', 'neck', 'chest', 'hips', 'tail', 'lSh', 'rSh', 'lEl', 'rEl', 'lHand', 'rHand', 'lKnee', 'rKnee', 'lFoot', 'rFoot'];
// CC1 body shapes and face parts (data/look.js has the indices). BODY: yoke, torso, hips, thigh, depth multipliers (Body 1 is the hero as she always was; 2 has a slimmer waist and fuller hips; 3 is sturdier all round).
// The joints are the same for all three (a body never changes how you climb), only the drawn thickness differs. EYES: [half width, half height, lift, catch-light size]; BROWS: [half width, thickness, depth, lift].
const LK0 = { b: 3, hs: 1, ey: 0, br: 0, tp: 0, pn: 0, ht: 2 }, BODY = [[1.2, 1.08, 0.84, 0.94, 1, 0.08, 0], [0.82, 0.76, 1.1, 1.12, 1, -0.045, 1], [0.98, 0.92, 1.04, 1.05, 1.05, -0.005, 0], [1, 1, 1, 1, 1, 0, 0]];   // [yoke, torso, hips, thigh, depth, shoulder shift m, bust]; row 3 = the NPCs (no look): as they always were
const EYES = [[0.016, 0.021, 0, 0.0055], [0.017, 0.011, -0.004, 0], [0.02, 0.027, 0.003, 0.007], [0.021, 0.0075, 0.003, 0]], BROWS = [[0.027, 0.0065, 0.011, 0], [0.03, 0.011, 0.013, 0], [0.026, 0.0045, 0.009, 0], [0.025, 0.0055, 0.01, 0.014]];
const _tc = new Map(), tint = (hex, f, k) => { const key = hex + f + k; let c = _tc.get(key); if (!c) _tc.set(key, c = new THREE.Color(hex).multiplyScalar(f).lerp(new THREE.Color('#c8604a'), k)); return c; };   // the cheeks: the skin a little darker and redder
export const newPose = () => Object.fromEntries(JOINTS.map(j => [j, new THREE.Vector3()]));
export const OUTFITS = {
  hero: { skin: '#b9805a', top: '#2fa3a0', pants: '#d9683c', hat: '#f2b441', bag: '#f4ecd8', hair: '#26312f' },
};

// two-bone IK: elbow/knee position for root a, target t, bone lengths, pole direction (bend towards)
const _d = new THREE.Vector3(), _p = new THREE.Vector3();
export function ik2(a, t, l1, l2, pole, out = new THREE.Vector3()) {
  _d.subVectors(t, a); let L = _d.length(); const max = (l1 + l2) * 0.999; if (L > max) L = max; if (L < 1e-4) L = 1e-4;
  _d.normalize(); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)); if (_p.lengthSq() < 1e-6) _p.set(0, 0, 1); _p.normalize();
  return out.copy(a).addScaledVector(_d, x).addScaledVector(_p, h);
}

export function createRig(maxChars = 8, lo = false) {   // N12 lo: a far copy for background people (coarser spheres, no face details)
  // L1c: both spheres cast their shadow with a coarser one (a little wider, to the same outline)
  const ball = (w, h, lw, lh, m, n) => { const a = new THREE.SphereGeometry(1, w, h), b = new THREE.SphereGeometry(1, lw, lh).scale(1.08, 1.04, 1.08), im = new THREE.InstancedMesh(mergeGeometries([a, b]), m, n); shadowRange(im, a.index.count, b.index.count); return im; };
  const mesh = lo ? ball(6, 4, 4, 2, toon('#ffffff', { cloth: 'hero' }), maxChars * 80) : ball(8, 6, 6, 3, toon('#ffffff', { cloth: 'hero' }), maxChars * 80);   // CC1 tris budget: 8 round (was 10): 80 + 24 triangles an ellipsoid instead of 124
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxChars * 80 * 3), 3);
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.count = 0;
  // heads: own finer sphere (12x9, the 8x5 sphere had a cone chin), child of the rig mesh
  const hmesh = lo ? ball(8, 6, 5, 3, mesh.material, maxChars) : ball(12, 9, 7, 5, mesh.material, maxChars);
  hmesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(maxChars * 3), 3);
  hmesh.frustumCulled = false; hmesh.castShadow = true; hmesh.receiveShadow = true; hmesh.count = 0; mesh.add(hmesh);
  // CC1 tris budget: the small pieces (eyes, brows, cheeks, ears, nose, mouth, buttons, fingers: every radius under 4.5 cm) are drawn from their own coarse sphere (6x4: 36 + 16 triangles)
  const smesh = lo ? ball(4, 3, 3, 2, mesh.material, maxChars * 32) : ball(6, 4, 4, 2, mesh.material, maxChars * 32), SMALL = 0.045, SCAP = maxChars * 32;
  smesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(SCAP * 3), 3);
  smesh.frustumCulled = false; smesh.castShadow = true; smesh.receiveShadow = true; smesh.count = 0; mesh.add(smesh);
  let nh = 0, ns = 0;
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), col = new THREE.Color(), tmp = new THREE.Vector3();
  let n = 0;
  function put(c, axis, side, rx, ry, rz, hex) {
    Y.copy(axis).normalize();
    X.copy(side).addScaledVector(Y, -side.dot(Y)); if (X.lengthSq() < 1e-6) X.set(1, 0, 0).addScaledVector(Y, -Y.x); X.normalize();
    Z.crossVectors(X, Y);
    M.makeBasis(X.multiplyScalar(rx), Y.multiplyScalar(ry), Z.multiplyScalar(rz)).setPosition(c);
    if (ns < SCAP && rx < SMALL && ry < SMALL && rz < SMALL) { smesh.setMatrixAt(ns, M); smesh.setColorAt(ns, col.set(hex)); ns++; } else { mesh.setMatrixAt(n, M); mesh.setColorAt(n, col.set(hex)); n++; }
  }
  const _a2 = new THREE.Vector3(), _c2 = new THREE.Vector3(), hc = new THREE.Vector3(), _b = new THREE.Vector3(), mid = new THREE.Vector3(), ax = new THREE.Vector3();
  function seg(a, b, r, hex, side, rz = r) { mid.addVectors(a, b).multiplyScalar(0.5); ax.subVectors(b, a); const l = ax.length(); put(mid, ax, side, r, l / 2 * 1.12 + r * 0.45, rz, hex); }
  const _shc = new Map(), shade = (hex, f) => { const k = hex + '|' + f; let c = _shc.get(k); if (!c) _shc.set(k, c = new THREE.Color(hex).multiplyScalar(f)); return c; };   // A4: a darker / lighter tone of a cloth colour for folds and trims
  const _la = new THREE.Vector3(), _lb = new THREE.Vector3(), _sp = new THREE.Vector3();
  function limb(a, b, r0, r1, n, cut, hexA, hexB, sideV) {   // n pieces from a to b, radius r0 -> r1, colour hexA while t < cut else hexB
    _lb.subVectors(b, a); const L = _lb.length(), sp = L / n, h = sp * 1.3;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; _la.copy(a).addScaledVector(_lb, t); const r = r0 + (r1 - r0) * t; put(_la, _lb, sideV, r, h, r, t < cut ? hexA : hexB); }
  }
  const UP = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(), side = new THREE.Vector3(), fwdL = new THREE.Vector3(), hatA = new THREE.Vector3(), shAx = new THREE.Vector3(), shW = new THREE.Vector3();
  return {
    mesh,
    begin() { n = 0; nh = 0; ns = 0; },
    end() { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; hmesh.count = nh; hmesh.instanceMatrix.needsUpdate = true; hmesh.instanceColor.needsUpdate = true; smesh.count = ns; smesh.instanceMatrix.needsUpdate = true; smesh.instanceColor.needsUpdate = true; },
    // draw one character from its pose. scale s adjusts thickness only (NPC variety)
    draw(p, o = OUTFITS.hero, s = 1, sh = null) {
      const shoeOn = sh?.mode === 'feet';
      side.subVectors(p.lSh, p.rSh).normalize();
      fwd.set(side.z, 0, -side.x).normalize(); // body forward (side = left minus right)
      const face = o.look ? fwdL.copy(o.look) : fwd;   // climb: face direction (towards the moving hand or up); the body keeps fwd
      const L = o.lk ?? LK0, [ky, kt, kh, kl, kd, ksh, kb] = BODY[L.b], ka = 1 + (ky - 1) * 0.7, tank = L.tp === 1, hood = L.tp === 2, shirt = L.tp === 3;   // CC1: body shape and clothes styles (data/look.js); an outfit without `lk` (the NPCs) draws as before
      seg(p.chest, p.hips, 0.17 * kt * s, o.top, side, 0.11 * kd * s);
      mid.lerpVectors(p.lSh, p.rSh, 0.5).addScaledVector(UP, -0.03); shW.subVectors(p.lSh, p.rSh); if (tank) { mid.addScaledVector(UP, 0.035); put(mid, shW, UP, 0.05 * ky * s, 0.125 + ksh * 0.5, 0.115 * kd * s, o.top); } else put(mid, shW, UP, (tank ? 0.06 : 0.085) * ky * s, shW.length() / 2 + ksh + (tank ? -0.03 : 0.05), 0.12 * kd * s, o.top);   // yoke: one solid band from shoulder to shoulder (a tank's is shorter: the shoulders are bare)
      put(p.hips, UP, side, 0.2 * kh * s, 0.15 * s, 0.15 * kd * s, o.pants);
      mid.copy(p.hips).addScaledVector(UP, 0.07); put(mid, UP, side, (0.5 * (0.17 * kt + 0.2 * kh) + (hood ? 0.015 : 0.005)) * s, hood ? 0.045 : 0.034, 0.158 * kd * s, o.top);                 // CC1: the hem is a thin band between the waist and the hips (it was a fat ring); a hoodie's is a little deeper
      mid.copy(p.hips).addScaledVector(UP, 0.04); put(mid, UP, side, 0.5 * (0.17 * kt + 0.2 * kh) * s, 0.007, 0.156 * kd * s, shade(o.top, 0.72));       // its darker edge
      if (kb) for (const sd of [-1, 1]) { mid.copy(p.chest).addScaledVector(fwd, 0.1 * kd).addScaledVector(side, sd * 0.065).addScaledVector(UP, -0.075); put(mid, UP, side, 0.058, 0.052, 0.05, o.top); }   // CC1: a small bust (body 2), under the cloth
      if (hood) { mid.copy(p.neck).addScaledVector(fwd, -0.085).addScaledVector(UP, 0.0); put(mid, UP, side, 0.13, 0.075, 0.1, shade(o.top, 0.9)); }   // the hood, bunched at the back of the neck
      else if (shirt) { mid.copy(p.neck).addScaledVector(UP, -0.03); put(mid, UP, side, 0.1, 0.035, 0.092, shade(o.top, 1.2)); for (let i = 0; i < 3; i++) { mid.lerpVectors(p.chest, p.hips, 0.1 + i * 0.22).addScaledVector(fwd, 0.118 * kd).addScaledVector(UP, 0.03); put(mid, UP, side, 0.014, 0.014, 0.01, shade(o.top, 1.3)); } }   // a collar and three buttons
      seg(p.neck, p.head, 0.06, o.skin, side);
      tmp.subVectors(p.head, p.neck).normalize();
      mid.copy(p.neck).addScaledVector(tmp, 0.035); put(mid, tmp, side, 0.08, 0.12, 0.075, o.skin);   // neck: a thick short column that runs up into the head (no cone, no gap)
      mid.copy(p.head).addScaledVector(tmp, -0.02);                                                     // head sits 2 cm down on the neck
      Y.copy(tmp).normalize(); X.copy(side).addScaledVector(Y, -side.dot(Y)).normalize(); Z.crossVectors(X, Y);
      M.makeBasis(X.multiplyScalar(0.152), Y.multiplyScalar(0.165), Z.multiplyScalar(0.158)).setPosition(mid); hmesh.setMatrixAt(nh, M); hmesh.setColorAt(nh, col.set(o.skin)); nh++;   // round friendly head
      const cap = (rx, ry, rz, back, up) => { mid.copy(p.head).addScaledVector(face, -back).addScaledVector(tmp, up); put(mid, tmp, side, rx, ry, rz, o.hair); };   // CC1: a hair cap round the back and top of the head
      if (o.lk) {
        const hs = L.hs, ht = L.ht;   // hairstyles: 0 bald, 1 messy, 2 buzz, 3 long, 4 ponytail, 5 bun, 6 curly
        if (hs === 1) cap(0.162, 0.15, 0.14, 0.045, 0.02); else if (hs === 2) cap(0.157, 0.128, 0.14, 0.02, 0.03);
        else if (hs === 3) { cap(0.165, 0.15, 0.145, 0.05, 0.02); mid.copy(p.head).addScaledVector(face, -0.12).addScaledVector(tmp, -0.17); put(mid, tmp, side, 0.15, 0.19, 0.085, o.hair); for (const sd of [-1, 1]) { mid.copy(p.head).addScaledVector(side, sd * 0.135).addScaledVector(face, -0.03).addScaledVector(tmp, -0.1); put(mid, tmp, side, 0.045, 0.12, 0.07, o.hair); } }
        else if (hs === 4) { cap(0.16, 0.14, 0.14, 0.05, 0.025); mid.copy(p.head).addScaledVector(face, -0.19).addScaledVector(UP, -0.1); put(mid, UP, side, 0.05, 0.14, 0.05, o.hair); }
        else if (hs === 5) { cap(0.158, 0.14, 0.14, 0.04, 0.02); mid.copy(p.head).addScaledVector(face, -0.17).addScaledVector(tmp, 0.03); put(mid, tmp, side, 0.08, 0.08, 0.08, o.hair); }
        else if (hs === 6) { cap(0.19, 0.165, 0.16, 0.05, 0.03); for (const sd of [-1, 1]) { mid.copy(p.head).addScaledVector(side, sd * 0.15).addScaledVector(face, -0.04).addScaledVector(tmp, 0.06); put(mid, tmp, side, 0.075, 0.075, 0.075, o.hair); } }
        if (ht === 1) { mid.copy(p.head).addScaledVector(tmp, 0.125); put(mid, tmp, side, 0.168, 0.09, 0.166, o.hat); mid.copy(p.head).addScaledVector(tmp, 0.07); put(mid, tmp, side, 0.17, 0.03, 0.168, shade(o.hat, 0.8)); }   // beanie: a dome and a rolled band
        else if (ht === 3) { mid.copy(p.head).addScaledVector(tmp, 0.11).addScaledVector(face, -0.01); put(mid, tmp, side, 0.162, 0.08, 0.16, o.hat); ax.copy(tmp).addScaledVector(face, o.climb ? -0.3 : 0.3).normalize(); mid.copy(p.head).addScaledVector(face, o.climb ? -0.14 : 0.14).addScaledVector(tmp, 0.085); put(mid, ax, side, 0.1, 0.012, 0.09, shade(o.hat, 0.85)); }   // cap: a dome and a peak (turned round while you climb: the hands stay in sight)
        else if (ht === 2) { const hb = o.climb ? 0.72 : 1;
          if (o.climb) { hatA.copy(tmp).multiplyScalar(0.8).addScaledVector(face, -0.6).normalize(); mid.copy(p.head).addScaledVector(tmp, 0.07).addScaledVector(face, -0.07); put(mid, hatA, side, 0.27 * hb, 0.032, 0.27 * hb, o.hat); mid.copy(p.head).addScaledVector(tmp, 0.1).addScaledVector(face, -0.075); put(mid, hatA, side, 0.172, 0.1, 0.172, o.hat); }
          else { mid.copy(p.head).addScaledVector(tmp, 0.1); put(mid, tmp, side, 0.27 * hb, 0.032, 0.27 * hb, o.hat); mid.copy(p.head).addScaledVector(tmp, 0.15); put(mid, tmp, side, 0.172, 0.1, 0.172, o.hat); } }   // wide brim (the bucket hat the hero always had)
      } else if (o.noHat) { // headband + ponytail (NPC variant)
        mid.copy(p.head).addScaledVector(tmp, 0.07); put(mid, tmp, side, 0.166, 0.03, 0.166, o.hat);
        mid.copy(p.head).addScaledVector(fwd, -0.17).addScaledVector(tmp, -0.06); put(mid, UP, side, 0.07, 0.17, 0.07, o.hair);
        cap(0.162, 0.15, 0.14, 0.045, 0.02);
      } else {
        const hb = (o.brim ?? 1) * (o.climb ? 0.72 : 1);
        if (o.climb) { hatA.copy(tmp).multiplyScalar(0.8).addScaledVector(face, -0.6).normalize(); mid.copy(p.head).addScaledVector(tmp, 0.07).addScaledVector(face, -0.07); put(mid, hatA, side, 0.27 * hb, 0.032, 0.27 * hb, o.hat); mid.copy(p.head).addScaledVector(tmp, 0.1).addScaledVector(face, -0.075); put(mid, hatA, side, 0.172, 0.1, 0.172, o.hat); }   // climbing: hat pushed back, hands stay visible
        else {
        mid.copy(p.head).addScaledVector(tmp, 0.1); put(mid, tmp, side, 0.27 * hb, 0.032, 0.27 * hb, o.hat); // bucket-hat brim
        mid.copy(p.head).addScaledVector(tmp, 0.15); put(mid, tmp, side, 0.172, 0.1, 0.172, o.hat); // crown
        }
        cap(0.162, 0.15, 0.14, 0.045, 0.02);
      }
      if (o.beard) { mid.copy(p.head).addScaledVector(fwd, 0.1).addScaledVector(tmp, -0.12); put(mid, UP, side, 0.09, 0.07, 0.07, o.beard); }
      hc.copy(p.head).addScaledVector(tmp, -0.02);
      const E = EYES[L.ey], W = BROWS[L.br], blush = o.cheek ?? (o.lk ? tint(o.skin, 0.88, 0.22) : '#d98f6a');
      if (!lo) for (const sd of [-1, 1]) {
        mid.copy(hc).addScaledVector(face, 0.138).addScaledVector(side, sd * 0.058).addScaledVector(tmp, 0.012 + E[2]); put(mid, UP, side, E[0], E[1], 0.012, o.eye ?? "#2b2420");      // eyes
        mid.copy(hc).addScaledVector(face, 0.128).addScaledVector(side, sd * 0.1).addScaledVector(tmp, -0.05); put(mid, UP, side, 0.03, 0.022, 0.016, blush);   // cheeks
        // A4 (the camera comes close now): a bright catch-light in each eye, a brow over it, an ear at each side of the head
        if (E[3]) { mid.copy(hc).addScaledVector(face, 0.1495).addScaledVector(side, sd * 0.0535).addScaledVector(tmp, 0.022 + E[2]); put(mid, UP, side, E[3], E[3], 0.004, '#fffaf0'); }
        mid.copy(hc).addScaledVector(face, 0.131).addScaledVector(side, sd * 0.06).addScaledVector(tmp, 0.05 + W[3]); put(mid, UP, side, W[0], W[1], W[2], o.hair);
        mid.copy(hc).addScaledVector(side, sd * 0.151).addScaledVector(tmp, -0.012).addScaledVector(face, -0.012); put(mid, UP, side, 0.02, 0.036, 0.03, o.skin);
      }
      mid.copy(hc).addScaledVector(face, 0.162).addScaledVector(tmp, -0.03); if (!lo) put(mid, UP, side, 0.021, 0.022, 0.024, o.nose ?? (o.lk ? shade(o.skin, 0.93) : o.skin === '#b9805a' ? '#a06d49' : o.skin));   // nose
      if (!o.beard && !lo) {   // small smile: flat bar with the corners lifted
        mid.copy(hc).addScaledVector(face, 0.143).addScaledVector(tmp, -0.085); put(mid, UP, side, 0.034, 0.011, 0.012, '#6b2f26');
        for (const sd of [-1, 1]) { mid.copy(hc).addScaledVector(face, 0.141).addScaledVector(side, sd * 0.04).addScaledVector(tmp, -0.074); put(mid, UP, side, 0.014, 0.012, 0.012, '#6b2f26'); }
      }
      for (const k of ['l', 'r']) {
        // A4: one run from the neck to the hand, no round shoulder ball: a sloped trapezius from the neck's base out to the shoulder, then the arm in overlapping, slowly tapering pieces
        const shp = _sp.copy(p[k + 'Sh']).addScaledVector(side, k === 'l' ? ksh : -ksh), sg = k === 'l' ? 1 : -1;   // CC1: the shoulder is drawn a little wider or narrower than the joint (body shape); the arm joints do not move
        if (tank) {   // a tank: bare shoulders. A narrow yoke only (the shoulders are bare); the skin runs from beside the neck to the shoulder in one smooth band
          const A = _a2.copy(p.neck).addScaledVector(side, sg * 0.1).addScaledVector(UP, -0.035); ax.subVectors(shp, A); mid.copy(A).addScaledVector(ax, 0.5).addScaledVector(UP, -0.012); put(mid, ax, UP, 0.06, ax.length() * 0.5 * 1.12 + 0.03, 0.08, o.skin);
        } else { ax.subVectors(shp, p.neck); mid.copy(p.neck).addScaledVector(ax, 0.5).addScaledVector(UP, -0.045); put(mid, ax, UP, 0.058, ax.length() * 0.5 * 1.15 + 0.03, 0.078, o.top); }
        // A4 (3rd pass, the arm read as inflatable rings): each limb is a run of long, heavily overlapping pieces whose radius falls in small steps, so the outline is one smooth taper
        // (the ripple between two pieces is under 8%); the sleeve ends before the elbow, a skin elbow bump sits on the joint, the forearm narrows to a slim wrist and the fist is bigger than it
        // (4th pass: several overlapping pieces still showed a crease at every joint, so each segment is ONE long ellipsoid whose centre sits towards the thick end: it tapers by itself)
        _lb.subVectors(p[k + 'El'], shp); mid.copy(shp).addScaledVector(_lb, 0.42); put(mid, _lb, side, 0.074 * ka, _lb.length() * 0.64, 0.074 * ka, tank ? o.skin : o.top);   // upper arm (sleeve; a tank has none): broad at the shoulder, narrow at the elbow
        mid.copy(p[k + 'El']); put(mid, UP, side, 0.058 * ka, 0.062, 0.058 * ka, hood ? o.top : o.skin);        // the elbow (a hoodie's sleeve covers it)
        _lb.subVectors(p[k + 'Hand'], p[k + 'El']); mid.copy(p[k + 'El']).addScaledVector(_lb, 0.38); put(mid, _lb, side, 0.054 * ka, _lb.length() * 0.66, 0.054 * ka, hood ? o.top : o.skin);   // forearm: thick near the elbow, slim at the wrist
        if (hood) { mid.copy(p[k + 'El']).addScaledVector(_lb, 0.84); put(mid, _lb, side, 0.047, 0.03, 0.047, shade(o.top, 0.78)); }   // CC1: a hoodie's long sleeve ends in a darker cuff
        else if (shirt) { mid.copy(p[k + 'El']).addScaledVector(_lb, 0.2); put(mid, _lb, side, 0.062, 0.034, 0.062, shade(o.top, 1.12)); }   // CC1: a shirt's sleeve is rolled up round the forearm
        const hcol = o.chalkCol?.[k] ?? o.skin, hs = o.chalkCol?.[k] ? 1.18 : 1;   // N3: a chalked hand is drawn white, a little fuller (climb/climber.js fades it over 3 moves)
        put(p[k + 'Hand'], UP, side, 0.052 * hs, 0.058 * hs, 0.05 * hs, hcol);
        const fg = o.fingers?.[k];   // G13 feel pose: four fingers fanned out from the hand, along the given direction (up the wall)
        if (fg) for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.55; ax.copy(fg).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).normalize(); mid.copy(p[k + 'Hand']).addScaledVector(ax, 0.125); put(mid, ax, side, 0.027, 0.072, 0.027, hcol); }
        const hip = tmp.copy(p.hips).addScaledVector(side, k === 'l' ? 0.1 : -0.1);
        const kn = p[k + 'Knee'], ft = p[k + 'Foot'], q = L.pn, calf = _b.copy(kn).lerp(ft, q === 2 ? 0.93 : q === 1 ? 0.35 : 0.34), r1 = (q === 2 ? 0.108 : 0.125) * kl * s;
        if (q === 1) { _a2.copy(hip).lerp(kn, 0.62); seg(hip, _a2, r1 * 1.03, o.pants, side); seg(_a2, kn, 0.1 * kl * s, o.skin, side); seg(kn, calf, 0.082, o.skin, side); }   // CC1 shorts: cloth over the top of the thigh, skin below
        else { seg(hip, kn, r1, o.pants, side); seg(kn, calf, (q === 2 ? 0.084 : 0.115) * s, o.pants, side); }   // loose fisherman trousers end mid-calf; leggings are tight to the ankle
        seg(calf, ft, 0.05, o.skin, side);
        if (!q) {   // A4: folds in the cloth: a dark crease across the thigh and the knee (a wide flat ring along the leg), a lighter turned-up cuff at the calf
          ax.subVectors(kn, hip); mid.copy(hip).addScaledVector(ax, 0.3); put(mid, ax, side, 0.131 * kl * s, 0.014, 0.13 * kl * s, shade(o.pants, 0.82));
          put(kn, ax, side, 0.128 * kl * s, 0.016, 0.127 * kl * s, shade(o.pants, 0.78));
          ax.subVectors(ft, kn); mid.copy(calf); put(mid, ax, side, 0.118 * s, 0.03, 0.118 * s, shade(o.pants, 1.12));
        }
        if (shoeOn) { // climbing shoe: teal upper, toe longer and pointed down, dark rubber rand
          const q = C.shoes.climbScale; shAx.copy(fwd).addScaledVector(UP, -0.4);
          mid.copy(ft).addScaledVector(fwd, 0.1 * q).addScaledVector(UP, -0.03 * q); put(mid, shAx, side, 0.08 * q, 0.19 * q, 0.07 * q, C.shoes.upper);
          mid.addScaledVector(shAx, 0.1 * q).addScaledVector(UP, -0.025 * q); put(mid, shAx, side, 0.076 * q, 0.07 * q, 0.045 * q, C.shoes.rubber); mid.addScaledVector(shAx, -0.1 * q).addScaledVector(UP, -0.025 * q); put(mid, shAx, side, 0.07 * q, 0.17 * q, 0.03 * q, C.shoes.rubber);
        } else { mid.copy(ft).addScaledVector(fwd, 0.08).addScaledVector(UP, -0.03); put(mid, fwd, side, 0.065, 0.15, 0.05, o.skin); }
      }
      mid.copy(p.hips).addScaledVector(UP, -0.01); put(mid, UP, side, 0.205 * s, 0.026, 0.16 * s, o.hat);              // rope waistband, just under the hem
      mid.copy(p.tail).addScaledVector(UP, -0.04); put(mid, UP, side, 0.095, 0.12, 0.08, o.bag);                       // chalk bag on the back
      mid.copy(p.tail).addScaledVector(UP, 0.09); put(mid, UP, side, 0.055, 0.02, 0.055, o.hat);
      if (sh?.mode === 'belt') for (const sd of [-1, 1]) { // pair clipped at the back of the belt, beside the chalk bag
        mid.copy(p.tail).addScaledVector(side, sd * 0.17).addScaledVector(UP, -0.06).addScaledVector(fwd, -0.03); put(mid, UP, side, 0.05, 0.1, 0.04, C.shoes.upper);
        mid.addScaledVector(UP, -0.07); put(mid, UP, side, 0.052, 0.03, 0.042, C.shoes.rubber);
      } else if (sh?.mode === 'ground') for (const sd of [-1, 1]) { // pair on the ground beside the pad
        fwdL.set(Math.sin(sh.yaw), 0, Math.cos(sh.yaw)); shAx.set(fwdL.z, 0, -fwdL.x);
        mid.set(sh.x, sh.y + 0.05, sh.z).addScaledVector(shAx, sd * 0.1).addScaledVector(fwdL, sd * 0.04); put(mid, fwdL, shAx, 0.06, 0.13, 0.05, C.shoes.upper);
        mid.y = sh.y + 0.02; put(mid, fwdL, shAx, 0.065, 0.135, 0.025, C.shoes.rubber);
      }
    },
  };
}

// N12 social poses, laid over any standing pose (walk, idle). k 0..1 eases each one in and out.
// O3 (owner 2026-12-11: "the fist bump stretches the arms"): an arm keeps the two bone lengths the pose under it gave it (walk 0.39 + 0.39, a seat 0.28 + 0.26); the hand
// goes only as far as that arm reaches (REACH of it, so the elbow never locks straight). It used to be put on the target, up to 1.2 m from the shoulder, with 0.28 + 0.26 bones.
const _bq = new THREE.Vector3(), _bs = new THREE.Vector3(), _bp = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0), _bc = new THREE.Vector3(), REACH = 0.97;
function armTo(p, sh, el, hand, to, pole) {
  const l1 = p[sh].distanceTo(p[el]), l2 = p[el].distanceTo(p[hand]), max = (l1 + l2) * REACH;
  p[hand].copy(to); _bq.subVectors(to, p[sh]); const L = _bq.length(); if (L > max) p[hand].copy(p[sh]).addScaledVector(_bq, max / L);
  ik2(p[sh], p[hand], l1, l2, pole, p[el]);
}
// the four bone lengths of a pose's arms, and putting them back: the hand stays where the pose put it (pulled in to REACH if it is too far), the elbow bends the way it did.
// world/social.js holds a person's arms at their lengths from the start of a bump (a plaza person's walk has 0.39 + 0.39 arms, their idle 0.28 + 0.26)
export const armLens = p => ({ l: [p.lSh.distanceTo(p.lEl), p.lEl.distanceTo(p.lHand)], r: [p.rSh.distanceTo(p.rEl), p.rEl.distanceTo(p.rHand)] });
export function keepArms(p, L) {
  for (const k of ['l', 'r']) {
    const sh = p[k + 'Sh'], el = p[k + 'El'], hand = p[k + 'Hand'], [l1, l2] = L[k], max = (l1 + l2) * REACH;
    _bq.subVectors(hand, sh); const d = _bq.length(); if (d > max) hand.copy(sh).addScaledVector(_bq, max / d);
    _bp.copy(el).sub(_bc.lerpVectors(sh, hand, 0.5)); if (_bp.lengthSq() < 1e-6) _bp.set(0, -1, 0);
    ik2(sh, hand, l1, l2, _bp, el);
  }
}
// a fist bump: the right fist goes out towards `at` (a point between the two people, at chest height), the elbow out and down; world/social.js walks the two in close enough first
export function bumpPose(p, at, k) {
  if (!(k > 0)) return;
  _bs.copy(p.rHand).lerp(at, Math.min(1, k));
  _bp.subVectors(p.rSh, p.lSh).normalize().multiplyScalar(0.6).addScaledVector(_UP, -0.5);
  armTo(p, 'rSh', 'rEl', 'rHand', _bs, _bp);
  p.head.addScaledVector(_UP, 0.01 * k);
}
// a cheer: both arms up over the head, the hands waving; t is the clock
export function cheerPose(p, k, t) {
  if (!(k > 0)) return;
  _bs.subVectors(p.lSh, p.rSh); if (_bs.lengthSq() < 1e-6) _bs.set(1, 0, 0); _bs.normalize();
  for (const [h, el, sh, sd, ph] of [['lHand', 'lEl', 'lSh', 1, 0], ['rHand', 'rEl', 'rSh', -1, Math.PI]]) {
    const to = _bc.copy(p[sh]).addScaledVector(_UP, 0.5).addScaledVector(_bs, sd * (0.15 + 0.07 * Math.sin(t * 13 + ph))).lerp(p[h], 1 - Math.min(1, k));
    _bp.copy(_bs).multiplyScalar(sd).addScaledVector(_UP, -0.25);
    armTo(p, sh, el, h, to, _bp);
  }
  p.head.addScaledVector(_UP, 0.025 * k);
}
