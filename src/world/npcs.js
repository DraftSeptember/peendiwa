// Nok (camp) and Uncle Daeng (hammock by the sea): idle poses through the shared rig, "..." bubble within range,
// tap / E advances typed-on dialogue that reacts to ticks. Daeng's errand completes when he is spoken to after any tick.
import * as THREE from 'three';
import { C } from '../config.js';
import { newPose, ik2 } from '../char/rig.js';
import { walkPose } from '../char/walk.js';
import { groundHeight } from './terrain.js';
import { addCollider, colliders, resolve } from './colliders.js';
import { OUTFITS } from '../char/rig.js';
import { toon } from '../render/toon.js';
import { makeBubble } from '../ui/bubble.js';
import { modes } from '../core/modes.js';
import { load, save, getTicks } from '../core/save.js';
import { NPCS, talking } from '../data/dialogue.js';
import { t as tr, pname } from '../data/lang.js';
import { forecast, feelOf, SLOTS } from './conditions.js';
import { damp } from '../core/ease.js';

export const NPC_RANGE = 2.2, HEAD_UP = 0.08; // bubble tail tip sits on the hat brim, this far above the head joint
const UP = new THREE.Vector3(0, 1, 0), f = new THREE.Vector3(), r = new THREE.Vector3(), t = new THREE.Vector3(), pole = new THREE.Vector3();
export const OUT = {
  nok: { skin: '#8d5a3b', top: '#f4ecd8', pants: '#3b4f86', hat: '#d9683c', bag: '#f2b441', hair: '#26312f', noHat: true },
  daeng: { skin: '#a56f4a', top: '#e8d9a8', pants: '#2d6a78', hat: '#d8b86a', bag: '#8a6f55', hair: '#d8d8d0', brim: 1.7, beard: '#e4e4dc' },
};
// L1: Nok belays at the foot of the first lead wall: out from the face and to one side, clear of the pad, her talk range not reaching the wall's marker
const NOK = (() => { const b = C.leadWalls[0], f = [Math.sin(b.yaw), Math.cos(b.yaw)], r = [f[1], -f[0]], out = b.d / 2 + 1.5, side = -2.35; const x = b.pos[0] + f[0] * out + r[0] * side, z = b.pos[1] + f[1] * out + r[1] * side; return { x, z, yaw: Math.atan2(b.pos[0] - x, b.pos[1] - z), wall: b.id }; })();
// N5: where Nok belays on the island. Pure data: the zone's colliders (circles {x, z, r}) only keep her off the rock. wallSpot: a lead wall of C.leadWalls shape ({pos, yaw, d}); routeSpot: a lead route of a face (world/gen/leadFaces.js)
const clear = (list, x, z, rad) => { for (let it = 0; it < 3; it++) for (const c of list) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + rad; if (d < m) { if (d > 1e-6) { x += dx * (m - d) / d; z += dz * (m - d) / d; } else x += m; } } return [x, z]; };
export function wallSpot(b, list = []) { const f = [Math.sin(b.yaw), Math.cos(b.yaw)], r = [f[1], -f[0]], out = b.d / 2 + 1.5, side = -2.35, [x, z] = clear(list, b.pos[0] + f[0] * out + r[0] * side, b.pos[1] + f[1] * out + r[1] * side, 0.35); return { wall: b.id, x, z, yaw: Math.atan2(b.pos[0] - x, b.pos[1] - z) }; }
export function routeSpot(f, r, list = []) {   // B3: beside the marker on her side; where the ground there drops or rises over 1 m (c5: a 63 deg bank), nearer in or on the other side
  const side = f.side || Math.sign(r.u0) || 1, at = k => clear(list, r.marker.x + f.fz * k - f.fx * 0.3, r.marker.z - f.fx * k - f.fz * 0.3, 0.35), level = ([x, z]) => Math.abs(groundHeight(x, z) - r.marker.y) < 1;
  const [x, z] = [2.5, -2.5, 1.7, -1.7].map(k => at(k * side)).find(level) ?? at(2.5 * side);
  return { wall: r.id, x, z, yaw: Math.atan2(r.marker.x - f.fx * 2 - x, r.marker.z - f.fz * 2 - z) };
}
// L1b: she walks to belay at other routes. A way between two spots: out to the open ring of the valley (radius 29), round it, and in again
function way(from, to) {
  if (Math.hypot(to.x - from.x, to.z - from.z) < 9) return [[to.x, to.z]];
  const [cx, cz] = C.world.center, ang = p => Math.atan2(p.z - cz, p.x - cx), rad = p => Math.min(29, Math.hypot(p.x - cx, p.z - cz)), a = ang(from), d = Math.atan2(Math.sin(ang(to) - a), Math.cos(ang(to) - a)), n = Math.ceil(Math.abs(d) / 0.3), out = [];
  for (let i = 0; i <= n; i++) { const k = n ? i / n : 0, q = a + d * k, r = rad(from) + (rad(to) - rad(from)) * k; out.push([cx + Math.cos(q) * r, cz + Math.sin(q) * r]); }
  out.push([to.x, to.z]); return out;
}
const DAENG = { x: 3.2, z: 18 }; // open sand, no tree or palm within 3.6 m

