// Gate furniture, shared by the hub gaps and the sector exits: wooden arrow sign, flank rocks, a marigold ground ring, and the paper name label (DOM).
import * as THREE from 'three';
import { paint, T, blob } from './props.js';
import { C } from '../config.js';
import { SECTORS, GATE_R } from './gen/layout.js';
import { makeBubble } from '../ui/bubble.js';
import { lang, onLang } from '../data/lang.js';
import { modes } from '../core/modes.js';

const SIGN_OFF = 2.5, ROCK_OFF = 3.6;
const side = g => [Math.cos(g.outYaw), -Math.sin(g.outYaw)];
// geometries (painted, ready to merge) + colliders [x, z, r, h]
export function gateParts(g, ground) {
  const parts = [], colliders = [], [px, pz] = side(g), ry = g.outYaw + Math.PI, [x, z] = g.pos; // the board is broadside to the path, its tip pointing at the ring
  const sx = x + px * SIGN_OFF, sz = z + pz * SIGN_OFF, y = ground(sx, sz);
  const add = (geo, hex, ...t) => parts.push(T(paint(geo, hex), ...t));
  const ox = Math.sin(g.outYaw), oz = Math.cos(g.outYaw);
  add(new THREE.CylinderGeometry(0.08, 0.11, 2.1, 6), '#6b4f3a', sx, y + 0.95, sz);
  add(new THREE.BoxGeometry(1.1, 0.36, 0.1), '#8a6f55', sx - px * 0.15, y + 1.8, sz - pz * 0.15, 1, 1, 1, 0, 0, ry);
  parts.push(paint(new THREE.ConeGeometry(0.34, 0.45, 4).rotateY(Math.PI / 4).rotateZ(-Math.PI / 2).scale(1, 1, 0.22).translate(0.92, 0, 0).rotateY(ry).translate(sx, y + 1.8, sz), '#8a6f55'));
  add(new THREE.BoxGeometry(0.8, 0.3, 0.12), '#eef6ea', sx, y + 1.35, sz, 1, 1, 1, 0, 0, ry);
  colliders.push([sx, sz, 0.2, 2]);
  for (const s of [-1, 1]) {
    const rx = x + px * s * ROCK_OFF + ox * 0.8, rz = z + pz * s * ROCK_OFF + oz * 0.8, gy = ground(rx, rz);
    parts.push(blob(rx, gy + 0.25, rz, 0.7, 0.75, '#e9e2cf', '#a9aca0', s * 3 + x), blob(rx + ox * 0.7, gy + 0.1, rz + oz * 0.7, 0.38, 0.7, '#e9e2cf', '#8a6f55', s + z));
    colliders.push([rx, rz, 0.6, 1]);
  }
  const ring = paint(new THREE.RingGeometry(GATE_R - 0.28, GATE_R - 0.08, 28).rotateX(-Math.PI / 2).translate(x, 0, z), '#f2b441'), p = ring.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) + 0.05);
  parts.push(ring);
  return { parts, colliders };
}

// paper label with the destination name over each sign; one DOM node per gate, kept for the session
const labels = new Map(), v = new THREE.Vector3(), c = new THREE.Vector3();
const html = to => `<div class="t2">${SECTORS[to][lang === 'th' ? 1 : 0]}</div>`;
onLang(() => labels.forEach((b, k) => b.set(html(k.split('>')[1]))));
export function updateGateLabels(from, gates, hero, camera, ground) {
  for (const g of gates) {
    const key = from + '>' + g.to; let b = labels.get(key);
    if (!b) { b = makeBubble(html(g.to), { seed: 81 + labels.size }); b.el.classList.add('gatelb'); b.el.dataset.gate = key; labels.set(key, b); }
    const [px, pz] = side(g), x = g.pos[0] + px * SIGN_OFF, z = g.pos[1] + pz * SIGN_OFF, d = Math.hypot(hero.s.x - g.pos[0], hero.s.z - g.pos[1]);
    v.set(x, ground(x, z) + 2.15, z); c.copy(v).applyMatrix4(camera.matrixWorldInverse);
    const show = modes.mode === 'walk' && !modes.uiOpen && d < C.world.gateLabelRange && c.z < -0.5 && Math.abs(c.x) < -c.z * 2.2 && Math.abs(c.y) < -c.z * 1.4;
    b.show(show); if (show) b.place(v, camera);
  }
}
export function hideGateLabels(from) { labels.forEach((b, k) => { if (k.startsWith(from + '>')) b.show(false); }); }
