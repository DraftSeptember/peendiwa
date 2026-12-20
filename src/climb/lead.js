// L1 lead climbing: bolts and quickdraws on a lead wall, clipping (easy: Clip / K; manual: drag the rope to the draw), the rope catch after the first clip (soft stop + swing, the ragdoll held
// at the harness), hanging (Take rests), Lower, the anchor (sent, then lowered), the belayer's lines. climb/climber.js calls the hooks; a boulder climb never gets past `if (!L)`.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { createRope } from './rope.js';
import { createRagdoll } from './ragdoll.js';
import { footTarget, hipRoot, JK, SD } from './ik.js';
import { B as BD } from '../char/body.js';   // HM2: the body in the air has the limbs of whoever hangs there
import { ik2 } from '../char/rig.js';
import { input } from '../core/input.js';
import { worldToScreen, screenToRay } from '../render/lens.js';
import { getAttempts, getTickMarks, getLead, recordLead, recordTick, recordTop, getClipMode, getProj } from '../core/save.js';
import { JOINTS } from '../char/rig.js';
import { damp } from '../core/ease.js';

const K = C.climb.lead, B = K.back, CV = K.cave, AIR = CV.air, BY = C.belay, P = C.climb.pump, SIDES = ['L', 'R'], V = () => new THREE.Vector3(), UP = V().set(0, 1, 0);
const sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

// ---------- bolts: wall.prob.bolts [u, y] + anchor. pos = the quickdraw's lower carabiner (the clip point). All hardware is one merged vertex-coloured mesh.
const tint = (g, hex) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
function strap(a, b, w, hex) { const d = V().subVectors(b, a), g = new THREE.BoxGeometry(w, d.length(), w * 0.5); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return tint(g, hex); }
function ring(p, n, r, hex) { const g = new THREE.RingGeometry(r * 0.72, r * 1.28, 6);   // L1c: flat (every bolt of every route is always drawn)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V().set(0, 0, 1), n)); g.translate(p.x, p.y, p.z); return tint(g, hex); }
function hardware(wall) {
  const prob = wall.prob, o = { p: V(), n: V(), t: V() }, geos = [], list = [...prob.bolts.map(([u, y]) => ({ u, y })), { u: prob.anchor[0], y: prob.anchor[1], anchor: true }];
  const bolts = list.map((b, i) => {
    wall.surf(b.u, b.y, o); const n = o.n.clone(), pos = o.p.clone().addScaledVector(n, 0.11);
    if (wall.dev) pos.copy(o.p).addScaledVector(n, 0.06).addScaledVector(UP, -K.drawDrop);   // L6: on rock past vertical a quickdraw hangs straight down from its plate
    for (const du of b.anchor ? [-0.15, 0.15] : [0]) {
      wall.surf(b.u + du, wall.dev ? b.y : b.y + K.drawDrop, o); const hang = o.p.clone().addScaledVector(o.n, 0.035);
      const plate = new THREE.BoxGeometry(0.07, 0.06, 0.03); plate.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V().set(0, 0, 1), o.n)); plate.translate(hang.x, hang.y, hang.z); geos.push(tint(plate, '#6f7a78'));
      geos.push(strap(hang.clone().addScaledVector(o.n, 0.03), pos, b.anchor ? 0.018 : 0.03, b.anchor ? '#6f7a78' : i % 2 ? '#2fa3a0' : '#f2b441'));
    }
    geos.push(ring(pos, n, b.anchor ? 0.05 : 0.036, b.anchor ? '#f2b441' : '#d5dad4'));
    return { i, u: b.u, y: b.y, anchor: !!b.anchor, pos, n };
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos), toon('vc')); mesh.name = 'bolts-' + wall.id; mesh.castShadow = false; geos.forEach(g => g.dispose()); wall.group.add(mesh);
  wall.hardware = mesh; return bolts;
}

