// Problem data. Holds live in face coordinates: u = metres right of the face centre (as seen from the front), y = metres above the boulder base.
// world position + normal are found by raycasting onto the boulder mesh (wall.js). Order = route order; holds 0 and 1 are the start holds, the last is the top.
// [type, u, y, flags]  flags: 'rest' = big two-hand jug.
const H = (a) => a.map(([type, u, y, f], i) => ({ i, type, u, y, rest: f === 'rest', wide: f === 'rest' || f === 'wide' }));

export const PROBLEMS = {
  easy: { id: 'easy', start: [0, 1], holds: H([
    ['jug', -0.25, 1.60], ['jug', 0.25, 1.65], ['pocket', -0.30, 1.88], ['jug', 0.22, 2.08], ['tufa', -0.20, 2.30],
    ['pocket', 0.28, 2.50], ['jug', -0.18, 2.72], ['jug', 0.30, 2.90], ['jug', 0.05, 3.08, 'wide'],
  ]) },
  mid: { id: 'mid', start: [0, 1], holds: H([
    ['pinch', -0.28, 1.65], ['pinch', 0.28, 1.70], ['crimp', -0.32, 1.95], ['tufa', 0.25, 2.18], ['pinch', -0.25, 2.42],
    ['tufa', 0.30, 2.62], ['jug', 0.0, 2.85, 'rest'], ['crimp', -0.30, 3.08], ['tufa', 0.28, 3.28], ['pinch', -0.12, 3.52], ['tufa', 0.18, 3.72, 'wide'],
  ]) },
  hard: { id: 'hard', start: [0, 1], holds: H([
    ['pocket', -0.30, 1.65], ['pocket', 0.28, 1.70], ['crimp', -0.32, 1.92], ['sloper', 0.25, 2.15], ['crimp', -0.25, 2.38],
    ['pocket', 0.30, 2.58], ['jug', 0.0, 2.80, 'rest'], ['sloper', -0.32, 3.02], ['crimp', 0.28, 3.25], ['pocket', -0.22, 3.48],
    ['sloper', 0.28, 3.72], ['crimp', 0.0, 4.00, 'wide'],
  ]) },
  // L1 lead routes: same hold format, plus bolts [u, y] bottom to top (the quickdraw's lower carabiner; first at 2.9 m, then every 1.5-1.65 m) and the two-bolt anchor. A jug sits at or just under every clip.
  lead1: { id: 'lead1', start: [0, 1], bolts: [[0.02, 2.88], [0.0, 4.46], [0.32, 5.98], [-0.02, 7.5], [0.34, 9.0]], anchor: [0.02, 10.84], holds: H([
    ['jug', -0.25, 1.60], ['jug', 0.25, 1.65], ['pocket', -0.30, 1.90], ['tufa', 0.24, 2.16], ['jug', -0.22, 2.42],
    ['jug', 0.26, 2.70, 'rest'], ['pocket', -0.28, 2.97], ['tufa', 0.20, 3.25], ['pinch', -0.20, 3.53], ['pocket', 0.30, 3.80],
    ['jug', -0.20, 4.06], ['jug', 0.24, 4.32], ['tufa', -0.28, 4.59], ['crimp', 0.18, 4.86], ['tufa', -0.25, 5.13],
    ['pocket', 0.24, 5.41], ['jug', 0.00, 5.68, 'rest'], ['pinch', -0.30, 5.97], ['tufa', 0.28, 6.25], ['sloper', -0.20, 6.53],
    ['pocket', 0.26, 6.81], ['jug', -0.24, 7.09], ['jug', 0.22, 7.37], ['tufa', -0.28, 7.64], ['crimp', 0.24, 7.91],
    ['pocket', -0.22, 8.19], ['tufa', 0.28, 8.47], ['jug', 0.00, 8.74, 'rest'], ['pinch', -0.28, 9.03], ['pocket', 0.25, 9.31],
    ['tufa', -0.24, 9.59], ['crimp', 0.26, 9.87], ['jug', -0.20, 10.15], ['jug', 0.26, 10.41], ['jug', 0.00, 10.68, 'rest'],
  ]) },
};
