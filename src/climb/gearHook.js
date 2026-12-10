// N9: what the climb reads from your gear. The numbers and the panels are in a lazy chunk (ui/n9.js: JS at start <= 320 KB gzip); until it is loaded (a moment after the start) nothing changes.
export const NOFX = Object.freeze({ fric: 0, last: 0, crimp: 0, smear: 0, tol: 0, short: 0, pad: 0 });
export const hook = { fx: () => NOFX, rock: () => null, pad: () => {} };
export const gearFx = rock => hook.fx(rock);
// N17: what a fall reads from the crash pads you placed (world/scan.js, a lazy chunk, fills these in; until it is loaded a fall is as it was). Here, not in a file of its own: a module
// shared by the start chunk and a lazy one became a chunk of its own (+0.4 KB gzip at start). land(wall, hips) -> { layers, jar, bump, say } or null: what the body lands on (the
// boulder's own pad, the pads you put there); landed(it): the body touched down; start(id) -> the pump a try starts with (a hard landing is still in the arms).
export const padHook = { land: () => null, start: () => 0, landed: () => {} };
