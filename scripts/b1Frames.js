// B4 browser case (card docs/cards/B4.md): the longest frame of the game's own loop while you press "climb" (a Crags line, an Azure line, Monolith pitch 1) and while you walk in
// under the Monolith (its walls are built then). One page a case (?b1case=, scripts/b1Checks.mjs). The loop is real: what is measured is the time between frames.
const sleep = ms => new Promise(r => setTimeout(r, ms)), which = new URLSearchParams(location.search).get('b1case');
async function longest(ms, act) {
  let on = true, last, worst = 0; const f = () => { const t = performance.now(); if (last) worst = Math.max(worst, t - last); last = t; if (on) requestAnimationFrame(f); };
  requestAnimationFrame(f); await sleep(200); act(); await sleep(ms); on = false; return +worst.toFixed(1);
}
if (which === 'approach') {
  g.goto('home'); await sleep(2500); const early = !!g.pitch;
  const worst = await longest(4000, () => g.goto('wallbase'));
  return { early, built: !!g.pitch && g.pitch.debug.routes.every(r => !!g.pitch.debug.cliff.list.find(e => e.wall.id === r.id)) && g.pitch.debug.boulders.length === 2, worst };
}
// one climb first and off again: a browser with an empty shader cache compiles what it draws the climb buttons with on the first climb ever (not the game's building; docs/cards/B4.md)
const b = [...g.zones.values()].flatMap(Z => Z.walls).find(w => w.id === 'easy'), by = Math.atan2(-b.front.x, -b.front.z);
g.teleport(b.marker.x, b.marker.z, by); g.cam.st.yaw = by; await sleep(500); g.modes.enterClimb(b.id); await sleep(3000);
window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })); await sleep(1500);
let press, set;
if (which === 'mono') {
  g.goto('wallbase'); await g.loadPitch(); await sleep(2500);
  const d = g.pitch.debug, r = d.routes[0]; g.teleport(r.marker.x, r.marker.z + 2, Math.PI); g.cam.st.yaw = Math.PI; await sleep(2000);
  press = () => d.join();
} else {
  g.goto(which); g.flushExtras(true); await sleep(2500);
  set = which === 'azure' ? g.azSet : g.routeSet; const r = set.faces[0].routes[0], yaw = Math.atan2(-r.front.x, -r.front.z); g.teleport(r.marker.x, r.marker.z, yaw); g.cam.st.yaw = yaw; await sleep(1500);
  press = () => g.modes.enterClimb(r.id);
}
const before = g.modes.mode, worst = await longest(3000, press);
return { before, mode: g.modes.mode, phase: g.climb.phase, worst };
