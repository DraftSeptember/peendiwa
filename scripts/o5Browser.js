// O5 browser checks: the body that scripts/o5Checks.mjs hands to g7Shot.mjs (headless Edge, ?debug). Has `g = __game`; returns one JSON object.
// The kayak (world/paddle.js): board at the pier, a scripted paddle round the whole island and back to the pier (the stick, as a player), land; the Azure kayak;
// pier -> Sunlit Coast and land there; the sea's edge turns it back; ramming the shore and backing off; put inside the land it gets out; the budget on the way.
// Fast travel (ui/warp.js, ui/map.js): the map's "Go" tags, one warp to each of the 7 places. EN / TH words.
const KEY = 'peendiwa.v1', r1 = v => (v == null ? v : +v.toFixed(1)), r2 = v => (v == null ? v : +v.toFixed(2)), step = n => g.step(n, 1 / 60);
const modUrl = name => performance.getEntriesByType('resource').map(e => e.name).find(n => n.split('?')[0].endsWith('/src/' + name)) ?? '/src/' + name;
const lang = await import(modUrl('data/lang.js')), { S: STR } = await import(modUrl('data/strings.js'));
const P = g.paddle, D = g.dws, s = g.input.stick, R = { budget: [] };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const stick = (H, mag = 1) => { const d = H - g.cam.st.yaw; Object.assign(s, { active: true, id: -7, x: -Math.sin(d) * mag, y: Math.cos(d) * mag, mag }); };   // push towards world heading H
const free = () => Object.assign(s, { active: false, id: -1, x: 0, y: 0, mag: 0 });
const budget = name => { g.draw(); R.budget.push({ name, calls: g.stats.calls, tris: g.stats.tris, at: [r1(g.hero.s.x), r1(g.hero.s.z)] }); };
const onPier = () => { P.reset(); g.goto('camp'); step(20); g.teleport(61.5, 235, Math.PI / 2); g.cam.st.yaw = Math.PI / 2; step(20); };
// a scripted paddle through waypoints: every frame checks the hull is in open water; returns what happened
function paddle(wps, { maxSec = 900, near = 12, last = 3, every = 0 } = {}) {
  let wi = 0, n = 0, inside = 0, slow = 0, longest = 0, wind = 0, lastA = null, bud = 0; const C = P.EDGE.c, b0 = P.boat, start = [b0.x, b0.z];
  for (; n < 60 * maxSec && wi < wps.length; n++) {
    const b = P.boat, [tx, tz] = wps[wi]; stick(Math.atan2(tx - b.x, tz - b.z)); step(1);
    if (P.blocked(b.x, b.z, b.yaw)) inside++;
    if (Math.abs(P.st.v) < 0.5) { slow++; longest = Math.max(longest, slow); } else slow = 0;
    const a = Math.atan2(b.x - C[0], b.z - C[1]); if (lastA !== null) wind += wrap(a - lastA); lastA = a;
    if (Math.hypot(tx - b.x, tz - b.z) < (wi === wps.length - 1 ? last : near)) wi++;
    if (every && n % (60 * every) === 0) { g.cam.st.pitch = 0.08; budget('lap ' + Math.round(n / 60) + ' s'); bud++; }
  }
  free(); step(90);
  const b = P.boat; return { done: wi === wps.length, wps: wps.length, reached: wi, sec: r1(n / 60), inside, stuckSec: r2(longest / 60), windDeg: Math.round(wind * 180 / Math.PI), from: start.map(r1), at: [r1(b.x), r1(b.z)] };
}
const ring = (from, to, R0, k = 36, dir = -1) => { const C = P.EDGE.c, a0 = Math.atan2(from[0] - C[0], from[1] - C[1]), out = []; for (let i = 1; i <= k; i++) { const a = a0 + dir * i * Math.PI * 2 / k; out.push([C[0] + Math.sin(a) * R0, C[1] + Math.cos(a) * R0]); } return out; };

localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY) || '{}'), warp: { seen: [] } }));

// ---- 1 the pier: the pill, board
onPier();
R.pier = { pill: P.pill.visible, text: P.pill.el.textContent, can: P.canBoard(), boat: [r1(P.boats[0].x), r1(P.boats[0].z)] };
R.pier.far = (() => { g.teleport(20, 172, 0); step(5); const c = P.canBoard(); g.teleport(61.5, 235, Math.PI / 2); step(5); return c; })();
R.pier.boarded = P.board(); step(10); R.pier.on = D.on && P.on; R.pier.pillOut = P.pill.visible;   // (the pill "Get out" shows while you are by the dock)
budget('pier, in the kayak');

