// G-I3b1 browser checks: the body that scripts/gi3b1Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug). Has `g = __game`; returns one JSON object, the node side turns it into PASS / FAIL lines.
// Wipes the save first (ticks, attempts): the profile on disk keeps peendiwa.v1 between runs.
const KEY = 'peendiwa.v1', r2 = v => (v == null ? v : +v.toFixed(2)), step = n => g.step(n, 1 / 60), L1 = window.__l1, L1b = window.__l1b;
const C = () => g.climb, M = () => C().leadMode, K = () => g.crag, wall = id => C().walls[id];
const R = {}, lang = await import('/src/data/lang.js'), dlg = await import('/src/data/dialogue.js');
L1.fresh(); localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY) || '{}'), ticks: {}, attempts: {} }));
g.goto('crags'); step(30);

// ---- 1 the routes exist, all built at load
const routes = K().routes.filter(r => /^c\d$/.test(r.id)); R.ids = routes.map(r => r.id);
R.routes = routes.map(r => ({ id: r.id, grade: r.grade, name: r.name, nameTh: r.nameTh, bolts: r.bolts.length }));
R.allBuiltAtLoad = K().faces.every(f => f.routes?.length > 0) && K().routes.length >= 5;

// ---- 2 no show / hide by distance: the same meshes are visible whether you stand at the spawn or far away on the other side of the zone
// (the ring and arrow of the nearest marker are the old walk-up cue, not geometry, so they are not counted)
const vis = () => { let n = 0, off = 0; g.zones.get('crags').group.traverse(o => { if (o.isMesh && !/^(Ring|Cone)Geometry$/.test(o.geometry.type)) { if (o.visible) n++; else off++; } }); return [n, off]; };
const spots = [[-140, 12], [-180, -5], [-125, 40], [-185, 45], [-150, 30]], seen = [];   // G-I4: the crags from the Blender island
for (const [x, z] of spots) { g.teleport(x, z, 0); step(40); seen.push(vis()); }
R.visibleMeshes = seen; R.noDistanceCulling = seen.every(s => s[0] === seen[0][0] && s[1] === seen[0][1]);

// ---- 3 text: TH and EN
const keys = ['rappelHint', 'rappelFast', 'rappelStop', 'ropeLocked', 'ropeOpen'], txt = {}, thai = s => /[฀-๿]/.test(s);
// the neutral line (nobody there): N5 puts Nok at the crags, so it is read with her away
const was = lang.lang, nokWas = dlg.nokHere; dlg.setNokHere(false); for (const l of ['en', 'th']) { lang.setLang(l); txt[l] = Object.fromEntries(keys.map(k => [k, lang.t(k)])); txt[l].ready = dlg.belayLine('ready'); }
lang.setLang(was); dlg.setNokHere(nokWas); R.text = txt;
R.textOk = keys.every(k => txt.en[k] && txt.en[k] !== k && txt.th[k] && txt.th[k] !== k && thai(txt.th[k]) && !thai(txt.en[k])) && txt.en.ready === 'On belay' && !/Nok/i.test(txt.en.ready) && thai(txt.th.ready) && !txt.th.ready.includes('นก');

// ---- 4 the link is locked, the ramp top shows the paper note and does not trip
R.lockedAtStart = !g.unlocked('lead:crags>=1');
// O7: the rope now starts on the real cliff over the Azure ledge (O6: link crags-azure, its a end at the rim), not at the crags' ramp top
const RIM = (await import('/src/data/island.json')).default.links.find(l => l.id === 'crags-azure').a.pos;
g.teleport(RIM[0], RIM[1], 0); step(90);
const lbs = () => [...document.querySelectorAll('.gatelb')].filter(e => e.style.display !== 'none').map(e => e.textContent.trim());
R.onLedge = { y: r2(g.hero.s.y), here: g.here, mode: g.modes.mode, note: lbs() };
for (const l of ['en', 'th']) { lang.setLang(l); step(5); R.onLedge['note_' + l] = lbs(); }
lang.setLang(was);
R.lockedHolds = g.here === 'azure' && g.modes.mode === 'walk' && R.onLedge.note.length === 1 && R.onLedge.note_en[0] === txt.en.ropeLocked && R.onLedge.note_th[0] === txt.th.ropeLocked && R.onLedge.y > g.groundHeight(RIM[0], RIM[1]) - 3;
g.teleport(-160, 10, 0); step(20); R.noteGoneAway = lbs().length === 0;

