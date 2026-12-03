// G9 screenshot body for g7Shot.mjs (placeholders filled by g9Shots.mjs): freeze the loop, climb to a stop, let go (stamina), step F frames, draw.
window.requestAnimationFrame = () => 0;   // freeze the game loop: g.step + g.draw drive it
const SECTOR = '@SECTOR@', ID = '@ID@', STOP = @STOP@, F = @F@;
if (SECTOR !== 'hub') { g.goTo(SECTOR); g.step(10, 1 / 60); }
const C = g.climb;
await window.__climbDriver.run(ID, { stop: STOP, preset: 'fast' });
for (const k of ['L', 'R']) { C.hands[k].state = 'dangle'; C.hands[k].hold = null; }
g.step(F, 1 / 60); g.draw();
const w = C.walls[ID], h = C.pose.hips;
return { phase: C.phase, hipsOnPad: w.onPad(h.x, h.z), y: +(h.y - w.floor(h.x, h.z)).toFixed(2) };