export const ticksDone = () => Object.keys(getTicks()).filter(id => C.boulders.some(b => b.id === id)).length;
export const tickState = () => { const n = ticksDone(); return n === 0 ? 'none' : n >= C.boulders.length ? 'all' : 'some'; };
function nextProblem() { const tk = getTicks(), b = ['easy', 'mid', 'hard'].map(id => C.boulders.find(q => q.id === id)).find(q => q && !tk[q.id]); return b ? `${pname(b)} (${b.grade})` : tr('nextAny'); }   // F2: the Thai name in Thai
export const questDone = () => load().quest?.daeng === 'done';
function completeQuest() { const s = load(); s.quest = { ...(s.quest && typeof s.quest === 'object' ? s.quest : {}), daeng: 'done' }; save(s); }

// W1: Nok reads the sky: how this slot feels, and the next sticky one among the three to come
export function forecastLine() {
  const F = forecast(), name = q => SLOTS[q.slot], when = q => tr('nokWhen')[q.day === F.now.day ? 'today' : 'tomorrow'][name(q)];
  const why = q => tr('nokWhy')[q.wind === 'offshore' ? 'land' : q.temp <= C.cond.cool ? 'cool' : 'dry'];
  return `${tr('nokNow', tr('nokSlot')[name(F.now)], tr('nokFeel')[feelOf(F.now.f)])} ${F.good ? tr('nokGood', when(F.good), why(F.good)) : tr('nokNone', when(F.best))}`;
}

function hammock() {
  const g = new THREE.Group(), gh = (x, z) => groundHeight(x, z), cx = DAENG.x, cz = DAENG.z, hw = 1.55, yc = gh(cx, cz) + 0.5, yTop = gh(cx, cz) + 1.75;
  const post = (x) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 2.0, 6), toon('#8a6f55')); m.position.set(x, gh(x, cz) + 0.95, cz); m.rotation.z = (x < cx ? 1 : -1) * 0.06; m.castShadow = true; g.add(m); addCollider(x, cz, 0.22, 2); };
  post(cx - hw - 0.1); post(cx + hw + 0.1);
  // cloth: striped strip with a sag
  const cols = ['#d9683c', '#f4ecd8', '#f2b441', '#f4ecd8', '#d9683c'].map(h => new THREE.Color(h)), N = 14, pos = [], col = [], w = 0.66;
  const P = (u, v) => [cx + u * hw, yc + (yTop - 0.15 - yc) * u * u + Math.abs(v) * 0.1 * (1 - u * u), cz + v];
  for (let i = 0; i < N; i++) for (let s = 0; s < 5; s++) {
    const u0 = -1 + 2 * i / N, u1 = -1 + 2 * (i + 1) / N, v0 = -w + 2 * w * s / 5, v1 = -w + 2 * w * (s + 1) / 5;
    const a = P(u0, v0), b = P(u1, v0), c = P(u1, v1), d = P(u0, v1);
    for (const q of [a, b, c, a, c, d]) { pos.push(...q); col.push(cols[s].r, cols[s].g, cols[s].b); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, toon('vc', { side: THREE.DoubleSide })); cloth.castShadow = true; cloth.receiveShadow = true; g.add(cloth);
  addCollider(cx, cz, 0.55, 1);
  return g;
}

