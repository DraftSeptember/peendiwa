// V1 budget body (scripts/v1Checks.mjs): the first-load time of this page and, for every zone, the draw calls and triangles (shadows included) at the spawn in 8 directions, textures loaded.
const step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms)), D = (await import('/src/data/island.json')).default;
const R = { firstLoadMs: g.firstLoadMs, v1: !/[?&]v1=0\b/.test(location.search) };
for (let i = 0; i < 100 && !g.detail.done; i++) await sleep(100);
R.zones = {};
for (const z of ['coast', 'camp', 'home', 'woods', 'crags', 'azure']) {
  g.goto(z); step(30); let calls = 0, tris = 0; const sp = D.zones.find(q => q.id === z).spawn.pos;
  for (let i = 0; i < 8; i++) { g.teleport(sp[0], sp[1], i * Math.PI / 4); g.cam.st.yaw = i * Math.PI / 4; g.cam.st.pitch = 0.1; step(8); g.draw(); calls = Math.max(calls, g.stats.calls); tris = Math.max(tris, g.stats.tris); }
  R.zones[z] = { calls, tris };
}
return R;
