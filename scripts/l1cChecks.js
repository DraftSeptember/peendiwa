// L1c routes fixed on the cliff (browser, ?debug; after climbDriver, l1Checks, l1bChecks, l4Checks).
// await __l1c.walk(opts)   the whole ring and round the back mountain, every 0.5 m, camera orbit every 4 m: frame times (logic + draw + GPU sync), triangles, draw calls
// await __l1c.everything(learned)   (old streaming code only) every face built and forced visible: build time, triangles, draw calls
(() => {
  const G = () => window.__game, r2 = v => +v.toFixed(2), KEY = 'peendiwa.v1';
  const routes = () => [...G().crag.routes, ...G().mount.routes];
  // the walk (on foot, never into a gate zone): the ring's markers east to north, round the back mountain past the Drip Cave pass, on to the west end and back to camp
  async function path(step = 0.5) {
    const { hubGates, GATE_R } = await import('/src/world/gen/layout.js'), gates = hubGates(), [CX, CZ] = [0, -6];
    const ang = p => { const a = Math.atan2(CZ - p.z, p.x - CX); return a < -1.7 ? a + Math.PI * 2 : a; };
    const ring = [...G().crag.routes].map(r => r.marker).sort((a, b) => ang(a) - ang(b)), [b1, b2] = G().mount.routes.map(r => r.marker), north = ring.findIndex(m => ang(m) > Math.PI / 2);
    const east = ring.findIndex(m => m.z < -9);   // the first marker past the garden pass
    const stops = [{ x: 0, z: 1 }, { x: 24, z: 2 }, ...ring.slice(0, east), { x: 27.5, z: -6 }, ...ring.slice(east, north), { x: 4.6, z: -40 }, b2, b1, { x: -5.5, z: -40 }, ...ring.slice(north), { x: -27, z: -12 }, { x: 0, z: -20 }, { x: 0, z: 1 }], out = [];
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1], d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / step)), yaw = Math.atan2(b.x - a.x, b.z - a.z);
      for (let k = 0; k < n; k++) { const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n; if (gates.every(g => Math.hypot(g.pos[0] - x, g.pos[1] - z) > GATE_R + 0.6)) out.push({ x, z, yaw }); }
    }
    return out;
  }
  const gl = () => G().renderer.getContext(), px = new Uint8Array(4);
  const sync = () => { const c = gl(); c.bindFramebuffer(c.FRAMEBUFFER, null); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px); };
  const frame = () => { const g = G(), t0 = performance.now(); g.step(1); g.draw(); sync(); return performance.now() - t0; };
  const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return r2(s[Math.min(s.length - 1, Math.floor(p * s.length))]); };
  // each: called after every frame with (sample index, point)
  async function walk({ orbitEvery = 8, orbit = 12, each } = {}) {
    const g = G(), pts = await path(), ms = [], at = []; let tris = 0, calls = 0, worst = null, most = null;
    const one = (i, p, yaw) => { g.teleport(p.x, p.z, yaw); g.cam.st.yaw = yaw; const t = frame(); if (g.place.id !== 'hub' || g.trip.phase !== 'idle') throw new Error('walk left the hub at ' + [r2(p.x), r2(p.z)]); ms.push(t); at.push([r2(p.x), r2(p.z), r2(yaw)]); if (g.stats.tris > tris) { tris = g.stats.tris; worst = at.at(-1); } if (g.stats.calls > calls) { calls = g.stats.calls; most = at.at(-1); } each?.(i, p, yaw); };
    for (let i = 0; i < pts.length; i++) { one(i, pts[i], pts[i].yaw); if (i % orbitEvery === 0) for (let k = 1; k <= orbit; k++) one(i, pts[i], pts[i].yaw + k / orbit * Math.PI * 2); }
    const slow = ms.map((v, i) => [r2(v), ...at[i]]).sort((a, b) => b[0] - a[0]).slice(0, 6);
    return { samples: pts.length, frames: ms.length, ms: { p50: pct(ms, 0.5), p95: pct(ms, 0.95), p99: pct(ms, 0.99), max: pct(ms, 1), over33: ms.filter(v => v > 33.4).length, over50: ms.filter(v => v > 50).length }, slowest: slow, maxTris: tris, trisAt: worst, maxCalls: calls, callsAt: most };
  }
  // BEFORE L1c only (the streaming leadRoutes.js of e44030a): build every face at once (timed: what building at load would add), then walk with everything forced on,
  // as it is today. learned: every hold of every route Dialed-in and drawn at full detail. These are the numbers that decide whether "everything shown" fits.
  async function everything(learned = false) {
    const g = G(), sets = [g.crag, g.mount], faces = sets.flatMap(s => s.faces), ms = [];
    window.__l1.fresh(learned ? { mastery: Object.fromEntries(routes().map(r => [r.id, Object.fromEntries(r.holds.map(h => [h.i, 9]))])) } : {});
    for (const f of faces) { const r = f.routes[0]; g.teleport(r.marker.x, r.marker.z, 0); const t0 = performance.now(); for (let i = 0; i < 3 && !f.mesh; i++) g.step(1); ms.push([f.id, Math.round(performance.now() - t0)]); }
    for (const f of faces) for (const w of f.walls) w.learn(true);
    const all = () => {
      for (const f of faces) { f.rock.forEach(m => (m.visible = true)); f.mesh.visible = true; f.walls.forEach(w => (w.pad.mesh.visible = true));
        if (learned) { const q = f.mesh.geometry; f.walls.forEach((w, i) => { const src = f.src[i].attributes; for (const k of ['rv', 'ca']) q.attributes[k].needsUpdate = true; }); if (q.drawRange.count !== f.full.length) { q.index.array.set(f.full); q.index.needsUpdate = true; q.setDrawRange(0, f.full.length); } } }
      for (const b of g.boulders) { g.climb.walls[b.id].holdMesh.visible = true; b.mesh.castShadow = true; }
    };
    let k = 0, over = 0, overC = 0, tris = 0, calls = 0, at = null;
    await walk({ each: (i, p) => { all(); g.draw(); k++; const t = g.stats.tris, c = g.stats.calls; if (t > 120000) over++; if (c > 100) overC++; if (t > tris) { tris = t; at = [r2(p.x), r2(p.z)]; } calls = Math.max(calls, c); } });
    return { learned, buildAllMs: ms.reduce((a, q) => a + q[1], 0), buildPerFaceMs: ms, frames: k, framesOver120k: over, framesOver100calls: overC, maxTris: tris, maxCalls: calls, at };
  }
  window.__l1c = { path, walk, routes, frame, everything };
})();
