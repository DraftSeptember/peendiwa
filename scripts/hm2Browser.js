// HM2 browser cases (card docs/cards/HM2.md): the body that scripts/hm2Checks.mjs hands to scripts/g7Shot.mjs (headless Edge, ?debug, FREEZE=1: only g.step moves time). Has `g = __game`, CASE = { name }.
// Every case puts the player in one mode, steps, and "probes": rig.draw is wrapped, so each figure the ellipsoid rig draws in the last frame is seen; the ones that are the PLAYER's body
// (hero.pose, or the belay stand-in, the boat figure, the monolith's `me`) are `ellipsoid` and must be 0. The rigged model ('hero-model' in the scene) must be visible, at the player's hips,
// as tall as a person (no stretch) and with no NaN; its bounding box is compared with the pose's joints (the hands and feet the solver put on holds are the ends of it).
const step = n => g.step(n, 1 / 60), sleep = ms => new Promise(r => setTimeout(r, ms)), r2 = v => (v == null ? v : +(+v).toFixed(2));
const key = code => { dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true })); };
const C = g.climb, D = window.__climbDriver, V = g.THREE.Vector3, s = g.input.stick;
const stick = (H, mag = 1) => { const d = H - g.cam.st.yaw; Object.assign(s, { active: true, id: -7, x: -Math.sin(d) * mag, y: Math.cos(d) * mag, mag }); };
const free = () => Object.assign(s, { active: false, id: -1, x: 0, y: 0, mag: 0 });
const log = [], rd = g.rig.draw; g.rig.draw = function (p, o, sc, sh) { log.push(p); return rd.apply(this, arguments); };
const hm = () => g.scene.getObjectByName('hero-model');
const JN = ['hips', 'chest', 'neck', 'head', 'lSh', 'rSh', 'lEl', 'rEl', 'lHand', 'rHand', 'lKnee', 'rKnee', 'lFoot', 'rFoot'];
// the pose that is the player's: [pose, ...] (belay: the stand-in at the belay spot (npcs' Nok object, or the monolith's `me`); the boat with Nok climbing: the boat figure)
const mine = () => (g.belay.on ? [g.pitch?.debug?.G?.me?.mode && g.pitch.debug.G.me.mode !== 'hidden' ? g.pitch.debug.G.me.pose : null, g.npcs.byId.nok.pose].filter(Boolean) : g.dws.npcOn ? [g.dws.boatPose] : [g.hero.pose]);
const budget = () => { g.draw(); return { calls: g.stats.calls, tris: g.stats.tris }; };
function probe(label) {
  log.length = 0; step(1);
  const M = mine(), bad = log.filter(p => M.includes(p)).length, m = hm(), o = { label, ellipsoid: bad, figures: log.length, model: !!m?.visible };
  if (m?.visible) {
    const P = m.geometry.attributes.position.array; let nan = 0; for (let i = 0; i < P.length; i++) if (!Number.isFinite(P[i])) nan++;
    m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, c = b.getCenter(new V()), ref = M[0], sz = b.getSize(new V());
    const lo = new V(1e9, 1e9, 1e9), hi = new V(-1e9, -1e9, -1e9); for (const j of JN) { lo.min(ref[j]); hi.max(ref[j]); }
    o.nan = nan; o.height = r2(sz.y); o.width = r2(Math.max(sz.x, sz.z)); o.fromHips = r2(Math.hypot(c.x - ref.hips.x, c.z - ref.hips.z));
    // how far the model sticks out past the joints it is put on (a limb must not be stretched past its hand or foot)
    o.over = r2(Math.max(b.max.x - hi.x, b.max.y - hi.y, b.max.z - hi.z, lo.x - b.min.x, lo.y - b.min.y, lo.z - b.min.z));
    o.reach = r2(Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z));
  }
  return { ...o, ...budget() };
}
const probeN = (label, n, every) => { const out = []; for (let i = 0; i < n; i++) { step(every); out.push(probe(label + ' ' + i)); } return out; };
async function clear() { if (C.phase !== 'idle') { C.S.phase = 'exit'; C.S.t = 0; step(40); } if (g.dws.on) { g.dws.paddle.reset(); g.dws.st.mode = 'none'; } free(); step(2); }
async function stand(zone, x, z, yaw, settle = 90) { await clear(); g.goto(zone); g.flushExtras(true); step(2); g.teleport(x, z, yaw); g.hero.s.speed = 0; g.cam.st.yaw = yaw; g.cam.st.pitch = 0; step(settle); }
const toWall = (zone, b) => stand(zone, b.marker.x, b.marker.z, Math.atan2(-b.front.x, -b.front.z));
const untilPhase = (want, n = 900) => { for (let i = 0; i < n && C.phase !== want; i++) step(1); return C.phase === want; };
const clipNow = () => { const q = C.lead?.can; if (!q || C.phase !== 'climb') return; C.leadMode.startClip(); for (let f = 0; f < 120 && C.lead?.clip; f++) step(1); step(20); };
const R = { name: CASE.name };

