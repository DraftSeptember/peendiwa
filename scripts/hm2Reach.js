// HM2: which routes / moves the model's shorter arms do not reach. A browser body for scripts/hm2Reach.mjs (headless Edge, ?debug, FREEZE=1). CASE = { zone, old }.
// Every wall of the zone is climbed by the driver (practised pace), once with the model's body (char/body.js HERO) and, with CASE.old, with the old numbers in the player's place (HERO overwritten by OLD).
// It only measures: no hold is changed.
const step = n => g.step(n, 1 / 60), C = g.climb, D = window.__climbDriver;
if (CASE.old) { const m = await import('/src/char/body.js'); Object.assign(m.HERO, m.OLD, { hero: 1 }); }
async function clear() { if (C.phase !== 'idle') { C.S.phase = 'exit'; C.S.t = 0; step(40); } if (g.dws.on) { g.dws.paddle.reset(); g.dws.st.mode = 'none'; } step(2); }
const clipNow = () => { const q = C.lead?.can; if (!q || C.phase !== 'climb') return; C.leadMode.startClip(); for (let f = 0; f < 120 && C.lead?.clip; f++) step(1); step(20); };
g.goto(CASE.zone); g.flushExtras(true); step(30);
const out = [];
for (const b of g.zones.get(CASE.zone).walls) {
  if (b.dws) continue;
  await clear(); g.goto(CASE.zone); g.flushExtras(true); step(2); g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); g.hero.s.speed = 0; g.cam.st.yaw = Math.atan2(-b.front.x, -b.front.z); g.cam.st.pitch = 0; step(60);
  g.modes.enterClimb(b.id); for (let i = 0; i < 900 && C.phase !== 'climb'; i++) step(1); step(40);
  if (C.phase !== 'climb') { out.push({ id: b.id, grade: b.grade, lead: !!b.lead, started: false }); continue; }
  let r; try { r = await D.run(b.id, { preset: 'practised', before: () => { if (b.lead) clipNow(); } }); } catch (e) { r = { err: String(e.message || e) }; }
  out.push({ id: b.id, grade: b.grade, lead: !!b.lead, started: true, N: r.N, moves: r.moves, fail: r.fail, done: r.done, retries: r.retries, retry: r.retryLog?.slice(-1)[0], err: r.err });
}
return out;
