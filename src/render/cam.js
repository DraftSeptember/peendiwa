// Third-person walk camera: orbit by drag, auto-follow after 1.5 s, pulled in by colliders and ground.
import * as THREE from 'three';
import { C } from '../config.js';
import { groundHeight } from '../world/terrain.js';
import { blockedAt, nearColliders } from '../world/colliders.js';
import { input } from '../core/input.js';
import { clamp } from '../world/noise.js';
import { damp, spring } from '../core/ease.js';

// B4: much of what is drawn between her and a camera has no collider (the backdrop's far trees and rocks, the crowns of the near trees), so before the camera steps aside it looks:
// the triangles round her, gathered only when it is looking for room and kept until she has moved a metre. back: the backdrop mesh (its part 0 is the terrain: groundHeight asks that);
// groves() -> the near trees' groups on screen (InstancedMesh each). clear(a, b): no triangle crosses the straight line a..b
function createSight(back, groves) {
  const tri = [], at = new THREE.Vector3(1e9, 0, 0), M = new THREE.Matrix4(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], ray = new THREE.Ray(), hit = new THREE.Vector3();
  let shown = '', R = 0;
  function gather(c, reach) {
    const g = groves().filter(Boolean), key = g.map(q => q.id).join();
    if (key === shown && reach <= R - 1 && Math.hypot(c.x - at.x, c.z - at.z) < 1) return;
    shown = key; R = reach + 1; at.copy(c); tri.length = 0;
    const P = back.geometry.attributes.position.array, part = back.geometry.attributes.part.array, x = c.x - back.position.x, z = c.z - back.position.z, r = R + 3;   // (3: no triangle of the backdrop's things is wider)
    for (let t = 0, o = 0; o < P.length; t += 3, o += 9) if (part[t] && Math.abs(P[o] - x) < r && Math.abs(P[o + 2] - z) < r) for (let k = 0; k < 9; k += 3) tri.push(P[o + k] + back.position.x, P[o + k + 1] + back.position.y, P[o + k + 2] + back.position.z);
    for (const group of g) for (const im of group.children) {
      if (!im.isInstancedMesh) continue;
      const Q = im.geometry.attributes.position; if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere(); im.updateWorldMatrix(true, false);
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, M); M.premultiply(im.matrixWorld); const e = M.elements;
        if (Math.hypot(e[12] - c.x, e[14] - c.z) > R + im.geometry.boundingSphere.radius * M.getMaxScaleOnAxis()) continue;
        for (let j = 0; j < Q.count; j++) { v[0].fromBufferAttribute(Q, j).applyMatrix4(M); tri.push(v[0].x, v[0].y, v[0].z); }
      }
    }
  }
  function clear(a, b) {
    ray.origin.copy(a); ray.direction.subVectors(b, a); const len = ray.direction.length(); ray.direction.normalize();
    for (let o = 0; o < tri.length; o += 9) { for (let k = 0; k < 3; k++) v[k].fromArray(tri, o + k * 3); if (ray.intersectTriangle(v[0], v[1], v[2], false, hit) && hit.distanceTo(a) < len) return false; }
    return true;
  }
  return { gather, clear };
}