// ---- 2 round the whole island and back to the same pier (clockwise seen from above: west along the south coast first), then get out
const B0 = () => P.boats.map(b => [r1(b.x), r1(b.z), b.dock]);
const lap = [[70, 241], [70, 248], ...ring([70, 262], null, 345, 36, -1), [70, 250], [67.5, 241]];   // O6: from and back to the berth at the pier's T end
R.lap = paddle(lap, { maxSec: 900, every: 25 });
R.lap.dist = Math.round(P.st.dist); R.lap.bumps = P.st.bumps; R.lap.unstuck = P.st.unstuck; R.lap.dock = P.st.dock?.id; R.lap.canLand = P.canLand();
R.lap.landed = P.land(); step(30); R.lap.hero = [r1(g.hero.s.x), r1(g.hero.s.y), r1(g.hero.s.z)]; R.lap.heroOnLand = g.hero.s.y > g.ground(g.hero.s.x, g.hero.s.z) - 0.05 && g.ground(g.hero.s.x, g.hero.s.z) > -0.3;
R.lap.walks = (() => { g.input.keys.add('KeyW'); step(60); g.input.keys.delete('KeyW'); step(5); return !D.on && g.modes.mode === 'walk'; })(); R.lap.parked = [r1(P.boats[0].x), r1(P.boats[0].z)];   // (after its 0.9 s glide to the berth)

// ---- 3 pier -> Sunlit Coast (land at another dock); the edge; ramming the shore; put inside the land
onPier(); P.board(); step(5);
R.coast = paddle([[70, 241], [70, 248], [-40, 262], [-150, 262], [-138, 214], [-135.5, 207]], { maxSec: 200 }); R.coast.dock = P.st.dock?.id; R.coast.landed = P.land(); step(20);
R.coast.zone = g.here; R.coast.boats = B0(); R.coast.st = { bumps: P.st.bumps, slides: P.st.slides, unstuck: P.st.unstuck }; R.coast.hero = [r1(g.hero.s.x), r1(g.hero.s.z)];
// the edge: straight out to sea (south) for 2 min
{ const h0 = P.st.homed | 0; g.goto('azure'); step(30); R.home = { pier: [r1(P.boats[0].x), r1(P.boats[0].z)], dock: P.boats[0].dock, homed: (P.st.homed | 0) - h0, wasAt: R.coast.boats[0] }; }   // far away: the pier's kayak goes home
onPier(); R.edgeBoard = P.board(); step(5); for (let n = 0; n < 60 * 12; n++) { stick(Math.atan2(70 - P.boat.x, 252 - P.boat.z)); step(1); }
if (!R.edgeBoard) R.edge = { err: 'no kayak by the coast', boats: P.boats.map(b => [r1(b.x), r1(b.z), b.dock]), hero: [r1(g.hero.s.x), r1(g.hero.s.z)] };
else { let n = 0, out = 0, maxD = 0; const C = P.EDGE.c; for (; n < 60 * 150; n++) { stick(Math.PI * 0.08); step(1); const b = P.boat, d = Math.hypot(b.x - C[0], b.z - C[1]); maxD = Math.max(maxD, d); if (P.st.edgeTurns && !out) out = n; }
  free(); step(30); const b = P.boat, d = Math.hypot(b.x - C[0], b.z - C[1]), home = Math.atan2(C[0] - b.x, C[1] - b.z);
  R.edge = { turns: P.st.edgeTurns, firstSec: r1(out / 60), maxD: Math.round(maxD), soft: P.EDGE.soft, hard: P.EDGE.hard, nowD: Math.round(d), facing: r2(Math.cos(wrap(b.yaw - home))), hint: P.st.hint }; }
