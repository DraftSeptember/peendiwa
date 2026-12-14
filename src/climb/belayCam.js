// N5 belay camera (owner 2026-12-09 "กล้องบีเลย์ไม่ต้องล็อกมองผู้ปีนจากหลังผู้เล่น"): a free orbit camera. Its centre is the point between you (the belayer) and the climber's last clip
// (her hips until the first clip), eased; mouse drag orbits round it without limit in yaw, the wheel zooms, and nothing pulls it back: no forced look-at, no return after you let go.
// It starts to the side of the line, a few metres out, so the rope's belly shows. Only when Nok falls does it frame a little for you, softly (the centre drifts towards her, the distance
// grows only if she or the clip is about to leave the picture), and it gives that back afterwards. It never goes under the ground nor inside the rock (the arm shortens).
import * as THREE from 'three';
import { C } from '../config.js';
import { input } from '../core/input.js';
import { groundHeight } from '../world/terrain.js';
import { blockedAt } from '../world/colliders.js';
import { lens, worldToScreen } from '../render/lens.js';
import { damp } from '../core/ease.js';

const UP = new THREE.Vector3(0, 1, 0), sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _v = new THREE.Vector2();

export function createBelayCam(camera) {
  const K = C.belay.cam, st = { t: 0, on: false, first: true, from: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, centre: new THREE.Vector3(), pos: new THREE.Vector3(), yaw: 0, pitch: K.pitch, dist: K.dist, eff: K.dist, assist: 0, frame: 0, idle: 9, user: false, zoomed: false };
  // the camera sits at centre + dir(yaw, pitch) x eff, looking at the centre
  const dir = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  addEventListener('wheel', e => { if (!st.on || !e.deltaY) return; st.dist = Math.max(K.min, Math.min(K.max, st.dist * Math.exp(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 240) * 0.0014))); st.idle = 0; st.zoomed = true; }, { passive: true });
  return {
    st,
    begin() { st.t = 0; st.on = true; st.first = true; st.assist = st.frame = 0; st.idle = 9; st.user = st.zoomed = false; st.dist = K.dist; st.eff = K.dist; st.pitch = K.pitch; st.from.p.copy(camera.position); st.from.q.copy(camera.quaternion); },
    end() { st.on = false; },
    // o = {wall, belayer {x, y, z}, hips, head, feet [2], clip, fall (she is coming off or on the rope), drag}
    update(dt, o) {
      const w = o.wall, b = o.belayer, first = st.first, k = first ? 1 : damp(3, dt);
      // the centre: between your chest and the last clip (her hips before the first one); while she falls, a third of the way to her
      _c.set(b.x, b.y + 1.2, b.z).lerp(o.clip, 0.5); if (o.clip.y < o.hips.y - 6) _c.lerp(o.hips, 0.5);
      st.frame += ((o.fall && !st.user ? 1 : 0) - st.frame) * damp(o.fall ? 2.5 : 0.8, dt);
      if (st.frame > 0.01) _c.lerp(o.hips, 0.35 * st.frame);
      st.centre.lerp(_c, k);
      // first view: from the side of the line you stand on, a few metres out from the wall, looking a little down on the rope's belly
      if (first) { const f = w.front, side = Math.sign((b.x - o.hips.x) * w.right.x + (b.z - o.hips.z) * w.right.z) || 1; st.yaw = Math.atan2(f.x, f.z) + side * K.yaw0; const span = Math.hypot(o.clip.x - b.x, o.clip.y - b.y, o.clip.z - b.z); st.dist = Math.min(K.max, Math.max(K.dist, span * 0.9 + 3)); st.eff = st.dist; }
      // you: a drag orbits (the same mouse / touch drag the walk camera uses), the wheel zooms (above)
      const dx = input.orbit.dx, dy = input.orbit.dy; input.orbit.dx = input.orbit.dy = 0;
      if (dx || dy || o.drag) { st.idle = 0; st.user = true; } else st.idle += dt;
      st.yaw -= dx * C.cam.orbitSpeed; st.pitch = Math.max(K.pitchMin, Math.min(K.pitchMax, st.pitch + dy * C.cam.orbitSpeed));
      if (st.idle > 1.5 && st.user && !o.fall) st.user = false;   // a fall frames only if you are not steering
      // soft frame while she falls: back off only when something she needs is leaving the picture; it eases back to your distance after
      if (o.fall && st.frame > 0.3 && !st.user && st.t >= C.climb.camSwing) {
        let off = false; for (const v of [o.head, o.feet[0], o.feet[1], o.clip, _d.set(b.x, b.y + 1.2, b.z)]) { worldToScreen(v, camera, _v); const x = _v.x / lens.size.w, y = _v.y / lens.size.h; if (Math.min(x, 1 - x) < 0.08 || Math.min(y, 1 - y) < 0.1) off = true; }
        if (off) st.assist = Math.min(K.assist, st.assist + dt * 4);
      } else st.assist = Math.max(0, st.assist - dt * 0.8);
      // the arm: shorter when the rock or the ground is in the way, back out slowly
      const want = st.dist + st.assist; let eff = want; dir(st.yaw, st.pitch, _d);
      for (let i = 0; i < 14; i++) { _p.copy(st.centre).addScaledVector(_d, eff); _p.y = Math.max(_p.y, groundHeight(_p.x, _p.z) + 0.5); if (!blockedAt(_p.x, _p.y, _p.z, 0.35)) break; eff *= 0.85; }
      st.eff = eff < st.eff ? eff : st.eff + (eff - st.eff) * damp(1.5, dt); if (first) st.eff = eff;
      _p.copy(st.centre).addScaledVector(_d, st.eff); _p.y = Math.max(_p.y, groundHeight(_p.x, _p.z) + 0.5);
      st.pos.lerp(_p, first ? 1 : damp(12, dt)); st.first = false;
      // F4: a swing from far off takes longer (bringing Nok up moved 45 m in 0.9 s: half a metre a frame from the start)
      if (first) st.dur = Math.max(C.climb.camSwing, Math.min(2.4, Math.sqrt(500 * st.from.p.distanceTo(st.pos)) / 60));
      st.t = Math.min(st.t + dt, st.dur);
      _m.lookAt(st.pos, st.centre, UP); _q.setFromRotationMatrix(_m); const e = sstep(st.t / st.dur);
      camera.position.lerpVectors(st.from.p, st.pos, e); camera.quaternion.slerpQuaternions(st.from.q, _q, e); camera.updateMatrixWorld();
    },
  };
}
