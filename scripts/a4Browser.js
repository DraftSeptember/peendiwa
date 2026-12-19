// A4 browser checks: the body scripts/a4Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug, FREEZE=1). Has `g = __game`; returns one JSON object.
// For every zone: the draw calls and triangles (shadows included) at the spawn in 8 directions, with the free textures loaded; the textures' own numbers (files, decoded MB, load time);
// the first-load time of this page; the shader programs compile (0 console errors is judged by g7Shot's own "errors:" line).
const step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms)), D = (await import('/src/data/island.json')).default;
const R = { notex: /[?&]notex\b/.test(location.search), firstLoadMs: g.firstLoadMs };
for (let i = 0; i < 100 && !R.notex && !g.detail.done; i++) await sleep(100);   // 1.5 s after start the files load, then a 1.2 s fade
R.detail = { ...g.detail, ms: Math.round(g.detail.ms) };
R.zones = {};
for (const z of ['coast', 'camp', 'home', 'woods', 'crags', 'azure']) {
  g.goto(z); step(30); let calls = 0, tris = 0;
  const sp = D.zones.find(q => q.id === z).spawn.pos;
  for (let i = 0; i < 8; i++) { g.teleport(sp[0], sp[1], i * Math.PI / 4); g.cam.st.yaw = i * Math.PI / 4; g.cam.st.pitch = 0.1; step(8); g.draw(); calls = Math.max(calls, g.stats.calls); tris = Math.max(tris, g.stats.tris); }
  R.zones[z] = { calls, tris };
}
R.worst = { calls: Math.max(...Object.values(R.zones).map(z => z.calls)), tris: Math.max(...Object.values(R.zones).map(z => z.tris)) };
return R;
