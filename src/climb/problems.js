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
};

// hold look: size (m) and colour. silhouette is built in wall.js
export const HOLD_COL = { jug: '#d9683c', tufa: '#6b4f3a', pocket: '#eef6ea', pinch: '#2fa3a0', sloper: '#3f7a45', crimp: '#f2b441' };
