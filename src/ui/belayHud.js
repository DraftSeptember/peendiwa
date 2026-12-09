// B1b: all that belaying puts on the screen. What Nok says, in a paper bubble by her head, and once per save a one-line hint that fades. No gauge, no keys: you watch her and the rope.
import * as THREE from 'three';
import { C } from '../config.js';
import { makeBubble } from './bubble.js';
import { inkEl } from './ink.js';
import { t } from '../data/lang.js';
import { load, save } from '../core/save.js';

export function createBelayHud(camera) {
  const bub = makeBubble('', { seed: 43 }), at = new THREE.Vector3(), hint = document.createElement('div'); bub.el.id = 'nokbubble';
  hint.id = 'belayhint'; hint.className = 'inked'; hint.style.display = 'none'; document.getElementById('ui').appendChild(hint);
  let left = 0, top = null;
  return {
    // the belay starts: the hint, the first time ever
    begin() {
      const s = load(); if (s.belayHint) return; s.belayHint = true; save(s);
      left = C.belay.hintSec; hint.textContent = t('belayHint'); hint.style.display = 'block'; hint.style.opacity = 1; inkEl(hint, { r: 14, fill: '#f8f0da', seed: 47 });
    },
    end() { bub.show(false); left = 0; hint.style.display = 'none'; },
    // line: what she is saying now ('' = nothing); head: her head, in the world
    // (above her highest hand too: reaching up in a roof the hands go over her head, and the bubble must not cover them)
    update(dt, line, head, lHand, rHand) {
      const y = Math.max(head.y, lHand.y + 0.1, rHand.y + 0.1); top = top === null ? y : top + (y - top) * Math.min(1, dt * 8);
      if (line) { bub.set(line); bub.show(true); bub.place(at.copy(head).setY(Math.max(head.y + 0.24, top + 0.14)), camera); } else { bub.show(false); top = null; }
      if (left > 0) { left -= dt; hint.style.opacity = Math.min(1, left / 0.6).toFixed(2); if (left <= 0) hint.style.display = 'none'; }
    },
  };
}