// N5: on the island Nok stands at the Canopy Crags and nobody else is here: opts = { home: {wall, x, z, yaw} (her first spot), colliders: the zone's list her body is added to }
export function createNpcs(camera, hero, opts = {}) {
  let belay = false; const isl = !!opts.home;
  const group = new THREE.Group(); if (!isl) group.add(hammock());
  const mk = (id, x, z, yaw, seed, s) => {
    const o = { id, x, z, yaw, s, outfit: OUT[id], pose: newPose(), range: NPC_RANGE, talking: false, line: 0, lines: [], cool: 0, dist: 99, y: groundHeight(x, z), t: Math.random() * 6 };
    o.bubble = makeBubble(NPCS[id].idle, { seed, maxWidth: 270, onClick: () => advance(o) });
    o.bubble.el.classList.add('npcb'); o.bubble.el.dataset.npc = id; if (isl) { o.col = { x, z, r: 0.35, h: 2 }; opts.colliders.push(o.col); } else addCollider(x, z, 0.35);
    return o;
  };
  const home = opts.home ?? NOK, nok = mk('nok', home.x, home.z, home.yaw, 21, 0.92); let nokCol = isl ? nok.col : colliders.at(-1);
  const list = isl ? [nok] : [nok, mk('daeng', DAENG.x, DAENG.z, Math.PI, 33, 1.12)];
  const byId = Object.fromEntries(list.map(n => [n.id, n]));
  // L1b: where she belays: her own spot at the Camp Pillar (null) or a spot {wall, x, z, yaw} at another route; she walks there
  let spot = home, path = [], phase = 0, stuck = 0, speed = 0;
  const put = (x, z) => { nok.x = x; nok.z = z; nok.y = groundHeight(x, z); nokCol.x = x; nokCol.z = z; };
  const remaining = () => path.reduce((s, p, i) => s + Math.hypot(p[0] - (path[i - 1]?.[0] ?? nok.x), p[1] - (path[i - 1]?.[1] ?? nok.z)), 0);
  function belayAt(to) { to ||= away ? away.wait : home; if (to.wall === spot.wall) return; spot = to; if (nok.talking) close(nok); path = away || isl ? [[spot.x, spot.z]] : way(nok, spot); stuck = 0; }
  // L6: Nok comes along into a sector with roof lines: she waits near them at `wait` {x, z, yaw} and walks to belay; visit(null) puts her back where she was in the camp.
  // Call visit(wait) after the sector's ground and colliders are set.
  let away = null, haul = 0;
  function visit(wait) {
    if (away) { const h = away.home; away = null; nokCol = h.col; spot = h.spot; path = h.path; nok.x = h.x; nok.z = h.z; nok.y = h.y; nok.yaw = h.yaw; nokCol.x = h.x; nokCol.z = h.z; }
    if (!wait) return;
    const w = { wall: 'wait', ...wait }; away = { wait: w, home: { x: nok.x, y: nok.y, z: nok.z, yaw: nok.yaw, spot, path, col: nokCol } };
    spot = w; path = []; addCollider(w.x, w.z, 0.35); nokCol = colliders.at(-1); put(w.x, w.z); nok.yaw = w.yaw;
  }
  const here = n => !away || n === nok;
  // B1: while you belay her, the figure at the belay spot is you (the climber's body is Nok: climb/belay.js). standIn({x, z, yaw}) / standIn(null) puts her back.
  let stand = null; const gear = { ...OUTFITS.hero, look: new THREE.Vector3() };
  function standIn(q) {
    if (!q) { if (!stand) return; const h = stand.home; stand = null; put(h.x, h.z); nok.y = h.y; nok.yaw = h.yaw; nok.outfit = OUT.nok; nok.s = 0.92; return; }
    if (nok.talking) close(nok); nok.bubble.show(false); Object.assign(gear, OUTFITS.hero);   // CC1: you as you look now
    stand = { home: { x: nok.x, y: nok.y, z: nok.z, yaw: nok.yaw }, hop: 9, step: 9, lift: 0, liftT: 9, yaw: q.yaw }; path = []; speed = 0; put(q.x, q.z); nok.yaw = q.yaw; nok.outfit = gear; nok.s = 1;
  }
  // rise for `a` s, hold `b` s, back in `c` s: 0..1
  const env = (t, a, b, c) => { const s = x => x * x * (3 - 2 * x); return t < a ? s(t / a) : t < a + b ? 1 : t < a + b + c ? 1 - s((t - a - b) / c) : 0; };
  // you on belay: the same hands as hers, your eyes up the line, a little hop on a soft catch
  function poseStand(dt, tm) {
    belay = true; poseNok(nok, tm); const p = nok.pose; stand.hop += dt;
    if (stand.work) {   // B1b: giving rope the hands feed it forward, taking in they pull down hand over hand
      f.set(Math.sin(nok.yaw), 0, Math.cos(nok.yaw));
      for (const [j, el, ph] of [['lHand', 'lEl', 0], ['rHand', 'rEl', Math.PI]]) { const a = Math.sin(tm * 9 + ph); t.copy(f).multiplyScalar(0.09 * a * (stand.work > 0 ? 1 : 0.3)).addScaledVector(UP, a * (stand.work > 0 ? 0.04 : 0.14)); p[j].add(t); p[el].addScaledVector(t, 0.5); }
    }
    const y = stand.hop < 0.55 ? 0.24 * Math.sin(Math.PI * stand.hop / 0.55) : 0;
    if (y) for (const j in p) p[j].y += y * (j === 'lFoot' || j === 'rFoot' ? 0.8 : 1);
    // M1: a soft catch is a step in to the wall and back; a long fall pulls you up off your feet (and a little in), then sets you down
    stand.step += dt; stand.liftT += dt;
    const si = C.belay.step * env(stand.step, 0.2, 0.55, 0.7), up = stand.lift * env(stand.liftT, 0.18, 0.2, 0.45), fwd = si + up * 0.5;
    if (fwd || up) { f.set(Math.sin(nok.yaw), 0, Math.cos(nok.yaw)).multiplyScalar(fwd); f.y = up; for (const j in p) p[j].add(f); }
    gear.look.set(Math.sin(nok.yaw), 0.75, Math.cos(nok.yaw)).normalize();
  }
  // bring her to within `left` m of the spot (a climb starting while she is far off)
  function hurry(left) {
    if (remaining() <= left) return;
    const dx = nok.x - spot.x, dz = nok.z - spot.z, k = Math.min(1, left / Math.hypot(dx, dz)); put(spot.x + dx * k, spot.z + dz * k); path = [[spot.x, spot.z]];
  }
  function walk(dt) {
    speed = 0; if (!path.length) return;
    const v = C.climb.lead.near.nokSpeed, [tx, tz] = path[0], dx = tx - nok.x, dz = tz - nok.z, d = Math.hypot(dx, dz), m = Math.min(d, v * dt), last = path.length === 1;
    if (d < (last ? 0.05 : 0.8)) { path.shift(); if (last) put(tx, tz); return; }
    nokCol.x = nokCol.z = 999;   // she does not push against herself
    const [x, z] = last && d < 0.6 ? [nok.x + dx / d * m, nok.z + dz / d * m] : resolve(nok.x + dx / d * m, nok.z + dz / d * m, 0.3), made = d - Math.hypot(tx - x, tz - z);
    stuck = made < m * 0.3 ? stuck + dt : 0; put(x, z); if (stuck > 0.5) { const k = Math.min(1, 1.5 / d); put(nok.x + dx * k, nok.z + dz * k); stuck = 0; }   // caught on something: a step past it
    const want = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(want - nok.yaw), Math.cos(want - nok.yaw)); nok.yaw += turn * damp(10, dt);
    speed = v; phase += m / 2.4 * Math.PI * 2;
  }

  function lines(n) {
    const out = NPCS[n.id].lines[tickState()].map(l => l.replace('{next}', nextProblem()));
    if (n.id === 'nok') out.splice(tickState() === 'none' ? 2 : 0, 0, forecastLine());   // after she has said hello, on a first meeting
    talking[n.id] = out; return out;
  }
  function close(n) { n.talking = false; n.line = 0; n.cool = 1.2; n.bubble.show(false); }
  function advance(n) {
    if (modes.mode !== 'walk' || modes.uiOpen || n.dist > n.range) return;
    if (!n.talking) { n.lines = lines(n); n.line = 0; n.talking = true; if (n.id === 'daeng' && ticksDone() > 0) completeQuest(); n.bubble.say(n.lines[0]); return; }
    if (n.bubble.typing) { n.bubble.skip(); return; }
    n.line++; if (n.line >= n.lines.length) close(n); else n.bubble.say(n.lines[n.line]);
  }
  const nearest = () => list.filter(n => n.dist <= n.range).sort((a, b) => a.dist - b.dist)[0];
  function key(code) { if (code === 'KeyE') { const n = nearest(); if (n) advance(n); } }

  function poseNok(n, tm) {
    walkPose({ x: n.x, y: n.y, z: n.z, yaw: n.yaw, phase, speed, t: tm }, n.pose); if (speed) return;
    // right hand dips into the chalk bag now and then
    const p = n.pose; f.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)); r.set(-f.z, 0, f.x);
    const k = Math.max(0, Math.sin(tm * 0.9)) ** 3; if (belay) {   // L1: both hands on the rope, watching the climber
      for (const [h, el, sh, up, fw] of [['lHand', 'lEl', 'lSh', 0.02, 0.28], ['rHand', 'rEl', 'rSh', -0.3, 0.2]]) { t.copy(p.hips).addScaledVector(UP, 0.22 + up).addScaledVector(f, fw); p[h].copy(t); pole.copy(f).multiplyScalar(-0.4).addScaledVector(r, h === 'rHand' ? -0.6 : 0.6); ik2(p[sh], t, 0.28, 0.26, pole, p[el]); }
      p.head.addScaledVector(f, -0.05).addScaledVector(UP, 0.015);
      if (haul > 0) {   // L6: leaning back, hand over hand, swinging the climber across
        for (const [j, ph] of [['lHand', 0], ['rHand', Math.PI]]) p[j].addScaledVector(UP, Math.sin(tm * 9 + ph) * 0.16 * haul).addScaledVector(f, Math.cos(tm * 9 + ph) * 0.07 * haul);
        for (const j of ['chest', 'neck', 'head', 'lSh', 'rSh', 'lEl', 'rEl', 'lHand', 'rHand']) p[j].addScaledVector(f, -0.2 * haul);
      }
    } else if (k > 0.02) {
      t.copy(p.rSh).addScaledVector(UP, -0.5 + 0.38 * k).addScaledVector(f, 0.1 + 0.2 * k).addScaledVector(r, -0.08 * k); p.rHand.copy(t);
      pole.copy(f).multiplyScalar(-0.4).addScaledVector(r, -0.6); ik2(p.rSh, t, 0.28, 0.26, pole, p.rEl);
    }
  }
  function poseDaeng(n, tm) {
    const p = n.pose; f.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)); r.set(-f.z, 0, f.x);
    const sway = Math.sin(tm * 0.8) * 0.02, br = Math.sin(tm * 1.6) * 0.008, hy = groundHeight(n.x, n.z) + 0.5 + 0.17;
    p.hips.set(n.x, hy + sway * 0.5, n.z);
    p.tail.copy(p.hips).addScaledVector(f, -0.22).addScaledVector(UP, 0.05);
    p.chest.copy(p.hips).addScaledVector(UP, 0.4 + br).addScaledVector(f, -0.1);
    p.neck.copy(p.chest).addScaledVector(UP, 0.17).addScaledVector(f, -0.03);
    p.head.copy(p.neck).addScaledVector(UP, 0.16).addScaledVector(f, 0.05).addScaledVector(r, Math.sin(tm * 0.4) * 0.03);
    for (const k of ['l', 'r']) {
      const sd = k === 'l' ? 1 : -1, hip = t.copy(p.hips).addScaledVector(r, sd * 0.1), kick = k === 'r' ? Math.max(0, Math.sin(tm * 1.1)) * 0.18 : 0;
      p[k + 'Knee'].copy(hip).addScaledVector(f, 0.4).addScaledVector(UP, 0.06 + kick * 0.3).addScaledVector(r, sd * 0.05);
      p[k + 'Foot'].copy(hip).addScaledVector(f, 0.58 + kick * 0.3).addScaledVector(UP, -0.34 + kick).addScaledVector(r, sd * 0.07);
      const sh = p[k + 'Sh'].copy(p.chest).addScaledVector(r, sd * 0.2).addScaledVector(UP, -0.07);
      const tgt = k === 'l' ? new THREE.Vector3().copy(p.chest).addScaledVector(f, 0.22).addScaledVector(UP, -0.16).addScaledVector(r, 0.06)
        : new THREE.Vector3().copy(p.head).addScaledVector(f, -0.16).addScaledVector(r, -0.13).addScaledVector(UP, -0.02);
      p[k + 'Hand'].copy(tgt); pole.copy(f).multiplyScalar(-0.3).addScaledVector(r, sd * 0.7).addScaledVector(UP, -0.2); ik2(sh, tgt, 0.28, 0.26, pole, p[k + 'El']);
    }
  }

  const head = new THREE.Vector3();
  function update(dt, tm) {
    const walking = modes.mode === 'walk' && !modes.uiOpen;
    for (const n of list) {
      if (!here(n)) continue;
      if (n === nok && stand) { poseStand(dt, tm); continue; }
      n.dist = Math.hypot(hero.s.x - n.x, hero.s.z - n.z);
      if (n.id === 'nok') { // turns to look at you when you are near
        walk(dt); belay = modes.mode !== 'walk' && modes.lastProblem === spot.wall && !speed;
        if (!speed) { const want = !belay && n.dist < 6 ? Math.atan2(hero.s.x - n.x, hero.s.z - n.z) : spot.yaw; let d = want - n.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); n.yaw += d * damp(4, dt); }
      }
      (n.id === 'nok' ? poseNok : poseDaeng)(n, tm);
      n.cool = Math.max(0, n.cool - dt);
      const near = walking && n.dist <= n.range && !(n === nok && speed);
      if (!near) { if (n.talking) close(n); n.cool = 0; n.bubble.show(false); continue; }
      if (!n.talking) { if (n.cool > 0) { n.bubble.show(false); continue; } n.bubble.set(NPCS[n.id].idle); }
      n.bubble.show(true); n.bubble.tick(dt);
      head.copy(n.pose.head).addScaledVector(UP, HEAD_UP); n.bubble.place(head, camera);
    }
  }
  function draw(rig, mine = null) { for (const n of list) if (here(n)) { if (n === nok && stand && mine) mine(n.pose); else rig.draw(n.pose, n.outfit, n.s, null); } }   // HM2: while you belay, the figure at the belay spot is the player: `mine` draws it as the rigged model
  function hide() { for (const n of list) { if (n.talking) close(n); n.cool = 0; n.dist = 99; n.bubble.show(false); } } // the player left the hub
  // the rope's far end: her upper hand, then down to the belay device at her hip
  function ropeEnd(out) { const p = byId.nok.pose; out[0].copy(p.lHand); out[1].copy(p.hips).addScaledVector(UP, 0.05).addScaledVector(t.set(Math.sin(byId.nok.yaw), 0, Math.cos(byId.nok.yaw)), 0.14); return 2; }
  return { group, list, byId, ropeEnd, update, draw, key, advance, nearest, hide, belayAt, hurry, visit, haul: k => { haul = k; }, standIn, hop: () => { if (stand) stand.hop = 0; }, stepIn: () => { if (stand) stand.step = stand.hop = 0; }, yank: h => { if (stand) { stand.lift = h; stand.liftT = 0; } }, work: k => { if (stand) stand.work = k; }, outfit: OUT.nok, get standing() { return !!stand; }, get nokSpot() { return { wall: spot.wall, x: spot.x, z: spot.z, left: remaining() }; } };
}

