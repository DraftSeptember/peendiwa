// front-most depth z of an indexed geometry on a grid (x from -hw step du, y from y0 step dy), by rasterising its front-facing triangles; -Infinity where there is none
export function frontZ(geo, nu, ny, hw, y0, du, dy) {
  const p = geo.attributes.position, ix = geo.index.array, Z = new Float32Array(nu * ny).fill(-Infinity);
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2], ax = p.getX(a), ay = p.getY(a), bx = p.getX(b), by = p.getY(b), cx = p.getX(c), cy = p.getY(c), area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (area <= 1e-10) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + hw) / du - 1e-6)), i1 = Math.min(nu - 1, Math.floor((Math.max(ax, bx, cx) + hw) / du + 1e-6));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - y0) / dy - 1e-6)), j1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / dy + 1e-6));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = -hw + i * du, y = y0 + j * dy, wa = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / area, wb = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / area, wc = 1 - wa - wb;
      if (wa < -1e-5 || wb < -1e-5 || wc < -1e-5) continue;
      const z = wa * p.getZ(a) + wb * p.getZ(b) + wc * p.getZ(c); if (z > Z[j * nu + i]) Z[j * nu + i] = z;
    }
  }
  return Z;
}
