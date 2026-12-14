// B1 (bug hunt, owner 2026-12-14) browser case: a touch the system cancels (a swipe from the edge, a call, a notification) while two thumbs charge a dyno must not
// make her jump; lifting both thumbs still does. Run by scripts/b1Checks.mjs through scripts/g7Shot.mjs (which imports climbDriver and l1Checks first).
const c = g.climb, cv = document.getElementById('c'), drv = window.__climbDriver, SIDES = ['L', 'R'];
const send = (type, id, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1 }));
let id = 700;
async function charge() {
  window.__l1.leave(); window.__l1.fresh();
  const b = [...g.zones.values()].flatMap(Z => Z.walls).find(w => w.id === 'easy'), yaw = Math.atan2(-b.front.x, -b.front.z);
  g.teleport(b.marker.x, b.marker.z, yaw); g.cam.st.yaw = yaw; g.step(20);
  g.modes.enterClimb('easy'); for (let i = 0; i < 300 && c.phase !== 'climb'; i++) g.step(1); g.step(60);
  const q = SIDES.map(k => drv.grabPt('hand', k)), ids = [++id, ++id]; q.forEach((p, i) => send('pointerdown', ids[i], ...p)); g.step(45);
  const up = [q[1][0], q[1][1] - 90]; send('pointermove', ids[1], ...up); g.step(10);   // the right thumb drags up: the aim
  return { q: [q[0], up], ids, state: c.dyno?.state ?? null };
}
const out = {};
for (const which of [0, 1]) {
  const s = await charge(); send('pointercancel', s.ids[which], ...s.q[which]); g.step(2); send('pointercancel', s.ids[1 - which], ...s.q[1 - which]); g.step(2);
  out['cancel' + which] = { charged: s.state, dyno: c.dyno?.state ?? null, phase: c.phase, hands: SIDES.map(k => c.hands[k].state) };
}
const s = await charge(); s.q.forEach((p, i) => send('pointerup', s.ids[i], ...p)); g.step(2);
out.lift = { charged: s.state, phase: c.phase };
return out;
