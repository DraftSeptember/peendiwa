// F4: the camera changes hands without a cut. Each way of looking (walk, climb, rope, kayak, a Look, ...) has its own camera; when the next one takes over, its pose was taken at once
// (walk again after a climb: metres in a frame). Here: at a change of hands the picture starts from what was last shown and eases to the new camera's pose.
// The cameras themselves are not touched: before the game's step they get back the pose they left, after it the picture is laid over it.
// Under a full fade (nothing to see) and for a move across the island (a warp) it cuts, as before.
import * as THREE from 'three';

const FAR = 60;   // m: further than this is a warp
const five = x => x * x * x * (x * (x * 6 - 15) + 10);   // starts and ends with no speed and no jerk
const covered = () => ['climbfade', 'gatefade'].some(id => document.getElementById(id)?.style.opacity === '1');

// who(): the name of whoever has the camera now; a change to a name in `cuts` starts a glide (the others swing themselves from where the camera is)
export function createGlide(camera, who, cuts) {
  const raw = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 0 }, shown = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 0 }, from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 0 };
  const read = o => { o.p.copy(camera.position); o.q.copy(camera.quaternion); o.fov = camera.fov; };
  const write = o => { camera.position.copy(o.p); camera.quaternion.copy(o.q); if (camera.fov !== o.fov) { camera.fov = o.fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld(); };
  let name = null, on = false, k = 0, laid = false;
  // (only if the camera is still where it was laid: a click may have put it somewhere between two frames, a trip from the map)
  function before() { if (laid && camera.position.equals(shown.p) && camera.quaternion.equals(shown.q)) write(raw); laid = false; }
  function after(dt) {
    const now = who(), changed = name !== null && now !== name; name = now;
    read(raw);
    if (changed && (on || cuts.has(now))) { from.p.copy(shown.p); from.q.copy(shown.q); from.fov = shown.fov; on = true; k = 0; }   // (a change while gliding: go on from what is shown)
    const d = on ? from.p.distanceTo(raw.p) : 0;
    if (d > FAR || covered()) on = false;
    if (on) {
      // the further, the longer (0.5 to 2.4 s), so that its first frames are a few cm. Asked every frame: a camera that eases after its own pose is only on its way at the change
      k += dt / Math.min(2.4, Math.max(0.5, Math.cbrt(60000 * d) / 60));
      if (k >= 1) on = false;
      else {
        const e = five(k);
        camera.position.lerpVectors(from.p, raw.p, e); camera.position.y += Math.sin(Math.PI * e) * Math.min(2, Math.max(0, d - 6) * 0.3);   // a long way: up and over, not through
        camera.quaternion.slerpQuaternions(from.q, raw.q, e);
        const fov = from.fov + (raw.fov - from.fov) * e; if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
        camera.updateMatrixWorld(); laid = true;
      }
    }
    read(shown);
  }
  return { before, after, get active() { return on; } };
}
