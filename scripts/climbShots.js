// Screenshot helpers (browser, ?debug): put the camera where a close-up is wanted. await import('/scripts/climbShots.js');
// __shots.hold('mid', 6)  -> camera in front of that hold;  __shots.hero(1.3, 1.0, 0.3) -> hero from the side (right, front, up metres);  __shots.off()
(() => {
  const g = () => window.__game; let cu = null, patched = false;
  function patch() { if (patched) return; patched = true; const cam = g().camera, orig = cam.updateMatrixWorld.bind(cam); cam.updateMatrixWorld = function (f) { if (cu) { cam.position.copy(cu.pos); cam.lookAt(cu.at); } return orig(f); }; }
  window.__shots = {
    hold(wall, i, d = 0.8, side = 0.25) { patch(); const h = g().climb.walls[wall].holds[i]; cu = { pos: h.pos.clone().addScaledVector(h.n, d).addScaledVector(h.side, side).addScaledVector(h.t, 0.1), at: h.pos.clone().addScaledVector(h.n, 0.08) }; g().step(1); return h.type; },
    hero(right, front, up) { patch(); const C = g().climb, w = C.S.wall, p = C.pose, at = p.chest.clone().lerp(p.head, 0.5); cu = { pos: at.clone().addScaledVector(w.right, right).addScaledVector(w.front, front).add(new (g().THREE.Vector3)(0, up, 0)), at }; g().step(1); },
    off() { cu = null; g().step(1); },
  };
})();