// ---- 5 every route: climbDriver to the anchor (up to 3 tries, like __l1b.drive), lowered to the ground; the belay line on the HUD has no name
L1.fresh(); R.climbs = [];
for (const r of routes) {
  let o, tries = 0; do { o = await L1b.climbOnce(r.id, 'average'); tries++; } while (!o.done && tries < 3); const c = C();
  R.climbs.push({ id: r.id, grade: r.grade, done: o.done, tries, clips: o.clips, style: o.style, phase: c.phase, mode: g.modes.mode, groundErr: r2(Math.abs(g.hero.s.y - g.groundHeight(g.hero.s.x, g.hero.s.z))) });
}
R.allClimbed = R.climbs.every(c => c.done && c.phase === 'idle' && c.mode === 'walk' && c.groundErr < 0.6);
R.unlockedAfter = g.unlocked('lead:crags>=1');
{ await L1b.enter('c1'); const L = C().lead; for (const l of ['en', 'th']) { lang.setLang(l); L.line = { key: 'ready', t: 0, n: 9000 + (l === 'th' ? 1 : 0) }; step(3); g.draw(); const e = document.getElementById('belaysay'); R['hud_' + l] = e && e.style.display !== 'none' ? e.textContent : null; } lang.setLang(was); R.hud = R.hud_en; L1.leave(); }   // the line is put in by hand: the real one is up for 3.5 s and the tie-in has used that
R.hudOk = R.hud_en?.startsWith('Nok: On belay') && R.hud_th?.startsWith('นก: ');   // N5: Nok is on the island at the crags, so her belay line carries her name again (it had none while nobody was there)

// ---- 8 the rappel (the ticks from the climbs are still there): default / S / W, to the azure ledge, facing the wall
const go = async hold => {
  g.goto('azure'); g.teleport(RIM[0], RIM[1], 0); let f = 0; for (; f < 400 && g.modes.mode !== 'rappel'; f++) g.step(1, 1 / 60);
  if (g.modes.mode !== 'rappel') return { started: false, here: g.here, mode: g.modes.mode };
  const out = { started: true, here: g.here, top: r2(g.rappel.state.y) }; let n = 0;
  if (hold === 'S') g.input.keys.add('KeyS');
  if (hold === 'W') { g.input.keys.add('KeyW'); step(60 * 3); out.heldW = r2(g.rappel.state.y); n += 180; g.input.keys.delete('KeyW'); }
  for (; n < 60 * 90 && g.modes.mode === 'rappel'; n++) g.step(1, 1 / 60);
  g.input.keys.delete('KeyS'); g.input.keys.delete('KeyW');
  const L = g.rappelLog, h = g.hero.s, face = [Math.sin(h.yaw), Math.cos(h.yaw)], wc = g.azWall.collider, wd = Math.hypot(wc.x - h.x, wc.z - h.z) || 1;   // G-I4: the wall faces the sea (east), not -z
  return { ...out, sec: r2(n / 60), mode: g.modes.mode, here: g.here, y: r2(h.y), ledgeY: r2(g.azWall.ledgeY), facingWall: r2((face[0] * (wc.x - h.x) + face[1] * (wc.z - h.z)) / wd), maxV: r2(L?.maxV), minOut: r2(L?.minOut), maxOut: r2(L?.maxOut), spot: L?.spot?.map(r2) };
};
R.rappel = { default: await go(null), fast: await go('S'), stopped: await go('W') };
const d = R.rappel.default, sp = R.rappel.fast, st = R.rappel.stopped;
// O7 (lead chose (a)): the 20 s was 24 m of rappel (the old pillar) at the default 1.5 m/s + 4 s; the rope now runs down the real cliff (O6), so the same rule on the measured drop (the 1.55 m/s speed check stays)
const landed = x => x.started && x.mode === 'walk' && x.here === 'azure' && Math.abs(x.y - x.ledgeY) < 0.8 && x.facingWall > 0.9;
R.rappelOk = landed(d) && d.sec <= (d.top - d.ledgeY) / 1.5 + 4 && d.maxV <= 1.55 && landed(sp) && sp.sec < d.sec && sp.maxV > 2.9 && landed(st) && Math.abs(st.heldW - st.top) < 0.05 && d.minOut > 0.3 && d.maxOut - d.minOut > 0.15;

