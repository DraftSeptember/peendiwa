// N19: sitting on the placed log bench and lying back in the hammock (world/decor.js seats). The pill "Sit" / "Rest in the hammock" (E) in My Camp's row (ui/campHud.js);
// the hero lerps onto the seat and blends to a simple pose (the bench: as on the fire's logs; the hammock: leaning back, legs up). Stand up: the pill, Esc, or walk away.
// The seat's own colliders are off while you sit (you sit inside its footprint). Part of the camp's lazy chunk; placer.js makes it.
import * as THREE from 'three';
import { newPose, ik2, JOINTS } from '../char/rig.js';
import { groundHeight } from './terrain.js';

const UP = new THREE.Vector3(0, 1, 0), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = x => x * x * (3 - 2 * x), wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
export const SIT = { reach: 1.7, blend: 0.6 };

export function createDecorSit({ hero, modes, camp, journal, colliders, items, ITEMS, inp }) {
  const S = { want: false, k: 0, item: null, seat: null, from: [0, 0], yaw0: 0, off: [] }, sp = newPose();
  const f3 = new THREE.Vector3(), r3 = new THREE.Vector3(), hip = new THREE.Vector3(), foot = new THREE.Vector3(), sh = new THREE.Vector3(), hand = new THREE.Vector3(), pole = new THREE.Vector3();
  // a seat of a placed thing in island metres: x, z, y (seat height over the item's base), face (the yaw the sitter looks along), lie (the hammock)
  const world = (it, s) => { const c = Math.cos(it.yaw), n = Math.sin(it.yaw); return { x: it.x + s.x * c + s.z * n, z: it.z - s.x * n + s.z * c, y: it.y + s.y, face: it.yaw, lie: !!s.lie }; };
  const api = { SIT, get on() { return S.want; }, get k() { return S.k; }, get item() { return S.item; }, get seat() { return S.seat; } };
  // the nearest free seat in reach: {it, s} or null
  api.near = () => {
    let best = null, bd = SIT.reach;
    for (const it of items) for (const s of ITEMS[it.k].seats ?? []) { const w = world(it, s), d = Math.hypot(hero.s.x - w.x, hero.s.z - w.z); if (d < bd) { bd = d; best = { it, s: w }; } }
    return best;
  };
  api.sit = (n = api.near()) => {
    if (S.want || !n || modes.mode !== 'walk' || camp.own.size || camp.restT >= 0) return false;
    Object.assign(S, { want: true, item: n.it, seat: n.s, from: [hero.s.x, hero.s.z], yaw0: hero.s.yaw });
    S.off = (n.it.cols ?? []).filter(c => colliders.includes(c)); for (const c of S.off) colliders.splice(colliders.indexOf(c), 1);
    camp.own.add('dsit'); modes.uiOpen = true; return true;
  };
  // up again: a step off the front of the seat (the pose blends back to standing there)
  const leave = () => { S.want = false; const st = S.seat; if (st) { const f = st.lie ? 0.9 : 0.7; hero.s.x = st.x + Math.sin(st.face) * f; hero.s.z = st.z + Math.cos(st.face) * f; } };
  api.stand = () => { if (!S.want) return false; leave(); return true; };
  api.label = () => (api.near()?.s.lie ? 'decoLie' : 'campSit');

  function pose(seat) {
    f3.set(Math.sin(seat.face), 0, Math.cos(seat.face)); r3.set(-f3.z, 0, f3.x);
    const lie = seat.lie, back = lie ? 0.3 : 0.03;
    sp.hips.set(seat.x, seat.y + 0.12, seat.z).addScaledVector(f3, -back * 0.3);
    sp.tail.copy(sp.hips).addScaledVector(f3, -0.2).addScaledVector(UP, 0.06);
    sp.chest.copy(sp.hips).addScaledVector(UP, lie ? 0.3 : 0.42).addScaledVector(f3, lie ? -0.28 : 0.03);
    sp.neck.copy(sp.chest).addScaledVector(UP, lie ? 0.12 : 0.17).addScaledVector(f3, lie ? -0.12 : 0.02);
    sp.head.copy(sp.neck).addScaledVector(UP, 0.16).addScaledVector(f3, lie ? -0.04 : 0.05);
    for (const k of ['l', 'r']) {
      const sd = k === 'l' ? 1 : -1;
      hip.copy(sp.hips).addScaledVector(r3, sd * 0.1);
      if (lie) foot.copy(sp.hips).addScaledVector(f3, 0.78).addScaledVector(r3, sd * 0.14).addScaledVector(UP, 0.12);   // legs out along the cloth
      else { foot.set(seat.x + f3.x * 0.55 + r3.x * sd * 0.17, 0, seat.z + f3.z * 0.55 + r3.z * sd * 0.17); foot.y = groundHeight(foot.x, foot.z) + 0.07; }
      sp[k + 'Foot'].copy(foot); pole.copy(f3).addScaledVector(UP, 0.5); ik2(hip, foot, 0.46, 0.46, pole, sp[k + 'Knee']);
      sh.copy(sp.chest).addScaledVector(r3, sd * 0.2).addScaledVector(UP, -0.07); sp[k + 'Sh'].copy(sh);
      if (lie) hand.copy(sp.hips).addScaledVector(UP, 0.2).addScaledVector(f3, 0.06).addScaledVector(r3, sd * 0.08);   // hands on the belly
      else hand.copy(sp[k + 'Knee']).addScaledVector(UP, 0.05).addScaledVector(r3, -sd * 0.02);
      sp[k + 'Hand'].copy(hand); pole.copy(f3).multiplyScalar(-0.5).addScaledVector(r3, sd * 0.6).addScaledVector(UP, -0.2); ik2(sh, hand, 0.39, 0.39, pole, sp[k + 'El']);
    }
  }
  api.update = dt => {
    if (S.want && (inp.move().mag > 0.4 || !items.includes(S.item))) leave();   // walk away: stand up
    S.k = clamp(S.k + (S.want ? dt : -dt) / SIT.blend); const e = sm(S.k);
    if (S.seat && S.k > 0) {
      const seat = S.seat;
      if (S.want) { hero.s.x = S.from[0] + (seat.x - S.from[0]) * e; hero.s.z = S.from[1] + (seat.z - S.from[1]) * e; hero.s.yaw = S.yaw0 + wrap(seat.face - S.yaw0) * e; }
      hero.s.speed = 0; hero.s.vx = hero.s.vz = 0;
      pose(seat); for (const j of JOINTS) hero.pose[j].lerp(sp[j], e);
    }
    if (!S.want && S.k === 0 && camp.own.has('dsit')) {   // stood up: the seat's colliders back
      for (const c of S.off) if (items.includes(S.item) && !colliders.includes(c)) colliders.push(c);
      S.off = []; S.item = S.seat = null; camp.own.delete('dsit'); modes.uiOpen = !!(journal.open || journal.sent || camp.own.size);
    }
  };
  inp.on('key', c => { if (c === 'Escape' && S.want && !journal.open) api.stand(); });
  return api;
}
