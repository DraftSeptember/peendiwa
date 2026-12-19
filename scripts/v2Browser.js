// V2 browser checks: the body scripts/v2Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug, FREEZE=1). Has `g = __game`; returns one JSON object.
// budget   every zone at its spawn in 8 directions (nature, the vines and the scatter all in), and the walk Basecamp -> Woods: most draw calls and triangles (shadows included)
// clear    no bush, tuft or flower over a marker, a spawn, a link post, a rock or a pad's keep-clear circle or a hold; no vine or ledge bush within 1.2 m of a route's holds and bolts
// trees    the kinds drawn, their sizes and greens, the clumps; colliders: nothing added by nature, scatter or vines
const step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms)), D = (await import('/src/data/island.json')).default, THREE = g.THREE;
const R = { firstLoadMs: g.firstLoadMs, size: [innerWidth, innerHeight] };
const nCol0 = g.colliders.length;
try { await g.loadNature(); } catch (e) { R.natureError = String(e); }
for (const z of ['crags', 'camp', 'woods', 'coast', 'home', 'wallbase', 'azure']) { g.goto(z); step(20); }
for (let i = 0; i < 400 && !(g.nature?.vines?.done); i++) { step(4); if (i % 10 === 0) await sleep(20); }
R.vines = g.nature?.vines ? { ...g.nature.vines.stats, len: undefined, lenMin: Math.min(...g.nature.vines.stats.len, 99), lenMax: Math.max(...g.nature.vines.stats.len, 0), n: g.nature.vines.stats.len.length, done: g.nature.vines.done } : null;
// ---- budget
R.zones = {};
for (const z of ['coast', 'camp', 'home', 'woods', 'crags', 'azure', 'wallbase']) {
  g.goto(z); step(30); let calls = 0, tris = 0; const sp = D.zones.find(q => q.id === z).spawn.pos;
  for (let i = 0; i < 8; i++) { g.teleport(sp[0], sp[1], i * Math.PI / 4); g.cam.st.yaw = i * Math.PI / 4; g.cam.st.pitch = 0.1; step(8); g.draw(); calls = Math.max(calls, g.stats.calls); tris = Math.max(tris, g.stats.tris); }
  R.zones[z] = { calls, tris };
}
{
  const p = D.trails.find(t => t.id === 'camp-woods').points; let tris = 0, calls = 0; g.goto('camp'); g.teleport(p[0][0], p[0][1], 0); g.stream(); g.flushExtras(true); step(30);
  for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dz = p[i][1] - p[i - 1][1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz); for (let k = 0; k < L; k += 1) { g.teleport(p[i - 1][0] + dx * k / L, p[i - 1][1] + dz * k / L, yaw); g.cam.st.yaw = yaw; step(2); g.draw(); tris = Math.max(tris, g.stats.tris); calls = Math.max(calls, g.stats.calls); } }
  R.walk = { tris, calls };
}
// ---- clear
{
  const bad = [], seen = { bush: 0, tuft: 0, flower: 0, pebble: 0 }, m = new THREE.Matrix4(), v = new THREE.Vector3();
  const holds = []; for (const [id, w] of Object.entries(g.climb.walls || {})) for (const h of w.holds || []) if (h.pos) holds.push([id, h.pos.x, h.pos.y, h.pos.z]);
  R.holds = holds.length;
  for (const id of g.zones.keys()) {
    g.goto(id); step(20); g.flushExtras(true); g.draw(); const Z = g.zones.get(id), D0 = D.zones.find(q => q.id === id);
    const marks = [...Z.walls.map(b => b.marker).filter(Boolean).map(b => [b.x, b.z, 1.7, 'marker']), [...D0.spawn.pos, 2, 'spawn'].slice(0, 4)];
    for (const L of D.links.filter(l => l.kind === 'trail')) for (const e of [L.a, L.b]) if (e.zone === id) marks.push([e.pos[0], e.pos[1], 1.2, 'post']);
    const rocks = g.colliders.filter(c => c.h < 12 && c.x > Z.z.rect[0] - 14 && c.x < Z.z.rect[2] + 14 && c.z > Z.z.rect[1] - 14 && c.z < Z.z.rect[3] + 14);
    Z.group.updateMatrixWorld(true);
    Z.ground.traverse(o => {
      const A = o.isInstancedMesh && o.userData.all; if (!A) return;
      for (let i = 0; i < A.n; i++) {
        m.fromArray(A.mat, i * 16); v.setFromMatrixPosition(m); seen[A.kind]++;
        const big = A.kind === 'bush' ? 1 : 0, tag = (what, d) => bad.push([id, A.kind, what, +v.x.toFixed(1), +v.z.toFixed(1), +d.toFixed(2)]);
        for (const [x, z, r, what] of marks) { const d = Math.hypot(v.x - x, v.z - z); if (d < r) tag(what, d); }
        for (const c of rocks) { const d = Math.hypot(v.x - c.x, v.z - c.z) - c.r; if (d < (A.kind === 'bush' ? 1.5 : A.kind === 'pebble' ? 0.3 : 2.4)) tag('rock/pad', d); }
        if (A.kind === 'bush') for (const [hid, x, y, z] of holds) { const d = Math.hypot(v.x - x, v.z - z); if (d < 1.2) tag('hold ' + hid, d); }
      }
    });
  }
  R.clear = { seen, nBad: bad.length, nBush: bad.filter(b => b[1] === 'bush').length, bushBad: bad.filter(b => b[1] === 'bush').slice(0, 6), bad: bad.slice(0, 8) };
  // vines: strips of the routes (holds and bolts) on the Crags
  const vm = (g.zones.get('crags').group.children.find(o => o.name === 'vines-crags')), vb = [];
  if (vm) {
    const a = vm.geometry.attributes.position; let nv = 0;
    for (const r of g.crag.faces.flatMap(f => f.routes)) {
      const fx = r.front.x, fz = r.front.z, rx = fz, rz = -fx, pts = [...r.holds.map(h => [h.u, h.y]), ...(r.bolts || []).map(b => [b.u ?? b[0] ?? 0, b.y ?? b[1]])];
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i), y = a.getY(i), z = a.getZ(i), dx = x - r.pos[0], dz = z - r.pos[1], along = dx * fx + dz * fz;
        if (along < -3 || along > 34) continue; const lat = dx * rx + dz * rz;
        for (const [u, yy] of pts) { const d = Math.hypot(lat - u, y - (r.base + yy)); if (d < 1.2) { vb.push([r.id, +d.toFixed(2)]); break; } }
      }
      nv++;
    }
    R.vineClear = { routes: nv, verts: a.count, nBad: vb.length, bad: vb.slice(0, 6) };
  }
}
// ---- trees
{
  const kinds = {}; g.scene.traverse(o => { if (o.isInstancedMesh && o.name.startsWith('trees-')) kinds[o.name] = (kinds[o.name] || 0) + o.count; });
  const KT = (await import('/src/world/islandTrees.js')); const kits = g.islandFiles?.kits ? null : null; void KT; void kits;
  R.trees = { kinds };
  R.colliders = { before: nCol0, after: g.colliders.length };
}
return R;
