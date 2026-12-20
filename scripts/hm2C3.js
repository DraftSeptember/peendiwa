// HM2: why does c3 (6b lead) stop with the model's arms? Browser body for g7Shot (CASE = { old }): climb c3 to just before the move that fails, then say how far the next hold is from each shoulder, and the feet.
const step = n => g.step(n, 1 / 60), C = g.climb, D = window.__climbDriver, r2 = v => +(+v).toFixed(3);
if (CASE.old) { const m = await import('/src/char/body.js'); Object.assign(m.HERO, m.OLD); m.B.gap = 0; }
const clipNow = () => { const q = C.lead?.can; if (!q || C.phase !== 'climb') return; C.leadMode.startClip(); for (let f = 0; f < 120 && C.lead?.clip; f++) step(1); step(20); };
g.goto('crags'); g.flushExtras(true); step(30);
const b = g.zones.get('crags').walls.find(w => w.id === 'c3');
g.teleport(b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z)); g.hero.s.speed = 0; g.cam.st.yaw = Math.atan2(-b.front.x, -b.front.z); step(60);
g.modes.enterClimb('c3'); for (let i = 0; i < 900 && C.phase !== 'climb'; i++) step(1); step(40);
const res = await D.run('c3', { preset: 'practised', stop: CASE.stop, before: () => clipNow() });
const V = g.THREE.Vector3, w = C.walls.c3, holds = C.holds, out = { moves: res.moves, fail: res.fail, reach: C.reach };
const nxt = holds[CASE.stop], gp = w.gripPos(nxt, 0, new V()); out.next = { i: nxt.i, y: r2(nxt.y), u: r2(nxt.u), type: nxt.type };
for (const k of ['L', 'R']) { const h = C.hands[k]; out['hand' + k] = { state: h.state, hold: h.hold?.i, shoulderToNext: r2(C.shoulder(k).distanceTo(gp)), shoulderToOwn: h.hold ? r2(C.shoulder(k).distanceTo(h.grip)) : null }; }
const P = C.pose; out.hips = [r2(P.hips.x), r2(P.hips.y), r2(P.hips.z)]; out.lFoot = [r2(P.lFoot.x), r2(P.lFoot.y)]; out.rFoot = [r2(P.rFoot.x), r2(P.rFoot.y)]; out.next.pos = [r2(gp.x), r2(gp.y), r2(gp.z)];
out.hipToNext = r2(P.hips.distanceTo(gp)); out.holds = holds.slice(Math.max(0, CASE.stop - 9), CASE.stop + 3).map(q => [q.i, r2(q.y), r2(q.u), q.type, q.foot ?? q.isFoot ?? null]); out.footHolds = ['L', 'R'].map(k => C.feet[k]?.hold && [C.feet[k].hold.i, r2(C.feet[k].hold.y)]); out.feet = C.feet ? Object.fromEntries(['L', 'R'].map(k => [k, { state: C.feet[k]?.state, hold: C.feet[k]?.hold?.i }])) : null;
return out;
