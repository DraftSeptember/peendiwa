// Island layout (docs/world/ISLAND.md, card G-I1). Pure: no DOM, no three, so node scripts use it too.
// Frame: metres, Y up, +X east, +Z south, sea level y = 0. A zone's scene uses island coords minus the zone centre (no rotation).

export const EDGE = 3; // a trail end must sit within this many metres of its zone's rectangle edge

// unlock rules: always · tutorial:<zone> · sends:<zone>>=N · lead:<zone>>=N · met:<npc> · reached:<zone | pitch | viewpoint>
const RULE = /^(?:always|(tutorial|met|reached):([a-z0-9-]+)|(sends|lead):([a-z0-9-]+)>=(\d+))$/;
export function parseUnlock(rule) {
  const m = typeof rule === 'string' && rule.match(RULE);
  if (!m) return null;
  if (rule === 'always') return { kind: 'always' };
  return m[1] ? { kind: m[1], id: m[2] } : { kind: m[3], id: m[4], n: +m[5] };
}

export const rectOf = (c, s) => [c[0] - s[0] / 2, c[1] - s[1] / 2, c[0] + s[0] / 2, c[1] + s[1] / 2];
const inRect = (p, r) => p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3];
const edgeDist = (p, r) => Math.min(p[0] - r[0], r[2] - p[0], p[1] - r[1], r[3] - p[1]);
export function inPolygon([x, z], P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// zones by id, pitches included as zones of their own (they have no walk rectangle)
export function islandModel(data) {
  const zones = new Map();
  for (const z of data.zones) zones.set(z.id, { ...z, rect: rectOf(z.center, z.size) });
  const pf = data.pitchFace;
  for (const p of data.pitches) zones.set(p.id, { id: p.id, area: 5, pitch: p, center: pf.center, groundY: p.base, rock: 'granite', climb: { kind: 'pitch' }, rect: null });
  const zone = id => zones.get(id);
  return {
    data, zones, zone,
    monolith: data.landforms.find(f => f.kind === 'monolith'),
    toLocal: (id, [x, z]) => { const c = zone(id).center; return [x - c[0], z - c[1]]; },
    toIsland: (id, [x, z]) => { const c = zone(id).center; return [x + c[0], z + c[1]]; },
  };
}

// seconds to walk across each walkable zone's long side
export const walkTimes = (data, speed) => Object.fromEntries(data.zones.filter(z => !z.water && z.id !== 'summit').map(z => [z.id, +(Math.max(...z.size) / speed).toFixed(1)]));

// every problem in the layout as a list of strings; [] = good
export function checkIsland(data) {
  const err = [], M = islandModel(data), has = id => M.zones.has(id);
  const dup = (kind, ids) => { const s = new Set(); for (const id of ids) { if (s.has(id)) err.push(`duplicate ${kind} id ${id}`); s.add(id); } };
  dup('zone', [...data.zones.map(z => z.id), ...data.pitches.map(p => p.id)]);
  dup('link', data.links.map(l => l.id));
  dup('place', [...data.boatStops, ...data.shortcuts, ...data.viewpoints].map(o => o.id));
  if (!has(data.start)) err.push(`start zone ${data.start} unknown`);

  // a point that belongs to a zone must stand inside that zone's rectangle
  const at = (what, end) => {
    const z = M.zone(end?.zone);
    if (!z) { err.push(`${what}: unknown zone ${end?.zone}`); return null; }
    if (end.pos && z.rect && !inRect(end.pos, z.rect)) err.push(`${what}: ${end.zone} point ${end.pos} outside zone`);
    return z;
  };
  for (const l of data.links) {
    for (const end of [l.a, l.b]) {
      const z = at(`link ${l.id}`, end);
      if (z && l.kind === 'trail' && z.rect && end.pos && inRect(end.pos, z.rect) && edgeDist(end.pos, z.rect) > EDGE) err.push(`link ${l.id}: ${end.zone} end ${edgeDist(end.pos, z.rect).toFixed(1)} m from edge (max ${EDGE})`);
      if (z && l.kind === 'trail' && !end.pos) err.push(`link ${l.id}: trail end in ${end.zone} has no pos`);
    }
  }
  for (const b of data.boatStops) at(`boat stop ${b.id}`, b);
  for (const v of data.viewpoints) at(`viewpoint ${v.id}`, v);
  for (const s of data.shortcuts) { at(`shortcut ${s.id} top`, s.top); at(`shortcut ${s.id} bottom`, s.bottom); }

  // land zones lie on the island (water zones reach past the shore; the summit sits on the monolith)
  for (const z of data.zones) if (!z.water && z.id !== 'summit') {
    const r = rectOf(z.center, z.size);
    for (const c of [[r[0], r[1]], [r[2], r[1]], [r[0], r[3]], [r[2], r[3]]]) if (!inPolygon(c, data.outline)) err.push(`zone ${z.id}: corner ${c} outside the outline`);
  }

  // pitches climb from the wall base to the summit without gaps
  const P = data.pitches, base = M.zone('wallbase'), top = M.zone('summit');
  if (P.length && base && Math.abs(P[0].base - base.groundY) > 1e-6) err.push(`pitch gap: wallbase ${base.groundY} -> ${P[0].id} ${P[0].base}`);
  for (let i = 1; i < P.length; i++) if (Math.abs(P[i - 1].base + P[i - 1].length - P[i].base) > 1e-6) err.push(`pitch gap: ${P[i - 1].id} -> ${P[i].id}`);
  if (P.length && top && Math.abs(P.at(-1).base + P.at(-1).length - top.groundY) > 1e-6) err.push(`pitch gap: ${P.at(-1).id} -> summit ${top.groundY}`);

  // unlock rules parse and name things that exist
  const npcs = new Set(data.zones.map(z => z.npc).filter(Boolean)), views = new Set(data.viewpoints.map(v => v.id));
  for (const o of [...data.links.map(l => ['link', l]), ...data.shortcuts.map(s => ['shortcut', s])]) {
    const [kind, x] = o, u = parseUnlock(x.unlock);
    if (!u) { err.push(`${kind} ${x.id}: bad unlock rule "${x.unlock}"`); continue; }
    if (u.kind === 'met' && !npcs.has(u.id)) err.push(`${kind} ${x.id}: unlock names unknown npc ${u.id}`);
    if (['tutorial', 'sends', 'lead'].includes(u.kind) && !has(u.id)) err.push(`${kind} ${x.id}: unlock names unknown zone ${u.id}`);
    if (u.kind === 'reached' && !has(u.id) && !views.has(u.id)) err.push(`${kind} ${x.id}: unlock names unknown place ${u.id}`);
  }

  // trails drawn on the map start and end on their link's ends
  const same = (p, q) => p && q && p[0] === q[0] && p[1] === q[1];
  for (const t of data.trails) {
    const l = data.links.find(l => l.id === t.id);
    if (!l) err.push(`trail ${t.id}: no link with that id`);
    else if (!same(t.points[0], l.a.pos) || !same(t.points.at(-1), l.b.pos)) err.push(`trail ${t.id}: ends do not meet link ${l.id}`);
  }

  // every zone can be reached from the start
  const seen = new Set([data.start]);
  for (let grow = true; grow;) {
    grow = false;
    for (const l of data.links) {
      const a = l.a.zone, b = l.b.zone;
      if (seen.has(a) && !seen.has(b)) { seen.add(b); grow = true; }
      if (!l.oneWay && seen.has(b) && !seen.has(a)) { seen.add(a); grow = true; }
    }
  }
  for (const id of M.zones.keys()) if (!seen.has(id)) err.push(`unreachable zone ${id}`);
  return err;
}

// ---- G-I4: the island data files (public/island/*.bin, written by blender/export_island.py). Little-endian; every block starts on 4 bytes.
// A block: u32 verts, u32 indices, f32 q (m per unit), Int16 xyz * verts, sRGB bytes rgb * verts (pad 4), Uint16 | Uint32 index (pad 4).
const LIN = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
export const srgbToLinear = LIN;
export function readStr(dv, o) { const n = dv.getUint8(o), s = new TextDecoder().decode(new Uint8Array(dv.buffer, dv.byteOffset + o + 1, n)); return [s, o + ((n + 4) & ~3)]; }
// -> [{ pos: Float32Array (indexed out: 3 per corner), col: Float32Array linear, tris }, next offset]
export function readBlock(dv, o) {
  const nv = dv.getUint32(o, true), ni = dv.getUint32(o + 4, true), q = dv.getFloat32(o + 8, true), B = dv.byteOffset;
  const P = new Int16Array(dv.buffer, B + o + 12, nv * 3), Cb = new Uint8Array(dv.buffer, B + o + 12 + nv * 6, nv * 3);
  let p = o + 12 + nv * 9; p += (-p) & 3;
  const I = nv < 65536 ? new Uint16Array(dv.buffer, B + p, ni) : new Uint32Array(dv.buffer, B + p, ni); p += ni * (nv < 65536 ? 2 : 4); p += (-p) & 3;
  const pos = new Float32Array(ni * 3), col = new Float32Array(ni * 3);
  for (let k = 0; k < ni; k++) { const v = I[k] * 3; for (let a = 0; a < 3; a++) { pos[k * 3 + a] = P[v + a] * q; col[k * 3 + a] = LIN[Cb[v + a]]; } }
  return [{ pos, col, tris: ni / 3 }, p];
}
const magic = (dv, m) => { if (String.fromCharCode(...new Uint8Array(dv.buffer, dv.byteOffset, 4)) !== m) throw new Error('island data: not a ' + m + ' file'); };
// height.bin -> { nx, nz, x0, z0, cell, h: Float32Array (row = game z) }
export function readHeight(buf) {
  const dv = new DataView(buf); magic(dv, 'PIH1');
  const nx = dv.getUint32(4, true), nz = dv.getUint32(8, true), [x0, z0, cell, base, step] = [12, 16, 20, 24, 28].map(o => dv.getFloat32(o, true));
  const u = new Uint16Array(buf, 32, nx * nz), h = new Float32Array(nx * nz); for (let i = 0; i < h.length; i++) h[i] = base + u[i] * step;
  return { nx, nz, x0, z0, cell, h };
}
// backdrop.bin -> { grid: { nx, nz, x0, z0, cell, h, rgb (sRGB bytes) }, blocks: [{ name, part, block }], feet: [[x, z, r, top]] }
export function readBackdrop(buf) {
  const dv = new DataView(buf); magic(dv, 'PIB1');
  const nx = dv.getUint32(4, true), nz = dv.getUint32(8, true), [x0, z0, cell] = [12, 16, 20].map(o => dv.getFloat32(o, true)), n = nx * nz;
  const hi = new Int16Array(buf, 24, n), h = new Float32Array(n); for (let i = 0; i < n; i++) h[i] = hi[i] / 100;
  const rgb = new Uint8Array(buf, 24 + n * 2, n * 3); let o = 24 + n * 5; o += (-o) & 3;
  const blocks = []; for (let k = dv.getUint32(o, true), i = (o += 4, 0); i < k; i++) { let name, block; [name, o] = readStr(dv, o); const part = dv.getUint32(o, true); [block, o] = readBlock(dv, o + 4); blocks.push({ name, part, block }); }
  const feet = []; for (let k = dv.getUint32(o, true), i = (o += 4, 0); i < k; i++, o += 16) feet.push([0, 4, 8, 12].map(a => dv.getFloat32(o + a, true)));
  return { grid: { nx, nz, x0, z0, cell, h, rgb }, blocks, feet };
}
// kits.bin -> [{ name, bush, trunk, near, far }] · trees.bin -> [{ k, yaw, sh, sv, x, y, z }]
export function readKits(buf) {
  const dv = new DataView(buf); magic(dv, 'PIK1'); const out = []; let o = 8;
  for (let i = 0, n = dv.getUint32(4, true); i < n; i++) { let name, near, far; [name, o] = readStr(dv, o); const bush = dv.getUint32(o, true) === 1, trunk = dv.getFloat32(o + 4, true); [near, o] = readBlock(dv, o + 8); [far, o] = readBlock(dv, o); out.push({ name, bush, trunk, near, far }); }
  return out;
}
export function readTrees(buf) {
  const dv = new DataView(buf); magic(dv, 'PIT1'); const out = [];
  for (let i = 0, n = dv.getUint32(4, true), o = 8; i < n; i++, o += 12) out.push({ k: dv.getUint8(o), yaw: dv.getUint8(o + 1) / 256 * Math.PI * 2, sh: dv.getUint16(o + 2, true) / 100, sv: dv.getUint16(o + 4, true) / 100, x: dv.getInt16(o + 6, true) * 0.02, y: dv.getInt16(o + 8, true) * 0.02, z: dv.getInt16(o + 10, true) * 0.02 });
  return out;
}
// props.bin -> [{ name, cx, cz, r, y0, y1, block }]
export function readProps(buf) {
  const dv = new DataView(buf); magic(dv, 'PIP1'); const out = []; let o = 8;
  for (let i = 0, n = dv.getUint32(4, true); i < n; i++) { let name, block; [name, o] = readStr(dv, o); const [cx, cz, r, y0, y1] = [0, 4, 8, 12, 16].map(a => dv.getFloat32(o + a, true)); [block, o] = readBlock(dv, o + 20); out.push({ name, cx, cz, r, y0, y1, block }); }
  return out;
}
export const ISLAND_FILES = ['height', 'backdrop', 'trees', 'kits', 'props'];
