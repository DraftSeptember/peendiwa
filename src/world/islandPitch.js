// G-I3b3: the Monolith (docs/world/CLIFFS.md 1 and 4, heights from the Blender island: docs/world/BLENDER_ISLAND.md 2). A lazy chunk: islandMain.js imports it when the wall
// base is first shown. Owner: "the big cliff needs the activities we talked about" · "rappel down to take photos, and join a group going to the tall cliffs".
// - The wall: three granite slabs (one per pitch, island.json pitchRoutes) stepped back up the south face, each standing in front of the backdrop's own Monolith tier, so nothing
//   is cut out of the backdrop. Their flat tops are the belay ledges (111.9, 150) and the summit (183.7): terrace(x, z) gives that height to the walk (islandMain.js puts it in the ground).
// - One lead route per pitch on the natural rock (L1d layOn, as the crags), built once (L1c), tall (L4 camera, the sit at the anchor). Clip the anchor = the pitch is sent: fade,
//   you stand at the lip; bring Nok up (climb/belay.js bringUp: you belay her from the top); lead the next pitch from the ledge with her belaying.
// - The summit: a slow wide orbit over the island (8 s), the summit register (a stamp, save.js summits), then down: three guided rappels (climb/rappel.js) to ledge 2, ledge 1, the ground,
//   cut by fades. On the rope: P stops and frees the camera for a photo (PNG in save.js photos).
// - The group at the wall foot: Nok and Pim. "Join the group" = the multi-pitch with Nok as your partner. Left alone they climb the three pitches by themselves (a few minutes) and you watch.
// - Two warm-up granite boulders at the wall foot (V0, V2 from genProblem), handed to islandMain.js (addBoulders) to sit with the zone's other problems.
import * as THREE from 'three';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { layOn } from './gen/leadFaces.js';
import { genLeadRoute } from './gen/leadRoute.js';
import { stream } from './gen/rng.js';
import { genBoulder } from './gen/boulder.js';
import { genProblem } from './gen/problem.js';
import { vnoise, smoothstep } from './noise.js';
import { createKarstRoutes } from '../climb/leadRoutes.js';
import { createCliff } from '../climb/cliff.js';
import { routeSpot, OUT } from './npcs.js';
import { newPose, ik2, OUTFITS } from '../char/rig.js';
import { walkPose } from '../char/walk.js';
import { makeBubble } from '../ui/bubble.js';
import { inkEl } from '../ui/ink.js';
import { t as tr, onLang, fmtDate } from '../data/lang.js';
import { setNokHere } from '../data/dialogue.js';
import { recordReached, recordSummit, getSummits, addPhoto } from '../core/save.js';
import { dock } from '../ui/theme.js';   // N8: the UI kit's corners
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

const RAD = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), f = new THREE.Vector3(), r = new THREE.Vector3(), t = new THREE.Vector3(), pole = new THREE.Vector3();   // (scratch vectors of the group's poses)
export const PITCH = { fadeAt: 1.4, fade: 0.35, view: 8, viewR: 26, viewUp: 9, lead: 0.75, second: 0.95, baseWait: 25, topWait: 20, near: 70, lip: 1.6, pillR: 3.2, holdFar: 26 };