// c: the climber's insides {S, pose, shoulder, camera, group, belayer(), reach(), report(), fallXp, slipped, puff, vibrate, solveHips()}
export function createLeadMode(c) {
  const { S, pose } = c, rope = createRope(); c.group.add(rope.mesh);
  const all = new Map(), tie = V(), hand = V(), bp = [V(), V()], A = { p: V(), n: V(), t: V() }, tmp = V(), cp = new THREE.Plane(), ch = V(), sp = new THREE.Vector2(), hipsAt = V(), from = Object.fromEntries(JOINTS.map(j => [j, V()]));
  let L = null, lastLine = null;
  const say = key => { if (!L) return; L.line = { key, t: S.clock, n: (lastLine?.n ?? 0) + 1 }; lastLine = L.line; };
  const add = wall => { if (wall.prob?.bolts && !all.has(wall.id)) all.set(wall.id, { wall, bolts: hardware(wall) }); };
  const top = () => (L.clipped.length ? L.bolts[L.clipped.at(-1)] : null);
  const tieIn = out => out.copy(pose.hips).lerp(pose.chest, 0.12).addScaledVector(L.wall.front, -0.06);
  // M1: who holds your rope with their own hands: Nok's belay while she climbs (L.nok), or a friend's while you climb (L.mate, net/friend.js): {slack, speed, footU, anchored(), bump(), ropeEnd(out), ask(what)}
  const held = () => L.nok || L.mate;
  const rope0 = out => (L.mate ? L.mate.ropeEnd(out) : c.belayer(out));   // the rope's end at the belayer
  const grips = () => SIDES.filter(k => S.hands[k].state === 'grip' || S.hands[k].state === 'snap');
  const eligible = () => L.bolts.filter(b => b.i > (L.clipped.at(-1) ?? -1));
  const off = (aim, p, n) => { worldToScreen(aim, c.camera, sp); const ray = screenToRay(sp.x, sp.y, c.camera); cp.setFromNormalAndCoplanarPoint(n, p); return ray.intersectPlane(cp, ch) ? ch.distanceTo(p) : 9; };   // the same on-screen metric as the hands use for holds

  // ---------- clipping
  const clipR = b => (L.wall.dev && L.wall.b.dev.angle(b.y) >= CV.roofDeg ? CV.roofClipR : K.clipR);   // L6: under the roof the draw has to be nearer
  // a quickdraw above the last clip within clipR of the free hand's shoulder: {k, i, d}. One hand must hold on; with both on, the one on the worse hold lets go for the clip.
  function clippable() {
    if (!L || S.phase !== 'climb' || L.hang || L.clip || SIDES.some(k => S.hands[k].state === 'drag' || S.feet[k].state === 'drag')) return null;
    const g = grips(); if (!g.length && !L.stand) return null;
    let free = SIDES.filter(k => !g.includes(k));
    if (!free.length) free = [...SIDES].sort((a, b) => P.rate[S.hands[b].hold.type] - P.rate[S.hands[a].hold.type]);
    for (const k of free) { let best = null; for (const b of eligible()) { const d = c.shoulder(k).distanceTo(b.pos); if (d <= clipR(b) && (!best || d < best.d)) best = { k, i: b.i, d }; } if (best) return best; }
    return null;
  }
  // q: B1 starts the clip Nok called, from the reach she had when she called it
  function startClip(q = clippable()) {
    if (!q) return false; const h = S.hands[q.k], was = q.was !== undefined ? q.was : h.state === 'grip' || h.state === 'snap' ? { hold: h.hold, slot: h.slot } : null;
    L.clip = { k: q.k, i: q.i, t: L.nok ? K.pullT * 0.6 : 0, was }; h.state = 'clip'; h.rope = false; h.hold = null; h.chalking = -1; h.slideT = h.crimpT = h.slipT = 0; return true;   // (B1b: Nok has the rope in her hand already)
  }
  function clipped(i) {
    L.clipped.push(i); L.last = { clip: i, t: S.clock, took: L.clip?.t ?? 0 }; c.vibrate(25); c.puff(L.bolts[i].pos);
    if (L.bolts[i].anchor) anchored();
  }
  function endClip(done) {
    const q = L.clip; if (!q) return; const h = S.hands[q.k]; L.clip = null;
    if (h.state === 'clip') {
      if (q.was && c.shoulder(q.k).distanceTo(L.wall.gripPos(q.was.hold, q.was.slot, tmp)) <= c.reach() + 0.12) { h.state = 'snap'; h.hold = q.was.hold; h.slot = q.was.slot; h.from.copy(h.pos); h.snapT = 0; L.wall.gripPos(h.hold, h.slot, h.grip); }
      else { h.state = 'dangle'; h.hold = null; }
    }
    if (done) { L.last = { clip: q.i, t: S.clock, took: q.t }; L.clipped.push(q.i); c.vibrate(25); c.puff(L.bolts[q.i].pos); if (L.bolts[q.i].anchor) anchored(); }
  }
  // manual mode: a dragged hand that passes over the tie-in takes the rope; letting go within manualR of a draw clips it
  function release(h) {
    if (!L || !h.rope) return false; h.rope = false;
    const byFriend = !!L.mate;
    let best = null, bd = K.manualR; for (const b of eligible()) { const d = off(h.aim, b.pos, b.n); if (d <= bd && h.pos.distanceTo(b.pos) < 0.45) { bd = d; best = b; } }
    L.lastDrop = { d: Math.min(...eligible().map(b => off(h.aim, b.pos, b.n))), clip: best?.i ?? null };
    if (!best) return false; if (byFriend) return startClip({ k: h.k, i: best.i, was: null });   // M1: a friend has to give the rope first
    h.state = 'dangle'; h.hold = null; h.cand = null; clipped(best.i); return true;
  }

  // ---------- the anchor: sent, then lowered
  function anchored() {
    if (L.nok) { L.sent = true; letGo(); L.hang = true; L.blend = 1; L.nok.anchored(); return; }   // B1: no style, no tick, no card: she waits for you to lower her
    const first = L.first, clean = !L.falls && !L.takes; L.sent = true; S.proj.top();
    if (S.from !== null) S.last.section = { id: S.id, from: S.from, clips: L.clipped.length };   // P1: the anchor at the end of a section try is no send: no style, no tick, no card
    else {
      L.style = recordLead(S.id, { clean, first, looked: L.looked });
      S.completed++; recordTick(S.id); recordTop(S.id, [...S.gripped]);
      S.last.complete = { id: S.id, pump: S.pump, peak: S.peak, pops: S.pops, core: S.core, coreMin: S.coreMin, moves: S.moves, falls: L.falls, clips: L.clipped.length, style: L.style };
      window.dispatchEvent(new CustomEvent('climb:complete', { detail: { id: S.id, pump: S.pump, core: S.core, moves: S.moves } }));
    }
    if (L.mate) { letGo(); L.hang = true; L.blend = 1; if (S.from === null) say('top'); L.mate.anchored(); return; }   // M1: your friend lowers you
    if (!L.wall.b.tall) { if (S.from === null) say('top'); return lower(); }
    // L4: at the top of a long line you sit on the anchor and look out to sea before Nok lowers you
    letGo(); L.hang = true; L.blend = 1; L.view = { t: 0 }; L.wall.look = 1; say('view');
  }
  function letGo() { for (const k of SIDES) { const h = S.hands[k]; h.src = null; h.state = 'dangle'; h.hold = null; h.cand = null; h.rope = false; c.resetFoot(S.feet[k]); S.feet[k].src = null; } }

  // ---------- L4 rest ledge: with the hips just above it, letting go of the rock is standing on it (no hands: pump and core come back)
  const onLedge = () => { const g = L?.wall.b.ledge; if (!g) return false; const dy = pose.hips.y - L.wall.base.y - g.y; return dy > 0.4 && dy < 1.5 && Math.abs(L.wall.uy(pose.hips).u - g.u) < 0.75; };
  function stand() {
    if (!L || L.hang) return false; if (L.stand) return true; if (!onLedge()) return false;
    const w = L.wall, g = w.b.ledge; L.stand = { fy: stanceFy(g.u, w.base.y + g.y + 0.92) }; w.rest = true;
    SIDES.forEach(onShelf); say('ledge'); return true;
  }
  function onShelf(k) { const w = L.wall, g = w.b.ledge, F = S.feet[k]; c.resetFoot(F); F.src = null; F.state = 'set'; F.tech = 'edge'; F.hold = F.cur = null; F.from.copy(F.pos); F.t = 0; w.surf(g.u + SD[k] * 0.13, g.y + 0.3, A); F.to.copy(A.p).addScaledVector(w.front, 0.22); F.to.y = w.base.y + g.y + 0.09; }
  const unstand = () => { if (L.stand) { L.stand = null; L.wall.rest = false; } };

  // ---------- the catch: fall 2 x (harness above the last clip) + slack, the rope gives `stretch` and comes back; pendulum under the clip
  function catchFall() {
    if (!L || !L.clipped.length) return false;
    for (const k of SIDES) { const h = S.hands[k]; if (h.state === 'grip' || h.state === 'snap') c.slipped(h.hold.i); h.src = null; h.state = 'dangle'; h.hold = null; h.cand = null; h.rope = false; S.feet[k].src = null; }
    L.clip = null; unstand(); L.hang = L.taking = false; L.falls++; S.falls++; S.shake = null; S.slideRun = 0; S.last.fall = { pump: S.pump, core: S.core, off: S.offT };
    if (L.wall.dev) return airFall();
    const b = top(), w = L.wall, y0 = pose.hips.y, fl = w.floor(pose.hips.x, pose.hips.z), above = y0 - b.pos.y;
    const N = held(), drop = N ? Math.max(0.8, 2 * Math.max(0, above) + Math.max(0, N.slack) + 0.2) : 2 * Math.max(0, above) + K.slack;   // B1: your slack is her extra fall (a hard catch until softCatch)
    const u0 = w.uy(pose.hips).u, g = w.b.ledge, sill = g && y0 > w.base.y + g.y + 0.9 && Math.abs(u0 - g.u) < 1.2 ? w.base.y + g.y : -99;   // L4: from above the ledge Nok takes in: no landing on it
    const rest = Math.min(y0 - 0.05, Math.max(fl + (N ? BY.minRest : K.minRest), sill + 1.05, y0 - drop)), low = Math.min(rest, Math.max(fl + (N ? BY.minHips : K.minLow), sill + 0.75, rest - (N ? BY.hardStretch : K.stretch)));
    L.fall = { t: 0, y0, y: y0, v: 0, rest, low, drop, above, clip: b.i, u0, u1: b.u + (u0 - b.u) * 0.15, w: Math.sqrt(9.8 / Math.max(1, Math.abs(above) + K.slack)), stage: 0, st: 0, a: 0, minY: y0, floor: fl };
    if (N) L.fall.nok = { soft: false, slack: N.slack, ground: y0 - drop < fl + BY.minRest, sill, out: 0, wallV: 0, minOut: 9, bumped: false };
    hipsAt.copy(pose.hips); S.rd = createRagdoll(pose, S.prevPose, S.lastDt, { wall: w, pin: () => hipsAt });
    S.phase = 'catch'; S.t = 0; if (S.attempted) c.fallXp(); say('fall'); c.vibrate(50); return true;
  }
  function fallStep(dt) {
    const F = L.fall, w = L.wall; F.t += dt;
    if (F.air) { airStep(dt, 0); hipsAt.copy(L.air.p); F.minY = Math.min(F.minY, L.air.p.y); return; }
    for (let n = Math.ceil(dt / 0.002), h = dt / n; n > 0; n--) {
      if (F.stage === 0) { F.v += 9.8 * h; F.y -= F.v * h; if (F.y <= F.rest) { F.stage = 1; F.a = F.rest - F.low > 1e-3 ? F.v * F.v / (2 * (F.rest - F.low)) : 0; F.caughtAt = F.t; if (!F.a) { F.y = F.rest; F.stage = 2; F.st = 0; } } }
      else if (F.stage === 1) { F.v -= F.a * h; F.y -= Math.max(0, F.v) * h; if (F.v <= 0 || F.y <= F.low) { F.y = Math.max(F.y, F.low); F.stage = 2; F.st = 0; } }
      else { F.st += h; F.y = F.rest - (F.rest - F.low) * Math.cos(F.st * 6) * Math.exp(-F.st * 2.4); }
      F.minY = Math.min(F.minY, F.y);
    }
    const u = F.u1 + (F.u0 - F.u1) * Math.exp(-0.9 * F.t) * Math.cos(F.w * F.t), s = Math.sin(F.w * 1.4 * F.t), out = F.nok ? nokSwing(F, dt) : K.swingPush / (F.w * 1.4) * Math.exp(-1.1 * F.t) * (s >= 0 ? s : -s * 0.35);
    placeHips(u, F.y, out, hipsAt);
  }
  // B1: out from the rock. A soft catch drifts back in; a hard one swings her into it (wallV = the speed she meets it with)
  function nokSwing(F, dt) {
    const q = F.nok, A0 = 0.35, tc = F.caughtAt === undefined ? -1 : F.t - F.caughtAt;
    let out = tc < 0 ? A0 * sstep(F.t / 0.3) : q.soft ? Math.min(q.out, A0 * (1 + 2 * tc) * Math.exp(-2 * tc)) : Math.max(-0.15, A0 * Math.cos(7 * tc) * Math.exp(-1.6 * tc));
    if (L.mate) { if (q.shown !== undefined) out = q.shown + Math.max(-4 * dt, Math.min(4 * dt, out - q.shown)); q.shown = out; }   // M1: a friend's soft catch comes late and flips the swing: the body goes over (4 m/s at most) instead of jumping 0.4 m in a frame
    if (tc < 0) q.out = out; else { if (out < 0.02 && q.last !== undefined) q.wallV = Math.max(q.wallV, (q.last - out) / Math.max(dt, 1e-3)); }
    q.last = out; q.minOut = Math.min(q.minOut, out); if (!q.soft && !q.bumped && out < -0.1) { q.bumped = true; c.puff(pose.hips); held()?.bump(); }
    return out;
  }
  // B1c: no brake when the rope came tight: it runs through the device, she falls `extra` m more (the floor margin stays)
  // M1: a friend's catch comes over the line a moment late, when the rope already has you: the fall goes on to its new end from where you are (no jump)
  const again = F => { if (L.mate && F.stage === 2) { F.stage = 0; F.v = 0; } };
  function runOut(extra) {
    const F = L?.fall; if (!F?.nok || F.nok.run) return false; F.nok.run = true;
    if (F.air) { const a = L.air; a.len = Math.min(F.nok.max, a.len + extra); return true; }
    F.rest = Math.max(F.floor + BY.minRest, F.nok.sill + 1.05, F.rest - extra); F.low = Math.max(F.floor + BY.minHips, F.nok.sill + 0.75, F.rest - BY.hardStretch); F.rest = Math.max(F.rest, F.low);
    again(F); if (F.stage) F.a = F.v * F.v / (2 * Math.max(0.05, F.y - F.low));
    return true;
  }
  // B1: you caught it in time: she falls a little further and the rope gives
  // B1d: how long after she comes off the rope comes tight (s), worked out from her place now with the rope as it is now (the ring that closes onto Nok). On a wall: a free fall of the drop it will have
  function tightIn() {
    if (!L || !L.clipped.length) return null; const b = top(), N = L.nok, slack = N ? Math.max(0, N.slack) : K.slack;
    if (L.wall.dev) return 0;   // under a roof she already hangs at the rope's length: it is tight as she lets go
    const w = L.wall, y0 = pose.hips.y, fl = w.floor(pose.hips.x, pose.hips.z), above = y0 - b.pos.y, drop = Math.max(0.8, 2 * Math.max(0, above) + slack + 0.2);
    const u0 = w.uy(pose.hips).u, g = w.b.ledge, sill = g && y0 > w.base.y + g.y + 0.9 && Math.abs(u0 - g.u) < 1.2 ? w.base.y + g.y : -99;
    return Math.sqrt(2 * Math.max(0.05, y0 - Math.min(y0 - 0.05, Math.max(fl + BY.minRest, sill + 1.05, y0 - drop))) / 9.8);
  }
  function softCatch() {
    const F = L?.fall; if (!F?.nok || F.nok.soft) return false; F.nok.soft = true;
    if (F.air) { const a = L.air; a.len = Math.max(a.len, Math.min(F.nok.max, a.len + BY.hop)); a.k = 24; return true; }
    F.rest = Math.max(F.floor + BY.minRest, F.nok.sill + 1.05, F.rest - BY.hop); F.low = Math.max(F.floor + BY.minHips, F.nok.sill + 0.75, F.rest - BY.softStretch); F.rest = Math.max(F.rest, F.low);
    again(F); if (F.stage) F.a = F.v * F.v / (2 * Math.max(0.05, F.y - F.low));
    return true;
  }
  // face coords whose stance puts the hips at world height y
  function stanceFy(u, y) { const w = L.wall; let fy = y - w.base.y; for (let i = 0; i < 3; i++) { w.surf(u, fy, A); fy += y - (A.p.y + A.n.y * (0.27 + 0.2 * Math.max(0, -A.n.y))); } return fy; }
  function placeHips(u, y, out, v) { const fy = stanceFy(u, y); L.wall.surf(u, fy, A); return v.copy(A.p).addScaledVector(A.n, 0.27 + 0.2 * Math.max(0, -A.n.y) + out).setY(y); }
  // ragdoll over: hang on the rope in a sitting stance; hands may feel for the rock again
  function toHang() {
    if (L.fall.air) return toAir();
    const F = L.fall, w = L.wall; for (const j of JOINTS) from[j].copy(pose[j]);
    S.fu = S.hu = F.u1; S.fy = S.hy = stanceFy(F.u1, F.rest); S.lean.u = S.lean.y = 0; S.offT = 0; S.headInit = false; L.hang = true; L.blend = 0;
    for (const k of SIDES) { const h = S.hands[k]; h.pos.copy(pose[JK[k] + 'Hand']); h.aim.copy(h.pos); h.state = 'dangle'; h.lastHold = -1; const ft = S.feet[k]; c.resetFoot(ft); footTarget(w, k, S.hu, S.hy, placeHips(S.hu, F.rest, 0, tmp), () => false, ft); ft.from.copy(ft.pos); ft.t = 1; ft.cur = ft.hold; ft.cool = 0; }
    S.last.hang = { y: F.rest, drop: F.y0 - F.rest, low: F.y0 - F.minY, want: F.drop, above: F.above, clip: F.clip, caughtAt: F.caughtAt, floor: F.floor, y0: F.y0 };
    if (F.nok) Object.assign(S.last.hang, { soft: F.nok.soft, slack: F.nok.slack, ground: F.nok.ground, wallV: F.nok.wallV, minOut: F.nok.minOut, minHips: F.minY - F.floor });
    S.rd = null; L.fall = null; S.phase = 'climb'; S.t = 0;
  }
  // ---------- L6 in the air under a roof: the harness is a weight on the rope below the last quickdraw. It must not meet the rock (the guard keeps it off; `guarded` counts the times it had to)
  const probe = { p: V(), n: V(), t: V() }, acc = V(), spot = V(), face = V(), pole = V();
  const under = b => Math.max(1.2, b.y - AIR.pullBelow);   // face height of the hips when sitting on the rope under draw b, against the rock
  const rockHips = (u, y, out) => { L.wall.surf(u, y, probe); return out.copy(probe.p).addScaledVector(probe.n, 0.27 + 0.2 * Math.max(0, -probe.n.y)); };
  function hang(p, v, len) { L.air = { p: p.clone(), v: v.clone(), len, minC: 9, guarded: 0, t: 0 }; }
  function airStep(dt, extra) {
    const a = L.air, w = L.wall, at = top().pos; a.t += dt;
    for (let n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n; n > 0; n--) {
      acc.set(0, -9.8, 0); tmp.subVectors(a.p, at); const d = tmp.length();
      if (d > a.len) { tmp.divideScalar(d || 1); acc.addScaledVector(tmp, -(Math.min(34, (a.k ?? AIR.k) * (d - a.len)) + AIR.damp * Math.max(0, a.v.dot(tmp)))); }
      a.v.addScaledVector(acc, h); a.v.multiplyScalar(Math.exp(-(AIR.swing + extra) * h)); a.p.addScaledVector(a.v, h);
      const fl = w.floor(a.p.x, a.p.z) + AIR.minHang; if (a.p.y < fl) { a.p.y = fl; a.v.y = Math.max(0, a.v.y); }
    }
    const c0 = w.clearance(a.p, probe); a.minC = Math.min(a.minC, c0);
    if (c0 < AIR.guard && c0 > -1.5) { a.p.addScaledVector(probe.n, AIR.guard - c0); const into = a.v.dot(probe.n); if (into < 0) a.v.addScaledVector(probe.n, -into); a.guarded++; }
  }
  function airFall() {
    const w = L.wall, b = top(), y0 = pose.hips.y, above = S.fy - b.y, fl = w.floor(pose.hips.x, pose.hips.z);
    const N = held(), want = Math.max(0, above) + AIR.tie + (N ? Math.max(0, N.slack) + 0.15 : K.slack), max = b.pos.y - fl - AIR.minHang - K.stretch, len = Math.max(0.6, Math.min(want, max));
    w.surf(S.hu, S.hy, probe); hang(pose.hips, tmp.copy(probe.n).multiplyScalar(AIR.push), len); if (N) L.air.k = 70;
    L.fall = { air: true, t: 0, y0, above, clip: b.i, floor: fl, len, minY: y0 };
    if (N) L.fall.nok = { soft: false, slack: N.slack, ground: want > max, max };
    hipsAt.copy(pose.hips); S.rd = createRagdoll(pose, S.prevPose, S.lastDt, { wall: w, pin: () => hipsAt, air: AIR.push });
    S.fu = S.hu = b.u; S.phase = 'catch'; S.t = 0; if (S.attempted) c.fallXp(); say('fall'); c.vibrate(50); return true;
  }
  // the wall side of the pose waits at the stance under quickdraw b while the body is off it
  function seat(b) {
    const w = L.wall; S.fu = S.hu = b.u; S.fy = S.hy = under(b); S.lean.u = S.lean.y = 0; S.offT = 0; S.headInit = false; rockHips(b.u, S.fy, spot);
    for (const k of SIDES) {
      const h = S.hands[k]; h.src = null; h.state = 'dangle'; h.hold = null; h.cand = null; h.lastHold = -1; h.rope = false; h.pos.copy(spot).addScaledVector(UP, 0.1).addScaledVector(w.right, SD[k] * 0.2); h.aim.copy(h.pos);
      const ft = S.feet[k]; ft.src = null; c.resetFoot(ft); footTarget(w, k, S.hu, S.hy, spot, () => false, ft); ft.from.copy(ft.pos); ft.t = 1; ft.cur = ft.hold; ft.cool = 0;
    }
  }
  function blendFrom() { for (const j of JOINTS) from[j].copy(pose[j]); L.blend = 0; }
  function toAir() {
    const F = L.fall, a = L.air, w = L.wall, b = top(); blendFrom(); seat(b); L.hang = true;
    S.last.hang = { air: true, y: a.p.y, drop: F.y0 - a.p.y, above: F.above, len: a.len, clip: F.clip, floor: F.floor, y0: F.y0, minClear: a.minC, guarded: a.guarded, rock: w.clearance(a.p, probe), belowDraw: b.pos.y - a.p.y };
    if (F.nok) Object.assign(S.last.hang, { soft: F.nok.soft, slack: F.nok.slack, ground: F.nok.ground, low: F.y0 - F.minY, minHips: F.minY - F.floor, wallV: 0 });
    S.rd = null; L.fall = null; S.phase = 'climb'; S.t = 0;
  }
  // sitting in the harness with nothing under you: both hands on the rope, knees up, facing in
  function airPose() {
    const w = L.wall, a = L.air, p = a.p, f = face.copy(w.front).negate(), r = w.right;
    pose.hips.copy(p); pose.tail.copy(p).addScaledVector(f, -0.2);
    pose.chest.copy(p).addScaledVector(UP, BD.hc - 0.02).addScaledVector(f, -0.13); pose.neck.copy(pose.chest).addScaledVector(UP, BD.cn).addScaledVector(f, -0.03); pose.head.copy(pose.neck).addScaledVector(UP, BD.nh).addScaledVector(f, 0.04);
    pose.lSh.copy(pose.chest).addScaledVector(r, BD.shW).addScaledVector(UP, BD.shUp); pose.rSh.copy(pose.chest).addScaledVector(r, -BD.shW).addScaledVector(UP, BD.shUp);
    tieIn(tie); tmp.subVectors(top().pos, tie).normalize();
    for (const k of SIDES) {
      const j = JK[k], sd = SD[k], sh = pose[j + 'Sh'], hnd = pose[j + 'Hand'].copy(tie).addScaledVector(tmp, k === 'L' ? 0.46 : 0.27).addScaledVector(r, sd * 0.035);
      ch.copy(hnd).sub(sh); if (ch.length() > 0.76 * BD.ka) hnd.copy(sh).add(ch.setLength(0.76 * BD.ka));
      pole.copy(r).multiplyScalar(sd).addScaledVector(UP, -0.5); ik2(sh, hnd, BD.armU, BD.armF, pole, pose[j + 'El']);
      const sway = Math.sin(a.t * 2.1 + (k === 'L' ? 0 : 1.9)) * 0.04, foot = pose[j + 'Foot'].copy(p).addScaledVector(f, 0.5 + sway).addScaledVector(r, sd * 0.2).addScaledVector(UP, -0.36 * BD.kl);
      hipRoot(pose, w, k, ch); pole.copy(f).addScaledVector(UP, 1).addScaledVector(r, sd * 0.4); foot.y += BD.gap; ik2(ch, foot, BD.legU, BD.legL, pole, pose[j + 'Knee']); foot.y -= BD.gap;
    }
  }
  // the harness brings you upright: the loose body of the catch settles into the sitting hang while it still swings
  const loose = Object.fromEntries(JOINTS.map(j => [j, V()]));
  function upright() { const e = sstep((L.fall.t - AIR.upright[0]) / AIR.upright[1]); if (!e) return; for (const j of JOINTS) loose[j].copy(pose[j]); airPose(); for (const j of JOINTS) pose[j].lerpVectors(loose[j], pose[j], e); }
  // Take in the air: haul up the rope, back to the rock under the last quickdraw
  function pullStep(dt) {
    const a = L.air, q = L.pull, b = top(); q.t += dt; const e = sstep(q.t / AIR.pullT);
    rockHips(b.u, under(b), spot); a.p.lerpVectors(q.from, spot, e); a.v.set(0, 0, 0); a.t += dt;
    if (q.t >= AIR.pullT) { blendFrom(); seat(b); L.air = L.pull = null; }
  }
  // lowering off a roof: settle under the top quickdraw, pay out, and near the ground Nok swings you across to the spot you started from
  function airLower() {
    const w = L.wall, b = top();
    if (!L.air) { w.surf(S.hu, S.hy, probe); hang(pose.hips, tmp.copy(probe.n).multiplyScalar(0.6), Math.max(0.6, pose.hips.distanceTo(b.pos))); blendFrom(); }
    L.pull = null; L.steer = 0; L.low = { stage: 'settle', t: 0, len: L.air.len, from: V(), minC: 9, guarded: 0, y0: L.air.p.y }; L.air.minC = 9; L.air.guarded = 0;
  }
  function airLowerStep(dt) {
    const a = L.air, q = L.low, w = L.wall, by = held(); q.t += by && q.stage === 'steer' ? dt * Math.min(1.6, by.speed / BY.lower.slow) : dt; S.pump = Math.max(0, S.pump - K.take * dt);   // B1: your hands set the pace of the way down
    const fl = w.floor(a.p.x, a.p.z);
    if (q.stage === 'settle') { a.len = q.len + (AIR.drop - q.len) * sstep(q.t / AIR.settleT); airStep(dt, 1.4); if (q.t >= AIR.settleT) { q.stage = 'down'; q.t = 0; } }
    else if (q.stage === 'down') {
      const v = by ? by.speed : K.lowerSpeed * (1 + Math.min(1, Math.max(0, (a.p.y - fl - 5) / 3))) * sstep(q.t / 0.4); a.len += v * dt; airStep(dt, 1.8);
      if (a.p.y - fl <= AIR.steerAt || (!by && q.t > 12)) { q.stage = 'steer'; q.t = 0; q.from.copy(a.p); q.rock = w.clearance(a.p, probe); say('steer'); }
    } else {
      const m = w.b.marker, e = sstep(q.t / AIR.steerT); spot.set(m.x, w.floor(m.x, m.z) + 0.78, m.z).addScaledVector(w.front, -0.35);
      a.p.lerpVectors(q.from, spot, e); a.p.addScaledVector(w.right, Math.sin(e * Math.PI * 3) * 0.12 * (1 - e)); a.t += dt; a.minC = Math.min(a.minC, w.clearance(a.p, probe));
      a.len = a.p.distanceTo(top().pos); L.steer = Math.sin(Math.PI * Math.min(1, q.t / AIR.steerT));
      if (q.t >= AIR.steerT) { L.steer = 0; S.last.lowered = { y: a.p.y - w.floor(a.p.x, a.p.z), fromSpot: a.p.distanceTo(spot), swung: Math.hypot(spot.x - q.from.x, spot.z - q.from.z), inAir: q.rock, minClear: a.minC, guarded: a.guarded }; return false; }
    }
    return true;
  }

  // P1 section try: already clipped up to bolt i, sitting on the rope just under it (over the floor, and over a rest ledge's sill when the hold is above the shelf)
  function startAt(i, hold) {
    const w = L.wall, b = L.bolts[i], g = w.b.ledge;
    if (w.dev) { for (let k = 0; k <= i; k++) L.clipped.push(k); L.hang = true; L.blend = 1; L.lean = 1; seat(b); w.b.angle = w.b.dev.angle(S.fy); S.last.hung = { clip: i, y: rockHips(b.u, S.fy, spot).y, hold: hold.i }; return; }   // L6: sitting on the rope under the draw, against the rock
    let y = b.pos.y - C.climb.proj.hangDrop;
    if (g && hold.y > g.y + 0.9) y = Math.max(y, w.base.y + g.y + C.climb.proj.sill);
    y = Math.max(y, w.floor(b.pos.x, b.pos.z) + K.minRest);
    for (let k = 0; k <= i; k++) L.clipped.push(k);
    L.hang = true; L.blend = 1; L.lean = 1; S.fu = S.hu = b.u; S.fy = S.hy = stanceFy(b.u, y); S.lean.u = S.lean.y = 0; S.offT = 0; placeHips(b.u, y, 0, tmp);
    for (const k of SIDES) { const ft = S.feet[k]; c.resetFoot(ft); footTarget(w, k, S.hu, S.hy, tmp, () => false, ft); ft.from.copy(ft.pos); ft.t = 1; ft.cur = ft.hold; ft.cool = 0; }
    S.last.hung = { clip: i, y, hold: hold.i };
  }
  const take = () => {
    if (!L || !L.hang || S.phase !== 'climb') return false; L.taking = !L.taking; if (L.taking) { L.takes++; say('take'); }
    if (L.air) L.pull = L.taking ? { t: 0, from: L.air.p.clone() } : null;   // L6: taking in while you hang in space hauls you back to the rock
    return true;
  };
  function lower() {
    if (!L || (S.phase !== 'climb')) return false; if (!L.sent && !L.hang && !L.stand) return false;
    unstand(); L.view = null; L.wall.look = 0; letGo();
    if (!L.sent) say(L.wall.dev ? 'lowerRoof' : 'lower');
    S.shake = null; L.clip = null; L.taking = false; L.hang = true; L.blend = 1;
    if (L.wall.dev) { airLower(); S.phase = 'lower'; S.t = 0; return true; }
    const b = top(); L.lowerU = b ? b.u : S.fu; L.lowerY = L.wall.surf(S.hu, S.hy, A).p.y + A.n.y * 0.27; S.phase = 'lower'; S.t = 0; return true;
  }
  // -> true while the climber is still on the way down
  function lowerStep(dt) {
    const w = L.wall; if (w.dev) return airLowerStep(dt);
    S.pump = Math.max(0, S.pump - K.take * dt);
    const R = held(), v = R ? R.speed : K.lowerSpeed * (w.b.tall ? 1 + Math.min(1, Math.max(0, (L.lowerY - w.base.y - 4) / 8)) : 1) * sstep(S.t / 0.5);   // L4: quicker high up
    L.lowerY -= v * dt; S.fu += (L.lowerU - S.fu) * damp(2, dt);
    if (R && L.lowerY - w.floor(pose.hips.x, pose.hips.z) < 3) L.lowerU = R.footU;   // B1: back to where she started
    w.surf(S.fu, L.lowerY - w.base.y, A); const fl = w.floor(A.p.x + A.n.x * 0.5, A.p.z + A.n.z * 0.5), y = Math.max(fl + 0.78, L.lowerY);
    S.fy = stanceFy(S.fu, y); S.hu = S.fu; S.hy = S.fy; S.lean.u = S.lean.y = 0;
    if (R && L.lowerY <= fl + 0.78) S.last.lowered = { y: y - fl, fromSpot: Math.abs(S.fu - R.footU) };
    return L.lowerY > fl + 0.78;
  }

  // ---------- hooks used by the pose and gauge code
  // where a hand that holds no rock goes: pulling rope for the clip, or resting on the rope while hanging
  function handTarget(h) {
    if (!L) return null;
    if (L.clip && L.clip.k === h.k) { tieIn(hand).addScaledVector(L.wall.front, 0.04); const e = sstep((L.clip.t - K.pullT * 0.6) / (K.pullT * 0.8)); return hand.lerp(L.bolts[L.clip.i].pos, e); }
    if (L.hang && h.k === 'L' && h.state === 'dangle') return tieIn(hand).addScaledVector(UP, 0.36).addScaledVector(L.wall.front, -0.04);
    return null;
  }
  // sitting back on the rope: the torso leans out from the rock; just after a catch it settles from the ragdoll
  function sit(info) {
    if (!L || !L.hang) return;
    if (L.air) { airPose(); if (L.blend < 1) { L.blend = Math.min(1, L.blend + S.lastDt / 0.5); const e = sstep(L.blend); for (const j of JOINTS) pose[j].lerpVectors(from[j], pose[j], e); } return; }
    const k = grips().length ? 0 : 1; L.lean = (L.lean ?? 0) + (k - (L.lean ?? 0)) * 0.12;
    for (const [j, a] of [['chest', 0.1], ['lSh', 0.1], ['rSh', 0.1], ['neck', 0.15], ['head', 0.17], ['lEl', 0.08], ['rEl', 0.08]]) pose[j].addScaledVector(info.n, a * L.lean);
    if (L.blend < 1) { L.blend = Math.min(1, L.blend + S.lastDt / 0.45); const e = sstep(L.blend); for (const j of JOINTS) pose[j].lerpVectors(from[j], pose[j], e); }
  }
  // called from the climber's gauges each climb frame
  function gauges(dt, g) {
    if (!L) return;
    if (L.view && ((L.view.t += dt) >= B.viewT || g.length)) { lower(); return; }
    if (L.hang && g.length) { L.hang = L.taking = false; L.lean = 0; L.air = L.pull = null; }
    if (L.air) { if (L.pull) pullStep(dt); else airStep(dt, 0.25); }
    if (L.stand && g.length) unstand();
    if (L.stand) { S.pump = Math.max(0, S.pump - B.standPump * dt); S.core = Math.min(S.mod.coreMax, S.core + B.standCore * dt); const e = damp(7, dt); S.fu += (L.wall.b.ledge.u - S.fu) * e; S.fy += (L.stand.fy - S.fy) * e; S.lean.u *= 1 - e; S.lean.y *= 1 - e; if (Math.abs(S.fy - L.stand.fy) < 0.06) for (const k of SIDES) if (S.feet[k].state !== 'set' && S.feet[k].state !== 'drag') onShelf(k); }   // stepping up from high on the holds the legs can't reach the shelf yet
    if (L.hang && L.taking) { S.pump = Math.max(0, S.pump - K.take * dt); S.core = Math.min(S.mod.coreMax, S.core + K.takeCore * dt); }
    if (L.clip) {
      if (!g.length && !L.stand) endClip(false);
      else {
        L.clip.t += dt;
        // M1: with a friend on the rope you wait at your knot until they have given the pull (as Nok does with you); left waiting `selfT` s you drag it through yourself
        if (L.mate && L.mate.slack - C.belay.clipPull < C.belay.clipOk && L.clip.t > K.pullT * 0.6 && (L.clip.wait = (L.clip.wait ?? 0) + dt) < C.belay.selfT) L.clip.t = K.pullT * 0.6;
        if (L.clip.t >= K.clipT - 1e-6) endClip(true);
      }
    }
    if (L && !L.nok && getClipMode() === 'manual') for (const k of SIDES) { const h = S.hands[k]; if (h.state === 'drag' && !h.rope && eligible().length && off(h.aim, tieIn(tmp), L.wall.front) <= K.harnessR) { h.rope = true; c.vibrate(10); } }
  }
  // the rope follows whatever the climber does (every climbing frame)
  function draw(dt) {
    if (!L) return; const w = L.wall, pins = [tieIn(tie)], slack = [];
    const pulling = L.clip ? S.hands[L.clip.k] : SIDES.map(k => S.hands[k]).find(h => h.rope && h.state === 'drag');
    if (pulling) { pins.push(pose[JK[pulling.k] + 'Hand']); slack.push(0.05); }
    for (let i = L.clipped.length - 1; i >= 0; i--) pins.push(L.bolts[L.clipped[i]].pos);
    const fy = w.dev ? w.uy(pose.hips).y : pose.hips.y - w.base.y; w.focus(fy);
    if (w.dev) w.b.angle = w.b.dev.angle(L.air || S.phase === 'catch' ? S.fy : fy);   // L6: the pump, smears and cut loose follow the angle where you are
    const n = rope0(bp), R = held(); const free = !R && !L.hang && S.phase !== 'catch' && S.phase !== 'lower';
    while (slack.length < pins.length - 1) slack.push(0);
    slack[slack.length ? slack.length - 1 : 0] = (slack[slack.length - 1] || 0) + (free && L.clipped.length ? K.slack / 2 : 0);
    pins.push(bp[0]); slack.push(R ? 0.02 : free ? K.slack / 2 : S.phase === 'catch' && L.fall.stage === 0 ? K.slack / 2 : 0.02);
    const hang = R ? { i: slack.length - 1, slack: S.phase === 'climb' ? R.slack : 0 } : null;   // B1b: the slack you see is the rope from the belayer to the first draw
    if (n > 1) { pins.push(bp[1]); slack.push(R ? 0.08 : 0.35); }
    rope.mesh.visible = true; rope.update(dt, pins, slack, `${L.clipped.length}${pulling ? pulling.k : ''}`, w, hang);
  }
  // L4: metres of rope out: from the belayer's hands through the clipped draws to the tie-in
  function ropeUsed() { if (!L) return 0; const n = rope0(bp); let m = n > 1 ? bp[0].distanceTo(bp[1]) : 0, at = bp[0]; for (const i of L.clipped) { m += at.distanceTo(L.bolts[i].pos); at = L.bolts[i].pos; } return m + at.distanceTo(tieIn(tmp)); }
  // M1: with a friend on the rope, Take and Lower are asked of them, not done by you
  const askTake = () => (L?.mate ? L.mate.ask('take') : take()), askLower = () => (L?.mate ? L.mate.ask('lower') : lower());
  input.on('key', code => {
    if (!L || L.nok) return;
    if (code === 'KeyK' && getClipMode() === 'easy') startClip();
    else if (code === 'KeyT') askTake(); else if (code === 'KeyX') askLower();
  });

  return {
    add, rope, walls: all,
    get on() { return !!L; }, get L() { return L; },
    begin(wall, id) {
      L = null; rope.reset(); const q = all.get(id); if (!q) return; q.wall.rest = false; q.wall.look = 0;
      L = { wall: q.wall, bolts: q.bolts, clipped: [], clip: null, hang: false, taking: false, sent: false, falls: 0, takes: 0, style: null, blend: 1, lean: 0, first: !getAttempts()[id] && !getProj(id).worked, looked: getLead(id).looked || getTickMarks(id).length > 0, line: null, last: null, fall: null };
      for (const k of SIDES) S.hands[k].rope = false; if (q.wall.dev) q.wall.b.angle = q.wall.b.dev.angle(1.5); say('ready');
    },
    end() { L = null; rope.reset(); },
    drop: id => all.delete(id),
    get air() { return !!L?.air; },
    focus: () => L?.air?.p ?? null,   // L6: where the camera looks while the climber hangs in space
    next: () => (L && !L.air ? L.bolts.find(b => b.i > (L.clipped.at(-1) ?? -1))?.pos ?? null : null),
    frame() { const n = this.next(), out = [pose.head, pose.hips, pose.lHand, pose.rHand]; if (n) out.push(n); return out; },
    startAt, stand, onLedge, ropeUsed, clippable, startClip, release, catchFall, softCatch, runOut, tightIn, forceClip: i => { L.clip = null; clipped(i); }, take, lower, askTake, askLower, lowerStep, handTarget, sit, gauges, draw,
    cancel(h) { if (L?.clip && L.clip.k === h.k) L.clip = null; h.rope = false; },
    // B5: your friend's rope is tight (the slack they give is under the good band): no hand may go higher than the hold it is on, until they give rope
    get ropeTight() { return !!(L && L.mate && S.phase === 'climb' && !L.hang && !L.stand && L.mate.slack < C.belay.good[0]); },
    fallUpdate(dt) { fallStep(dt); S.rd.update(dt, pose); if (L.fall.air) upright(); if (L.fall.t >= (L.fall.air ? AIR.catchT : K.catchT)) toHang(); },
    // HUD: height of the hips above the foot of the wall, clips made / draws on the route
    get info() { if (!L) return null; const q = clippable(); return { height: Math.max(0, pose.hips.y - L.wall.floor(pose.hips.x, pose.hips.z)), clips: L.clipped.length, total: L.bolts.length, can: q, mode: getClipMode(), hang: (L.hang || !!L.stand) && S.phase === 'climb' && !grips().length, stand: !!L.stand, view: !!L.view, taking: L.taking, lowering: S.phase === 'lower', line: L.line, clip: L.clip, clipped: L.clipped, bolts: L.bolts, falls: L.falls, sent: L.sent, style: L.style }; },
  };
}
