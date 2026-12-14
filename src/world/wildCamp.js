// N10 wild camps (island.json `wildCamps`, part of the hiking chunk, see trails.js): three marked spots along the trails, each by some climbing (its `near` problems).
// A spot is a stone ring and a post (in the marks mesh of trails.js). "Pitch tent" (or F) sets up a small trekking tent, logs and a fire in the ring (N6's My Camp, in a light
// form: no seat, no roasting, no decorations). "Rest here" at the tent: the screen fades, the day moves on one slot, the day's wear is gone and Nok is rested (as at My Camp),
// it is saved, and the camp is where you wake up after a reload (save.js hike.respawn) until you rest somewhere else. No fast travel: you walk to a camp.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { part, tri, propMat } from './campProps.js';
import { t, lang } from '../data/lang.js';
import { getHike, setHike, today, getProgress, setProgress, setBelayTired } from '../core/save.js';
import { clock, rest as nextSlot, SLOTS } from './conditions.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

export const WILD = { pillR: 3, restR: 2.6, restSec: 1.7, show: 130, pitchSec: 0.6 };

// a small trekking tent (local frame: door at +z), 2 m wide, 1.2 m high, 2.1 m long
function tentParts() {
  const a = 1.0, H = 1.2, Lz = 2.1, s = Math.hypot(a, H), phi = Math.atan2(H, a), P = [];
  P.push(part(new THREE.BoxGeometry(s, 0.05, Lz), '#e2763a', a / 2, H / 2, 0, 0, 0, -phi), part(new THREE.BoxGeometry(s, 0.05, Lz), '#d66a30', -a / 2, H / 2, 0, 0, 0, phi));
  P.push(tri([-a, 0, -Lz / 2], [a, 0, -Lz / 2], [0, H, -Lz / 2], '#b95826'));
  P.push(part(new THREE.BoxGeometry(2 * a - 0.12, 0.04, Lz - 0.1), '#5d6b4e', 0, 0.03, 0));
  P.push(part(new THREE.BoxGeometry(0.3, 0.06, Lz + 0.02), '#f4ecd8', 0, H - 0.02, 0));
  for (const sd of [-1, 1]) P.push(tri([sd * a, 0, Lz / 2], [sd * 0.16, H - 0.05, Lz / 2], [sd * 0.45, 0, Lz / 2], '#f2b441'));
  for (const sd of [-1, 1]) P.push(part(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 4), '#8a6f55', sd * (a + 0.35), 0.15, Lz / 2 + 0.3, 0, 0.6 * sd, 0));   // guy-line pegs
  return P;
}
function fireParts(a, b) {   // the logs in the ring (the ring's stones are in the marks mesh); a, b: the ground under the seat log's two ends over the ground at the fire
  const P = [];
  for (let k = 0; k < 4; k++) P.push(part(new THREE.CylinderGeometry(0.08, 0.09, 0.95, 6), k % 2 ? '#6e5035' : '#7a5a3c', 0, 0.16, 0, k * Math.PI / 4 + 0.3, Math.PI / 2 - 0.35, 0));
  const seat = part(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 6), '#7a5a3c', 0, 0, 0, Math.PI / 2, Math.PI / 2, 0);   // a log to sit on, across the fire from the tent
  P.push(seat.rotateZ(Math.atan((b - a) / 1.5)).translate(0, 0.12 + (a + b) / 2, -1.5));   // B3: lying on its own ground
  return P;
}
const FLAME = [['#ffb347', 0.32, 0.9], ['#ffe08a', 0.18, 0.55]];