export function createPitch(o) {
  const { D, scene, camera, cam, hero, climb, belay, rappel, modes, input, rig, ringMat, arrowMat, veil, groundHeight, snap, addBoulders, drawMe } = o;
  const PW = D.pitchWall, SEA = C.world.seaLevel, X = PW.x, P = D.pitches.map((p, i) => ({ ...p, ...D.pitchRoutes[i], k: i + 1, top: p.base + p.length }));
  const group = new THREE.Group(); group.name = 'monolith'; scene.add(group);

  // ---- the rock: how far into the slab its face is at (x, y) (granite: smooth swells and a few vertical cracks), and the face itself
  const disp = (x, y, k) => 0.05 + 0.3 * vnoise(x * 0.16 + k * 7, y * 0.11) + 0.14 * vnoise(x * 0.55 + 3, y * 0.42 + k) + [-9, -4.5, 3.6, 8.5].reduce((a, c) => a + 0.24 * Math.exp(-(((x - X - c - 0.6 * Math.sin(y * 0.07 + k)) / 0.35) ** 2)), 0);
  const zf = (k, x, y) => { const p = P[k - 1]; return p.front + p.lean * Math.min(1, Math.max(0, (y - p.base) / p.length)) - disp(x, y, k); };
  const COL = { a: new THREE.Color('#b8b0a6'), b: new THREE.Color('#d9cfc4'), pink: new THREE.Color('#c7a79c'), dark: new THREE.Color('#8f9188'), moss: new THREE.Color('#7d8f56') }, cc = new THREE.Color();
  const colAt = (x, y, k) => { cc.copy(COL.a).lerp(COL.b, smoothstep(0.35, 0.75, vnoise(x * 0.3 + k * 5, y * 0.21))); cc.lerp(COL.pink, smoothstep(0.6, 0.9, vnoise(x * 0.9, y * 0.7 + 3)) * 0.5); cc.lerp(COL.dark, smoothstep(0.55, 0.9, vnoise(x * 0.12 + 9, y * 0.5)) * 0.5); return cc; };
  function slabGeo(p) {
    const k = p.k, { x0, x1, bottom: yb } = PW, yf = p.base - 3, yt = p.top, pos = [], col = [], idx = [];
    const xs = []; for (let x = x0; x <= x1 + 1e-6; x += 1) xs.push(x);
    const ys = [yb]; for (let y = yf; y < yt - 0.5; y += 1) ys.push(y); ys.push(yt);
    const fz = (x, y) => zf(k, x, Math.max(y, yf));
    const grid = (nx, ny, at) => { const b = pos.length / 3; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const [x, y, z, c] = at(i, j); pos.push(x, y, z); col.push(c.r, c.g, c.b); } for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = b + j * nx + i, q = a + 1, c = a + nx, d = c + 1; idx.push(a, q, c, q, d, c); } };
    grid(xs.length, ys.length, (i, j) => [xs[i], ys[j], fz(xs[i], ys[j]), colAt(xs[i], ys[j], k)]);                                                       // front (+z)
    const tz = [0, 0.35, 1]; grid(xs.length, 3, (i, j) => { const z0 = fz(xs[i], yt), z = z0 + (p.back - z0) * tz[j]; return [xs[i], yt, z, cc.copy(COL.a).lerp(COL.moss, j ? 0.35 + 0.4 * vnoise(xs[i] * 0.3, z * 0.3) : 0)]; });   // top (+y)
    grid(2, ys.length, (i, j) => [x0, ys[j], i ? fz(x0, ys[j]) : p.back, colAt(x0, ys[j], k).multiplyScalar(0.9)]);                                           // left (-x)
    grid(2, ys.length, (i, j) => [x1, ys[j], i ? p.back : fz(x1, ys[j]), colAt(x1, ys[j], k).multiplyScalar(0.9)]);                                           // right (+x)
    grid(2, 2, (i, j) => [i ? x0 : x1, j ? yt : yb, p.back, COL.dark]);                                                                                     // back (-z)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const slabs = P.map(slabGeo);
  const rockMesh = new THREE.Mesh(mergeAll(slabs), toon('vc', { pal: 'rock' })); rockMesh.name = 'monolith-slabs'; rockMesh.castShadow = rockMesh.receiveShadow = true; group.add(rockMesh);
  // the flat tops you walk on: ledge k is the top of slab k, in front of slab k + 1 (the summit: all of the last top). null = not on a ledge
  function terrace(x, z) {
    if (x < PW.x0 + 0.5 || x > PW.x1 - 0.5) return null;
    for (const p of P) { const lo = p.k < P.length ? P[p.k].front + 0.2 : p.back + 0.5, hi = p.front - 1.0; if (z >= lo && z < hi) return p.top; }
    return null;
  }
  // a step on or off the rock (islandMain.js asks this before its own rule): between two places on the slabs only on the same ledge; never into the rock under a ledge. undefined = not the wall's business
  function walk(x, z, px, pz) {
    const a = terrace(x, z), b = terrace(px, pz);
    if (a !== null || b !== null) return a === b;
    if (x > PW.x0 - 0.3 && x < PW.x1 + 0.3 && z < P[0].front + 0.4 && z > P.at(-1).back - 1) return false;
    return undefined;
  }

  // ---- the routes: L1d on the slab, worked in a frame lowered by Y0 (leadFaces.js samples its rock from y -6 to 52), then lifted back
  const seed = D.seed + '|v1', faces = [];
  function lay(p, bolts) {
    const Y0 = p.base - 6, rock = [{ x: X, z: p.front - 3, g: slabs[p.k - 1].clone().translate(0, -Y0, 0) }], gl = (x, z) => (terrace(x, z) ?? groundHeight(x, z)) - Y0;
    const face = layOn({ id: p.id, u: 0, bolts, gi: p.gi, crux: p.crux, ledge: Math.round(bolts / 2), restEvery: 1, side: 1 }, { x: X, z: p.front - 3 }, rock, gl, { yaw: 0, tall: true, seed, maxS: C.climb.lead.back.maxS, deg: p.id });
    face.base += Y0; face.sign.y += Y0; face.geo.translate(0, Y0, 0); for (const r of face.routes) { r.base += Y0; r.marker.y += Y0; }
    return face;
  }
  for (const p of P) {
    // the anchor just under the lip: the route's own first-bolt height and spacing come first in its stream, so the count that fits is known before it is laid
    const g = genLeadRoute(stream(seed, 'lead', 'natural', p.id), 0, 1), y1 = g.bolts[0][1], gap = g.anchor[1] - y1;
    const base = lay(p, 12).base, bolts = Math.floor((p.top - base - 0.75 - y1) / gap);
    const f = lay(p, bolts); f.pitch = p; faces.push(f);
    for (const r of f.routes) { Object.assign(r, { zone: 'wallbase', pitch: p.k }); r.belay = routeSpot(f, r, []); }
  }
  const routes = faces.flatMap(f => f.routes), byId = Object.fromEntries(routes.map(r => [r.id, r]));
  const cliff = createCliff(group, 'rock', true);
  const set = createKarstRoutes({ faces, climb, group, camera, cliff, ringMat, arrowMat, seed: 113, onBuilt: () => {} });
  // B4: what rises here is built a few ms a frame (one face in one frame was about 100 ms of standing still); ready resolves when it is all up.
  // pause: after the next frame has been drawn (the timeout: a page that draws no frames still finishes)
  const pause = () => new Promise(r => { let done = false; const go = () => { if (!done) { done = true; setTimeout(r, 0); } }; requestAnimationFrame(go); setTimeout(go, 50); });
  C.karstWalls.push(...routes);   // findProblem: the journal, the climb chip and the Sent card name them

  // ---- the warm-up boulders (genProblem as the old sectors), placed by islandMain.js with the zone's own problems
  const bDefs = PW.boulders.map((b, i) => {
    const sh = genBoulder(stream(D.seed, 'mono-boulder', b.id), b.kind), pr = genProblem(stream(D.seed, 'mono-holds', b.id), b.kind, sh.angle, sh.h, b.grade);
    return { id: b.id, sector: 'wallbase', zone: 'wallbase', kind: b.kind, pos: b.pos, yaw: b.yaw * RAD, foot: true, ...sh, grade: pr.grade, name: b.name[0], nameTh: b.name[1], geoSeed: 41 + i * 7.3, start: pr.start, holds: pr.holds };
  });
  const boulders = [];
  const ready = (async () => {
    for (const f of faces) { await pause(); await set.buildEased(f, pause); }
    await pause(); cliff.finish(); await pause(); boulders.push(...await addBoulders(bDefs, pause));
  })();

  // ---- people: Nok, Pim, and you while you belay from the top
  const G = createGroup(), nok = G.nok, pim = G.pim, me = G.me;
  const yaw0 = 0, toWall = Math.PI, gx = X + PW.groupU;   // the face looks +z; facing the wall is yaw pi. gx: the group's own line, beside yours
  const footY = (x, z) => terrace(x, z) ?? groundHeight(x, z), lipZ = k => P[k - 1].front - PITCH.lip;
  const ledgeY = k => (k === 0 ? null : P[k - 1].top);
  const baseAt = (k, x, out = 2.2) => { const z = P[k - 1].front + out; return [x, k === 1 ? footY(x, z) : P[k - 2].top, z]; };
  const ropeGeo = new THREE.BoxGeometry(0.03, 1, 0.03), rope = new THREE.Mesh(ropeGeo, new THREE.MeshBasicMaterial({ color: C.pal.marigold })); rope.frustumCulled = false; rope.visible = false; group.add(rope);
  const ra = new THREE.Vector3(), rb = new THREE.Vector3(), rm = new THREE.Vector3(), ends = [new THREE.Vector3(), new THREE.Vector3()];
  function ropeBetween(a, b) { rm.addVectors(a, b).multiplyScalar(0.5); const L = a.distanceTo(b); rope.position.copy(rm); rope.scale.set(1, Math.max(0.01, L), 1); rope.quaternion.setFromUnitVectors(UP, ra.subVectors(b, a).normalize()); rope.visible = true; }

  // the group on its own: base wait, then for each pitch Pim leads (Nok belays from below), Nok seconds (Pim belays from the lip), both walk to the next pitch's foot; a rest on top, then they are back at the foot
  const gs = { step: 'base', k: 1, t: 0, y: 0, speed: 1, laps: 0, log: [] };
  function groupBase() {
    const r = byId[P[0].id];
    G.put(nok, r.belay.x, footY(r.belay.x, r.belay.z), r.belay.z, r.belay.yaw, 'stand');
    G.put(pim, r.marker.x - 1.4, footY(r.marker.x - 1.4, r.marker.z + 0.9), r.marker.z + 0.9, toWall + 0.5, 'stand');
    Object.assign(gs, { step: 'base', k: 1, t: 0 });
  }
  const climbWall = (k, x) => ({ x, y: 0, out: 1, surf: (xx, yy) => zf(k, xx, yy) });
  function groupStep(dt) {
    const v = dt * gs.speed; gs.t += v;
    const go = (step, k = gs.k) => { gs.log.push([step, k, +gs.t.toFixed(1)]); Object.assign(gs, { step, k, t: 0 }); };
    const k = gs.k, p = P[k - 1], y0 = (k === 1 ? footY(gx, p.front + 0.7) : P[k - 2].top) + 0.95, y1 = p.top - 0.25;
    if (gs.step === 'base') { if (gs.t >= PITCH.baseWait && !st.joined) { const [bx, by, bz] = baseAt(1, gx + 1.6); G.put(nok, bx, by, bz, toWall, 'belay'); G.put(pim, gx, y0, p.front, toWall, 'climb'); pim.wall = climbWall(1, gx); go('lead', 1); } return; }
    if (gs.step === 'lead' || gs.step === 'second') {
      const c = gs.step === 'lead' ? pim : nok, b = gs.step === 'lead' ? nok : pim, sp = gs.step === 'lead' ? PITCH.lead : PITCH.second;
      c.mode = 'climb'; c.wall.y = Math.min(y1, y0 + gs.t * sp); c.phase = gs.t * sp / 0.55; gs.y = c.wall.y;
      if (c.wall.y >= y1) {
        G.put(c, gx + (gs.step === 'lead' ? 0 : 1.0), p.top, lipZ(k), yaw0, gs.step === 'lead' ? 'belay' : 'stand');
        if (gs.step === 'lead') { G.put(nok, nok.x, nok.y, nok.z, toWall, 'stand'); nok.mode = 'climb'; nok.wall = climbWall(k, gx); nok.wall.y = y0; go('second', k); }
        else if (k < P.length) { const [ax, ay, az] = baseAt(k + 1, gx + 1.6), [cx, cy, cz] = baseAt(k + 1, gx, 0.9); pim.mode = 'stand'; G.walkTo(nok, ax, ay, az, toWall); G.walkTo(pim, cx, cy, cz, toWall); go('move', k); }
        else { pim.mode = 'stand'; go('summit', k); }
      }
      return;
    }
    if (gs.step === 'move') { if (!nok.to && !pim.to && gs.t > 1) { const n = k + 1, q = P[n - 1], yy = q.base + 0.95; nok.mode = 'belay'; pim.wall = climbWall(n, gx); pim.wall.y = yy; pim.mode = 'climb'; go('lead', n); } return; }
    if (gs.step === 'summit' && gs.t >= PITCH.topWait) { gs.laps++; groupBase(); }
  }

  // ---- your multi-pitch with Nok: st.mode free | climb (leading st.k) | arrive (anchor clipped, fading to the lip) | view (the summit's orbit) | ledge (at the lip of st.k, Nok below) |
  //      bring (bringing her up) | ready (Nok beside you, st.next is the pitch you may lead now; 1 = at the wall foot) | down (the rappels)
  const st = { mode: 'free', joined: false, k: 0, next: 1, t: 0, fade: 0, log: [], view: null, down: null, photos: 0 };
  const say = m => { st.log.push([m, st.k, st.next]); st.mode = m; st.t = 0; };
  const lead = k => {
    const r = byId[P[k - 1].id]; if (!r || modes.mode !== 'walk' || modes.uiOpen) return false;
    if (!st.joined || st.mode !== 'ready' || st.next !== k) return false;
    const yaw = Math.atan2(-r.front.x, -r.front.z); hero.teleport(r.marker.x, r.marker.z, yaw); cam.st.yaw = yaw; cam.st.pitch = 0;
    G.put(nok, r.belay.x, k === 1 ? footY(r.belay.x, r.belay.z) : P[k - 2].top, r.belay.z, r.belay.yaw, 'belay');
    setNokHere(true); modes.enterClimb(r.id); if (modes.mode !== 'climb') return false;
    st.k = k; say('climb'); return true;
  };
  function join() {
    if (gs.step !== 'base' || st.joined || modes.mode !== 'walk' || modes.uiOpen) return false;
    st.joined = true; st.next = 1; say('ready'); G.put(pim, pim.x, pim.y, pim.z, toWall + 0.4, 'stand');
    return lead(1);
  }
  function unjoin() { st.joined = false; st.k = 0; st.next = 1; st.down = null; say('free'); setNokHere(false); me.mode = 'hidden'; groupBase(); }
  const stance = k => ({ x: X + 1.1, y: P[k - 1].top, z: lipZ(k), yaw: yaw0 });
  function placeHero(x, z, yaw) { hero.teleport(x, z, yaw); hero.s.speed = 0; cam.st.yaw = yaw; cam.st.pitch = 0.25; hero.update(0, { x: 0, y: 0, mag: 0, run: false }, cam.st.yaw); cam.update(1, hero, 0); }
  function bring() {
    if (st.mode !== 'ledge' || modes.mode !== 'walk' || modes.uiOpen) return false;
    const k = st.k, s = stance(k), id = P[k - 1].id;
    placeHero(s.x, s.z, s.yaw); G.put(me, s.x, s.y, s.z, s.yaw, 'belay'); nok.mode = 'hidden';
    const at = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, work: w => { me.work = w; } };
    if (!belay.bringUp(id, { at, onDone: B => broughtUp(k, B) })) { me.mode = 'hidden'; nok.mode = 'stand'; return false; }
    say('bring'); return true;
  }
  function broughtUp(k, B) {
    st.bringLog = { id: B.id, time: +B.time.toFixed(1), took: +B.took.toFixed(1), waitT: +B.waitT.toFixed(1), alone: B.alone, said: B.said.map(q => q[1]) };
    me.mode = 'hidden'; me.work = 0; const s = stance(k); placeHero(s.x, s.z, s.yaw);
    G.put(nok, s.x + 1.3, s.y, s.z - 0.2, yaw0, 'stand');
    if (k < P.length) { const r = byId[P[k].id]; G.walkTo(nok, r.belay.x, P[k - 1].top, r.belay.z, r.belay.yaw); st.next = k + 1; } else st.next = 0;   // 0: the summit, nothing above
    recordReached(k < P.length ? 'pitch' + k : 'summit');
    say('ready');
  }
  // the anchor of a pitch: sent. After a breath on the anchor (the L4 view), fade, and you stand at the lip
  addEventListener('climb:complete', e => { const r = byId[e.detail.id]; if (!r || st.mode !== 'climb') return; st.k = r.pitch; recordReached('pitch' + r.pitch); say('arrive'); });
  function arriving(dt) {
    st.t += dt; const F = PITCH.fadeAt;
    if (st.t >= F) veil.style.opacity = Math.min(1, (st.t - F) / PITCH.fade);
    if (st.t < F + PITCH.fade) return;
    const S = climb.debug.S; if (S.phase !== 'idle') { if (S.phase !== 'exit') { S.phase = 'exit'; S.t = 1; } return; }
    if (modes.mode !== 'walk') return;
    const s = stance(st.k); placeHero(s.x, s.z, s.yaw); G.put(nok, ...baseAt(st.k, nok.x), toWall, 'stand'); nok.look = 1;
    if (st.k === P.length) { veil.style.opacity = 0; summitView(); } else { say('ledge'); st.fade = 1; }
  }
  // ---- the summit: a slow orbit wide over the island, and the stamp
  const stampEl = document.createElement('div'); stampEl.id = 'summitstamp'; stampEl.className = 'inked'; stampEl.style.cssText = 'position:fixed;left:50%;top:22%;transform:translate(-50%,-50%) rotate(-6deg);z-index:31;display:none;padding:14px 30px;text-align:center;color:#a8452a;pointer-events:none;font:800 38px system-ui,sans-serif;letter-spacing:0.12em';
  const stampTxt = () => { const l = getSummits(); return `${tr('summitStamp')}<div style="font:600 15px system-ui,sans-serif;letter-spacing:0;color:#26312f;margin-top:4px">${tr('summitLine', l.length, fmtDate(l[0]?.date || ''))}</div>`; };
  (document.getElementById('ui') || document.body).appendChild(stampEl);
  function summitView() {
    const n = recordSummit({ with: 'nok' }); recordReached('summit');
    st.view = { t: 0, n, c: new THREE.Vector3(45, P.at(-1).top + 2, -124), was: { mode: modes.mode } };
    modes.setMode('rappel'); modes.uiOpen = true;   // (the rappel's update does nothing while no rope is out: the camera is this file's)
    stampEl.innerHTML = stampTxt(); stampEl.style.display = 'block'; inkEl(stampEl, { r: 10, fill: '#f8f0da', seed: 141 });
    say('view');
  }
  function viewing(dt) {
    const V = st.view; V.t += dt; const a = -0.4 + V.t / PITCH.view * Math.PI * 1.2, R = PITCH.viewR;
    camera.position.set(V.c.x + Math.sin(a) * R, V.c.y + PITCH.viewUp, V.c.z + Math.cos(a) * R); camera.lookAt(V.c.x, V.c.y - 6, V.c.z); camera.updateMatrixWorld();
    if (V.t > PITCH.view - 3) stampEl.style.opacity = Math.max(0, (PITCH.view - V.t) / 3);
    if (V.t < PITCH.view) return;
    stampEl.style.display = 'none'; stampEl.style.opacity = 1; modes.setMode('walk'); modes.uiOpen = false;
    const s = stance(P.length); placeHero(s.x, s.z, s.yaw); say('ledge');
  }
  // ---- the way down: rappel legs from ledge `from` to the ground, one slab each, cut by fades; Nok waits at the bottom of each
  const rapWall = k => ({ x: X + 2, z: P[k - 1].front, yaw: 0, depth: y => zf(k, X + 2, y) - P[k - 1].front });
  function down() {
    if (!st.joined || st.mode !== 'ready' || modes.mode !== 'walk' || modes.uiOpen) return false;
    const from = st.next === 0 ? P.length : st.next - 1; if (from < 1) return false;
    st.down = { leg: from, fade: 0, legs: [], phase: 'go' }; say('down'); legStart(); return true;
  }
  function legStart() {
    const L = st.down, k = L.leg, w = rapWall(k), bottom = (k === 1 ? footY(w.x, P[0].front + 1.2) : P[k - 2].top) + 0.95;
    G.put(nok, w.x + 2.6, bottom - 0.95, P[k - 1].front + 1.6, toWall, 'stand');
    rappel.start({ wall: w, top: P[k - 1].top, bottom, photo: { snap, save: png => { addPhoto(png, 'monolith'); st.photos++; } }, onEnd: r => { L.legs.push({ leg: k, sec: +r.time.toFixed(1), photos: r.photos, spot: r.spot.map(v => +v.toFixed(2)) }); L.phase = 'out'; L.t = 0; modes.uiOpen = true; } });
  }
  function downStep(dt) {
    const L = st.down; if (L.phase === 'go') return;
    L.t += dt; const F = PITCH.fade;
    if (L.phase === 'out') { veil.style.opacity = Math.min(1, L.t / F); if (L.t < F) return; if (L.leg > 1) { L.leg--; L.phase = 'in'; L.t = 0; modes.uiOpen = false; legStart(); } else { st.downLog = { legs: L.legs }; modes.uiOpen = false; unjoin(); st.fade = 1; } return; }   // B4: unjoin empties st.down
    veil.style.opacity = Math.max(0, 1 - L.t / F); if (L.t >= F && L.phase === 'in') L.phase = 'go';
  }

  // ---- pills over the world: Join the group, Bring Nok up, Lead pitch n, Rappel down; and a note (not a button)
  const pills = {}, pv = new THREE.Vector3();
  const pill = (key, fn, seed) => { const b = makeBubble('', { fill: fn ? '#f2b441' : '#f8f0da', onClick: fn, seed }); b.el.classList.add('pitchpill'); b.el.dataset.k = key; pills[key] = { b, html: '', fn }; return pills[key]; };
  pill('join', () => join(), 151); pill('bring', () => bring(), 153); pill('lead', () => lead(st.next), 155); pill('down', () => down(), 157); pill('note', null, 159);
  let shownPill = null;
  function showPill(key, html, x, y, z) {
    const q = pills[key]; if (q.html !== html) { q.b.set(html); q.html = html; } if (!q.b.visible) q.b.show(true); q.b.place(pv.set(x, y, z), camera); q.on = true;
  }
  onLang(() => { for (const q of Object.values(pills)) q.html = ''; if (stampEl.style.display === 'block') stampEl.innerHTML = stampTxt(); });
  const kb = s => `<div class="t1">${s}</div>`;
  const near3 = (x, y, z, r = PITCH.pillR) => Math.hypot(hero.s.x - x, hero.s.z - z) < r && Math.abs(hero.s.y - y) < 2.5;
  function pillsNow() {
    for (const q of Object.values(pills)) q.on = false; shownPill = null;
    const walking = modes.mode === 'walk' && !modes.uiOpen && !belay.on;
    if (walking) {
      const r1 = byId[P[0].id];
      if (!st.joined && near3(r1.marker.x, r1.marker.y, r1.marker.z, 4.5)) {
        if (gs.step === 'base') { showPill('join', kb(tr('joinGroup')) + `<div class="t2">${tr('pitchOf', 1, P.length)} · ${r1.grade}</div>`, r1.marker.x, r1.marker.y + 2.75, r1.marker.z); shownPill = 'join'; }
        else showPill('note', kb(tr('groupOff')), r1.marker.x, r1.marker.y + 2.75, r1.marker.z);
      }
      if (st.joined && st.mode === 'ledge') { const s = stance(st.k); if (near3(s.x, s.y, s.z, 6)) { showPill('bring', kb(tr('bringUp')) + '<div class="t2">B</div>', s.x, s.y + 2.4, s.z); shownPill = 'bring'; } }
      if (st.joined && st.mode === 'ready') {
        if (st.next) { const r = byId[P[st.next - 1].id]; if (near3(r.marker.x, r.marker.y, r.marker.z)) { showPill('lead', kb(tr('pitchLead', st.next)) + `<div class="t2">${r.name} · ${r.grade}</div>`, r.marker.x, r.marker.y + 2.75, r.marker.z); shownPill = 'lead'; } }
        const from = st.next === 0 ? P.length : st.next - 1;
        if (from >= 1) { const s = stance(from); if (near3(s.x, s.y, s.z, 4) && shownPill !== 'lead') { showPill('down', kb(tr('rappelDown')) + (st.next ? '' : `<div class="t2">${tr('nokUp')}</div>`), s.x, s.y + 2.4, s.z); shownPill = 'down'; } }
      }
    }
    for (const q of Object.values(pills)) if (!q.on && q.b.visible) q.b.show(false);
  }
  input.on('key', c => {
    if (modes.mode !== 'walk' || modes.uiOpen) return;
    if (c === 'KeyE' && shownPill) pills[shownPill].fn?.();
    else if (c === 'KeyB' && st.mode === 'ledge') bring();
  });
  // the Take in pebble while you bring Nok up (held = W)
  const takeBtn = document.createElement('button'); takeBtn.className = 'inked rappelpeb'; takeBtn.id = 'takeinpeb'; takeBtn.style.cssText = 'position:fixed;bottom:22px;left:50%;transform:translateX(-50%);z-index:30;display:none;padding:10px 20px;font:600 17px system-ui,sans-serif;color:#26312f;touch-action:none;user-select:none';
  const held = v => e => { belay.takeIn(v); e.stopPropagation(); if (v) e.preventDefault(); };
  takeBtn.addEventListener('pointerdown', held(true)); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) takeBtn.addEventListener(ev, held(false));
  (document.getElementById('ui') || document.body).appendChild(takeBtn); dock(takeBtn, 'bc', 1);   // N8: the bottom pill row
  // the height over the sea, small in the corner (C3: one HUD piece)
  const hEl = document.createElement('div'); hEl.id = 'monoheight'; hEl.className = 'inked'; hEl.style.cssText = 'position:fixed;top:150px;right:18px;z-index:29;display:none;padding:4px 12px;font:600 15px system-ui,sans-serif;color:#26312f;pointer-events:none';
  (document.getElementById('ui') || document.body).appendChild(hEl); dock(hEl, 'tl', 3); let hTxt = '';   // N8: the route's progress, top left under the exit pebble

  // ---- every frame (islandMain.js, after its own logic): the group, your flow, the pills, the people, the rope between the group
  const live = () => { const x = hero.s.x, z = hero.s.z, dx = Math.max(PW.x0 - x, 0, x - PW.x1), dz = Math.max(P.at(-1).back - z, 0, z - (P[0].front + 25)); return Math.hypot(dx, dz) < PITCH.near; };
  function update(dt, t) {
    const on = live(); group.visible = on;
    groupStep(dt);
    if (st.mode === 'arrive') arriving(dt);
    else if (st.mode === 'view') viewing(dt);
    else if (st.mode === 'down') downStep(dt);
    else if (st.mode === 'climb' && modes.mode === 'walk' && climb.debug.S.phase === 'idle') { say('ready'); setNokHere(false); }   // lowered off (a fall, or Lower): back at the foot of the same pitch
    if (st.fade > 0 && st.mode !== 'arrive' && st.mode !== 'down') { st.fade = Math.max(0, st.fade - dt / PITCH.fade); veil.style.opacity = st.fade; }   // coming in from a fade
    if (st.joined && (st.mode === 'ready' || st.mode === 'ledge') && st.k <= 1 && !live()) unjoin();   // walked away from the wall foot: the group goes back to its own day
    G.update(dt, t);
    // the rope of the group (on its own) or Nok's end of yours
    rope.visible = false;
    if (on && !st.joined && (gs.step === 'lead' || gs.step === 'second')) { const c = gs.step === 'lead' ? pim : nok, b = gs.step === 'lead' ? nok : pim; G.ropeEnd(b, ends); ropeBetween(ends[0], ra.copy(c.pose.hips)); }
    pillsNow();
    takeBtn.style.display = belay.up ? 'block' : 'none'; if (belay.up && takeBtn.textContent !== tr('takeIn')) { takeBtn.textContent = tr('takeIn'); inkEl(takeBtn, { r: 16, fill: '#f8f0da', seed: 161 }); }
    // the height
    const climbing = modes.mode !== 'walk' || st.mode !== 'free', y = modes.mode === 'walk' ? hero.s.y : hero.pose.hips.y - 0.9, show = on && (climbing || y > P[0].base + 4);
    hEl.style.display = show ? 'block' : 'none'; if (show) { const s = tr('heightM', Math.round(y - SEA)); if (s !== hTxt) { hEl.textContent = hTxt = s; inkEl(hEl, { r: 10, fill: '#f8f0da', seed: 167 }); } }
    // the climbing walls: markers near you, the active route's holds
    set.update(hero.s, modes.mode === 'walk' && !modes.uiOpen && on, t);
    const lookAt = modes.mode === 'walk' ? null : byId[modes.lastProblem] ? modes.lastProblem : null; cliff.update(lookAt);
    if (on) { G.draw(rig, drawMe); rig.end(); }
  }
  // the rope of your lead ends in Nok's hands (islandMain.js asks this first), and of a bring-up in yours
  function ropeEnd(out) {
    if (belay.up) return G.ropeEnd(me, out);
    if (st.joined && (st.mode === 'climb' || st.mode === 'arrive') && byId[modes.lastProblem]) return G.ropeEnd(nok, out);
    return null;
  }
  groupBase();
  const debug = { routes, faces, byId, slabs, zf, terrace, gs, st, G, join, lead, bring, down, unjoin, groupBase, summitView, set, cliff, group, rockMesh, boulders, bDefs, stance, rapWall, pills, PITCH, live, takeBtn, hEl, stampEl };
  // the active route's holds farther than holdFar from the camera are left out of the picture (a pitch is up to 43 m: from the anchor, bringing Nok up, the whole route is in view;
  // a hold 26 m away is a few pixels). cliff.js culls the holds by their boxes: a far hold's box is an empty one for that frame, so its own view cull drops it.
  const EMPTY = new THREE.Box3();
  function cull(cam) {
    const e = byId[cliff.active] && cliff.list.find(q => q.wall.id === cliff.active);
    if (e?.parts) for (const q of e.parts) { q.box0 ??= q.box; q.box = q.box0.distanceToPoint(cam.position) > PITCH.holdFar ? EMPTY : q.box0; }
    cliff.cull(cam);
  }
  return { update, terrace, walk, ropeEnd, cull, isPitch: id => !!byId[id], routes, debug, ready };
}

