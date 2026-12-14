// G-I3b3 browser checks (the Monolith): the body that scripts/gi3b3Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug, FREEZE=1: only this body moves time). Has `g = __game`;
// returns one JSON object, the node side turns it into PASS / FAIL lines. Wipes the Monolith's save first (reached, summits, photos) and the climbing save (L1 fresh).
const KEY = 'peendiwa.v1', r2 = v => (v == null ? v : +(+v).toFixed(2)), step = n => g.step(n, 1 / 60), L1 = window.__l1;
const C = () => g.climb, M = () => C().leadMode, L = () => C().lead;
const R = {}, lang = await import('/src/data/lang.js'), save = await import('/src/core/save.js'), D = (await import('/src/data/island.json')).default;
const key = (code, up = false) => window.dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code }));
const pills = () => [...document.querySelectorAll('.pitchpill')].filter(e => e.style.display !== 'none').map(e => e.dataset.k);
const pillText = k => document.querySelector(`.pitchpill[data-k="${k}"]`)?.textContent ?? null;
const at = () => [g.state.x, g.state.y, g.state.z].map(r2);

// ---- 0 lazy: the Monolith's module is not loaded before the wall base is shown
R.startZone = g.here;
R.lazy = { before: !g.pitch, fetched: performance.getEntriesByType('resource').some(e => /islandPitch/.test(e.name)) };
L1.fresh(); { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of ['reached', 'summits', 'photos']) delete s[k]; localStorage.setItem(KEY, JSON.stringify(s)); }
g.goto('wallbase'); step(2); await g.loadPitch(); step(10);
const p = g.pitch, d = p.debug, P = D.pitches.map((q, i) => ({ ...q, ...D.pitchRoutes[i], top: q.base + q.length }));
R.lazy.after = !!g.pitch;

// ---- 1 the routes: one per pitch, its anchor just under the lip, its foot on the ledge (or the ground) below
R.routes = d.routes.map((r, i) => ({ id: r.id, name: r.name, nameTh: r.nameTh, grade: r.grade, bolts: r.bolts.length, base: r2(r.base), anchorY: r2(r.base + r.anchor[1]), lip: P[i].top, below: i ? P[i - 1].top : r2(g.groundHeight(r.marker.x, r.marker.z)), tall: !!r.tall }));
R.routesOk = R.routes.length === 3 && R.routes.every(r => r.tall && r.lip - r.anchorY > 0.3 && r.lip - r.anchorY < 2.6 && Math.abs(r.base - r.below) < 1.5 && r.bolts >= 10);
R.heights = { wallbase: r2(g.groundHeight(40, -68)), ledge1: P[0].top, ledge2: P[1].top, summit: P[2].top, markers: [111.9, 150, 183.7] };
R.boulders = d.boulders.map(b => ({ id: b.id, grade: b.grade, holds: C().walls[b.id]?.holds.length ?? 0, pill: !!b.pill }));

// ---- 2 the ledges hold you: walk on each one (W for 3 s toward the lip, then along it); you stay on the ledge's height
R.ledges = [];
for (const k of [1, 2, 3]) {
  const s = d.stance(k); g.teleport(s.x, s.z, 0); g.cam.st.yaw = 0; step(10);
  key('KeyW'); step(180); key('KeyW', true); const a = at();
  g.cam.st.yaw = Math.PI / 2; key('KeyW'); step(120); key('KeyW', true); const b = at();
  R.ledges.push({ k, top: P[k - 1].top, lipWalk: a, alongWalk: b, ok: Math.abs(a[1] - P[k - 1].top) < 0.05 && Math.abs(b[1] - P[k - 1].top) < 0.05 && g.modes.mode === 'walk' });
}
R.ledgesOk = R.ledges.every(l => l.ok);

