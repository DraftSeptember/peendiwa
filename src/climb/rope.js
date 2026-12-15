// L1 rope: one Verlet chain from the climber's tie-in through every pin (a pulling hand, the clipped quickdraws, the belayer) drawn as one thin three-sided tube: one mesh, one draw call.
// Every span between two pins gets its share of the points; its rest length is the straight distance plus that span's slack, so rope pays out as the climber moves.
import * as THREE from 'three';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { damp } from '../core/ease.js';

const K = C.climb.lead, N = K.rope, SIDES = 3, G = -9.8;
// B1b: how low a span of `len` m hangs under its ends with `slack` m of extra rope (0 = straight). The true sag of a shallow rope is sqrt(3 len slack / 8).
export const sagDepth = (len, slack) => { const S = C.belay.sag; return slack <= 0 ? 0 : S.k * Math.sqrt(3 * len * slack / 8) + Math.max(0, slack - C.belay.good[1]) * S.over; };
export function createRope() {
  const pts = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), q: new THREE.Vector3() }));
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(N * SIDES * 3), nor = new Float32Array(N * SIDES * 3), ix = [];
  for (let i = 0; i < N - 1; i++) for (let s = 0; s < SIDES; s++) { const a = i * SIDES + s, b = i * SIDES + (s + 1) % SIDES, c = a + SIDES, d = b + SIDES; ix.push(a, b, c, b, d, c); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * SIDES * 2), 2)); geo.setIndex(ix);
  const mesh = new THREE.Mesh(geo, toon(C.pal.terracotta)); mesh.frustumCulled = false; mesh.visible = false; mesh.name = 'rope';
  let pinAt = [], key = '', depth = 0; const base = new THREE.Color(C.pal.terracotta);
  const sag = { on: false, depth: 0, want: 0, from: 0, to: 0, low: new THREE.Vector3(), dir: new THREE.Vector3() };   // B1b: the hanging span as drawn (depth: measured below its chord)
  const chord = new THREE.Vector3(), belly = new THREE.Vector3(), out = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), o = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() }, UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  // which chain point sits on which pin: spans share the N - 1 segments by length, at least one each
  function share(pins, wide) {
    const len = pins.slice(1).map((p, i) => (p.distanceTo(pins[i]) + 0.05) * (i === wide ? C.belay.sag.weight : 1)), total = len.reduce((s, v) => s + v, 0), n = len.map(v => Math.max(1, Math.round(v / total * (N - 1))));
    let extra = n.reduce((s, v) => s + v, 0) - (N - 1);
    while (extra) { const i = n.reduce((best, v, j) => (extra > 0 ? (v > 1 && (best < 0 || v > n[best]) ? j : best) : (best < 0 || len[j] / v > len[best] / n[best] ? j : best)), -1); if (i < 0) break; n[i] -= Math.sign(extra); extra -= Math.sign(extra); }
    const at = [0]; for (const v of n) at.push(at.at(-1) + v); at[at.length - 1] = N - 1; return at;
  }
  function lay(pins) { for (let s = 0; s < pins.length - 1; s++) for (let i = pinAt[s]; i <= pinAt[s + 1]; i++) { const k = (i - pinAt[s]) / Math.max(1, pinAt[s + 1] - pinAt[s]); pts[i].p.lerpVectors(pins[s], pins[s + 1], k); pts[i].q.copy(pts[i].p); } }
  const api = {
    mesh, pts, sag,
    get pinAt() { return pinAt; },
    // pins: world points tie-in first, belayer last. slack[i]: extra metres of span i. k: changes when the set of pins does. wall: keeps the rope off the rock
    // hang (B1b): {i, slack} = span i is drawn as the curve its slack makes, instead of the chain's own settling
    update(dt, pins, slack, k, wall, hang = null) {
      if (k !== key || pinAt.length !== pins.length) { const first = !key; key = k; pinAt = share(pins, hang?.i); if (first) lay(pins); else { for (let s = 0; s < pins.length; s++) pts[pinAt[s]].p.copy(pins[s]); lay(pins); } }
      const h = Math.min(dt, 1 / 30), pinned = new Set(pinAt);
      for (let i = 0; i < N; i++) { const x = pts[i]; if (pinned.has(i)) continue; const vx = (x.p.x - x.q.x) * 0.9, vy = (x.p.y - x.q.y) * 0.9, vz = (x.p.z - x.q.z) * 0.9; x.q.copy(x.p); x.p.x += vx; x.p.y += vy + G * h * h; x.p.z += vz; }
      pinAt.forEach((i, s) => { pts[i].p.copy(pins[s]); pts[i].q.copy(pins[s]); });
      const rest = pins.slice(1).map((p, s) => (p.distanceTo(pins[s]) + (slack[s] || 0)) / (pinAt[s + 1] - pinAt[s]));
      for (let it = 0; it < 14; it++) for (let s = 0; s < rest.length; s++) for (let i = pinAt[s]; i < pinAt[s + 1]; i++) {
        const A = pts[i], B = pts[i + 1], wa = pinned.has(i) ? 0 : 1, wb = pinned.has(i + 1) ? 0 : 1; if (!(wa + wb)) continue; t.subVectors(B.p, A.p); const l = t.length() || 1e-6, f = (l - rest[s]) / l / (wa + wb); A.p.addScaledVector(t, f * wa); B.p.addScaledVector(t, -f * wb);
      }
      sag.on = !!hang;
      if (hang) {
        const P = pins[hang.i], Q = pins[hang.i + 1], a0 = pinAt[hang.i], a1 = pinAt[hang.i + 1];
        sag.want = sagDepth(P.distanceTo(Q), hang.slack); depth += (sag.want - depth) * damp(C.belay.sag.ease, dt); sag.from = a0; sag.to = a1;
        // the belly hangs under a slanting chord, and bows OUT from the wall when the chord is near vertical (the belayer is under the draw: a plain 'down' would fold the rope onto itself)
        chord.subVectors(Q, P).normalize(); belly.copy(UP).multiplyScalar(-1).addScaledVector(chord, chord.y);
        if (wall) { out.copy(wall.front).setY(0).normalize(); belly.addScaledVector(out.addScaledVector(chord, -out.dot(chord)), 0.8); }
        if (belly.lengthSq() < 1e-4) belly.copy(out); belly.normalize(); sag.dir.copy(belly);
        for (let i = a0 + 1; i < a1; i++) { const u = (i - a0) / (a1 - a0), p = pts[i].p; p.lerpVectors(P, Q, u).addScaledVector(belly, 4 * depth * u * (1 - u)); pts[i].q.copy(p); }
      }
      if (wall) for (let i = 0; i < N; i++) { if (pinned.has(i)) continue; const p = pts[i].p, c = wall.clearance(p, o); if (c < 0.03 && c > -1) p.addScaledVector(o.n, 0.03 - c); const fl = wall.floor(p.x, p.z) + 0.02; if (p.y < fl) p.y = fl; }
      if (hang) {
        const P = pts[sag.from].p, Q = pts[sag.to].p; sag.depth = 0; sag.low.copy(P);
        for (let i = sag.from + 1; i < sag.to; i++) { const u = (i - sag.from) / (sag.to - sag.from); t.lerpVectors(P, Q, u).sub(pts[i].p); const d = -t.dot(sag.dir); if (d > sag.depth) { sag.depth = d; sag.low.copy(pts[i].p); } }   // (how far it bellies from its chord, and where)
      }
      draw();
    },
    // N5: the belay paints the rope by its slack (a THREE.Color, or null for the plain rope colour)
    tint(c) { mesh.material.color.copy(c ?? base); },
    reset() { key = ''; pinAt = []; mesh.visible = false; depth = 0; sag.on = false; mesh.material.color.copy(base); },
  };
  function draw() {
    for (let i = 0; i < N; i++) {
      t.subVectors(pts[Math.min(N - 1, i + 1)].p, pts[Math.max(0, i - 1)].p).normalize(); a.crossVectors(t, Math.abs(t.y) > 0.9 ? X : UP).normalize(); b.crossVectors(t, a);
      for (let s = 0; s < SIDES; s++) {
        const q = s / SIDES * Math.PI * 2, nx = a.x * Math.cos(q) + b.x * Math.sin(q), ny = a.y * Math.cos(q) + b.y * Math.sin(q), nz = a.z * Math.cos(q) + b.z * Math.sin(q), k = (i * SIDES + s) * 3, p = pts[i].p;
        pos[k] = p.x + nx * K.ropeW; pos[k + 1] = p.y + ny * K.ropeW; pos[k + 2] = p.z + nz * K.ropeW; nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  }
  return api;
}