function mergeAll(geos) {
  let n = 0, m = 0; for (const g of geos) { n += g.attributes.position.count; m += g.index.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = new Uint32Array(m); let v = 0, i = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, v * 3); nor.set(g.attributes.normal.array, v * 3); col.set(g.attributes.color.array, v * 3); for (const q of g.index.array) idx[i++] = q + v; v += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------
// the group at the Monolith: Nok and Pim (a climber friend of hers), and a stand-in for you while you belay from the top. Pure figures: createPitch above moves them
// (stand, belay, climb on a wall, walk between two points) and draws them through the shared rig. No talk here: their pill ("Join the group") is islandPitch's.
const PIM = { skin: '#c48a62', top: '#7d5aa6', pants: '#26312f', hat: '#2fa3a0', bag: '#d9683c', hair: '#3a2a20' };
function createGroup() {
  const fig = (id, outfit, s) => ({ id, outfit, s, pose: newPose(), x: 0, y: 0, z: 0, yaw: 0, mode: 'hidden', t: Math.random() * 6, phase: 0, speed: 0, wall: null, from: null, to: null, walkT: 0 });
  const nok = fig('nok', OUT.nok, 0.92), pim = fig('pim', PIM, 0.97), me = fig('me', { ...OUTFITS.hero }, 1), all = [nok, pim, me];
  const v = new THREE.Vector3(), w = new THREE.Vector3(), sh = new THREE.Vector3();
  // standing (or belaying: both hands on the rope at the hip, eyes up the line), as Nok stands at the crags
  function stand(n, tm, belaying) {
    walkPose({ x: n.x, y: n.y, z: n.z, yaw: n.yaw, phase: n.phase, speed: n.speed, t: tm }, n.pose); if (n.speed || !belaying) return;
    const p = n.pose; f.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)); r.set(-f.z, 0, f.x);
    for (const [h, el, s, up, fw] of [['lHand', 'lEl', 'lSh', 0.02, 0.28], ['rHand', 'rEl', 'rSh', -0.3, 0.2]]) { t.copy(p.hips).addScaledVector(UP, 0.22 + up).addScaledVector(f, fw); if (n.work) t.addScaledVector(UP, Math.sin(tm * 9 + (h === 'lHand' ? 0 : Math.PI)) * 0.12); p[h].copy(t); pole.copy(f).multiplyScalar(-0.4).addScaledVector(r, h === 'rHand' ? -0.6 : 0.6); ik2(p[s], t, 0.28, 0.26, pole, p[el]); }
    p.head.addScaledVector(f, -0.05).addScaledVector(UP, 0.03 + (n.look ?? 0) * 0.06);
  }
  // on the rock: n.wall = { x, y (hips), surf(x, y) -> z of the rock face there, out: +1 = the face looks to +z }. Hands and feet go up in turns with n.phase (one move = 1).
  function climbPose(n) {
    const W = n.wall, p = n.pose, o = W.out, ph = n.phase * Math.PI, a = Math.sin(ph), b = Math.sin(ph + Math.PI), x = W.x, y = W.y, zs = W.surf(x, y) + o * 0.42;
    p.hips.set(x, y, zs); p.tail.copy(p.hips).addScaledVector(UP, -0.05).set(p.tail.x, p.tail.y, zs + o * 0.16);
    p.chest.set(x, y + 0.38, W.surf(x, y + 0.38) + o * 0.3); p.neck.set(x, y + 0.55, W.surf(x, y + 0.55) + o * 0.34); p.head.set(x, y + 0.71, W.surf(x, y + 0.71) + o * 0.4);
    for (const [k, sd, g] of [['l', -1, a], ['r', 1, b]]) {
      const s = p[k + 'Sh'].set(x + sd * 0.2, y + 0.46, W.surf(x + sd * 0.2, y + 0.46) + o * 0.3);
      v.set(x + sd * 0.27, y + 0.62 + 0.25 * Math.max(0, g), 0); v.z = W.surf(v.x, v.y) + o * 0.06; p[k + 'Hand'].copy(v);
      pole.set(sd * 0.6, -0.5, o * 0.4); ik2(s, v, 0.28, 0.26, pole, p[k + 'El']);
      sh.set(x + sd * 0.1, y - 0.05, zs);
      w.set(x + sd * 0.22, y - 0.72 + 0.22 * Math.max(0, -g), 0); w.z = W.surf(w.x, w.y) + o * 0.08; if (w.distanceTo(sh) > 0.9) w.sub(sh).setLength(0.9).add(sh); p[k + 'Foot'].copy(w);
      pole.set(sd * 0.3, 0.6, o * 0.8); ik2(sh, w, 0.46, 0.46, pole, p[k + 'Knee']);
    }
  }
  function update(dt, tm) {
    for (const n of all) {
      if (n.mode === 'hidden') continue;
      if (n.to) {   // walking from `from` to `to` (a few seconds, never through the rock: the caller picks the two points on one ledge)
        const d = Math.hypot(n.to[0] - n.x, n.to[2] - n.z), m = Math.min(d, 1.4 * dt);
        if (d < 0.03) { [n.x, n.y, n.z] = n.to; n.to = null; n.speed = 0; if (n.endYaw !== undefined) n.yaw = n.endYaw; }
        else { n.x += (n.to[0] - n.x) / d * m; n.z += (n.to[2] - n.z) / d * m; n.y = n.to[1]; n.yaw = Math.atan2(n.to[0] - n.x, n.to[2] - n.z); n.speed = 1.4; n.phase += m / 2.4 * Math.PI * 2; }
      }
      if (n.mode === 'climb') climbPose(n); else stand(n, tm, n.mode === 'belay');
    }
  }
  const walkTo = (n, x, y, z, yaw) => { n.to = [x, y, z]; n.endYaw = yaw; };
  const put = (n, x, y, z, yaw, mode = 'stand') => { Object.assign(n, { x, y, z, mode, to: null, speed: 0 }); if (yaw !== undefined) n.yaw = yaw; };
  function draw(rig, mine) { Object.assign(me.outfit, OUTFITS.hero); for (const n of all) if (n.mode !== 'hidden') { if (n === me && mine) mine(n.pose); else rig.draw(n.pose, n.outfit, n.s, null); } }   // HM2: `me` is the player (belaying a bring-up): the rigged model
  // a rope end at a figure: its upper hand, then down to the device at the hip (as Nok's ropeEnd)
  function ropeEnd(n, out) { const p = n.pose; out[0].copy(p.lHand); out[1].copy(p.hips).addScaledVector(UP, 0.05).addScaledVector(t.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)), 0.14); return 2; }
  return { nok, pim, me, all, update, draw, put, walkTo, ropeEnd };
}
