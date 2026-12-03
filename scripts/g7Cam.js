// G7 screenshot helper (browser, ?debug): await import('/scripts/g7Cam.js').
// __cam.set([x,y,z],[x,y,z]) fixed camera; __cam.hero(angleDeg, dist, up) orbit the hero (0 = from behind, 90 = from its left, 180 = front); __cam.off()
(() => {
  let cu = null, patched = false; const g = () => window.__game;
  function patch() { if (patched) return; patched = true; const cam = g().camera, orig = cam.updateMatrixWorld.bind(cam); cam.updateMatrixWorld = function (f) { if (cu) { cam.position.set(...cu.pos); cam.lookAt(...cu.at); } return orig(f); }; }
  window.__cam = {
    set(pos, at) { patch(); cu = { pos, at }; g().step(2); },
    hero(deg, dist = 2.4, up = 0.2, who = null) { patch(); const s = who || g().hero.s, a = s.yaw + Math.PI + deg * Math.PI / 180; cu = { pos: [s.x + Math.sin(a) * dist, s.y + 1.1 + up, s.z + Math.cos(a) * dist], at: [s.x, s.y + 1.0, s.z] }; g().step(2); },
    off() { cu = null; g().step(2); },
  };
})();
