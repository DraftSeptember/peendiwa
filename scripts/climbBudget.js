// L3 triangle budget sweep (browser, ?debug). await import('/scripts/climbBudget.js'); await __budget.camp(20)  /  await __budget.climbing(20)
// Direct renderer.render counts (main + shadow pass, same as renderer.info in the game loop). Yaw sweep around each spot.
(() => {
  const G = () => window.__game, r = () => G().renderer;
  const shot = () => { const g = G(); g.step(1); r().info.reset(); r().render(g.scene, g.camera); return [r().info.render.triangles + 2, r().info.render.calls]; };
  async function ring(label, n, setup) {
    const g = G(); let max = 0, maxCalls = 0, maxYaw = 0;
    for (let i = 0; i < n; i++) {
      const yaw = i / n * Math.PI * 2; setup(yaw); g.cam.st.yaw = yaw; g.step(40);
      const [t, c] = shot(); if (t > max) { max = t; maxYaw = +yaw.toFixed(2); } maxCalls = Math.max(maxCalls, c);
    }
    return { label, max, calls: maxCalls, yaw: maxYaw };
  }
  async function camp(n = 20) {
    const g = G(), out = [], spots = [['camp', 1.5, 8.5], ...g.boulders.map(b => ['marker-' + b.id, b.marker.x, b.marker.z]), ...g.npcs.list.map(q => ['npc-' + q.id, q.x + 1.2, q.z + 1.2])];
    for (const [l, x, z] of spots) out.push(await ring(l, n, () => g.teleport(x, z, 0)));
    return out;
  }
  async function climbing(n = 20) {
    const g = G(), out = [];
    for (const b of g.boulders) {
      g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); g.step(30); g.modes.enterClimb(b.id); for (let i = 0; i < 240 && g.climb.phase !== 'climb'; i++) g.step(1);
      out.push(await ring('climb-' + b.id, n, () => {}));
      g.climb.S.phase = 'exit'; g.climb.S.t = 1; g.step(30);
    }
    return out;
  }
  window.__budget = { camp, climbing, shot };
})();
