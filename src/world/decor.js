// N19: twelve more things for My Camp's Decorate (world/placer.js): our own low-poly toon pieces, made here in code (one vertex colour per piece, merged into the placer's one mesh).
// Each: r footprint radius (m, the placer's surface check), h height, cols [[x, z, r]] local colliders (default: one circle at the middle), seats (the log bench, the hammock),
// lock: how play opens it (sends, the Monolith summit, a finished week's event, N9 chalk coins), shade: casts a shadow (only the large pieces; bits: its small parts that do not,
// the table's mug). Part of the camp's lazy chunk.
import * as THREE from 'three';
import { part, tri } from './campProps.js';
import { load, save, getReached, getSummits, getBoard, getTicks, getCamp, setCamp } from '../core/save.js';
import { gear } from '../data/gear.js';

const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), Y = (a, b, h, n = 6) => new THREE.CylinderGeometry(a, b, h, n), I = (r, sx = 1, sy = 1, sz = 1) => new THREE.IcosahedronGeometry(r, 0).scale(sx, sy, sz);
const WOOD = '#8a6f55', WOOD2 = '#9a7d5f', DARK = '#3b3a36', TEAL = '#2fa3a0', MARI = '#f2b441', CORAL = '#d9683c', CREAM = '#f4ecd8', LEAF = '#5f9b4c';
// a sagging line from a to b (local x, height y0 at both ends, sag in the middle) as n thin boxes; at(i, x, y) is called with each joint (bulbs, pennants)
function line(x0, x1, y0, sag, n, hex, thick = 0.025, at = null, depth = thick) {
  const P = [], pt = i => { const u = i / n; return [x0 + (x1 - x0) * u, y0 - sag * 4 * u * (1 - u)]; };
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pt(i), [bx, by] = pt(i + 1), len = Math.hypot(bx - ax, by - ay);
    P.push(part(B(len + 0.01, thick, depth), hex, (ax + bx) / 2, (ay + by) / 2, 0, 0, 0, Math.atan2(by - ay, bx - ax)));
    if (at && i > 0) P.push(...at(i, ax, ay));
  }
  return P;
}
const seg = (ax, ay, bx, by, hex, th = 0.02) => part(B(Math.hypot(bx - ax, by - ay), th, th), hex, (ax + bx) / 2, (ay + by) / 2, 0, 0, 0, Math.atan2(by - ay, bx - ax));
const post = (x, h, hex = WOOD, r = 0.055) => [part(new THREE.CylinderGeometry(r, r * 1.15, h, 5, 1, true), hex, x, h / 2, 0), part(new THREE.CylinderGeometry(r * 1.8, r * 2.1, 0.08, 5, 1, true), '#a8a38e', x, 0.04, 0)];   // open ends: nobody sees a post's cap

