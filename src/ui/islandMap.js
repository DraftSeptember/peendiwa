// Top-down island map as an SVG string, drawn only from the island model (G-I1).
// Shared by the ?debug overlay (world/islandDebug.js) and scripts/gi1Check.mjs. 1 SVG unit = 1 m, north (-Z) up.
const COL = { coast: '#f2d9a0', camp: '#e8a060', woods: '#7fae6a', crags: '#c9c2a8', azure: '#6fb6d6', wallbase: '#c7a5a0', summit: '#c7a5a0' };
const pts = a => a.map(([x, z]) => `${x},${z}`).join(' ');

export function islandSvg(model, { note = '', errors = [] } = {}) {
  const D = model.data, all = [...D.outline];
  for (const f of D.landforms) if (f.kind === 'islets') for (const it of f.items) all.push([it.pos[0] - it.r, it.pos[1] - it.r], [it.pos[0] + it.r, it.pos[1] + it.r]);
  const pad = 30, x0 = Math.min(...all.map(p => p[0])) - pad, z0 = Math.min(...all.map(p => p[1])) - pad;
  const w = Math.max(...all.map(p => p[0])) + pad - x0, h = Math.max(...all.map(p => p[1])) + pad + 50 - z0;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${z0} ${w} ${h}" font-family="sans-serif" font-size="12" data-island="${D.version}">`;
  s += `<rect x="${x0}" y="${z0}" width="${w}" height="${h}" fill="#3f8fae"/>`;
  s += `<polygon points="${pts(D.outline)}" fill="#bcd3a0" stroke="#2c4a3a" stroke-width="2"/>`;
  for (const f of D.landforms) {
    if (f.kind === 'forest') s += `<polygon points="${pts(f.polygon)}" fill="#5f9b4c" opacity=".45"/>`;
    if (f.kind === 'islets') for (const it of f.items) s += `<circle cx="${it.pos[0]}" cy="${it.pos[1]}" r="${it.r}" fill="#bcd3a0" stroke="#2c4a3a"/>`;
    if (f.kind === 'ridge') s += `<polyline points="${pts(f.points)}" fill="none" stroke="#8a7a5a" stroke-width="${f.width / 2}" stroke-linecap="round" opacity=".6"/>`;
    if (f.kind === 'cliffband') s += `<polyline points="${pts(f.points)}" fill="none" stroke="#6b5f4f" stroke-width="5"/>`;
    if (f.kind === 'monolith') s += `<ellipse data-monolith cx="${f.center[0]}" cy="${f.center[1]}" rx="${f.rx}" ry="${f.rz}" fill="#b89890" stroke="#4a3530" stroke-width="2"/><text x="${f.center[0]}" y="${f.center[1] - 22}" text-anchor="middle" font-weight="bold">THE MONOLITH (y ${f.baseY}-${f.topY})</text>`;
  }
  for (const t of D.trails) s += `<polyline data-trail="${t.id}" points="${pts(t.points)}" fill="none" stroke="#5a3d20" stroke-width="2" stroke-dasharray="6 4"/>`;
  for (const l of D.links) if (l.kind === 'boat') s += `<line data-boat="${l.id}" x1="${l.a.pos[0]}" y1="${l.a.pos[1]}" x2="${l.b.pos[0]}" y2="${l.b.pos[1]}" stroke="#fff" stroke-width="1.5" stroke-dasharray="2 5" opacity=".8"/>`;
  for (const z of model.zones.values()) if (z.rect) {
    const [a, b, c, d] = z.rect;
    s += `<rect data-zone="${z.id}" x="${a}" y="${b}" width="${c - a}" height="${d - b}" fill="${COL[z.id] || '#ddd'}" stroke="#222" stroke-width="1.5" opacity=".9"/><text x="${z.center[0]}" y="${z.center[1] + 4}" text-anchor="middle">${z.id} (A${z.area})</text>`;
  }
  const pf = D.pitchFace;
  s += `<line data-pitches x1="${pf.center[0] - pf.width / 2}" y1="${pf.center[1]}" x2="${pf.center[0] + pf.width / 2}" y2="${pf.center[1]}" stroke="#a00" stroke-width="4"/><text x="${pf.center[0] + 18}" y="${pf.center[1] - 5}" fill="#a00">pitch 1-${D.pitches.length}</text>`;
  for (const b of D.boatStops) s += `<circle data-stop="${b.id}" cx="${b.pos[0]}" cy="${b.pos[1]}" r="4" fill="#fff" stroke="#000"/>`;
  for (const v of D.viewpoints) if (v.pos) s += `<text data-view="${v.id}" x="${v.pos[0]}" y="${v.pos[1] + 5}" text-anchor="middle" font-size="14">★</text>`;
  const y = z0 + h - 30;
  s += `<text x="${x0 + 12}" y="${y}">N up (-Z) · 1 unit = 1 m · dashed = trail · white dots = boat · ★ viewpoint · ○ boat stop${note ? ' · ' + note : ''}</text>`;
  s += `<text x="${x0 + 12}" y="${y + 18}" font-weight="bold" fill="${errors.length ? '#a00' : '#123'}">${errors.length ? `island.json: ${errors.length} problem(s), see console` : 'island.json check OK'}</text></svg>`;
  return s;
}
