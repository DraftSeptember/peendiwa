// F3 (owner 2026-12-14: "I can't see which hold my hand is on, the body covers it"): which hand holds what, always on screen. A ring round every gripping hand in that hand's colour
// with a small L / R beside it (the mouse buttons), the same letter at a dragged hand and a dashed ring on the hold it would take; where the body covers a hand, the hand and its
// forearm are outlined through it. DOM/SVG over the canvas: no draw calls, no triangles, and nothing in the scene can cover it. update() returns the boxes the HUD keeps off.
import * as THREE from 'three';
import { C } from '../config.js';
import { INK } from './ink.js';
import { worldToScreen, lens } from '../render/lens.js';
import { JK } from '../climb/ik.js';

const SIDES = ['L', 'R'], COL = { L: C.pal.teal, R: C.pal.terracotta }, P = new THREE.Vector2(), E = new THREE.Vector2(), q = new THREE.Vector3();
const HAND = 'M-7 11L-9 1Q-16-2-14-7Q-11-9-8-5V-13Q-6-18-2-16Q3-19 6-15Q11-13 9-5L8 11Z';   // a mitten, fingers up, about 23 units across
// the body as the rig draws it (char/rig.js), as thick segments: [joint, joint, radius]
const BODY = [['chest', 'hips', 0.16], ['lSh', 'rSh', 0.11], ['hips', 'hips', 0.18], ['head', 'head', 0.19], ['neck', 'head', 0.07], ['tail', 'tail', 0.1],
  ['hips', 'lKnee', 0.11], ['hips', 'rKnee', 0.11], ['lKnee', 'lFoot', 0.07], ['rKnee', 'rFoot', 0.07], ['lSh', 'lEl', 0.07], ['rSh', 'rEl', 0.07]];
const line = new THREE.Line3(), p = new THREE.Vector3(), c = new THREE.Vector3(), eye = new THREE.Vector3();

// does the body stand between the camera and hand k? (its own forearm ends at the hand, so it is left out; the other forearm and hand count)
export function covered(pose, cam, k) {
  const j = JK[k], o = j === 'l' ? 'r' : 'l', hand = pose[j + 'Hand']; line.set(eye.setFromMatrixPosition(cam.matrixWorld), hand);
  const len = line.distance(); if (len < 0.1) return false;
  const hits = (a, b, r) => { for (let i = 0; i <= (a === b ? 0 : 6); i++) { p.lerpVectors(a, b, i / 6); const t = line.closestPointToPointParameter(p, true); if (t * len < len - 0.05 && line.at(t, c).distanceTo(p) < r + 0.02) return true; } return false; };
  return BODY.some(([a, b, r]) => !(a === j + 'Sh' && b === j + 'El') && hits(pose[a], pose[b], r)) || hits(pose[o + 'El'], pose[o + 'Hand'], 0.055);
}

