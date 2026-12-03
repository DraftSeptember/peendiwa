// G13: grip stability ring. A thin ring round a hand, only while it grips an Unknown hold: it draws in and turns paper -> marigold -> terracotta as the slip risk rises.
// DOM/SVG overlay (no draw calls). It marks the hand, never the rock. update() returns the rings' screen boxes so the HUD keeps off them.
import * as THREE from 'three';
import { C } from '../config.js';
import { INK } from './ink.js';
import { worldToScreen, lens } from '../render/lens.js';

const M = C.climb.mastery, P = new THREE.Vector2(), SIDES = ['L', 'R'];
const COL = ['#f8f0da', C.pal.marigold, C.pal.terracotta].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
export const ringColor = r => { const x = Math.min(1, Math.max(0, r)) * 2, i = Math.min(1, Math.floor(x)), k = x - i; return `rgb(${COL[i].map((v, j) => Math.round(v + (COL[i + 1][j] - v) * k)).join(',')})`; };
export const ringRadius = r => M.ringPx[0] + (M.ringPx[1] - M.ringPx[0]) * Math.min(1, Math.max(0, r));

export function createGripRing(ui) {
  const ov = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ov.id = 'gripring'; ov.setAttribute('class', 'ov'); ov.setAttribute('fill', 'none'); ov.style.display = 'none';
  ov.innerHTML = SIDES.map(k => `<g id="gr${k}" style="display:none"><circle class="u" stroke="${INK}" stroke-opacity=".55" stroke-width="5"/><circle class="c" stroke-width="2.4"/></g>`).join(''); ui.appendChild(ov);
  const G = SIDES.map(k => { const g = ov.querySelector('#gr' + k); return { k, g, u: g.querySelector('.u'), c: g.querySelector('.c') }; });
  return {
    hide() { ov.style.display = 'none'; },
    update(d, cam) {
      ov.style.display = ''; if (ov.getAttribute('viewBox') !== `0 0 ${lens.size.w} ${lens.size.h}`) ov.setAttribute('viewBox', `0 0 ${lens.size.w} ${lens.size.h}`);
      const boxes = [];
      for (const o of G) {
        const h = d.hands[o.k], on = (h.state === 'grip' || h.state === 'snap') && d.tierOf(h.hold.i) === 0; o.g.style.display = on ? '' : 'none'; if (!on) continue;
        worldToScreen(h.pos, cam, P); const r = ringRadius(h.risk);
        for (const e of [o.u, o.c]) { e.setAttribute('cx', P.x.toFixed(1)); e.setAttribute('cy', P.y.toFixed(1)); e.setAttribute('r', r.toFixed(1)); }
        o.c.setAttribute('stroke', ringColor(h.risk)); boxes.push([P.x - r - 3, P.y - r - 3, P.x + r + 3, P.y + r + 3]);
      }
      return boxes;
    },
  };
}