// ---- 6 a fall from every bolt: caught, never the ground (hands about to clip bolt k, the bolts below it clipped)
g.goto('crags'); step(30); R.falls = []; const island = (await import('/src/data/island.json')).default, ledgeRoute = island.routes.find(r => r.ledge);
for (const r of routes) {
  L1.fresh(); await L1b.enter(r.id); const bolts = M().walls.get(r.id).bolts, w = wall(r.id), n = bolts.length; let worst = 9, missed = 0, count = 0, at = null, onLedge = 0;
  for (let k = 1; k < n; k++) {
    await L1b.enter(r.id); const y = bolts[k].pos.y, up = w.holds.findIndex(h => h.pos.y > y + 0.2), i = up < 1 ? w.holds.length - 1 : up, clips = bolts.filter(b => !b.anchor && b.i < k).map(b => b.i);
    L1b.stance(r.id, i, clips, 60); const f = L1.fallNow(); count++;
    if (!f.caught) { if (r.id === ledgeRoute?.id && k === ledgeRoute.ledge && C().pose.hips.y - w.base.y > 3) { onLedge++; continue; } missed++; continue; } if (f.minHipsUp < worst) { worst = f.minHipsUp; at = k; }
  }
  R.falls.push({ id: r.id, falls: count, missed, onLedge, lowestHipsOverFloorM: r2(worst), atBolt: at });
  await L1b.enter(r.id); L1.dropHands(); for (let f = 0; f < 1500 && C().phase !== 'idle'; f++) { if (C().phase === 'climb' && C().lead?.hang) M().lower(); else if (C().phase === 'climb') L1.dropHands(); step(1); } L1.leave();
}
R.noGroundFall = R.falls.every(f => f.missed === 0 && f.lowestHipsOverFloorM > 0.4);

// ---- 7 budget in the crags: calls and triangles with the shadow pass (renderer.info is not auto-reset)
const shot = () => { const r = g.renderer; r.info.reset(); r.render(g.scene, g.camera); return [r.info.render.triangles + 2, r.info.render.calls]; };
L1.leave(); g.goto('crags'); step(20); let maxT = 0, maxC = 0, where = null; const feet = [];
for (const r of K().routes) feet.push([r.marker.x, r.marker.z]);
for (const [x, z] of [...feet, [-140, 12], [-170, 0], [-185, 45], [-125, -6]]) for (let k = 0; k < 8; k++) { g.teleport(x, z, 0); g.cam.st.yaw = k / 8 * Math.PI * 2; step(20); const [t, c] = shot(); if (t > maxT || c > maxC) where = [r2(x), r2(z), k]; maxT = Math.max(maxT, t); maxC = Math.max(maxC, c); }
for (const [x, z] of [[-125, -6], [-130, -8], [-165, 22]]) { g.teleport(x, z, Math.PI); g.cam.st.yaw = Math.PI; step(40); const [t, c] = shot(); maxT = Math.max(maxT, t); maxC = Math.max(maxC, c); }
R.budget = { tris: maxT, calls: maxC, at: where }; R.budgetOk = maxT <= 120000 && maxC <= 100;

return R;
