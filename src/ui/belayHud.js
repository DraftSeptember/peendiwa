// B1b: all that belaying puts on the screen. What Nok says, in a paper bubble by her head, and once per save a one-line hint that fades. No gauge: you watch her and the rope.
// B1d: and, with the prompts setting on, at three moments only, a key cap beside her ("S" at a clip, "Space" as she comes off) and a ring that closes onto her as the rope comes tight (tap Shift when it meets her).
// They are placed from her own screen box (her joints plus a margin): beside it, never over it, never more than `C.belay.near` px away.
import * as THREE from 'three';
import { C } from '../config.js';
import { makeBubble } from './bubble.js';
import { INK, inkEl } from './ink.js';
import { lens, worldToScreen } from '../render/lens.js';
import { t } from '../data/lang.js';
import { load, save } from '../core/save.js';
import { dock } from './theme.js';   // N8
import { damp } from '../core/ease.js';

export function createBelayHud(camera) {
  const bub = makeBubble('', { seed: 43 }), at = new THREE.Vector3(), hint = document.createElement('div'); bub.el.id = 'nokbubble';
  hint.id = 'belayhint'; hint.className = 'inked'; hint.style.display = 'none'; document.getElementById('ui').appendChild(hint); dock(hint, 'bc', 5);   // N8: the bottom row, wrapped on a phone
  const K = C.belay, ui = document.getElementById('ui'), v2 = new THREE.Vector2(), P = ['head', 'chest', 'hips', 'lSh', 'rSh', 'lEl', 'rEl', 'lHand', 'rHand', 'lKnee', 'rKnee', 'lFoot', 'rFoot'];
  const cap = document.createElement('div'), capTxt = document.createElement('b'), capFill = document.createElement('i'), ring = document.createElement('div');
  cap.id = 'belaycap'; cap.className = 'inked kcap'; cap.style.display = 'none'; cap.append(capFill, capTxt); ring.id = 'belayring'; ring.style.display = 'none'; ui.insertBefore(ring, bub.el); ui.insertBefore(cap, bub.el);   // (under her bubble)
  let left = 0, top = null, capKey = '', capSolid = null;
  // her screen box: every joint through the lens, 9 px for the thickness of the body
  const box = (pose, o = {}) => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const j of P) { worldToScreen(pose[j], camera, v2); x0 = Math.min(x0, v2.x); x1 = Math.max(x1, v2.x); y0 = Math.min(y0, v2.y); y1 = Math.max(y1, v2.y); }
    worldToScreen(pose.hips, camera, v2); o.hx = v2.x; o.hy = v2.y;
    o.x0 = x0 - 9; o.y0 = y0 - 9; o.x1 = x1 + 9; o.y1 = y1 + 9; return o;
  };
  const rects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const drawCap = (c, bx) => {
    if (!c) { cap.style.display = 'none'; capKey = ''; return; }
    if (cap.style.display === 'none') cap.style.display = 'block';
    if (capTxt.textContent !== c.key) capTxt.textContent = c.key;
    capFill.style.display = c.fill === undefined ? 'none' : 'block'; if (c.fill !== undefined) capFill.style.width = `calc((100% - 12px) * ${c.fill.toFixed(2)})`;
    const w = cap.offsetWidth, h = cap.offsetHeight, key = `${c.key}|${c.solid}|${w}x${h}`;
    if (w && key !== capKey) { capKey = key; inkEl(cap, { r: 10, fill: c.solid ? '#f2b441' : '#f8f0da', seed: c.key === 'S' ? 61 : 63 }); }
    // beside her hips: to the right of her box, or to the left when there is no room; clear of her bubble
    const W = lens.size.w, H = lens.size.h, g = K.gap;
    let x = bx.x1 + g; if (x + w > W - 16) x = bx.x0 - g - w; x = Math.max(16, Math.min(W - 16 - w, x));
    let y = Math.max(16, Math.min(H - 16 - h, bx.hy - h / 2));
    const bb = bub.el.style.display !== 'none' ? bub.el.getBoundingClientRect() : null;
    if (bb && rects({ left: x, right: x + w, top: y, bottom: y + h }, { left: bb.left - 4, right: bb.right + 4, top: bb.top - 4, bottom: bb.bottom + 4 })) y = Math.min(H - 16 - h, bb.bottom + 8);
    cap.style.left = x.toFixed(1) + 'px'; cap.style.top = y.toFixed(1) + 'px';
  };
  const drawRing = (r, bx) => {
    if (!r) { ring.style.display = 'none'; return; }
    ring.style.display = 'block'; ring.classList.toggle('hit', !!r.hit);
    const pad = 4 + (K.near - 30) * (1 - r.p) ** 1, x = bx.x0 - pad, y = bx.y0 - pad, w = bx.x1 - bx.x0 + pad * 2, h = bx.y1 - bx.y0 + pad * 2;
    ring.style.left = x.toFixed(1) + 'px'; ring.style.top = y.toFixed(1) + 'px'; ring.style.width = w.toFixed(1) + 'px'; ring.style.height = h.toFixed(1) + 'px'; ring.style.opacity = Math.min(1, 0.25 + r.p * 3).toFixed(2);
  };
  return {
    // the belay starts: the hint, the first time ever
    begin() {
      const s = load(); if (s.belayHint) return; s.belayHint = true; save(s);
      left = C.belay.hintSec; hint.textContent = t('belayHint'); hint.style.display = 'block'; hint.style.opacity = 1; inkEl(hint, { r: 14, fill: '#f8f0da', seed: 47 });
    },
    end() { bub.show(false); left = 0; hint.style.display = 'none'; cap.style.display = 'none'; ring.style.display = 'none'; capKey = ''; },
    // line: what she is saying now ('' = nothing); head: her head, in the world
    // (above her highest hand too: reaching up in a roof the hands go over her head, and the bubble must not cover them)
    // cue: what to prompt now ({cap: {key, solid, fill?} | null, ring: {p 0..1 (1 = meets her), hit} | null}), pose: hers
    update(dt, line, head, lHand, rHand, cue = null, pose = null) {
      const y = Math.max(head.y, lHand.y + 0.1, rHand.y + 0.1); top = top === null ? y : top + (y - top) * damp(8, dt);
      if (line) { bub.set(line); bub.show(true); bub.place(at.copy(head).setY(Math.max(head.y + 0.24, top + 0.14)), camera); } else { bub.show(false); top = null; }
      if (cue && pose && (cue.cap || cue.ring)) { const bx = box(pose, {}); drawCap(cue.cap, bx); drawRing(cue.ring, bx); } else { if (cap.style.display !== 'none') drawCap(null); if (ring.style.display !== 'none') drawRing(null); }
      if (left > 0) { left -= dt; hint.style.opacity = Math.min(1, left / 0.6).toFixed(2); if (left <= 0) hint.style.display = 'none'; }
    },
  };
}