export function createWildCamps(env) {
  const { D, scene, hero, cam, modes, veil, colliders, groundHeight, journal, ui } = env;
  const name = id => t('wcamp')[id] ?? id;
  const camps = D.wildCamps.map(c => ({ ...c, group: null, flame: null, pop: 1 }));
  const S = { near: null, door: null, rest: null };
  ui.pill('pitch', () => pitch(S.near?.id), 191); ui.pill('rest', () => rest(S.door?.id), 193);

  // where things stand: the tent's door faces the fire
  const lay = c => { const [fx, fz] = c.fire, [tx, tz] = c.tent, yaw = Math.atan2(fx - tx, fz - tz), dx = Math.sin(yaw), dz = Math.cos(yaw); return { yaw, door: [tx + dx * 1.6, tz + dz * 1.6], wake: [tx + dx * 1.7 + dz * 1.5, tz + dz * 1.7 - dx * 1.5] }; };   // wake: beside the door, facing the fire
  const flameMat = FLAME.map(([hex]) => new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.92, depthWrite: false }));
  function build(c) {
    const { yaw } = lay(c), g = new THREE.Group(); g.name = 'wildcamp-' + c.id;
    const [tx, tz] = c.tent, [fx, fz] = c.fire;
    // B3: the tent lies on the ground under its four corners (a slope of up to 20 deg: flat, its corners floated or sank 0.4 m), the seat log on the ground under its ends
    const under = (ox, oz, turn, x, z) => groundHeight(ox + Math.cos(turn) * x + Math.sin(turn) * z, oz - Math.sin(turn) * x + Math.cos(turn) * z);
    const [mm, pm, mp, pp] = [[-1, -1.05], [1, -1.05], [-1, 1.05], [1, 1.05]].map(([x, z]) => under(tx, tz, yaw, x, z)), up = new THREE.Vector3(-(pm + pp - mm - mp) / 4, 1, -(mp + pp - mm - pm) / 4 / 1.05).normalize();
    const tent = new THREE.Mesh(mergeGeometries(tentParts()), propMat()); tent.position.set(tx, (mm + pm + mp + pp) / 4, tz); tent.castShadow = tent.receiveShadow = true;
    tent.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up));
    const fy = groundHeight(fx, fz), end = x => under(fx, fz, yaw + Math.PI, x, -1.5) - fy, fp = fireParts(end(-0.75), end(0.75)), logs = new THREE.Mesh(mergeGeometries(fp), propMat()); fp.forEach(q => q.dispose()); logs.position.set(fx, groundHeight(fx, fz), fz); logs.rotation.y = yaw + Math.PI; logs.castShadow = true;
    const flame = new THREE.Group(); FLAME.forEach(([, r, h], i) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6).translate(0, h / 2, 0), flameMat[i]); m.renderOrder = 3; flame.add(m); });
    flame.position.set(fx, groundHeight(fx, fz) + 0.18, fz);
    g.add(tent, logs, flame); scene.add(g); c.group = g; c.flame = flame; c.tentMesh = tent;
    colliders.push({ x: tx, z: tz, r: 1.15, h: 1.4, wild: c.id }, { x: fx, z: fz, r: 0.75, h: 0.6, wild: c.id });
  }
  for (const c of camps) if (getHike().camps[c.id]) build(c);   // pitched on an earlier day: still there

  function pitch(id) {
    const c = camps.find(q => q.id === id); if (!c || c.group || modes.mode !== 'walk' || modes.uiOpen) return false;
    setHike(h => { h.camps[id] = { pitched: today(), rests: 0 }; }); build(c); c.pop = 0;
    ui.say(() => t('wildPitched'), 3.2); return true;
  }
  function rest(id) {
    const c = camps.find(q => q.id === id); if (!c?.group || S.rest || modes.mode !== 'walk' || modes.uiOpen) return false;
    S.rest = { c, t: 0, done: false }; modes.uiOpen = true; return true;
  }
  function sleep(c) {   // as My Camp's rest (world/myCamp.js), and this camp becomes the place you wake up
    nextSlot();
    const p = getProgress(); p.day = { date: today(), pops: 0, grips: 0, sessions: 0 }; setProgress(p);
    setBelayTired(false);
    setHike(h => { const r = h.camps[c.id] ||= { pitched: today(), rests: 0 }; r.rests++; h.respawn = c.id; });
    const { wake, yaw } = lay(c); hero.teleport(wake[0], wake[1], yaw); hero.s.speed = 0; cam.st.yaw = yaw;
    const slot = t('slot')[SLOTS[clock.slot]]; S.lastRest = { id: c.id, slot: SLOTS[clock.slot], at: Date.now() };
    ui.say(() => t('wildRested', name(c.id), lang === 'th' ? slot : slot.toLowerCase()), 3.6);
  }

  const pv = new THREE.Vector3();
  return {
    camps, S, pitch, rest, lay,
    spawnOf(id) { const c = camps.find(q => q.id === id); if (!c) return null; const { wake, yaw } = lay(c); return { zone: c.zone, pos: wake, yaw }; },
    key() { if (S.door) return rest(S.door.id); if (S.near) return pitch(S.near.id); return false; },
    update(dt, t0) {
      const hx = hero.s.x, hz = hero.s.z;
      for (const c of camps) {
        if (!c.group) continue;
        const on = Math.hypot(hx - c.fire[0], hz - c.fire[1]) < WILD.show; c.group.visible = on; if (!on) continue;
        if (c.pop < 1) { c.pop = Math.min(1, c.pop + dt / WILD.pitchSec); const k = c.pop, s = 0.3 + 0.7 * (1 - (1 - k) * (1 - k)) + Math.sin(k * Math.PI) * 0.08; c.tentMesh.scale.set(s, s, s); }
        const f = 1 + Math.sin(t0 * 13 + c.fire[0]) * 0.1 + Math.sin(t0 * 7.3) * 0.07; c.flame.scale.set(1 / Math.sqrt(f), f, 1 / Math.sqrt(f)); c.flame.rotation.y = t0 * 0.7;
      }
      if (S.rest) {
        const R = S.rest; R.t += dt; const k = R.t / WILD.restSec; veil.style.opacity = Math.max(0, Math.min(1, (0.5 - Math.abs(k - 0.5)) * 2.5));
        if (!R.done && k >= 0.5) { R.done = true; sleep(R.c); }
        if (k >= 1) { S.rest = null; veil.style.opacity = 0; modes.uiOpen = !!(journal?.open || journal?.sent); }
        S.near = S.door = null; return;
      }
      S.near = S.door = null;
      if (modes.mode !== 'walk' || modes.uiOpen || hero.s.busy) return;
      for (const c of camps) {
        const { door } = lay(c), y = groundHeight(c.at[0], c.at[1]); if (Math.abs(hero.s.y - y) > 4) continue;
        if (c.group) { if (Math.hypot(hx - door[0], hz - door[1]) < WILD.restR) { S.door = c; ui.show('rest', `${t('restHere')} · ${name(c.id)}`, pv.set(door[0], groundHeight(door[0], door[1]) + 2.2, door[1])); break; } }
        else if (Math.hypot(hx - c.at[0], hz - c.at[1]) < WILD.pillR) { S.near = c; ui.show('pitch', `${t('pitchTent')} · ${name(c.id)}`, pv.set(c.at[0], y + 2.4, c.at[1])); break; }
      }
    },
  };
}