export function createHandRings(slot) {   // slot: the node in the HUD the overlay takes the place of (stamina.js)
  const ov = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ov.id = 'handrings'; ov.setAttribute('class', 'ov'); ov.setAttribute('fill', 'none'); ov.setAttribute('stroke-linejoin', 'round'); ov.setAttribute('stroke-linecap', 'round'); ov.style.display = 'none';
  const ringG = (cls, col, width, dash = '', op = 1) => `<circle class="${cls}" style="display:none" stroke="${col}" stroke-width="${width}" stroke-opacity="${op}"${dash}/>`, DASH = ' stroke-dasharray="6 5"';
  ov.innerHTML = SIDES.map(k => `<g id="xr${k}" style="display:none"><path class="arm" stroke="#fff" stroke-opacity=".85" stroke-width="7"/><path class="arm" stroke="${COL[k]}" stroke-width="3.5" stroke-dasharray="7 6"/>`
    + `<g class="mit"><path d="${HAND}" stroke="#fff" stroke-width="6.5" vector-effect="non-scaling-stroke"/><path d="${HAND}" fill="${COL[k]}" fill-opacity=".4" stroke="${COL[k]}" stroke-width="3" vector-effect="non-scaling-stroke"/></g></g>`).join('')
    + SIDES.map(k => `<g id="ink${k}">${ringG('held', INK, 6.5, '', 0.6)}${ringG('take', INK, 6.5, DASH, 0.6)}</g>`).join('')   // both dark edges under both colours: two rings that cross (a match) do not hide each other
    + SIDES.map(k => `<g id="hr${k}">${ringG('held', COL[k], 3.5)}${ringG('take', COL[k], 3.5, DASH)}<g class="tag" style="display:none"><circle r="10.5" fill="${COL[k]}" stroke="${INK}" stroke-width="2"/><text y="5.3" text-anchor="middle" font-size="15" font-weight="800" fill="#fff">${k}</text></g></g>`).join('');
  slot.replaceWith(ov);
  const G = SIDES.map(k => { const g = ov.querySelector('#hr' + k), x = ov.querySelector('#xr' + k), e = ov.querySelector('#ink' + k), pair = c => [e.querySelector(c), g.querySelector(c)]; return { k, x, held: pair('.held'), take: pair('.take'), tag: g.querySelector('.tag'), arm: x.querySelectorAll('.arm'), mit: x.querySelector('.mit') }; });
  const ring = (els, x, y, r) => { for (const e of els) { e.style.display = ''; e.setAttribute('cx', x.toFixed(1)); e.setAttribute('cy', y.toFixed(1)); e.setAttribute('r', r.toFixed(1)); } };
  const tagAt = (o, x, y) => { o.tag.style.display = ''; o.tag.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); };
  let info = {};
  const at = { L: new THREE.Vector2(), R: new THREE.Vector2() };
  return {
    hide() { ov.style.display = 'none'; info = {}; },
    // what is drawn now, for the checks: {L: {state, x, y, r, tag: [x, y], xray}, R: ...}
    get info() { return info; },
    update(d, cam) {
      ov.style.display = ''; if (ov.getAttribute('viewBox') !== `0 0 ${lens.size.w} ${lens.size.h}`) ov.setAttribute('viewBox', `0 0 ${lens.size.w} ${lens.size.h}`);
      const boxes = [], pose = d.pose, s = Math.max(1, lens.size.h / 820), r = 15 * s, H = d.hands; info = {};
      for (const k of SIDES) worldToScreen(pose[JK[k] + 'Hand'], cam, at[k]);
      // two hands close together (a match): the rings stand side by side, L on the left, so both colours and letters read
      const held2 = SIDES.every(k => H[k].state === 'grip' || H[k].state === 'snap'), close = held2 && at.L.distanceTo(at.R) < 1.5 * r, mid = (at.L.x + at.R.x) / 2;
      for (const o of G) {
        const h = H[o.k], j = JK[o.k], held = h.state === 'grip' || h.state === 'snap', drag = h.state === 'drag', side = o.k === 'L' ? -1 : 1;
        for (const e of [...o.held, ...o.take, o.tag, o.x]) e.style.display = 'none'; if (!held && !drag) continue;
        const x = at[o.k].x, y = at[o.k].y, rx = close ? mid + side * 0.75 * r : x, i = (info[o.k] = { state: held ? 'held' : 'drag', x: rx, y, r, hand: [x, y], xray: covered(pose, cam, o.k) });
        const tx = rx + side * (r + (held ? 9 : 14) * s); tagAt(o, tx, y); i.tag = [tx, y];
        if (held) { ring(o.held, rx, y, r); boxes.push([Math.min(rx - r, tx - 11) - 2, y - r - 2, Math.max(rx + r, tx + 11) + 2, y + r + 2]); }
        else if (h.cand && (h.felt >= 0 || d.tierOf(h.cand.hold.i) > 0)) { d.S.wall.gripPos(h.cand.hold, h.cand.slot, q); worldToScreen(q, cam, E); ring(o.take, E.x, E.y, r + 4); i.take = [E.x, E.y, r + 4]; }   // (a hold never found has no marker: G13)
        if (!i.xray) continue;
        o.x.style.display = ''; worldToScreen(pose[j + 'El'], cam, E);
        worldToScreen(q.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(0.13).add(pose[j + 'Hand']), cam, P); const sc = Math.max(0.7, Math.hypot(P.x - x, P.y - y) / 23), dx = x - E.x, dy = y - E.y, l = Math.hypot(dx, dy) || 1;
        for (const a of o.arm) a.setAttribute('d', `M${E.x.toFixed(1)} ${E.y.toFixed(1)}L${(x - dx / l * 11 * sc).toFixed(1)} ${(y - dy / l * 11 * sc).toFixed(1)}`);
        o.mit.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(Math.atan2(dx, -dy) * 180 / Math.PI).toFixed(0)}) scale(${sc.toFixed(2)})`);
      }
      return boxes;
    },
  };
}
