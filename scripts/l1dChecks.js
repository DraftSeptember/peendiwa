// L1d lead routes on the natural rock (browser, ?debug; after climbDriver, l1Checks, l1bChecks).
// __l1d.surface()   every hold, bolt and anchor of the karst routes against the pillar triangles themselves; the added route skins and rest ledges against the same (nothing may stand more than LIMIT out)
// __l1d.data()      count, lengths, grades, bolt gaps, names, journal lines, cruxes, features
// __l1d.crux()      the hard section the project sim picks, against the height the route's crux is named at
(() => {
  const G = () => window.__game, r2 = v => +v.toFixed(2), LIMIT = 0.12;
  const routes = () => [...G().crag.routes, ...G().mount.routes];
  // distance from a point to the natural rock: the pillars and the back mountain as world/karst.js made them
  function rock() {
    const T = G().THREE, geos = []; G().scene.traverse(o => { if (o.userData.pillars) geos.push(...o.userData.pillars, ...o.userData.massif); });
    const CELL = 2, grid = new Map(), key = (i, j, k) => i + ',' + j + ',' + k;
    for (const { g } of geos) {
      const p = g.attributes.position, ix = g.index.array;
      for (let t = 0; t < ix.length; t += 3) {
        const tri = new T.Triangle(...[0, 1, 2].map(n => new T.Vector3().fromBufferAttribute(p, ix[t + n]))), box = new T.Box3().setFromPoints([tri.a, tri.b, tri.c]).expandByScalar(0.5);
        for (let i = Math.floor(box.min.x / CELL); i <= Math.floor(box.max.x / CELL); i++) for (let j = Math.floor(box.min.y / CELL); j <= Math.floor(box.max.y / CELL); j++) for (let k = Math.floor(box.min.z / CELL); k <= Math.floor(box.max.z / CELL); k++) {
          const q = key(i, j, k); if (!grid.has(q)) grid.set(q, []); grid.get(q).push([tri, box]);
        }
      }
    }
    const c = new T.Vector3();
    // 9 = further than 0.5 m from any triangle
    return v => { let best = 9; for (const [tri, box] of grid.get(key(Math.floor(v.x / CELL), Math.floor(v.y / CELL), Math.floor(v.z / CELL))) || []) if (box.containsPoint(v)) { tri.closestPointToPoint(v, c); best = Math.min(best, c.distanceTo(v)); } return best; };
  }
  function surface() {
    const T = G().THREE, dist = rock(), o = { p: new T.Vector3(), n: new T.Vector3(), t: new T.Vector3() }, rows = [], bad = [];
    for (const r of routes()) {
      const w = G().climb.walls[r.id], max = list => r2(Math.max(...list.map(([u, y]) => dist(w.surf(u, y, o).p))));
      const row = { id: r.id, holds: max(r.holds.map(h => [h.u, h.y])), bolts: max(r.bolts), anchor: max([r.anchor]) };
      if (r.ledge) row.ledge = max([-0.7, -0.35, 0, 0.35, 0.7].map(du => [r.ledge.u + du, r.ledge.y - 0.03]));
      rows.push(row); if (Object.values(row).some(v => typeof v === 'number' && v > LIMIT)) bad.push(r.id);
    }
    // every vertex of the added route rock (climb/cliff.js 'rock-*'), but for the camp's own pillar, which is not a karst route
    const camp = G().leads.map(b => b.mesh?.position).filter(Boolean), v = new T.Vector3(); let n = 0, over = 0, worst = 0;
    G().scene.traverse(m => {
      if (!m.isMesh || !m.name.startsWith('rock-')) return; m.updateWorldMatrix(true, false); const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); if (camp.some(c => Math.hypot(c.x - v.x, c.z - v.z) < 8)) continue; const d = dist(v); n++; worst = Math.max(worst, d); if (d > LIMIT) over++; }
    });
    return { limitM: LIMIT, routes: rows.length, rows, bad, addedRock: { vertices: n, over, worstM: r2(worst) }, ok: !bad.length && !over };
  }
  async function data() {
    const { ROUTES } = await import('/src/world/gen/names.js'), { caveRoutes } = await import('/src/world/gen/roof.js'), cave = caveRoutes();
    const list = [...routes(), ...cave].map(r => {
      const ys = r.bolts.map(b => b[1]), gaps = ys.slice(1).map((y, i) => y - ys[i]), a = ROUTES[r.id];
      return { id: r.id, name: r.name, th: r.nameTh, grade: r.grade, lenM: r2(r.anchor[1] - 0.15), bolts: ys.length, gapM: [r2(Math.min(...gaps)), r2(Math.max(...gaps))], feat: a?.feat, crux: a?.crux[0], complete: !!(a && a.line.every(Boolean) && a.crux.every(Boolean) && a.name[0] === r.name && a.name[1] === r.nameTh) };
    });
    const grades = {}; for (const r of list) grades[r.grade] = (grades[r.grade] || 0) + 1;
    return { karst: routes().length, long: routes().filter(r => r.anchor[1] - 0.15 >= 20).map(r => r.id), grades, incomplete: list.filter(r => !r.complete).map(r => r.id), list };
  }
  async function crux() {
    const { sections } = await import('/src/climb/project.js'), { C } = await import('/src/config.js'), K = C.climb.proj;
    return routes().map(r => {
      const hs = r.holds, len = Math.min(K.cruxLen[1], Math.max(K.cruxLen[0], Math.round(hs.length / K.cruxShare))), drain = i => C.climb.drain[hs[i].type], jugs = i => hs[i].type === 'jug' && hs[i - 1].type === 'jug';
      const move = i => (jugs(i - 1) ? 0 : (drain(i - 1) + drain(i - 2)) / 2);
      let at = 2, worst = -1; for (let s = 2; s + len <= hs.length; s++) { let sum = 0; for (let i = s; i < s + len; i++) sum += move(i); if (sum > worst + 1e-9) { worst = sum; at = s; } }
      const lo = hs[at - 1].y, hi = hs[Math.min(hs.length - 1, at - 1 + len)].y, cuts = sections(hs, r.ledge);
      return { id: r.id, namedAtM: r.crux, simFromM: r2(lo), simToM: r2(hi), near: r.crux >= lo - 0.8 && r.crux <= hi + 0.8, itsOwnSection: cuts.includes(at - 1), sections: cuts.length };
    });
  }
  window.__l1d = { surface, data, crux };
})();