// ---- 3 budget: wall base, each ledge, the summit, 8 directions each (shadows included: the renderer's count is reset before the shadow pass)
const spotsB = { wallbase: [D.zones.find(z => z.id === 'wallbase').spawn.pos, [40, -66], [21, -64]], ledge1: [[d.stance(1).x, d.stance(1).z]], ledge2: [[d.stance(2).x, d.stance(2).z]], summit: [[d.stance(3).x, d.stance(3).z], [45, -128]] };
R.budget = {};
for (const [name, list] of Object.entries(spotsB)) {
  let calls = 0, tris = 0;
  for (const [x, z] of list) for (let i = 0; i < 8; i++) { g.teleport(x, z, i * Math.PI / 4); g.cam.st.yaw = i * Math.PI / 4; g.cam.st.pitch = 0.1; step(8); g.draw(); calls = Math.max(calls, g.stats.calls); tris = Math.max(tris, g.stats.tris); }
  R.budget[name] = { calls, tris };
}
// (and while climbing: sample() below, on the lead every 8th move, bringing Nok up every 4 s, on each rappel; budgetOk is decided at the end)
const sample = name => { g.draw(); const b = (R.budget[name] ||= { calls: 0, tris: 0 }); b.calls = Math.max(b.calls, g.stats.calls); b.tris = Math.max(b.tris, g.stats.tris); };

// ---- 4 the group on its own: back at the foot, not joined; it leads and seconds the three pitches and comes back. Run at 12x; the group's own clock is the game's seconds.
d.unjoin(); { const sp = D.zones.find(z => z.id === 'wallbase').spawn.pos; g.teleport(sp[0], sp[1], Math.PI); g.cam.st.yaw = Math.PI; step(10); }
d.gs.log.length = 0; d.gs.laps = 0; d.gs.speed = 12; let seenOnWall = 0, onScreen = 0, ropeSeen = 0, n = 0;
const v = new g.THREE.Vector3();
for (; n < 60 * 60 && d.gs.laps < 1; n++) {
  step(1);
  if (d.gs.step === 'lead' && d.gs.k === 1 && d.G.pim.mode === 'climb') { if (!seenOnWall++) { const h = d.G.pim.pose.hips; g.cam.st.yaw = Math.atan2(h.x - g.state.x, h.z - g.state.z); g.cam.st.pitch = -1; }   /* N20: the player turns and looks up to watch (the natural 74 deg lens no longer takes in Pim's start, 51 deg off the fixed heading, nor much of the wall above) */ if (n % 20 === 0) { g.draw(); v.copy(d.G.pim.pose.hips).project(g.camera); if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1) onScreen++; } }
  if (d.group.children.find(o => o.isMesh && o.geometry.type === 'BoxGeometry')?.visible) ropeSeen++;
}
d.gs.speed = 1;
const glog = d.gs.log.map(q => q[0] + q[1]), gsec = d.gs.log.reduce((a, q) => a + q[2], 0) + 0;
R.group = { laps: d.gs.laps, steps: glog, sec: Math.round(gsec + 20), seenOnWall, onScreen, ropeSeen, framesAt12x: n };
R.groupOk = d.gs.laps === 1 && ['lead1', 'second1', 'lead2', 'second2', 'lead3', 'second3', 'summit3'].every(s => glog.includes(s)) && R.group.sec >= 120 && R.group.sec <= 600 && onScreen > 0 && ropeSeen > 0;

