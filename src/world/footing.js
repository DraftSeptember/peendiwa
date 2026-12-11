// O1b: the things the game builds itself stand on the ground it draws (islandMain ground = islandBackdrop walkGround), by the rule O1 used for Blender's props
// (islandProps.settleProps): a thing's contacts (its base) are its vertices within 5 cm of its lowest point; nothing of the base floats, and the base is never deeper than needed.
//   settle   a built thing (post, sign, hut, board, boulder) moves up or down as one piece so the contact that stands highest over the ground is `sink` into it
//   embed    a thing that is half buried by design (a rock, a root, a cliff's foot): moved down if its base floats; its part deeper than `depth` under the ground at its
//            shallowest is cut away (that part is under the ground: nothing you see changes)
//   drape    a flat thing on the ground (a marker ring, a pool): every vertex at the ground under it, plus a lift
import * as THREE from 'three';

export const SINK = 0.03, FOOT = 0.05;
const v = new THREE.Vector3();
// the gaps over the ground of the base of a set of vertices (world space, read through `at`): [{ i, g }] and the highest gap
function base(n, at, ground) {
  let lo = Infinity; for (let i = 0; i < n; i++) lo = Math.min(lo, at(i).y);   // (a vertex at y = Infinity is not counted)
  const out = []; let hi = -Infinity;
  for (let i = 0; i < n; i++) { const p = at(i); if (p.y > lo + FOOT) continue; const g = p.y - ground(p.x, p.z); out.push({ i, g }); hi = Math.max(hi, g); }
  return { lo, hi, out };
}
const geoAt = (geo, m) => i => { v.fromBufferAttribute(geo.attributes.position, i); return m ? v.applyMatrix4(m) : v; };
// the vertices a geometry draws (an indexed one may keep vertices no triangle uses: a buried bottom taken out of the index)
const drawn = geo => { const ix = geo.index; if (!ix) return null; const s = new Set(), e = Math.min(ix.count, geo.drawRange.start + geo.drawRange.count); for (let k = geo.drawRange.start; k < e; k++) s.add(ix.getX(k)); return s; };
// geometries already in world space that stand as one thing: moved together (returns the shift)
export function settle(geos, ground, sink = SINK) {
  const list = Array.isArray(geos) ? geos : [geos], all = [];
  for (const g of list) for (let i = 0; i < g.attributes.position.count; i++) all.push([g, i]);
  const { hi } = base(all.length, k => geoAt(all[k][0])(all[k][1]), ground), dy = -(hi + sink);
  if (Number.isFinite(dy)) for (const g of list) g.translate(0, dy, 0);
  return dy;
}
// a placed mesh (its own matrix; its parent stands at the origin): its position moves. geo: the geometry that will be drawn, if it is not in the mesh yet
export function settleMesh(mesh, ground, sink = SINK, geo = mesh.geometry) {
  mesh.updateMatrix(); const use = drawn(geo), at = geoAt(geo, mesh.matrix), BIG = new THREE.Vector3(0, Infinity, 0);
  const { hi } = base(geo.attributes.position.count, i => (use && !use.has(i) ? BIG : at(i)), ground);
  if (Number.isFinite(hi)) mesh.position.y -= hi + sink;
  return mesh;
}
// flat on the ground: every vertex of a geometry (local to `at`, a position) at the ground under it + lift
export function drape(geo, ground, lift, at = { x: 0, y: 0, z: 0 }) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + at.x, z = p.getZ(i) + at.z; p.setY(i, ground(x, z) + lift - at.y); }
  p.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere();
  return geo;
}
// a thing that stays where it is (a climbing boulder or board: its holds keep their height over the ground at its face) and reaches down to the ground under it:
// each vertex lower than `band` (local y, its own frame: y = 0 its foot) that stands over the ground there (+ sink) is pulled down by that much times 1 - (y / band)^2:
// the foot reaches the ground, the pull fades going up, none from `band` (a column keeps its order: the pull never crosses a vertex over the one above it)
export function reach(geo, matrix, ground, sink = SINK, band = 1.2) {
  const p = geo.attributes.position, use = drawn(geo); let n = 0;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); if (y >= band || (use && !use.has(i))) continue;
    v.set(p.getX(i), y, p.getZ(i)).applyMatrix4(matrix); const d = v.y - (ground(v.x, v.z) - sink); if (d <= 0) continue;
    p.setY(i, y - d * (1 - (Math.max(0, y) / band) ** 2)); n++;
  }
  if (n) { p.needsUpdate = true; geo.computeBoundingBox(); geo.computeBoundingSphere(); }
  return n;
}
// a thin thing laid on the ground (a mat): every vertex (world space) follows the ground under it, as much as the ground there differs from the ground at (x0, z0), plus dy
export function follow(geos, ground, x0, z0, dy = 0) {
  const g0 = ground(x0, z0);
  for (const g of Array.isArray(geos) ? geos : [geos]) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + ground(p.getX(i), p.getZ(i)) - g0 + dy); p.needsUpdate = true; }
}
// the triangles of a (non-indexed) world-space geometry above height y, every attribute carried along (a triangle cut by the plane keeps its part above it)
export function clipBelow(geo, y) {
  const names = Object.keys(geo.attributes), A = names.map(n => geo.attributes[n]), out = names.map(() => []), P = geo.attributes.position;
  const put = (a, b, t) => A.forEach((at, k) => { for (let c = 0; c < at.itemSize; c++) { const x = at.getComponent(a, c); out[k].push(b < 0 ? x : x + (at.getComponent(b, c) - x) * t); } });
  for (let t = 0; t + 2 < P.count; t += 3) {
    const poly = [];
    for (let k = 0; k < 3; k++) {
      const a = t + k, b = t + (k + 1) % 3, ya = P.getY(a), yb = P.getY(b);
      if (ya >= y) poly.push([a, -1, 0]);
      if ((ya >= y) !== (yb >= y)) poly.push([a, b, (y - ya) / (yb - ya)]);
    }
    for (let k = 1; k + 1 < poly.length; k++) { put(...poly[0]); put(...poly[k]); put(...poly[k + 1]); }
  }
  const g = new THREE.BufferGeometry(); names.forEach((n, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(out[k], A[k].itemSize)));
  return g;
}
// half buried by design (world space): returns the geometry to draw (the same one, moved, or a cut copy)
export function embed(geo, ground, depth = 0.08, sink = SINK) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  const b0 = base(g.attributes.position.count, geoAt(g), ground);
  if (b0.hi > -sink) { g.translate(0, -(b0.hi + sink), 0); return g; }   // its base floats (or barely touches): down, as settle
  if (b0.hi > -0.12) return g;   // shallow enough already
  // the cut: at `depth` under the lowest ground along the cut line (found by stepping down: a lower cut can meet lower ground)
  let y = b0.lo + (-b0.hi) - depth, cut = g;
  for (let k = 0; k < 6; k++) {
    cut = clipBelow(g, y); const b = base(cut.attributes.position.count, geoAt(cut), ground);
    if (!cut.attributes.position.count || !(b.hi < -depth + 0.005)) break;  // the cut stands at `depth` (or less) somewhere: done
    y = b.lo + (-b.hi) - depth;
  }
  for (;;) { if (!cut.attributes.position.count) { cut = g; break; } const b = base(cut.attributes.position.count, geoAt(cut), ground); if (!(b.hi > -depth + 0.02) || y < b0.lo) break; y -= 0.04; cut = clipBelow(g, y); }   // never so high that the cut shows
  if (g !== geo && cut !== g) g.dispose();
  return cut;
}
