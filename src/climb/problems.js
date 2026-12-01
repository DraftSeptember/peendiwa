// Problem data. Holds live in face coordinates: u = metres right of the face centre (as seen from the front), y = metres above the boulder base.
// world position + normal are found by raycasting onto the boulder mesh (wall.js). Order = route order; holds 0 and 1 are the start holds, the last is the top.
// [type, u, y, flags]  flags: 'rest' = big two-hand jug.
const H = (a) => a.map(([type, u, y, f], i) => ({ i, type, u, y, rest: f === 'rest', wide: f === 'rest' || f === 'wide' }));

export const PROBLEMS = {
  easy: { id: 'easy', start: [0, 1], holds: H([
    ['jug', -0.30, 1.50], ['jug', 0.30, 1.55], ['pocket', -0.45, 1.95], ['jug', 0.25, 2.05], ['tufa', -0.35, 2.40],
    ['pocket', 0.30, 2.50], ['jug', -0.15, 2.82], ['jug', 0.40, 2.88], ['jug', 0.05, 3.10, 'wide'],
  ]) },
  mid: { id: 'mid', start: [0, 1], holds: H([
    ['pinch', -0.35, 1.55], ['pinch', 0.30, 1.60], ['crimp', -0.40, 2.00], ['tufa', 0.25, 2.10], ['pinch', -0.20, 2.50],
    ['tufa', 0.40, 2.55], ['jug', 0.0, 2.90, 'rest'], ['crimp', -0.35, 3.20], ['tufa', 0.35, 3.30], ['pinch', -0.05, 3.58], ['tufa', 0.20, 3.82, 'wide'],
  ]) },
  hard: { id: 'hard', start: [0, 1], holds: H([
    ['pocket', -0.35, 1.55], ['pocket', 0.30, 1.60], ['crimp', -0.40, 1.85], ['sloper', 0.25, 2.10], ['crimp', -0.25, 2.35],
    ['pocket', 0.35, 2.55], ['jug', 0.0, 2.80, 'rest'], ['sloper', -0.40, 3.05], ['crimp', 0.30, 3.30], ['pocket', -0.20, 3.55],
    ['sloper', 0.35, 3.80], ['crimp', 0.0, 4.05, 'wide'],
  ]) },
};

// hold look: size (m) and colour. silhouette is built in wall.js
export const HOLD_COL = { jug: '#d9683c', tufa: '#6b4f3a', pocket: '#eef6ea', pinch: '#2fa3a0', sloper: '#9fc7a8', crimp: '#f2b441' };