// ---- 5 join the group: the multi-pitch with Nok. Each pitch: lead it with the climb driver (clips by L1b's rule), the anchor -> the lip of the ledge -> bring Nok up -> the next pitch
async function leadPitch(id) {
  const c = C(), log = []; let rope = null;
  const ropeNow = () => { const e = [new g.THREE.Vector3(), new g.THREE.Vector3()]; return g.npcs.ropeEnd(e) === 2 && e[0].distanceTo(d.G.nok.pose.lHand) < 1e-6; };   // the lead's rope ends in the group's Nok (not the Crags' one)
  const clipNow = () => { for (let t = 0; t < 2; t++) { const q = c.lead?.can; if (!q || c.phase !== 'climb') return; const keep = c.hands[q.k === 'L' ? 'R' : 'L'].hold?.type; if (!['jug', 'tufa', 'pocket'].includes(keep) && !L().bolts[q.i].anchor) return; log.push(q.i); M().startClip(); for (let f = 0; f < 120 && L()?.clip; f++) step(1); step(20); } };
  const res = await window.__climbDriver.run(id, { preset: 'practised', before: i => { rope ??= ropeNow(); clipNow(); if (i % 8 === 0) sample('leading'); }, atTop: () => { step(20); clipNow(); } });
  return { done: !!c.last.complete, clips: new Set(log).size, bolts: d.byId[id].bolts.length + 1, peak: res.peak, rope };
}
d.groupBase(); { const r = d.routes[0]; g.teleport(r.marker.x, r.marker.z + 1.2, Math.PI); g.cam.st.yaw = Math.PI; step(10); }
R.joinPill = { en: pills().includes('join') ? pillText('join') : null };
lang.setLang('th'); step(2); R.joinPill.th = pillText('join'); lang.setLang('en'); step(2);
key('KeyE'); key('KeyE', true); for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1);
R.joined = { joined: d.st.joined, mode: g.modes.mode, phase: C().phase, nokBelays: d.G.nok.mode === 'belay' };
R.pitches = [];
for (const k of [1, 2, 3]) {
  const id = P[k - 1].id, row = { k, id };
  if (k > 1) {   // walk up to the next route's marker on the ledge: the Lead pill, E
    const r = d.byId[id]; g.teleport(r.marker.x, r.marker.z + 0.8, Math.PI); g.cam.st.yaw = Math.PI; step(10);
    row.leadPill = pills().includes('lead') ? pillText('lead') : null; key('KeyE'); key('KeyE', true); for (let i = 0; i < 300 && C().phase !== 'climb'; i++) step(1);
  }
  row.start = { mode: g.modes.mode, phase: C().phase, footY: r2(g.hero.pose.hips.y) };
  if (C().phase !== 'climb') { R.pitches.push(row); break; }
  row.climb = await leadPitch(id);
  let f = 0; for (; f < 60 * 20 && d.st.mode === 'arrive'; f++) step(1);
  row.arrive = { st: d.st.mode, sec: r2(f / 60), at: at(), mode: g.modes.mode };
  if (k === 3) {   // the summit: the wide view and the stamp
    row.view = { mode: g.modes.mode, stamp: document.getElementById('summitstamp')?.style.display === 'block' ? document.getElementById('summitstamp').textContent : null, camY: r2(g.camera.position.y) };
    lang.setLang('th'); step(2); row.view.stampTh = document.getElementById('summitstamp').textContent; lang.setLang('en'); step(2);
    for (let i = 0; i < 60 * 12 && d.st.mode === 'view'; i++) step(1);
    row.afterView = { st: d.st.mode, at: at(), mode: g.modes.mode, stampGone: document.getElementById('summitstamp').style.display === 'none' };
  }
  step(40); row.bringPill = pills().includes('bring') ? pillText('bring') : null;
  key('KeyB'); key('KeyB', true); step(2); row.bringing = d.st.mode === 'bring' && g.modes.mode === 'belay';
  const take = document.getElementById('takeinpeb'); row.takeBtn = take?.style.display === 'block' ? take.textContent : null;
  if (k !== 2) take?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));   // pitch 2: left alone (you take in by yourself after a while)
  for (let i = 0; i < 60 * 300 && d.st.mode === 'bring'; i++) { step(1); if (i % 240 === 120) sample('bringing'); }
  take?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  row.brought = { ...d.st.bringLog, st: d.st.mode, next: d.st.next, mode: g.modes.mode, at: at(), nok: [d.G.nok.x, d.G.nok.y, d.G.nok.z].map(r2) };
  R.pitches.push(row);
}
R.reached = save.getReached(); R.summits = save.getSummits();
R.multiOk = R.joined.joined && R.joined.phase === 'climb' && R.joined.nokBelays && R.pitches.length === 3 && R.pitches.every((r, i) => r.climb?.done && r.climb.rope && r.arrive.mode === (i === 2 ? 'rappel' : 'walk') && r.arrive.st === (i === 2 ? 'view' : 'ledge') && Math.abs(r.arrive.at[1] - P[i].top) < 0.05 && r.brought?.st === 'ready' && Math.abs(r.brought.nok[1] - P[i].top) < 0.05) &&
  R.pitches.slice(1).every(r => r.leadPill) && ['pitch1', 'pitch2', 'pitch3', 'summit'].every(k => R.reached[k]);
R.bringOk = R.pitches.length === 3 && R.pitches.every(r => r.bringPill && r.bringing && r.takeBtn && r.brought?.id === r.id) && R.pitches[1].brought?.alone === true && R.pitches[0].brought?.alone === false;
const v3 = R.pitches[2] ?? {};
R.summitOk = !!v3.view?.stamp && /SUMMIT/.test(v3.view.stamp) && /ถึงยอด/.test(v3.view.stampTh ?? '') && v3.view.mode === 'rappel' && v3.afterView?.stampGone && v3.afterView?.st === 'ledge' && R.summits.length === 1;