// N15: Fah, a climber friend from the camp board. Pin a plan on a board (a route and a time) and she answers "I'll come!"; at that time she stands at the route's foot, waves,
// and cheers your send (world/board.js moves her and says what). A pure figure drawn through the shared rig, as Nok is; no talk of her own.
const FAH = { skin: '#a8714c', top: '#f2b441', pants: '#2d6a78', hat: '#7f5fb8', bag: '#e8743b', hair: '#26312f' };
export function createFriend(camera, hero) {
  const n = { id: 'fah', outfit: FAH, s: 0.95, pose: newPose(), x: 0, y: 0, z: 0, yaw: 0, on: false, sayT: 0, wave: 0 }, hd = new THREE.Vector3();
  const bubble = makeBubble('', { seed: 47, maxWidth: 260 }); bubble.el.classList.add('npcb', 'fahb');   // (no data-npc: that names a dialogue.js NPC)
  return {
    n, bubble,
    put(x, z, yaw) { Object.assign(n, { x, z, y: groundHeight(x, z), yaw, on: true }); },
    hide() { n.on = false; n.sayT = 0; bubble.show(false); },
    say(html, sec = 6, wave = 2) { bubble.set(`<div class="t1">${html}</div>`); n.sayT = sec; n.wave = wave; },
    update(dt, tm) {
      if (!n.on) return;
      const d = Math.hypot(hero.s.x - n.x, hero.s.z - n.z), want = d < 9 ? Math.atan2(hero.s.x - n.x, hero.s.z - n.z) : n.yaw; let a = want - n.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); n.yaw += a * damp(3, dt);
      walkPose({ x: n.x, y: n.y, z: n.z, yaw: n.yaw, phase: 0, speed: 0, t: tm }, n.pose);
      if (n.wave > 0) { n.wave -= dt; const p = n.pose; p.rHand.copy(p.rSh).addScaledVector(UP, 0.5); p.rHand.x += Math.sin(tm * 9) * 0.12; p.rEl.copy(p.rSh).lerp(p.rHand, 0.5); p.rEl.y -= 0.04; }
      n.sayT = Math.max(0, n.sayT - dt); const show = n.sayT > 0 && modes.mode === 'walk' && !modes.uiOpen && d < 40;
      bubble.show(show); if (show) { bubble.tick(dt); hd.copy(n.pose.head).addScaledVector(UP, HEAD_UP); bubble.place(hd, camera); }
    },
    draw(rig) { if (n.on) rig.draw(n.pose, n.outfit, n.s, null); },
  };
}