export function createCam() {
  const camera = new THREE.PerspectiveCamera(C.cam.fov, 1, C.cam.near, C.cam.far);
  const st = { yaw: Math.PI, pitch: 0, dist: C.cam.dist, tgt: new THREE.Vector3(), side: 0, lift: 0, len: 1, sideT: 0, yawV: 0 };   // side, lift: B4, how far the camera has stepped off your own yaw and pitch to find room (yaw and pitch stay yours); len: the boom it has now
  const tgt = new THREE.Vector3(), p = new THREE.Vector3(), mix = new THREE.Vector3(), dlg = { k: 0, yaw: 0, on: false, head: new THREE.Vector3() };
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
  const pitch0 = Math.atan2(C.cam.up - 1.25, C.cam.dist), was = new THREE.Vector3(1e9, 0, 0);
  const SIDE = [15, 30, 45].map(THREE.MathUtils.degToRad), OVER = [0.12, 0.24, 0.36], TOP = 1.35, end = new THREE.Vector3();
  let sight = null;   // B4: islandMain.js hands over the drawn things that have no collider (createSight)
  function setAspect(a) {
    const v = a >= 1 ? C.cam.fov : Math.min(135, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(C.cam.minHFov / 2)) / a) * 180 / Math.PI);
    camera.fov = Math.max(C.cam.fov, v); camera.aspect = a; camera.updateProjectionMatrix();
    st.dist = a >= 1 ? C.cam.dist : C.cam.distPortrait;
  }
  // talk: {x, z, head} of the NPC you are speaking to, or null. The camera eases to a 3/4 view from behind-and-beside the hero so the NPC face and bubble stay clear of the hero.
  // CC1: the creator's camera (ui/creator.js sets st.show = {ang, d, aimX, aimY}): round the standing hero at d metres, ang 0 = in front of her, the aim moved sideways / up so she sits clear of the panel
  const right = new THREE.Vector3();
  function showShot(hero, dt) {
    const h = st.show, a = hero.s.yaw + h.ang; tgt.set(hero.s.x, hero.s.y + 1.0, hero.s.z);
    p.set(tgt.x + Math.sin(a) * h.d, tgt.y + 0.2, tgt.z + Math.cos(a) * h.d); p.y = Math.max(p.y, groundHeight(p.x, p.z) + 0.5);
    if (dt > 0.2 || camera.position.distanceTo(p) > 12) camera.position.copy(p); else camera.position.lerp(p, damp(12, dt));
    right.set(Math.cos(a), 0, -Math.sin(a)); camera.lookAt(tgt.x + right.x * h.aimX, tgt.y + h.aimY, tgt.z + right.z * h.aimX); camera.updateMatrixWorld();
  }
  function update(dt, hero, t, talk = null) {
    if (st.show) { input.orbit.dx = input.orbit.dy = 0; showShot(hero, dt); return; }
    st.yaw -= input.orbit.dx * C.cam.orbitSpeed; st.pitch = clamp(st.pitch + input.orbit.dy * C.cam.orbitSpeed, -0.3 - pitch0, 0.9);
    input.orbit.dx = input.orbit.dy = 0;
    // auto-follow (yaw only) when moving and not dragging
    if (hero.s.speed > 0.6 && t - input.lastOrbitT > C.cam.followDelay && ![...input.pointers.values()].some(q => q.role === 'orbit')) {
      // F4: the turn after her builds up and dies down (yawV), so a corner does not start the camera swinging at full speed
      let d = hero.s.yaw - st.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); st.yawV += (d * 1.6 - st.yawV) * damp(7, dt); st.yaw += Math.abs(st.yawV * dt) > Math.abs(d) ? d : st.yawV * dt;
      st.pitch += (0 - st.pitch) * damp(0.8, dt);
    } else st.yawV = 0;   // (your finger, or she stands: it stops there, as before)
    if (talk && !dlg.on) { // dialogue opens: pick the side nearest to where the camera already is
      const a = Math.atan2(talk.x - hero.s.x, talk.z - hero.s.z), c1 = a + C.cam.talkAngle, c2 = a - C.cam.talkAngle;
      dlg.yaw = Math.abs(wrap(c1 - st.yaw)) <= Math.abs(wrap(c2 - st.yaw)) ? c1 : c2;
    }
    dlg.on = !!talk; if (talk) dlg.head.copy(talk.head);
    dlg.k = calm ? (talk ? 1 : 0) : dlg.k + ((talk ? 1 : 0) - dlg.k) * damp(C.cam.talkEase, dt); if (dlg.k < 0.001) dlg.k = 0;
    const yaw = st.yaw + dlg.k * wrap(dlg.yaw - st.yaw), kk = dlg.k * dlg.k * (3 - 2 * dlg.k);
    tgt.set(hero.s.x, hero.s.y + 1.25, hero.s.z);
    if (dlg.k > 0) { mix.set(hero.s.x * 0.5 + dlg.head.x * 0.5, (hero.s.y + 1.25) * 0.5 + dlg.head.y * 0.5, hero.s.z * 0.5 + dlg.head.z * 0.5); tgt.lerp(mix, kk); }
    const pi = clamp(pitch0 + st.pitch, -0.2, 1.2), D = Math.hypot(st.dist, C.cam.up - 1.25) * (1 + (camera.aspect < 1 ? 0.18 : 0.05) * kk);
    const jump = dt > 0.2 || tgt.distanceTo(was) > 3; was.copy(tgt); if (jump) st.sideT = 0;   // a teleport or a test's snap: no easing, nothing remembered
    const near = nearColliders(tgt.x, tgt.z, D + 1);
    // s: how far round from your yaw, a: pitch, k: share of the full boom
    const boom = (s, a, k) => { const d = D * k, c = Math.cos(a) * d; return p.set(tgt.x - Math.sin(yaw + s) * c, tgt.y + Math.sin(a) * d, tgt.z - Math.cos(yaw + s) * c); };
    const march = (s, a) => { // march out from the target until blocked; 0: no room even at the shortest boom
      let best = 0;
      for (let k = 0.4; k <= 1.001; k += 0.05) { boom(s, a, k); if (p.y < groundHeight(p.x, p.z) + 0.45 || blockedAt(p.x, p.y, p.z, 0.7, near)) break; best = k; }
      return best;
    };
    const clear = (s, a, k) => { for (let d = 0.3; d < D * k; d += 0.25) { boom(s, a, d / D); if (p.y < groundHeight(p.x, p.z) + 0.1 || blockedAt(p.x, p.y, p.z, 0.1, near)) return false; } return true; };   // the whole line to her
    const sees = a => { for (let k = 0.1; k < 0.39; k += 0.05) { boom(0, a, k); if (blockedAt(p.x, p.y, p.z, 0, near)) return false; } return true; };   // the near end of the line, to her
    let s = 0, a = pi, best = march(0, pi), found = false;
    // B4, short of the full boom: if a little more pitch looks over what is in the way (a low rock), do that instead of pulling in
    if (best < 0.95 && !dlg.k) for (const l of OVER) { const up = Math.min(TOP, pi + l); if (march(0, up) >= 0.95 && clear(0, up, 1)) { a = up; best = 1; found = true; break; } }
    // B4, at its shortest (a trunk, a cliff at your back): step round up to 45 degrees to where there is room and she is in sight; the side it is already on first, so it does not flip
    if (!found && !dlg.k && (best <= 0.5 || (st.sideT && (best < 0.65 || !clear(0, pi, best))))) {
      const sign = Math.sign(st.sideT) || 1, need = Math.max(best, 0.4) + 0.15; let pick = null;
      sight?.gather(tgt, D);
      search: for (const o of [...(st.sideT ? [st.sideT] : []), ...SIDE.flatMap(v => [v * sign, -v * sign])]) for (const l of [0, 0.24]) {
        const up = Math.min(TOP, pi + l);
        for (let k = march(o, up); k >= need && (!pick || k > pick.k + 0.01); k -= 0.15) if (clear(o, up, k) && (!sight || sight.clear(tgt, end.copy(boom(o, up, k))))) { pick = { o, up, k }; break; }   // the longest boom that way she is in sight from
        if (pick?.k >= 0.8) break search;
      }
      if (pick) { s = pick.o; a = pick.up; best = pick.k; found = true; }
    }
    // B1: no room (your back to a boulder) and none to the side: tilt up and look over it, not sit inside it. Nothing to look over: the short boom as before
    if (!found && !best) {
      while (a < TOP) { a = Math.min(TOP, a + 0.15); best = sees(a) ? march(0, a) : 0; if (best) break; }
      if (!best) { a = pi; best = 0.4; for (let k = 0.35; k >= 0.1; k -= 0.05) { boom(0, a, k); if (!blockedAt(p.x, p.y, p.z, 0.1, near)) { best = k; break; } best = k; } }   // C7: the boom is short now, so a trunk right behind you is often inside the shortest boom: come in closer still, to the first spot that is clear
    }
    // ease the step round, the extra pitch and the boom length: in quickly, out slowly, so walking past a trunk does not flick the camera
    // F4: on springs, so a new way round starts gently (an exponential's first frame was its fastest: a 0.2 m step beside a trunk)
    st.sideT = s; const lift = a - pi;
    if (jump) { st.side = s; st.lift = lift; st.len = best; st.sideV = st.liftV = st.lenV = 0; }
    else { spring(st, 'side', s, 8, dt, 0.9); spring(st, 'lift', lift, 8, dt, 0.9); spring(st, 'len', best, best < st.len ? 11 : 7, dt, 6 / D); }
    boom(st.side, pi + st.lift, st.len);
    p.y = Math.max(p.y, groundHeight(p.x, p.z) + 0.45);
    camera.position.lerp(p, damp(14, dt)); if (dt > 0.2 || camera.position.distanceTo(p) > 8) camera.position.copy(p);
    camera.lookAt(tgt.x, tgt.y + (C.cam.aim ?? 0.15) * (1 - kk) + 0.15 * kk, tgt.z);   // N20: looks a little over the hero (it sits lower, more world above); a talk keeps the old aim camera.updateMatrixWorld();
  }
  return { camera, st, setAspect, update, setSight: (back, groves) => { sight = createSight(back, groves); } };
}
