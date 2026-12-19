// B5: where Nok's one slip of a lap may be. Before: hold 3 to n-6, so one lap in about eleven came off after 2-4 hand moves (a metre up the wall) and the watcher saw no climb.
// Now: not before 40% of the route (and 14 holds, about 3 m of wall); the same chance to come off, only later. rnd is a number in [0, 1).
export const slipAt = (n, rnd) => { const lo = Math.max(14, Math.ceil(n * 0.4)); return lo + Math.floor(rnd * Math.max(1, n - 6 - lo)); };
