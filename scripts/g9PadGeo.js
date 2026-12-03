// G9 pad geometry check (browser, ?debug): await import('/scripts/g9PadGeo.js'); await __g9geo.run()
// per location: pad size, gap marker -> pad edge, overlap with other pads / other boulders' footprints, trail points inside a pad, depth/width limits.
(() => {
  const G = () => window.__game;
  const inRect = (p, w, x, z, grow = 0) => { const dx = x - p.x, dz = z - p.z, lu = dx * w.right.x + dz * w.right.z, lf = dx * w.front.x + dz * w.front.z; return Math.abs(lu) <= p.hw + grow && Math.abs(lf) <= p.hd + grow; };
  const corners = (p, w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [p.x + w.right.x * a * p.hw + w.front.x * b * p.hd, p.z + w.right.z * a * p.hw + w.front.z * b * p.hd]);
  const grid = (p, w, st = 0.2) => { const o = []; for (let a = -p.hw; a <= p.hw + 1e-6; a += st) for (let b = -p.hd; b <= p.hd + 1e-6; b += st) o.push([p.x + w.right.x * a + w.front.x * b, p.z + w.right.z * a + w.front.z * b]); return o; };
  // pad rect vs boulder b's footprint rectangle (w x d, yaw): sample the pad
  const inFoot = (b, x, z) => { const dx = x - b.pos[0], dz = z - b.pos[1], c = Math.cos(b.yaw), s = Math.sin(b.yaw), u = dx * c - dz * s, f = dx * s + dz * c; return Math.abs(u) <= b.w / 2 && Math.abs(f) <= b.d / 2; };
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0; return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  function loc(label, trails) {
    const g = G(), C = g.climb, rows = [], list = g.active;
    for (const b of list) {
      const w = C.walls[b.id], p = w.pad, r = { id: b.id, w: +(2 * p.hw).toFixed(2), d: +(2 * p.hd).toFixed(2), ok: true, why: [] };
      if (2 * p.hw > 3.0 + 1e-6 || 2 * p.hd > 2.2 + 1e-6) { r.ok = false; r.why.push('size'); }
      // marker gap: distance from the marker to the rect (0 inside)
      const dx = b.marker.x - p.x, dz = b.marker.z - p.z, lu = dx * w.right.x + dz * w.right.z, lf = dx * w.front.x + dz * w.front.z, ou = Math.max(0, Math.abs(lu) - p.hw), of = Math.max(0, Math.abs(lf) - p.hd);
      r.markerGap = +Math.hypot(ou, of).toFixed(2); if (r.markerGap < 0.25) { r.ok = false; r.why.push('marker'); }
      const pts = grid(p, w);
      for (const o of list) if (o !== b) { if (pts.some(([x, z]) => inFoot(o, x, z))) { r.ok = false; r.why.push('boulder ' + o.id); } const q = C.walls[o.id].pad; if (corners(p, w).some(([x, z]) => inRect(q, C.walls[o.id], x, z)) || corners(q, C.walls[o.id]).some(([x, z]) => inRect(p, w, x, z)) || inRect(q, C.walls[o.id], p.x, p.z) || inRect(p, w, q.x, q.z)) { r.ok = false; r.why.push('pad ' + o.id); } }
      let tr = 1e9; for (const t of trails) for (let i = 0; i < t.length - 1; i++) for (const [x, z] of pts) tr = Math.min(tr, segD(x, z, t[i], t[i + 1]));
      r.trailDist = +tr.toFixed(2); if (tr < 0.1) { r.ok = false; r.why.push('trail'); }
      rows.push(r);
    }
    return { label, rows };
  }
  async function run() {
    const g = G(), out = []; g.goTo('hub'); g.step(5, 1 / 60); out.push(loc('hub', g.trails.map(t => t.map(q => [q[0], q[1]]))));
    for (const s of ['garden', 'shell', 'drip']) { g.goTo(s); g.step(10, 1 / 60); const L = g.place.sector.layout; out.push(loc(s, L.trails)); }
    g.goTo('hub'); return out.flatMap(o => o.rows.map(r => ({ loc: o.label, ...r })));
  }
  window.__g9geo = { run };
})();