// ---- N12: people who share the plaza (world/plaza.js moves them; these only make, walk and pose them). gh: the island's ground height.
// A person: { id, outfit, s, x, y, z, yaw, pose, path: [[x, z] ...], speed, phase, act: 'stand' | 'sit' | 'chat' | 'climb' | 'crouch', wall (climb), cy (climb: hips over the ground) }
export function makePerson(id, outfit, s, x, z, yaw, gh) { return { id, outfit, s, x, z, y: gh(x, z), yaw, pose: newPose(), path: [], speed: 0, phase: 0, t: Math.random() * 6, act: 'stand', wall: null, cy: 0, seat: 0.48 }; }
// one step along the path; true once at its end
export function walkPath(n, dt, gh, speed = 1.35) {
  n.speed = 0; if (!n.path.length) return true;
  const [tx, tz] = n.path[0], dx = tx - n.x, dz = tz - n.z, d = Math.hypot(dx, dz), m = Math.min(d, speed * dt);
  if (d < 0.06) { n.path.shift(); return !n.path.length; }
  n.x += dx / d * m; n.z += dz / d * m; n.y = gh(n.x, n.z);
  const want = Math.atan2(dx, dz); n.yaw += Math.atan2(Math.sin(want - n.yaw), Math.cos(want - n.yaw)) * damp(8, dt);
  n.speed = speed; n.phase += m / 1.7 * Math.PI * 2; return false;
}
export function turnPerson(n, yaw, dt, rate = 5) { n.yaw += Math.atan2(Math.sin(yaw - n.yaw), Math.cos(yaw - n.yaw)) * damp(rate, dt); }
const P_ = new THREE.Vector3(), Q_ = new THREE.Vector3();
export function posePerson(n, tm) {
  walkPose({ x: n.x, y: n.y, z: n.z, yaw: n.yaw, phase: n.phase, speed: n.speed, t: tm + n.t }, n.pose);
  if (n.speed) return;
  const p = n.pose; f.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)); r.set(-f.z, 0, f.x);
  if (n.act === 'sit' || n.act === 'crouch') {   // on a bench (seat height n.seat), hands on the knees; crouch: low on a pad after a drop
    const sy = n.act === 'sit' ? n.seat : 0.32, hy = n.y + sy + 0.05;
    p.hips.set(n.x, hy, n.z); p.tail.copy(p.hips).addScaledVector(f, -0.2).addScaledVector(UP, 0.04);
    p.chest.copy(p.hips).addScaledVector(UP, 0.4).addScaledVector(f, n.act === 'crouch' ? 0.12 : 0.02); p.neck.copy(p.chest).addScaledVector(UP, 0.17); p.head.copy(p.neck).addScaledVector(UP, 0.16).addScaledVector(f, 0.03);
    for (const [k, sd] of [['l', 1], ['r', -1]]) {
      const hip = P_.copy(p.hips).addScaledVector(r, sd * 0.1);
      p[k + 'Knee'].copy(hip).addScaledVector(f, 0.42).addScaledVector(r, sd * 0.04); p[k + 'Foot'].copy(p[k + 'Knee']).addScaledVector(UP, -(sy + 0.02)).addScaledVector(f, 0.06); p[k + 'Foot'].y = Math.max(p[k + 'Foot'].y, n.y + 0.04);
      p[k + 'Sh'].copy(p.chest).addScaledVector(r, sd * 0.19).addScaledVector(UP, -0.07);
      Q_.copy(p[k + 'Knee']).addScaledVector(UP, 0.08).addScaledVector(f, -0.05); p[k + 'Hand'].copy(Q_);
      pole.copy(f).multiplyScalar(-0.3).addScaledVector(r, sd * 0.7); ik2(p[k + 'Sh'], Q_, 0.28, 0.26, pole, p[k + 'El']);
    }
  } else if (n.act === 'chat') {   // the right hand talks
    const k = 0.5 + 0.5 * Math.sin(tm * 2.3 + n.t), w = Math.sin(tm * 7 + n.t) * 0.05;
    t.copy(p.chest).addScaledVector(f, 0.28).addScaledVector(r, -0.12).addScaledVector(UP, -0.1 + 0.14 * k + w); p.rHand.copy(t);
    pole.copy(f).multiplyScalar(-0.3).addScaledVector(r, -0.7).addScaledVector(UP, -0.4); ik2(p.rSh, t, 0.28, 0.26, pole, p.rEl);
  } else if (n.act === 'climb' && n.wall) climbPerson(n, tm);
}
// on a boulder face: w = { x, z (the face at the ground), nx, nz (out of the face), y (the ground at the face) }; n.cy hips over the ground, n.reach the move's phase
function climbPerson(n, tm) {
  const p = n.pose, w = n.wall, ph = n.reach ?? 0; f.set(-w.nx, 0, -w.nz); r.set(-f.z, 0, f.x);
  P_.set(w.x + w.nx * 0.42, w.y + n.cy, w.z + w.nz * 0.42); p.hips.copy(P_); p.tail.copy(P_).addScaledVector(f, -0.18);
  p.chest.copy(P_).addScaledVector(UP, 0.4).addScaledVector(f, 0.08); p.neck.copy(p.chest).addScaledVector(UP, 0.17); p.head.copy(p.neck).addScaledVector(UP, 0.15).addScaledVector(f, -0.04);
  for (const [k, sd, o] of [['l', 1, 0], ['r', -1, Math.PI]]) {
    const s = Math.sin(ph + o);
    p[k + 'Sh'].copy(p.chest).addScaledVector(r, sd * 0.19).addScaledVector(UP, -0.06);
    Q_.copy(P_).addScaledVector(UP, 0.78 + 0.16 * s).addScaledVector(r, sd * 0.3).addScaledVector(f, 0.3); p[k + 'Hand'].copy(Q_);
    pole.copy(f).multiplyScalar(-0.5).addScaledVector(r, sd * 0.6).addScaledVector(UP, -0.4); ik2(p[k + 'Sh'], Q_, 0.28, 0.26, pole, p[k + 'El']);
    p[k + 'Knee'].copy(P_).addScaledVector(r, sd * 0.24).addScaledVector(UP, -0.22 + 0.08 * s).addScaledVector(f, 0.12);
    p[k + 'Foot'].copy(P_).addScaledVector(r, sd * 0.17).addScaledVector(UP, -0.7 + 0.12 * s).addScaledVector(f, 0.3);
  }
}
