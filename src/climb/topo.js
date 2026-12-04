// G13c: the pencil line somebody drew of a route (start, general way up, top), in face coords [[u, y], ...]. It follows the holds only roughly: heights are even steps,
// sideways it is a soft average of the holds near that height plus a wobble seeded by the route id. Shared by the journal topo and the stuck help (climb/climber.js).
import { stream } from '../world/gen/rng.js';

export function routeLine(id, holds) {
  const R = stream('topo', id), a = holds[0], b = holds[1], top = holds[holds.length - 1];
  const u0 = (a.u + b.u) / 2, y0 = (a.y + b.y) / 2 - 0.12, out = [[u0, y0]], N = 5;
  for (let k = 1; k < N; k++) {
    const y = y0 + (top.y - y0) * k / N; let s = 0, w = 0;
    for (const h of holds) { const q = Math.exp(-(((h.y - y) / 0.28) ** 2)); s += h.u * q; w += q; }
    out.push([(w > 1e-6 ? s / w : u0) * 0.9 + R.range(-0.07, 0.07), y + R.range(-0.05, 0.05)]);
  }
  out.push([top.u, top.y]); return out;
}
// distance (m) from a face point to the polyline
export function lineDist(pts, u, y) {
  let d = 1e9;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, t = Math.min(1, Math.max(0, ((u - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    d = Math.min(d, Math.hypot(u - ax - dx * t, y - ay - dy * t));
  }
  return d;
}