// ram the beach at full speed for 8 s, then pull back (the stick towards the camera) for 6 s
onPier(); P.board(); step(5); { const b = P.boat; b.x = 62; b.z = 200; b.yaw = Math.PI; step(5); }   // O6: from the water by the pier's root (its berth is at the T end, 50 m out)
{ const b = P.boat; let inside = 0; for (let n = 0; n < 60 * 8; n++) { stick(Math.PI); step(1); if (P.blocked(b.x, b.z, b.yaw)) inside++; } const atWall = [r1(b.x), r1(b.z)], gAt = r2(g.ground(b.x + Math.sin(b.yaw) * 1.8, b.z + Math.cos(b.yaw) * 1.8));
  for (let n = 0; n < 60 * 6; n++) { stick(g.cam.st.yaw + Math.PI); step(1); if (P.blocked(b.x, b.z, b.yaw)) inside++; } free(); step(10);
  R.ram = { atWall, bowGround: gAt, inside, after: [r1(b.x), r1(b.z)], backedOff: r1(Math.hypot(b.x - atWall[0], b.z - atWall[1])) }; }
// put inside the land (as a teleport or a rock that streams in could): out within 3 s
{ const b = P.boat, u0 = P.st.unstuck; b.x = 58; b.z = 186; let n = 0; for (; n < 180 && P.blocked(b.x, b.z, b.yaw); n++) step(1); R.unstick = { sec: r2(n / 60), free: !P.blocked(b.x, b.z, b.yaw), at: [r1(b.x), r1(b.z)], frames: P.st.unstuck - u0 }; }
free(); for (let n = 0; n < 60 * 6 && !P.canLand(); n++) { stick(Math.atan2(66.5 - P.boat.x, 240.5 - P.boat.z), 0.5); step(1); } free(); step(30); P.land(); step(10);

// ---- 4 the Azure kayak: board at the Azure dock, out past the trawler and back, land; the rowboat's pill still works beside it
P.reset(); g.goto('azure'); step(30); g.teleport(247.5, 147, 0); g.cam.st.yaw = 0; step(20);
R.azure = { pill: P.pill.visible, text: P.pill.el.textContent, rowPill: D.boatPill.visible, nearest: P.nearBoat()?.b.i };
R.azure.boarded = P.board(); step(5); budget('Azure dock, in the kayak');
R.azure.trip = paddle([[246, 175], [275, 180], [290, 150], [285, 120], [280, 168], [262, 165], [247.5, 159]], { maxSec: 160 }); R.azure.dock = P.st.dock?.id; R.azure.landed = P.land(); step(20);
R.azure.hero = [r1(g.hero.s.x), r1(g.hero.s.y), r1(g.hero.s.z)]; R.azure.rowStill = D.canBoard() && D.boatPill.visible;

// ---- 4b O6: under the boardwalk to the Azure ledge (1.8 m over the sea, on posts): from the open water south of it into the bay north of it and back out
{ if (!P.on) { onPier(); P.board(); step(5); } const b = P.boat; b.x = 197; b.z = 172; b.yaw = Math.PI; step(5);
  const t = paddle([[197, 150], [197, 120], [205, 150], [205, 170]], { maxSec: 120, near: 4 });
  R.under = { ...t, deck: r2(g.walkways.top(197, 148.7)), bed: r2(g.walkways.bed(197, 148.7)) }; P.reset(); onPier(); }   // (off the water again: no dock out there)

// ---- 5 the budget on the kayak by each zone (shadows included): a stop off each dock and off the island's far sides
for (const [name, x, z, yaw] of [['off Basecamp', 58, 215, Math.PI], ['off Sunlit Coast', -140, 215, Math.PI * 0.8], ['off Azure', 280, 120, -Math.PI / 2], ['off the Crags (west)', -300, 20, Math.PI / 2], ['off the Monolith (north)', 30, -300, 0], ['off the woods (east)', 300, -60, -Math.PI / 2]]) {
  const b = P.boat ?? (() => { onPier(); P.board(); return P.boat; })(); b.x = x; b.z = z; b.yaw = yaw; g.cam.st.yaw = yaw; g.cam.st.pitch = 0.08; step(60); g.flushExtras(true); step(10); budget(name);
}
if (P.on) { const b = P.boat; b.x = 66.5; b.z = 240.5; step(30); P.land(); step(10); }

