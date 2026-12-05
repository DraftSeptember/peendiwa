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
  window.__perf1 = { print };
})();
