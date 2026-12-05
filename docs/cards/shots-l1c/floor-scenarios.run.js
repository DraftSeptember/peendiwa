window.__l1.fresh();
const T = g.THREE, sets = [g.crag, g.mount], tri = q => (q.index ? q.index.count : q.attributes.position.count) / 3;
for (let pass = 0; pass < 3; pass++) for (const s of sets) for (const f of s.faces) if (!f.mesh) { const r = f.routes[0]; g.teleport(r.marker.x, r.marker.z, 0); g.step(5); }
const missing = sets.flatMap(s => s.faces).filter(f => !f.mesh).map(f => [f.id, g.modes.mode, +g.state.x.toFixed(1), +g.state.z.toFixed(1), f.routes[0].marker.x, f.routes[0].marker.z]); if (missing.length) return { missing };
const info = [];
for (const s of sets) for (const f of s.faces) {
  const box = new T.Box3(); f.rock.forEach(m => box.expandByObject(m));
  const rock = f.rock.map(m => ({ b: new T.Box3().setFromObject(m), t: tri(m.geometry) }));
  const extra = f.extra.reduce((a, q) => a + tri(q), 0), holds = f.walls.reduce((a, w) => a + tri(w.holdMesh.geometry), 0), n = f.walls.reduce((a, w) => a + w.holds.length, 0);
  info.push({ id: f.id, f, box, rock, extra, holds, n });
}
const fr = new T.Frustum(), M = new T.Matrix4(), rows = [];
await window.__l1c.walk({ orbitEvery: 8, each: (i, p) => {
  // floor: no lead faces at all, no hiding tricks on the boulders / camp wall
  for (const x of info) { x.f.mesh.visible = false; x.f.rock.forEach(m => m.visible = false); x.f.walls.forEach(w => w.pad.mesh.visible = false); }
  for (const b of g.boulders) { g.climb.walls[b.id].holdMesh.visible = true; b.mesh.castShadow = true; }
  g.draw(); const floor = g.stats.tris, calls = g.stats.calls;
  for (const b of g.boulders) g.climb.walls[b.id].holdMesh.visible = false;
  g.draw(); const noBH = g.stats.tris;
  M.multiplyMatrices(g.camera.projectionMatrix, g.camera.matrixWorldInverse); fr.setFromProjectionMatrix(M);
  let rock = 0, extra = 0, holds = 0, n = 0, strips = 0, faces = 0;
  for (const x of info) { for (const r of x.rock) if (fr.intersectsBox(r.b)) { rock += r.t; strips++; } if (fr.intersectsBox(x.box)) { extra += x.extra; holds += x.holds; n += x.n; faces++; } }
  rows.push({ i: rows.length, floor, boulderHolds: floor - noBH, calls, rock, strips, faces, extra: Math.round(extra), holds: Math.round(holds), n, x: +p.x.toFixed(1), z: +p.z.toFixed(1) });
} });
const over = {}, peak = {}, sc = { floorAlone: r => r.floor, asIs_rockBolts: r => r.floor + r.rock + r.extra, noBoulderFlush_rockBolts: r => r.floor - r.boulderHolds + r.rock + r.extra, slim_rock45_bolts20: r => r.floor - r.boulderHolds + r.rock * 0.45 + r.extra * 0.2, slim_plus_holds12: r => r.floor - r.boulderHolds + r.rock * 0.45 + r.extra * 0.2 + r.n * 12, slim_plus_holds24: r => r.floor - r.boulderHolds + r.rock * 0.45 + r.extra * 0.2 + r.n * 24, fullEverything: r => r.floor + r.rock + r.extra + r.holds };
for (const [k, f] of Object.entries(sc)) { over[k] = rows.filter(r => f(r) > 120000).length; peak[k] = Math.round(Math.max(...rows.map(f))); }
// what the floor is made of at its worst frame
const w = rows.reduce((a, b) => (b.floor > a.floor ? b : a)), at = w.i, pts = await window.__l1c.path();
let k = 0, parts; await window.__l1c.walk({ orbitEvery: 8, each: () => { if (k++ !== at) return;
  for (const x of info) { x.f.mesh.visible = false; x.f.rock.forEach(m => m.visible = false); x.f.walls.forEach(q => q.pad.mesh.visible = false); }
  for (const b of g.boulders) { g.climb.walls[b.id].holdMesh.visible = true; b.mesh.castShadow = true; }
  const seen = []; g.scene.traverse(o => { if (!o.isMesh) return; const was = o.onBeforeRender; o.onBeforeRender = () => seen.push(o); o.userData._was = was; });
  g.draw(); const main = new Map(); for (const o of seen) { const q = o.geometry, n = Math.min(q.index ? q.index.count : q.attributes.position.count, q.drawRange.count) / 3 * (o.isInstancedMesh ? o.count : 1); const key = o.name || q.type; main.set(key, (main.get(key) || 0) + n); }
  const total = [...main.values()].reduce((a, b) => a + b, 0), casters = []; g.scene.traverse(o => { if (o.userData._was !== undefined) o.onBeforeRender = o.userData._was; if (o.isMesh && o.castShadow) { const q = o.geometry; casters.push([o.name || q.type, Math.round((q.index ? q.index.count : q.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1))]); } });
  parts = { frame: g.stats.tris, mainPass: Math.round(total), shadowPass: g.stats.tris - Math.round(total), top: [...main].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([a, b]) => [a, Math.round(b)]), topCasters: casters.sort((a, b) => b[1] - a[1]).slice(0, 8) };
} });
const mx = k => Math.max(...rows.map(r => r[k])), top = f => rows.map(r => [Math.round(f(r)), r]).sort((a, b) => b[0] - a[0])[0];
return { over, peak, parts, rows: rows.length, floorMax: mx('floor'), boulderHoldsMax: mx('boulderHolds'), callsMax: mx('calls'), rockMax: mx('rock'), stripsMax: mx('strips'), facesMax: mx('faces'), extraMax: mx('extra'), holdsFullMax: mx('holds'), holdNMax: mx('n'),
  floorPlusRockExtra: top(r => r.floor + r.rock + r.extra), floorPlusAll: top(r => r.floor + r.rock + r.extra + r.holds) };
