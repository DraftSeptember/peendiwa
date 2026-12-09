// N9: what the climb reads from your gear. The numbers and the panels are in a lazy chunk (ui/n9.js: JS at start <= 320 KB gzip); until it is loaded (a moment after the start) nothing changes.
export const NOFX = Object.freeze({ fric: 0, last: 0, crimp: 0, smear: 0, tol: 0, short: 0, pad: 0 });
export const hook = { fx: () => NOFX, rock: () => null, pad: () => {} };
export const gearFx = rock => hook.fx(rock);
