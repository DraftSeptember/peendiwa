// N12: fist bump and cheer (owner: "fist bump to greet, or cheer someone up while another player or character is climbing"). A lazy chunk with world/plaza.js.
// - Fist bump: walk up to someone (the plaza's four, Nok at the Crags) and press F or the pill. O3: the two walk in until they stand SOC.gap apart (a seated one stays put), then
//   both fists go out, at the arm's own length, and meet in the middle (char/rig.js bumpPose), a spark where they touch,
//   a line back (EN/TH). The first bump with each one makes them a friend (save `friends` {id: date}; the journal's Climber page lists them).
// - Cheer: when someone climbs within 25 m (Nok on belay at the Crags, the Monolith group on their pitches, Nok's deep water laps, a plaza climber on the plaza boulder),
//   the pill "Cheer" or H: arms up (rig.js cheerPose) and a word, a sparkle round the climber, a thank-you, and they hold on longer on that try
//   (the fall that was coming does not come, the pump eases; the group, who never fall, find a burst of pace). The deep water cheer keeps its own pill and key (climb/dws.js): this adds the rest.
import * as THREE from 'three';
import { createPlaza } from './plaza.js';
import { bumpPose, cheerPose, armLens, keepArms } from '../char/rig.js';
import { walkPose } from '../char/walk.js';
import { posePerson } from './npcs.js';
import { resolve } from './colliders.js';
import { C } from '../config.js';
import { makeBubble } from '../ui/bubble.js';
import { inkEl } from '../ui/ink.js';
import { dock } from '../ui/theme.js';
import { t, onLang } from '../data/lang.js';
import { load, save } from '../core/save.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)
import { damp } from '../core/ease.js';

export const SOC = { bumpR: 2.4, gap: 0.8, walkV: 1.3, walkMax: 2.5, bumpSec: 1.25, meet: 0.36, busy: 1.0, cheerR: 25, cheerSec: 1.5, thanksAt: 0.9, thanksSec: 1.9, cool: 1.6, pump: 30, groupPace: 1.6, groupSec: 6, noteSec: 3.2 };
const UP = new THREE.Vector3(0, 1, 0), today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const FRIENDS = ['mali', 'tong', 'ploy', 'ken', 'nok'];
export function getFriends() { const f = load().friends; const out = {}; if (f && typeof f === 'object' && !Array.isArray(f)) for (const id of FRIENDS) if (typeof f[id] === 'string' && /^\d{4}-\d\d-\d\d$/.test(f[id])) out[id] = f[id]; return out; }