// ---- 6 fast travel: the map's Go tags, one warp to each place (each is first reached on foot: the save marks it)
{
  const Z = ['camp', 'coast', 'woods', 'crags', 'azure', 'wallbase', 'home'], W = g.warp; R.warp = { seenStart: [...W.seenSet], list: [] };
  for (const id of Z) { g.goto(id); step(20); }   // standing at each spawn: reached
  R.warp.seen = [...W.seenSet].sort();
  g.goto('camp'); step(30);
  g.journal.show(); for (let i = 0; i < 40 && !g.journal.el?.querySelector('.mapw'); i++) await new Promise(r => setTimeout(r, 100));
  await new Promise(r => setTimeout(r, 300));
  const tags = () => [...g.journal.el.querySelectorAll('.mwarp')].map(e => e.dataset.warp);
  R.warp.tags = tags(); R.warp.tagText = g.journal.el.querySelector('.mwarp')?.textContent; R.warp.tagLabel = g.journal.el.querySelector('.mwarp')?.getAttribute('aria-label');
  { const e = g.journal.el.querySelector('.mwarp'), r = e?.getBoundingClientRect(); R.warp.tagBox = r ? [Math.round(r.width), Math.round(r.height), Math.round(r.left), Math.round(r.top)] : null; }
  g.journal.hide(); step(5);
  for (const id of [...Z.filter(z => z !== 'camp'), 'camp']) {
    g.journal.show(); for (let i = 0; i < 40 && !g.journal.el?.querySelector('.mapw'); i++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 150));
    const btn = g.journal.el.querySelector(`.mwarp[data-warp="${id}"]`); const had = !!btn; btn?.click(); const closed = !g.journal.open;
    let n = 0; for (; n < 240 && g.trip.phase !== 'idle'; n++) step(1); step(20);
    const sp = g.zones.get(id).z.spawn.pos; R.warp.list.push({ id, had, closed, sec: r2(n / 60), here: g.here, off: r2(Math.hypot(g.hero.s.x - sp[0], g.hero.s.z - sp[1])), ui: g.modes.uiOpen, mode: g.modes.mode });
  }
  // O6: the same from each place's page in the journal (its "Go"); none on the page of the place you are in
  R.warp.pages = []; g.journal.show('camp'); await new Promise(r => setTimeout(r, 150)); R.warp.pageHere = !!g.journal.el.querySelector('.zgo'); g.journal.hide(); step(5);
  for (const id of [...Z.filter(z => z !== 'camp'), 'camp']) {
    g.journal.show(id); await new Promise(r => setTimeout(r, 150));
    const btn = g.journal.el.querySelector(`.zgo[data-warp="${id}"]`); const had = !!btn, label = btn?.getAttribute('aria-label'); btn?.click(); const closed = !g.journal.open; if (!had) g.journal.hide();
    let n = 0; for (; n < 240 && g.trip.phase !== 'idle'; n++) step(1); step(20);
    const sp = g.zones.get(id).z.spawn.pos; R.warp.pages.push({ id, had, label, closed, here: g.here, off: r2(Math.hypot(g.hero.s.x - sp[0], g.hero.s.z - sp[1])), mode: g.modes.mode });
  }
  // a place not reached yet has no tag; no warp from the kayak
  localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(localStorage.getItem(KEY)), warp: { seen: [] } })); W.seenSet.clear(); W.seenSet.add('camp');
  g.journal.show(); await new Promise(r => setTimeout(r, 300)); R.warp.onlyCampSeen = tags(); g.journal.hide(); step(5);
  for (let i = 0; i < 120 && g.trip.phase !== 'idle'; i++) step(1); onPier(); R.warp.why = { ui: g.modes.uiOpen, mode: g.modes.mode, trip: g.trip.phase, busy: g.hero.s.busy, near: !!P.nearBoat() };
  R.warp.kayakOn = P.board(); step(5); R.warp.fromKayak = W.go('coast'); free(); if (P.on) { const b = P.boat; b.x = 66.5; b.z = 240.5; step(30); P.land(); step(10); }
}

// ---- 7 EN / TH
R.lang = {};
for (const l of ['en', 'th']) {
  lang.setLang(l); onPier(); const o = { board: P.pill.el.textContent }; P.board(); step(5); o.hint = P.tip.el.textContent; const b = P.boat ?? { }; b.x = 66.5; b.z = 240.5; step(30); o.out = P.pill.el.textContent; P.land(); step(10);
  o.go = STR[l].warpGo; o.edge = STR[l].kayakEdge; R.lang[l] = o;
}
lang.setLang('en');
return R;