// ---- 6 down: three rappels (summit -> ledge 2 -> ledge 1 -> the ground). On the first: P stops on the rope, the camera is free (drag), P takes the photo, Escape goes on
const s3 = d.stance(3); g.teleport(s3.x, s3.z, 0); step(20);
R.downPill = pills().includes('down') ? pillText('down') : null; key('KeyE'); key('KeyE', true); step(2);
R.down = { started: d.st.mode === 'down' && g.modes.mode === 'rappel', legs: [] };
step(60 * 4); const ry = g.rappel.state?.y;
key('KeyP'); key('KeyP', true); step(10); const pm = g.rappel.state?.pm, photoBtns = [...document.querySelectorAll('.photopeb')].filter(e => e.style.display !== 'none').map(e => e.textContent);
const cam0 = g.camera.position.clone(); g.input.orbit.dx = 220; g.input.orbit.dy = -40; step(30); const moved = r2(g.camera.position.distanceTo(cam0)), yStill = r2(g.rappel.state.y - ry);
key('KeyP'); key('KeyP', true); step(5);
R.photo = { pm, buttons: photoBtns, camMoved: moved, ropeStillM: yStill, saved: save.getPhotos().length, png: save.getPhotos()[0]?.png.slice(0, 22), size: save.getPhotos()[0]?.png.length ?? 0, toast: document.querySelector('.rappelcard, #rappelcard')?.textContent ?? null };
key('Escape'); key('Escape', true); step(5); R.photo.back = g.rappel.state?.pm === false;
for (let i = 0; i < 60 * 240 && d.st.mode === 'down'; i++) { step(1); if (i % 240 === 120 && g.modes.mode === 'rappel') sample('rappel'); }
step(30);
R.down = { ...R.down, legs: d.st.downLog?.legs, end: { st: d.st.mode, joined: d.st.joined, mode: g.modes.mode, at: at(), ground: r2(g.groundHeight(g.state.x, g.state.z)), veil: document.getElementById('gatefade').style.opacity } };
R.downOk = R.downPill && R.down.started && R.down.legs?.length === 3 && R.down.legs.map(l => l.leg).join() === '3,2,1' && R.down.end.mode === 'walk' && R.down.end.st === 'free' && R.down.end.at[1] < P[0].base + 6 && Math.abs(R.down.end.at[1] - R.down.end.ground) < 0.6;
R.photoOk = R.photo.pm && R.photo.buttons.length === 2 && R.photo.camMoved > 0.5 && Math.abs(R.photo.ropeStillM) < 0.01 && R.photo.saved === 1 && R.photo.png === 'data:image/png;base64,' && R.photo.size > 2000 && R.photo.back && R.down.legs?.[0]?.photos === 1;

R.budgetOk = Object.keys(R.budget).length === 7 && Object.values(R.budget).every(b => b.calls <= 100 && b.tris <= 120000);

// ---- 7 text, EN and TH
const keys = ['pitchLead', 'pitchOf', 'heightM', 'bringUp', 'bringHint', 'takeIn', 'nokUp', 'needNok', 'rappelDown', 'summitStamp', 'summitLine', 'photo', 'snap', 'photoBack', 'photoHint', 'photoSaved', 'joinGroup', 'groupOff'], txt = {}, thai = s => /[฀-๿]/.test(s);
const was = lang.lang; for (const l of ['en', 'th']) { lang.setLang(l); txt[l] = Object.fromEntries(keys.map(k => [k, String(lang.t(k, 2, 3))])); } lang.setLang(was);
R.text = txt; R.textOk = keys.every(k => txt.en[k] && txt.en[k] !== k && txt.th[k] && txt.th[k] !== k && thai(txt.th[k]) && !thai(txt.en[k]));

// leave the save at the start zone (the next run starts away from the wall) and in English, and give Edge time to write it to the shared profile (a write in the last moment
// before g7Shot.mjs closes Edge is lost, and the next check script would start in whatever language was written last)
lang.setLang('en'); { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); s.island = { zone: D.start }; s.lang = 'en'; localStorage.setItem(KEY, JSON.stringify(s)); }
await new Promise(r => setTimeout(r, 3000));
return R;