export function createSocial(env) {
  const { scene, camera, hero, rig, modes, input, npcs, belay, climb, dws } = env;
  const plaza = createPlaza(env);
  const S = { bump: null, cheer: null, cool: 0, near: null, target: null, bumps: 0, cheers: 0, log: [], boosted: new Set(), groupT: 0, groupBase: 1, dwsCheer: 0, time: 0 };

  // ---- the sparkle: one instanced mesh of small stars, pooled
  const N = 48, fx = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), N), M = new THREE.Matrix4(), col = new THREE.Color();
  fx.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); fx.frustumCulled = false; fx.visible = false; fx.name = 'social-sparkle'; fx.renderOrder = 4; scene.add(fx);
  const parts = Array.from({ length: N }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1 })); let pi = 0;
  function burst(at, n, hexes, speed = 1.6, life = 0.8, size = 1) {
    const far = Math.max(1, camera.position.distanceTo(at) / 7); speed *= Math.sqrt(far);   // far off (the boat, the Monolith) the stars are bigger, so they still read
    for (let i = 0; i < n; i++) {
      const q = parts[pi = (pi + 1) % N], a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 - 0.2;
      q.p.copy(at); q.v.set(Math.cos(a) * Math.cos(e), Math.sin(e) + 0.4, Math.sin(a) * Math.cos(e)).multiplyScalar(speed * (0.5 + Math.random() * 0.6)); q.life = q.max = life * (0.7 + Math.random() * 0.5); q.s = size * far;
      fx.setColorAt(parts.indexOf(q), col.set(hexes[i % hexes.length]));
    }
    fx.instanceColor.needsUpdate = true; S.bursts = (S.bursts | 0) + 1;
  }
  function fxUpdate(dt) {
    let live = 0;
    parts.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt; q.v.y -= 1.4 * dt; q.p.addScaledVector(q.v, dt); }
      const k = q.life > 0 ? Math.sin(Math.PI * q.life / q.max) * q.s : 0; if (k > 0) live++;
      M.makeScale(k, k, k).setPosition(q.p); fx.setMatrixAt(i, M);
    });
    fx.instanceMatrix.needsUpdate = true; fx.visible = live > 0; S.sparkling = live;
  }

  // ---- the pills, the words, the note
  const touch = matchMedia('(pointer: coarse)').matches, pv = new THREE.Vector3();
  const pill = (k, fn, seed) => { const b = makeBubble('', { fill: '#f2b441', onClick: fn, seed }); b.el.classList.add('socpill'); b.el.dataset.k = k; return { b, html: '' }; };
  const pills = { bump: pill('bump', () => bump(), 401), cheer: pill('cheer', () => cheer(), 402) };
  const showPill = (q, text, key, at) => { const h = `<div class="t1">${text}${touch ? '' : `<span class="key">${key}</span>`}</div>`; if (q.html !== h) { q.b.set(h); q.html = h; } q.b.show(true); q.b.place(pv.copy(at), camera); };
  const word = makeBubble('', { seed: 403 }), thanks = makeBubble('', { seed: 404 }), reply = makeBubble('', { seed: 405 });
  [word, thanks, reply].forEach((b, i) => { b.el.classList.add('socsay'); b.el.dataset.k = ['word', 'thanks', 'reply'][i]; });
  const note = document.createElement('div'); note.id = 'friendnote'; note.className = 'inked'; note.setAttribute('role', 'status');
  note.style.cssText = 'display:none;padding:7px 16px 9px;pointer-events:none;font:700 16px system-ui,sans-serif;white-space:nowrap'; dock(note, 'tl', 2);
  let noteT = 0, noteF = null;
  const sayNote = f => { noteF = f; noteT = SOC.noteSec; note.textContent = f(); note.style.display = 'block'; inkEl(note, { r: 12, fill: '#f8f0da', seed: 177 }); };
  onLang(() => { pills.bump.html = pills.cheer.html = ''; if (noteT > 0 && noteF) note.textContent = noteF(); });
  const name = id => t('people')[id] ?? id;

  // ---- who is there
  const nokN = () => npcs?.byId?.nok;
  const nokFree = () => { const n = nokN(); return n && env.crags() && !belay.on && !npcs.standing && !(npcs.nokSpot.left > 0.05) && modes.mode === 'walk'; };
  function bumpables() {
    const out = plaza.people.filter(n => !n.hidden && !n.speed && (n.act === 'stand' || n.act === 'sit' || n.act === 'chat')).map(n => ({ id: n.id, kind: 'plaza', n, x: n.x, z: n.z, pose: n.pose }));
    if (nokFree()) { const n = nokN(); out.push({ id: 'nok', kind: 'nok', n, x: n.x, z: n.z, pose: n.pose }); }
    return out;
  }
  const P0 = new THREE.Vector3();
  function cheerables() {
    const out = [], hx = hero.s.x, hz = hero.s.z, within = (p, from = hero.s) => Math.hypot(p.x - from.x, p.z - from.z) <= SOC.cheerR;
    for (const n of plaza.people) if (n.act === 'climb' && n.plan?.act === 'climb' && n.phase2 === 'on' && !n.top && within(n.pose.chest)) out.push({ id: n.id, kind: 'plaza', key: `plaza:${n.id}:${n.lap}`, pos: n.pose.chest, n, boost: () => { n.willFall = false; } });
    const B = belay.on ? belay.debug?.B : null;
    const body = climb.nok?.pose ?? hero.pose;   // Nok climbs in the climber's own body (climb/climber.js S.nok)
    if (B && B.step === 'climb' && !B.fell && !B.slip && within(body.chest, npcs.byId.nok)) out.push({ id: 'nok', kind: 'belay', key: B, pos: body.chest, boost: () => { B.willFall = false; const s = climb.nok?.S; if (s) s.pump = Math.max(0, s.pump - SOC.pump); } });
    const pitch = env.pitch(), gs = pitch?.debug?.gs;
    if (gs && pitch.debug.live() && (gs.step === 'lead' || gs.step === 'second')) { const c = gs.step === 'lead' ? pitch.debug.G.pim : pitch.debug.G.nok; if (c.mode === 'climb' && within(c.pose.chest)) out.push({ id: c.id, kind: 'group', key: `group:${gs.laps}:${gs.k}:${gs.step}`, pos: c.pose.chest, boost: () => { if (S.groupT <= 0) S.groupBase = gs.speed; S.groupT = SOC.groupSec; gs.speed = S.groupBase * SOC.groupPace; } }); }
    if (dws?.st.mode === 'watch' && dws.npcOn && dws.npc.B) { const B2 = dws.npc.B; out.push({ id: 'nok', kind: 'dws', key: B2, pos: body.chest, own: true, boost: () => { B2.willFall = false; } }); }
    out.sort((a, b) => Math.hypot(a.pos.x - hx, a.pos.z - hz) - Math.hypot(b.pos.x - hx, b.pos.z - hz)); return out;
  }

  // ---- the fist bump
  const can = () => modes.mode === 'walk' && !modes.uiOpen && !S.bump && !hero.s.busy && !(dws?.on);
  function bump(who = S.near) {
    if (!who || !can()) return false;
    const yaw = Math.atan2(who.x - hero.s.x, who.z - hero.s.z), first = !getFriends()[who.id];
    S.bump = { who, t: 0, walk: 0, near: false, yaw, at: new THREE.Vector3(), met: false, first, said: false, phase: 0, heroL: armLens(hero.pose), otherL: armLens(who.n.pose) }; S.bumps++; S.log.push(['bump', who.id, first]);   // O3 heroL, otherL: both keep these arms
    if (who.kind === 'plaza') who.n.hold = true;
    if (first) { const s = load(), f = getFriends(); f[who.id] = today(); s.friends = f; save(s); }
    return true;
  }
  const env01 = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a))), ease = x => x * x * (3 - 2 * x);
  const bumpK = tt => ease(env01(tt, 0, SOC.meet)) * (1 - ease(env01(tt, SOC.meet + 0.4, SOC.bumpSec)));
  function bumpAt(b) {   // where the fists meet: between the two chests, a little low
    const hc = hero.pose.chest, oc = b.who.pose.chest; b.at.lerpVectors(hc, oc, 0.5); b.at.y = Math.min(hc.y, oc.y) + 0.02; return b.at;
  }
  // O3: the walk in. Each frame both close the gap to SOC.gap (the other one only when standing; the hero alone when they sit or the other is held up), at a walk.
  // The hero steps through resolve (the other's own circle stops them), the other one straight (the hero's circle is no collider). Then the bump's clock starts.
  const whoXZ = w => (w.n ? w.n : w);
  function walkIn(b, dt) {
    if (b.near) return 0; const o = whoXZ(b.who), dx = o.x - hero.s.x, dz = o.z - hero.s.z, d = Math.hypot(dx, dz); b.walk += dt;
    if (d <= SOC.gap + 0.02 || b.walk >= SOC.walkMax) { b.near = true; b.yaw = Math.atan2(dx, dz); return 0; }
    const both = b.who.kind === 'nok' || b.who.n?.act !== 'sit', m = Math.min(SOC.walkV * dt, (d - SOC.gap) / (both ? 2 : 1)), ux = dx / d, uz = dz / d;
    const [hx, hz] = resolve(hero.s.x + ux * m, hero.s.z + uz * m, C.walk.radius), hm = Math.hypot(hx - hero.s.x, hz - hero.s.z); hero.s.x = hx; hero.s.z = hz; hero.s.y = env.groundHeight(hx, hz);
    b.yaw = Math.atan2(dx, dz); b.phase += hm / 1.7 * Math.PI * 2; b.heroV = hm / Math.max(dt, 1e-4);
    if (both) { const om = Math.min(SOC.walkV * dt, Math.max(0, d - hm - SOC.gap)); o.x -= ux * om; o.z -= uz * om; o.y = env.groundHeight(o.x, o.z); if (o.col) { o.col.x = o.x; o.col.z = o.z; } b.otherV = om / Math.max(dt, 1e-4); b.otherPh = (b.otherPh || 0) + om / 1.7 * Math.PI * 2; b.moved = (b.moved || 0) + om; }
    return hm;
  }
  function bumpStep(dt) {
    const b = S.bump; if (!b) return; if (b.near) b.t += dt;
    hero.s.yaw += Math.atan2(Math.sin(b.yaw - hero.s.yaw), Math.cos(b.yaw - hero.s.yaw)) * damp(12, dt);
    const w = b.who; if (w.kind === 'plaza') { const want = Math.atan2(hero.s.x - w.n.x, hero.s.z - w.n.z); if (w.n.act !== 'sit') w.n.yaw += Math.atan2(Math.sin(want - w.n.yaw), Math.cos(want - w.n.yaw)) * damp(12, dt); }
    if (!b.met && b.t >= SOC.meet) { b.met = true; burst(bumpAt(b), 12, ['#fff6c8', '#f2b441', '#ffffff'], 1.4, 0.55, 0.8); }
    if (!b.said && b.t >= SOC.meet + 0.05) {
      b.said = true; const L = t('bumpLine')[w.id] ?? t('bumpLine').mali, line = L[(S.bumps - 1) % L.length];
      if (w.kind === 'plaza') plaza.say(w.n, line, 2.6); else { reply.set(`<div class="t1">${line}</div>`); S.replyT = 2.6; }
      if (b.first) sayNote(() => t('newFriend', name(w.id)));
    }
    if (b.t >= SOC.bumpSec) { if (w.kind === 'plaza') w.n.hold = false; S.bump = null; }
  }
  function heroPose(dt = 1 / 60) {   // islandMain: right after the hero's walk pose (a bump holds the stick still: the walk in moves the hero here)
    if (modes.mode !== 'walk') return;
    const b = S.bump;
    if (b && !b.near) { b.heroV = 0; walkIn(b, dt); const s = hero.s; walkPose({ x: s.x, y: s.y, z: s.z, yaw: s.yaw, phase: s.phase + b.phase, speed: b.heroV, t: s.t }, hero.pose); }
    if (b) { keepArms(hero.pose, b.heroL); bumpPose(hero.pose, bumpAt(b), bumpK(b.t)); }
    const c = S.cheer; if (c?.walk) cheerPose(hero.pose, ease(env01(c.t, 0, 0.25)) * (1 - ease(env01(c.t, SOC.cheerSec - 0.3, SOC.cheerSec))), S.time);
  }
  function afterNpcs() {   // islandMain: after Nok's pose at the Crags
    const b = S.bump; if (!b || b.who.kind !== 'nok') return; const n = b.who.n;
    n.yaw = Math.atan2(hero.s.x - n.x, hero.s.z - n.z); n.bubble?.show(false);
    if (!b.near && b.otherV) walkPose({ x: n.x, y: n.y, z: n.z, yaw: n.yaw, phase: b.otherPh, speed: b.otherV, t: S.time }, n.pose);   // walking in: her own feet (npcs.js posed her still)
    keepArms(n.pose, b.otherL); bumpPose(n.pose, bumpAt(b), bumpK(b.t));
  }

  // ---- the cheer
  function cheer(tg = S.target) {
    if (!tg || S.cool > 0) return false;
    if (tg.own) { dws.cheer(); return true; }   // deep water: its own cheer (the boat figure's arm, "Go!"), the boost comes with it below
    const walk = modes.mode === 'walk';
    S.cheer = { tg, t: 0, walk, said: false, k: 0 }; S.cool = SOC.cool; S.cheers++;
    const L = t('cheerSay'); word.set(`<div class="t1">${L[S.cheers % L.length]}</div>`); S.wordT = SOC.cheerSec;
    boost(tg); return true;
  }
  function boost(tg) {
    const fresh = !S.boosted.has(tg.key); if (fresh) { S.boosted.add(tg.key); tg.boost(); }
    S.log.push(['cheer', tg.kind, tg.id, fresh]); const s = load(); s.cheers = (s.cheers | 0) + (tg.own ? 0 : 1); save(s);
    burst(P0.copy(tg.pos), 16, ['#f2b441', '#fff6c8', '#2fa3a0'], 1.8, 0.9);
    S.thanksFor = tg; S.thanksIn = SOC.thanksAt; S.lastBoost = { kind: tg.kind, id: tg.id, fresh };
  }
  input.on('key', c => {
    if (c === 'KeyF' && S.near && can()) bump();
    if (c === 'KeyH' && S.target && !S.target.own) cheer();
  });

  const head = new THREE.Vector3();
  function update(dt, tm) {
    S.time = tm; S.cool = Math.max(0, S.cool - dt);
    plaza.update(dt, tm);
    bumpStep(dt);
    // who is near enough for a bump, who is climbing near enough for a cheer
    const h = env.hike(), fTaken = !!(h?.poi?.S?.near || h?.camps?.S?.near || h?.camps?.S?.door);   // F is the hike's look / tent key there: those win
    const walk = modes.mode === 'walk' && !modes.uiOpen && !(dws?.on);
    S.near = walk && !S.bump && !fTaken ? bumpables().map(o => ({ ...o, d: Math.hypot(o.x - hero.s.x, o.z - hero.s.z) })).filter(o => o.d <= SOC.bumpR).sort((a, b) => a.d - b.d)[0] ?? null : null;
    const cheerOn = walk || belay.on || dws?.st.mode === 'watch';
    S.target = cheerOn ? cheerables()[0] ?? null : null;
    // the deep water cheer (its pill or H) brings the boost and the sparkle
    const dc = dws?.st.cheer ?? 0; if (dc > 0 && S.dwsCheer <= 0 && S.target?.kind === 'dws') boost(S.target); S.dwsCheer = dc;
    // the plaza after the bump's poses, then its people and their words
    if (S.bump?.who.kind === 'plaza') { const b = S.bump, n = b.who.n; if (!b.near && b.otherV) { n.speed = b.otherV; n.phase = b.otherPh; posePerson(n, tm); n.speed = 0; } keepArms(n.pose, b.otherL); bumpPose(n.pose, bumpAt(b), bumpK(b.t)); }
    plaza.bubbles(dt);
    if (plaza.draw(rig)) rig.end();
    // the pills
    if (S.near) showPill(pills.bump, t('bumpBtn'), 'F', head.copy(S.near.pose.head).addScaledVector(UP, 0.5)); else pills.bump.b.show(false);
    if (S.target && !S.target.own && S.cool <= 0) showPill(pills.cheer, t('cheerBtn'), 'H', head.copy(S.target.pos).addScaledVector(UP, 0.95)); else pills.cheer.b.show(false);
    // the cheer's arms, word and thanks
    if (S.cheer) { S.cheer.t += dt; if (S.cheer.t >= SOC.cheerSec) S.cheer = null; }
    if (S.wordT > 0) { S.wordT -= dt; const from = belay.on ? npcs.byId.nok.pose.head : hero.pose.head; word.show(true); word.place(head.copy(from).addScaledVector(UP, 0.42), camera); if (S.wordT <= 0) word.show(false); }
    if (S.thanksIn > 0) { S.thanksIn -= dt; if (S.thanksIn <= 0) { const L = t('cheerThanks'); thanks.set(`<div class="t1">${L[S.cheers % L.length]}</div>`); S.thanksT = SOC.thanksSec; S.thanksAt = S.thanksFor; if (S.thanksFor.kind !== 'dws') burst(P0.copy(S.thanksFor.pos), 10, ['#fff6c8', '#f2b441'], 1.2, 0.7); } }
    if (S.thanksT > 0) { S.thanksT -= dt; if (S.thanksAt.kind === 'dws') S.thanksT = 0; else { thanks.show(true); thanks.place(head.copy(S.thanksAt.pos).addScaledVector(UP, 0.55), camera); } if (S.thanksT <= 0) thanks.show(false); }
    if (S.replyT > 0) { S.replyT -= dt; const n = nokN(); if (n) { reply.show(true); reply.place(head.copy(n.pose.head).addScaledVector(UP, 0.4), camera); } if (S.replyT <= 0 || !n) { S.replyT = 0; reply.show(false); } }
    if (S.groupT > 0) { S.groupT -= dt; const gs = env.pitch()?.debug?.gs; if (S.groupT <= 0 && gs) gs.speed = S.groupBase; }
    if (noteT > 0 && (noteT -= dt) <= 0) note.style.display = 'none';
    fxUpdate(dt);
  }
  return { plaza, S, fx, pills, word, thanks, reply, note, update, heroPose, afterNpcs, bump, cheer, bumpables, cheerables, getFriends, get busy() { return !!S.bump && S.bump.t < SOC.busy; } };
}
