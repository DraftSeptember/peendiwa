// PERF1 (browser, ?debug; after l1cChecks).
// __perf1.print()   a fingerprint of everything built: every mesh's vertices and indices, every wall's holds (compare two builds / a cached second load)
(() => {
  const G = () => window.__game;
  const fnv = (h, bytes) => { for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619); return h >>> 0; };
  // values rounded to 1e-5 so that only real differences count
  const nums = (h, a) => fnv(h, new Uint8Array(Int32Array.from(a, v => Math.round(v * 1e5)).buffer));
  function print() {
    const g = G(), meshes = [], by = {};
    window.__l1.fresh(); window.__l1.leave(); g.step(2);
    g.scene.traverse(o => { if (!o.isMesh || /^act-/.test(o.name)) return; let h = 2166136261; const q = o.geometry; for (const k of Object.keys(q.attributes).sort()) h = nums(h, q.attributes[k].array); if (q.index) h = nums(h, q.index.array); meshes.push((o.name || q.type) + ':' + (q.attributes.position.count) + ':' + h.toString(16)); });
    for (const [id, w] of Object.entries(g.climb.walls)) { let h = 2166136261; for (const o of w.holds) h = nums(h, [o.i, +o.shade, ...o.pos.toArray(), ...o.n.toArray(), ...o.sd, ...o.vr, ...o.cr]); const q = w.holdMesh.geometry; for (const k of Object.keys(q.attributes).sort()) h = nums(h, q.attributes[k].array); h = nums(h, q.index.array); const s = { p: g.THREE && new g.THREE.Vector3(), n: new g.THREE.Vector3(), t: new g.THREE.Vector3() }; for (let u = -1; u <= 1; u += 0.37) for (let y = 0; y < w.h; y += 0.83) { w.surf(u, y, s); h = nums(h, [...s.p.toArray(), ...s.n.toArray()]); } for (const c of w.chalk) h = nums(h, [...c.A.toArray(), ...c.B.toArray()]); by[id] = h.toString(16); }
    let all = 2166136261; all = fnv(all, new TextEncoder().encode(JSON.stringify([meshes, by])));
    return { all: all.toString(16), meshes: meshes.length, walls: Object.keys(by).length, list: meshes, by };
  }
  // 14 instants, on foot and up on the lead routes, as PNG data (run with FREEZE=1 on both builds and compare)
  async function shots() {
    const g = G(), out = [], c = g.renderer.domElement, shot = name => { g.draw(); out.push([name, c.toDataURL('image/png'), g.stats.calls, g.stats.tris]); };
    window.__l1.fresh(); window.__l1.leave(); g.step(5);
    const walk = [[0, 1, 0], [0, 1, 1.5], [0, 1, 3.14], [18.1, 1.8, 1.5], [29.3, 7, 0.8], [29, -29, 0.6], [4.6, -40, 3], [-27, -12, -1.5]];
    for (const [i, [x, z, yaw]] of walk.entries()) { g.teleport(x, z, yaw); g.cam.st.yaw = yaw; g.step(40); shot('walk' + i); }
    const routes = [...g.crag.routes, ...g.mount.routes], toFoot = r => { const yaw = Math.atan2(-r.front.x, -r.front.z); g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; g.step(30); };
    for (const r of [g.leads[0], routes[3], routes.at(-2), routes.at(-1)]) { window.__l1.fresh(); window.__l1.leave(); toFoot(r); g.inspect.enter(r.id); g.step(60); shot('look ' + r.id); g.inspect.exit(); g.step(5); }
    window.__l1.fresh({ mastery: { [routes[3].id]: Object.fromEntries(routes[3].holds.map(h => [h.i, 9])) } }); window.__l1.leave(); toFoot(routes[3]); g.inspect.enter(routes[3].id); g.step(90); shot('look learned'); g.inspect.exit(); g.step(30); shot('painted learned');
    return out;
  }
  window.__perf1 = { print, shots };
})();
