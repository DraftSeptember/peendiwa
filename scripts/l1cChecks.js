// L1c routes fixed on the cliff (browser, ?debug; after climbDriver, l1Checks, l1bChecks, l4Checks).
// await __l1c.walk(opts)   the whole ring and round the back mountain, every 0.5 m, camera orbit every 4 m: frame times (logic + draw + GPU sync), triangles, draw calls
// await __l1c.fixed()      that walk with every mesh of the cliff watched: nothing shown / hidden, rebuilt, disposed, re-uploaded or re-shadowed
// await __l1c.learning()   holds learned on a route: painted in place, same meshes
// await __l1c.switching()  Look and climb show the one route's 3D holds; leaving puts everything back as built
// await __l1c.sameImage()  at the top of the tallest routes: the picture with and without the view cull, pixel by pixel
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
  const meshes = () => { const out = []; G().scene.traverse(o => { if (o.isMesh) out.push(o); }); return out; };
  const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  // the cliff: the static meshes of climb/cliff.js, every wall's holds and bolts, the ground and the karst
  const ofCliff = o => /^(rock-|karst-|act-|band-|holds-|bolts-)/.test(o.name) || G().cliff.big.some(b => b.mesh === o);
  const drawn = q => Math.min(q.index ? q.index.count : q.attributes.position.count, q.drawRange.count);
  const state = o => { const q = o.geometry; return { visible: shown(o), geometry: q.uuid, drawn: drawn(q), index: q.index?.version ?? 0, data: Object.values(q.attributes).reduce((a, k) => a + k.version, 0) }; };
  function watch() {
    const all = meshes(), cliff = all.filter(ofCliff), was = new Map(cliff.map(o => [o, state(o)])), shadows = new Map(all.map(o => [o, o.castShadow + '/' + o.receiveShadow])), changes = [], gone = [], off = [];
    for (const o of cliff) { const q = o.geometry, f = () => gone.push(o.name); q.addEventListener('dispose', f); off.push(() => q.removeEventListener('dispose', f)); }
    const paint = G().cliff.paint.tex.version;
    return {
      look(where) {
        for (const [o, a] of was) { const b = state(o); for (const k in a) if (a[k] !== b[k] && changes.length < 40) { changes.push([where, o.name || o.geometry.type, k, a[k], b[k]]); a[k] = b[k]; } }
        for (const [o, a] of shadows) { const b = o.castShadow + '/' + o.receiveShadow; if (a !== b && changes.length < 40) { changes.push([where, o.name || o.geometry.type, 'shadow', a, b]); shadows.set(o, b); } }
      },
      end() { const now = meshes().filter(ofCliff); off.forEach(f => f()); return { watched: cliff.length, shadowFlagsWatched: all.length, added: now.filter(o => !was.has(o)).map(o => o.name), removed: cliff.filter(o => !now.includes(o)).map(o => o.name), disposed: gone, paintUploads: G().cliff.paint.tex.version - paint, changes }; },
    };
  }
  async function fixed(opts) {
    window.__l1.fresh(); window.__l1.leave(); G().step(5); G().draw();
    const w = watch(), res = await walk({ ...opts, each: (i, p) => w.look(`${r2(p.x)},${r2(p.z)}`) }), r = w.end();
    return { samples: res.samples, frames: res.frames, ...r, pass: !r.changes.length && !r.added.length && !r.removed.length && !r.disposed.length && !r.paintUploads };
  }
  const paintSum = id => { const e = G().cliff.list.find(e => e.wall.id === id), { tex, width } = G().cliff.paint, d = tex.image.data; let n = 0; for (let j = 0; j < e.rect.ny; j++) for (let i = 0; i < e.rect.nx; i++) n += d[((e.rect.y + j) * width + e.rect.x + i) * 2] ? 1 : 0; return n; };
  const toFoot = r => { const g = G(), yaw = Math.atan2(-r.front.x, -r.front.z); g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; g.step(30); };
  const full = id => { const rs = routes(); return Object.fromEntries(rs.filter(r => r.id === id).map(r => [r.id, Object.fromEntries(r.holds.map(h => [h.i, 9]))])); };
  const restored = () => { const c = G().cliff; return { active: c.active, hiddenChunks: c.statics.filter(m => !m.visible).length, tiledNotWhole: c.big.filter(b => b.mesh.geometry.drawRange.count !== Infinity && b.mesh.geometry.drawRange.count !== b.full.length || b.mesh.geometry.index.array.some((v, i) => v !== b.full[i])).length, actShown: meshes().filter(o => /^act-/.test(o.name) && shown(o)).length, wallHoldMeshShown: c.list.filter(e => shown(e.wall.holdMesh)).length }; };
  const clean = r => r.active === null && !r.hiddenChunks && !r.tiledNotWhole && !r.actShown && !r.wallHoldMeshShown;
  // learning a route by looking at it: its chalk is painted into the same texture, its start / player ticks written into the same vertices
  async function learning(id = routes()[3].id) {
    const g = G(); window.__l1.fresh(); window.__l1.leave(); const r = routes().find(q => q.id === id), w = g.climb.walls[id];
    toFoot(r); g.inspect.enter(id); g.step(5); g.inspect.exit(); g.step(5); g.draw(); const before = paintSum(id), watched = watch(), version = g.cliff.paint.tex.version;
    window.__l1.fresh({ mastery: full(id) }); g.inspect.enter(id); g.step(120); g.draw(); const during = { active: g.cliff.active, learned: w.holds.filter(h => h.stage > 0).length, holds: w.holds.length };
    g.inspect.exit(); g.step(5); g.draw(); watched.look('after'); const res = watched.end(), after = paintSum(id), other = res.changes.filter(c => !/^(karst-)/.test(c[1]) && !(c[1] === 'holds-' + id));
    const made = res.added.filter(n => n !== 'act-' + id);
    return { id, during, paintedTexels: [before, after], paintUploads: g.cliff.paint.tex.version - version, meshesAdded: res.added, disposed: res.disposed, changes: res.changes.slice(0, 12), left: restored(), pass: after > before && during.learned === during.holds && !res.disposed.length && !res.removed.length && !made.length && !res.changes.some(c => ['geometry', 'shadow', 'drawn', 'visible'].includes(c[2]) && c[1] !== 'act-' + id) && clean(restored()) };
  }
  // Look at and climb a route of each kind
  async function switching(ids = ['lead1', routes()[3].id, 'back2']) {
    const g = G(), out = [];
    for (const id of ids) {
      window.__l1.fresh(); window.__l1.leave(); const r = [...routes(), ...g.leads].find(q => q.id === id); toFoot(r); const one = () => { g.draw(); const a = meshes().filter(o => /^act-/.test(o.name) && shown(o)); return { active: g.cliff.active, actShown: a.map(o => o.name), holdTris: a.reduce((n, o) => n + drawn(o.geometry) / 3, 0), tris: g.stats.tris, calls: g.stats.calls }; };
      g.inspect.enter(id); g.step(60); const look = one(); g.inspect.exit(); g.step(5); g.draw(); const afterLook = restored();
      toFoot(r); g.modes.enterClimb(id); for (let i = 0; i < 300 && g.climb.phase !== 'climb'; i++) g.step(1); g.step(5); const climb = one(); window.__l1.leave(); g.step(5); g.draw(); const afterClimb = restored();
      out.push({ id, look, climb, afterLook, afterClimb, pass: [look, climb].every(q => q.active === id && q.actShown.join() === 'act-' + id) && clean(afterLook) && clean(afterClimb) });
    }
    return { out, pass: out.every(q => q.pass) };
  }
  const grab = () => { const g = G(), c = gl(); g.draw(); c.bindFramebuffer(c.FRAMEBUFFER, null); const a = new Uint8Array(c.drawingBufferWidth * c.drawingBufferHeight * 4); c.readPixels(0, 0, c.drawingBufferWidth, c.drawingBufferHeight, c.RGBA, c.UNSIGNED_BYTE, a); return { a, tris: g.stats.tris, calls: g.stats.calls }; };
  const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) n++; return n; };
  function compare(where) { const c = G().cliff; const on = grab(); c.noCull = true; const off = grab(), again = grab(); c.noCull = false; const back = grab(); return { where, pixels: on.a.length / 4, differ: differ(on.a, off.a), noise: differ(off.a, again.a), backDiffer: differ(on.a, back.a), tris: [on.tris, off.tris], calls: [on.calls, off.calls] }; }
  // the picture with the view cull on and off, at the same instant: looking at, climbing and looking out from the top of the tallest routes
  async function sameImage(ids = ['back2', 'back1', routes()[3].id]) {
    const g = G(), C = () => g.climb, out = [];
    for (const id of ids) {
      window.__l1.fresh({ mastery: full(id) }); window.__l1.leave(); const r = routes().find(q => q.id === id); toFoot(r); g.inspect.enter(id); g.step(60); out.push(compare(id + ' look')); g.inspect.exit(); g.step(5);
      await window.__l1b.enter(g.crag.routes[0].id); window.__l1.leave(); toFoot(r); g.modes.enterClimb(id); for (let i = 0; i < 300 && C().phase !== 'climb'; i++) g.step(1); g.step(30); out.push(compare(id + ' foot'));
      const w = C().walls[id], n = w.holds.length; window.__l1b.stance(id, n - 1, C().leadMode.walls.get(id).bolts.filter(q => !q.anchor).map(q => q.i), 90); g.step(30); out.push(compare(id + ' top')); C().leadMode.startClip(); g.step(330); out.push(compare(id + ' look-out'));
      for (let f = 0; f < 900 && C().phase !== 'idle'; f++) { g.step(1); if (f === 120) out.push(compare(id + ' lowering')); } window.__l1.leave(); g.step(5);
    }
    return { out, pass: out.every(q => q.differ <= q.noise) };
  }
  window.__l1c = { path, walk, routes, frame, fixed, learning, switching, sameImage };
})();