if (CASE.name === 'creator') {   // the creator is off: no panel, the camera is not its turntable, the gear panel has no "Change look"
  g.n9.toggle(); await sleep(600); step(10);
  R.gearOpen = !!document.querySelector('.n9s, [data-slot]'); R.lookBtn = !!document.querySelector('[data-k="chlook"]'); R.panel = !!document.getElementById('cccss'); R.show = !!g.cam.st.show;
  R.rows = [...document.querySelectorAll('.n9b .n9s')].map(e => e.dataset.slot); R.swatches = document.querySelectorAll('.n9b .n9sw').length; await sleep(300);   // (the panel stays open for the shot)
}
if (CASE.name === 'shop') {   // HM2c: the camp shop sells no colour-only clothes while C.creator is off
  g.goto('camp'); step(60); for (let i = 0; i < 100 && !g.n9.shop; i++) { await sleep(100); step(2); }
  for (let i = 0; i < 40; i++) window.dispatchEvent(new CustomEvent('climb:complete', { detail: { id: 'hm2-rich-' + i, first: true } }));
  g.n9.shop.open(); await sleep(400); step(3);
  R.rows = [...document.querySelectorAll('.n9b .n9s')].map(e => e.dataset.slot); R.buy = [...document.querySelectorAll('.n9b [data-k^="buy-"]')].map(e => e.dataset.k.slice(4)); R.coins = g.n9.gear?.coins;
}
if (CASE.name === 'walk') {
  await stand('camp', -10, 172, 1); stick(1, 1); R.walk = probeN('walk', 4, 40); free(); step(5); g.draw();
}
if (CASE.name === 'v1') {   // a boulder problem at Camp: hands on holds, feet on footholds
  const all = []; for (const z of ['camp', 'woods']) { g.goto(z); g.flushExtras(true); step(30); for (const b of g.zones.get(z).walls) all.push([z, b]); }
  const pick = all.find(([, b]) => /v1/i.test(b.id)) || all.find(([, b]) => /V1/.test(String(b.grade))) || all[0]; R.wall = pick[1].id + '@' + pick[0];
  await toWall(pick[0], pick[1]); g.modes.enterClimb(pick[1].id); R.started = untilPhase('climb'); step(40);
  const res = await D.run(pick[1].id, { stop: 5 }); R.moves = res.moves; R.phase = C.phase; R.climb = probeN('v1', 3, 20); g.draw();
}
if (CASE.name === 'lead' || CASE.name === 'hang') {   // c3: lead climbing; 'hang': a fall and the hang on the rope after it
  g.goto('crags'); g.flushExtras(true); step(60); const b = g.routeSet.faces.flatMap(f => f.routes).find(r => r.id === 'c3') || g.routeSet.faces[0].routes[0]; R.wall = b.id;
  await toWall('crags', b); g.modes.enterClimb(b.id); R.started = untilPhase('climb'); step(60);
  const res = await D.run(b.id, { preset: 'practised', stop: 6, before: () => clipNow() }); R.moves = res.moves; R.phase = C.phase;
  if (CASE.name === 'lead') { R.climb = probeN('lead', 3, 20); g.draw(); }
  else {
    clipNow(); R.pre = probe('before the fall'); key('Escape'); R.fall = []; let sawFall = false, sawCatch = false, caught = 0;
    for (let f = 0; f < 600; f++) { step(1); if (C.phase === 'fall' || C.phase === 'catch') { sawFall = true; if (f % 6 === 0) R.fall.push(probe('fall ' + C.phase)); } if (C.phase === 'catch' && ++caught > 40) { sawCatch = true; break; } }
    R.sawFall = sawFall; R.sawCatch = sawCatch; R.phaseAfter = C.phase;
    if (sawCatch) { step(120); R.hang = probeN('hang', 3, 20); g.draw(); } else { R.hang = probeN('after the fall', 2, 20); g.draw(); }
  }
}
if (CASE.name === 'mono') {   // Monolith pitch 1
  await clear(); g.goto('wallbase'); await g.loadPitch(); step(120); const d = g.pitch.debug; d.unjoin(); d.groupBase(); const r = d.routes[0]; g.teleport(r.marker.x, r.marker.z + 1.2, Math.PI); g.cam.st.yaw = Math.PI; step(60);
  d.join(); R.started = untilPhase('climb'); step(40);
  const res = await D.run(r.id, { preset: 'practised', stop: 6, before: () => clipNow() }); R.moves = res.moves; R.phase = C.phase; R.climb = probeN('mono', 3, 20); g.draw();
}
if (CASE.name === 'belay') {   // you belay Nok on c1: you are at the belay spot (the rigged model), the climber on the rope is Nok (NPC, the rig)
  g.goto('crags'); g.flushExtras(true); step(60); const b = g.routeSet.faces.flatMap(f => f.routes).find(r => r.id === 'c1') || g.routeSet.faces[0].routes[0];
  await toWall('crags', b); R.started = g.belay.start(b.id); step(60 * 5); R.on = g.belay.on; R.belay = probeN('belay', 3, 40); g.draw();
}
if (CASE.name === 'monoBelay') {   // the Monolith: bring Nok up, you stand as `me`
  await clear(); g.goto('wallbase'); await g.loadPitch(); step(120); const d = g.pitch.debug; d.groupBase(); const r = d.routes[0]; g.teleport(r.marker.x, r.marker.z + 1.2, Math.PI); g.cam.st.yaw = Math.PI; step(60);
  d.join(); untilPhase('climb'); step(40);
  const res = await D.run(r.id, { preset: 'practised', before: () => clipNow(), atTop: () => { step(20); clipNow(); } }); R.moves = res.moves;
  for (let f = 0; f < 60 * 20 && d.st.mode === 'arrive'; f++) step(1); step(90); R.stMode = d.st.mode;
  if (d.st.mode === 'ledge') { d.bring(); step(180); R.belayOn = g.belay.on; R.bring = probeN('bring up', 3, 40); g.draw(); }
}
if (CASE.name === 'kayak') {
  await stand('camp', 61.5, 235, Math.PI / 2); R.boarded = g.dws.paddle.board(); step(90); stick(g.cam.st.yaw, 0.4); step(30); free(); R.kayak = probeN('kayak', 3, 20); g.draw();
}
if (CASE.name === 'rowboat') {
  await stand('azure', 250, 142, 0, 200); for (let i = 0; i < 60 * 60 && !g.dws.boat.moored; i++) step(1); g.teleport(250, 142, 0); step(30);
  R.boarded = g.dws.board(); for (let i = 0; i < 60 * 60 && g.dws.mode !== 'out'; i++) step(1); g.cam.st.yaw = -Math.PI / 2; step(120); R.row = probeN('rowboat', 3, 20); g.draw();
}
if (CASE.name === 'rappel') {
  g.goto('crags'); step(30); const [px, pz] = g.azWall.rim; await stand('crags', px - 0.5, pz, Math.PI / 2);
  document.getElementById('gatefade').style.opacity = '1'; g.rappel.start({ wall: g.azWall, top: g.azWall.topY, bottom: g.azWall.ledgeY + 0.95, onEnd: () => {} }); step(6); document.getElementById('gatefade').style.opacity = '0';
  step(60 * 3); R.rappelOn = g.rappel.active; R.rappel = probeN('rappel', 3, 60); g.draw();
}
if (CASE.name === 'photo' || CASE.name === 'photoPose') {
  await stand('camp', -10, 172, 1); await g.loadPhoto(); await g.openPhoto(CASE.name === 'photo' ? 'pro' : 'auto'); step(20);
  if (CASE.name === 'photoPose') { g.photo.setSelfie(true); step(20); R.pose = g.photo.setPose(1); }
  R.on = g.photo.on; log.length = 0; step(20);
  const npc = new Set([...(g.npcs?.list ?? []).map(n => n.pose)]), m = hm(); R.model = !!m?.visible; R.unknownFigures = log.filter(p => !npc.has(p)).length; R.figures = log.length;
  m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox; R.height = r2(b.max.y - b.min.y); R.nan = [...m.geometry.attributes.position.array].filter(v => !Number.isFinite(v)).length; Object.assign(R, budget());
}
return R;
