// L3 triangle budget sweep (browser, ?debug). await import('/scripts/climbBudget.js'); await __budget.camp(20)  /  await __budget.climbing(20)
// Direct renderer.render counts (main + shadow pass, same as renderer.info in the game loop). Yaw sweep around each spot.
(() => {
  const G = () => window.__game, r = () => G().renderer;
  const shot = (st = true) => { const g = G(); if (st) g.step(1); r().info.reset(); r().render(g.scene, g.camera); return [r().info.render.triangles + 2, r().info.render.calls]; };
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
  // climbing: drive each route with the driver and sample the triangle count every 12 frames (camera = the climb camera, no yaw sweep)
  async function climbing() {
    const g = G(), out = [], D = window.__climbDriver;
    for (const b of g.boulders) {
      await window.__climbChecks.enter(b.id); let max = 0, calls = 0, n = 0; const orig = g.step;
      g.step = (k = 1, dt = 1 / 60) => { for (let i = 0; i < k; i++) { orig(1, dt); if (++n % 12 === 0 && g.climb.phase === 'climb') { const [t, c] = shot(false); max = Math.max(max, t); calls = Math.max(calls, c); } } };
      await D.run(b.id, {}); g.step = orig; out.push({ label: 'climb-' + b.id, max, calls });
    }
    return out;
  }
  window.__budget = { camp, climbing, shot };
})();