export const DECOR = {
  // a hammock between two posts, 2.8 m apart: a striped cloth that sags to 0.55 m
  hammock: { shade: true, r: 1.5, h: 1.35, cols: [[-1.4, 0, 0.22], [1.4, 0, 0.22], [0, 0, 0.55]], seats: [{ x: 0, z: 0, y: 0.58, lie: true }], lock: { summit: 1 },
    make: () => [...post(-1.4, 1.35), ...post(1.4, 1.35), seg(-1.38, 1.24, -0.72, 0.93, '#d8c08f'), seg(0.72, 0.93, 1.38, 1.24, '#d8c08f'),
      ...[TEAL, CREAM, CORAL].flatMap((c, k) => line(-0.72, 0.72, 0.92, 0.34, 4, c, 0.03, null, 0.21).map(g => g.translate(0, 0, (k - 1) * 0.21))),
      ...[-0.72, 0.72].map(x => part(B(0.05, 0.05, 0.66), WOOD, x, 0.92, 0))] },
  // a camp table with a mug on it
  table: { shade: true, r: 0.65, h: 0.85, make: () => [part(B(1.1, 0.06, 0.7), WOOD2, 0, 0.72, 0), part(B(1.1, 0.02, 0.06), WOOD, 0, 0.75, 0.2), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => part(B(0.06, 0.7, 0.06), WOOD, a * 0.48, 0.35, b * 0.28)),
    part(B(0.96, 0.04, 0.04), WOOD, 0, 0.22, -0.28)],
    bits: () => [part(Y(0.045, 0.04, 0.1, 7), CORAL, 0.25, 0.8, 0.05), part(B(0.02, 0.06, 0.035), CORAL, 0.305, 0.8, 0.05), part(Y(0.036, 0.036, 0.01, 7), '#6b4f3a', 0.25, 0.85, 0.05), part(B(0.22, 0.015, 0.16), CREAM, -0.22, 0.758, -0.04, 0.3)] },
  // a string of lantern lights between two poles, warm bulbs along it
  lights: { r: 1.6, h: 2.2, cols: [[-1.5, 0, 0.2], [1.5, 0, 0.2]], lock: { event: 1 },
    make: () => [...post(-1.5, 2.1, WOOD, 0.045), ...post(1.5, 2.1, WOOD, 0.045), ...line(-1.5, 1.5, 2.02, 0.42, 6, DARK, 0.018, (i, x, y) => [part(new THREE.OctahedronGeometry(0.075).scale(1, 1.3, 1), i % 2 ? '#ffd36b' : '#ffb35a', x, y - 0.1, 0)]), ...[-0.75, 0.75].map(x => part(new THREE.OctahedronGeometry(0.075).scale(1, 1.3, 1), '#ffd36b', x, 2.02 - 0.42 * 4 * (0.5 + x / 3) * (0.5 - x / 3) - 0.1, 0))] },
  // a gear rack: an A-frame with two coiled ropes and a row of quickdraws
  rack: { shade: true, r: 0.65, h: 1.6, lock: { coins: 20 },
    make: () => [...[-0.55, 0.55].flatMap(x => [part(B(0.07, 1.6, 0.07), WOOD, x, 0.8, 0.18, 0, -0.12), part(B(0.07, 1.6, 0.07), WOOD, x, 0.8, -0.18, 0, 0.12)]), part(B(1.25, 0.07, 0.07), WOOD2, 0, 1.45, 0), part(B(1.15, 0.05, 0.05), WOOD2, 0, 0.75, 0),
      part(new THREE.TorusGeometry(0.2, 0.05, 3, 8), TEAL, -0.28, 1.2, 0.02), part(new THREE.TorusGeometry(0.17, 0.05, 3, 8), CORAL, 0.25, 1.23, 0.02),
      ...[-0.4, -0.13, 0.13, 0.4].map((x, i) => part(B(0.03, 0.14, 0.02), i % 2 ? MARI : '#7f5fb8', x, 0.65, 0.03))] },
  // a chalk-bag stand: a short post with a chalk bucket and a brush
  chalk: { r: 0.3, h: 1.05, lock: { sends: 3 },
    make: () => [...post(0, 0.82, WOOD, 0.05), part(Y(0.13, 0.11, 0.22, 7), '#e0607e', 0, 0.93, 0), part(Y(0.12, 0.12, 0.02, 7), '#fbf7ee', 0, 1.035, 0), part(Y(0.14, 0.14, 0.03, 7), DARK, 0, 1.02, 0), part(B(0.03, 0.18, 0.03), WOOD2, 0.1, 1.06, 0.03, 0, 0, -0.35)] },
  // a small hangboard on a post: a board with three edges and two jugs on top
  hangboard: { r: 0.4, h: 2.15, lock: { sends: 10 },
    make: () => [part(B(0.14, 2.0, 0.14), WOOD, 0, 1.0, -0.05), part(B(0.36, 0.1, 0.36), '#a8a38e', 0, 0.05, -0.05), part(B(0.62, 0.22, 0.07), '#d8c08f', 0, 1.88, 0.05), ...[0.03, 0.09].map(dy => part(B(0.56, 0.018, 0.04), '#6b4f3a', 0, 1.79 + dy, 0.09)),
      ...[-0.22, 0.22].map(x => part(I(0.05, 1.2, 0.8, 1), MARI, x, 2.0, 0.08))] },
  // a tent awning: a cream and coral tarp on two poles at the front, staked down at the back
  awning: { shade: true, r: 1.3, h: 2.0, cols: [[-1.1, 0.8, 0.18], [1.1, 0.8, 0.18]],
    make: () => [...post(-1.1, 1.95, WOOD, 0.04).map(g => g.translate(0, 0, 0.8)), ...post(1.1, 1.95, WOOD, 0.04).map(g => g.translate(0, 0, 0.8)),
      part(B(2.4, 0.03, 1.9), CREAM, 0, 1.38, -0.05, 0, -0.58), part(B(2.4, 0.035, 0.3), CORAL, 0, 1.84, 0.72, 0, -0.58), ...[-1.1, 1.1].map(x => part(B(0.02, 0.02, 0.97), DARK, x, 0.43, -1.07, 0, -1.09)), ...[-1.1, 1.1].map(x => part(B(0.06, 0.12, 0.06), WOOD, x, 0.06, -1.3))] },
  // a log bench: a half log on two stumps, its seat 0.45 m up
  bench: { r: 0.85, h: 0.5, seats: [{ x: -0.35, z: 0, y: 0.45 }, { x: 0.35, z: 0, y: 0.45 }],
    make: () => [part(Y(0.2, 0.2, 1.6, 7), WOOD, 0, 0.36, 0, 0, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, 0.16, 0), part(B(1.56, 0.02, 0.3), '#d8c08f', 0, 0.45, 0), ...[-0.55, 0.55].map(x => part(Y(0.15, 0.17, 0.3, 7), WOOD2, x, 0.15, 0)),
      ...[-0.8, 0.8].map(x => part(Y(0.17, 0.17, 0.02, 7), '#d8c08f', x, 0.36, 0, 0, 0, Math.PI / 2).scale(1, 0.55, 1).translate(0, 0.16, 0))] },
  // a wooden crate of flowers
  flowers: { r: 0.42, h: 0.6, make: () => [part(B(0.72, 0.32, 0.44), WOOD2, 0, 0.16, 0), ...[0.08, 0.22].map(y => part(B(0.74, 0.04, 0.46), WOOD, 0, y, 0)), part(B(0.66, 0.03, 0.38), '#6b4f3a', 0, 0.31, 0),
    ...[[-0.24, -0.08, '#e0607e'], [-0.08, 0.1, MARI], [0.08, -0.1, '#ffffff'], [0.24, 0.08, '#7f5fb8'], [0, 0, CORAL]].flatMap(([x, z, c], i) => [part(I(0.07), c, x, 0.46 + (i % 2) * 0.05, z), part(new THREE.ConeGeometry(0.06, 0.18, 4), LEAF, x * 0.9, 0.38, z + 0.03)])] },
  // a flag line: two poles and a line of seven pennants
  flagline: { r: 1.6, h: 1.95, cols: [[-1.5, 0, 0.18], [1.5, 0, 0.18]],
    make: () => [...post(-1.5, 1.9, WOOD, 0.04), ...post(1.5, 1.9, WOOD, 0.04), ...line(-1.5, 1.5, 1.82, 0.3, 8, DARK, 0.015, (i, x, y) => [tri([x - 0.13, y, 0], [x + 0.13, y, 0], [x, y - 0.3, 0.01], [CORAL, MARI, TEAL, CREAM, '#7f5fb8', '#e0607e', LEAF][i - 1])])] },
  // a stack of crash pads, folded and standing on edge, with straps
  padstack: { r: 0.75, h: 1.0, lock: { coins: 12 },
    make: () => [[TEAL, -0.42, 0.08], [MARI, -0.14, 0.03], [CORAL, 0.14, -0.03], ['#4a73c4', 0.42, -0.08]].flatMap(([c, x, rz]) => [part(B(0.26, 0.95, 1.1), c, x, 0.48, 0, 0, 0, rz), part(B(0.27, 0.06, 1.12), DARK, x, 0.66, 0, 0, 0, rz), part(B(0.27, 0.06, 1.12), DARK, x, 0.3, 0, 0, 0, rz)]) },
  // a little rock cairn: five stones, flat and getting smaller
  cairn: { r: 0.38, h: 0.75, make: () => [[0.3, 0.09, '#8d8a78'], [0.24, 0.23, '#a8a38e'], [0.19, 0.36, '#8d8a78'], [0.14, 0.47, '#b8b29c'], [0.09, 0.57, '#a8a38e']].map(([r, y, c], i) => part(I(r, 1, 0.5, 0.9), c, (i % 2 ? 0.02 : -0.02), y, 0, i * 0.9)) },
};
export const DECOR_KEYS = Object.keys(DECOR);

// ---- unlocks: what play opens which thing. Sends = problems sent at least once (N9's sends and the journal's ticks), summit = the Monolith's top (G-I3b3),
// event = a week's event finished on the camp board (N13/N15), coins = bought here with N9's chalk coins (kept in the save: camp.bought)
const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
export const sends = () => new Set([...Object.keys(isObj(load().sends) ? load().sends : {}), ...Object.keys(getTicks())]).size;
const summit = () => (getReached().summit || getSummits().length ? 1 : 0);
const events = () => Object.values(getBoard().ev).filter(e => e.done).length;
// {open, why: the lock's kind, need, have}: open things need nothing
export function lockOf(k) {
  const L = DECOR[k]?.lock; if (!L) return { open: true };
  if (L.coins) { const own = getCamp().bought.includes(k); return { open: own, why: 'coins', need: L.coins, have: gear.coins }; }
  const [why, need] = Object.entries(L)[0], have = why === 'sends' ? sends() : why === 'summit' ? summit() : events();
  return { open: have >= need, why, need, have: Math.min(have, need) };
}
// buy a coin thing: N9's coins go down (the gear save, then gear's own copy read again, as the massage hut does), the thing is kept open
export function buy(k) {
  const l = lockOf(k); if (l.open || l.why !== 'coins' || gear.coins < l.need) return false;
  const s = load(); s.gear = { ...(isObj(s.gear) ? s.gear : {}), coins: gear.coins - l.need }; save(s); gear.reset(); dispatchEvent(new CustomEvent('gear:change'));
  setCamp(c => { if (!c.bought.includes(k)) c.bought.push(k); }); return true;
}
