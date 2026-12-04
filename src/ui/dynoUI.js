// G16a dyno overlay (DOM only, in the climb overlay svg): the charge arc by the hips, the aim line and ring (a burst only on a found hold: G13c puts no marker on bare rock),
// and in the flight a ring that closes on the aim at the top, marigold while a tap catches.
import * as THREE from 'three';
import { INK } from './ink.js';
import { t } from '../data/lang.js';
import { input } from '../core/input.js';
import { worldToScreen } from '../render/lens.js';

const P = new THREE.Vector2(), Q = new THREE.Vector2(), g4 = new THREE.Vector3(), W = '#fffdf2', GOLD = '#f2b441', n = v => v.toFixed(1);
const two = (cls, w, col, extra = '') => `<path class="${cls}o" stroke="${INK}" stroke-width="${w + 4}" ${extra}/><path class="${cls}" stroke="${col}" stroke-width="${w}" ${extra}/>`;
const arc = (x, y, r, a0, a1) => { const p = a => `${n(x + r * Math.cos(a))} ${n(y + r * Math.sin(a))}`; return `M${p(a0)}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`; };
const ring = (x, y, r) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0`;

export function createDynoUI(ov) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = 'ovdyno'; g.style.display = 'none';
  g.innerHTML = two('tr', 9, '#f8f0da') + two('fl', 9, GOLD) + two('ln', 3, W, 'stroke-dasharray="3 9"') + two('am', 3, W) + two('bu', 4, GOLD)
    + `<text class="tx" text-anchor="middle" font-size="18" font-weight="800" fill="${INK}" stroke="#f8f0da" stroke-width="5" stroke-linejoin="round" paint-order="stroke"></text>`;
  ov.appendChild(g);
  const el = k => [g.querySelector('.' + k + 'o'), g.querySelector('.' + k)], E = Object.fromEntries(['tr', 'fl', 'ln', 'am', 'bu'].map(k => [k, el(k)])), tx = g.querySelector('.tx');
  const set = (k, d, col) => { for (const e of E[k]) e.setAttribute('d', d); if (col) E[k][1].setAttribute('stroke', col); };
  const text = (s, x, y) => { if (tx.textContent !== s) tx.textContent = s; tx.setAttribute('x', n(x)); tx.setAttribute('y', n(y)); };
  const hide = () => { g.style.display = 'none'; };
  const found = (d, c) => c && d.tierOf(c.hold.i) > 0;
  const burst = (d, cam, c) => { d.S.wall.gripPos(c.hold, c.slot, g4); worldToScreen(g4, cam, Q); set('bu', ring(Q.x, Q.y, 23)); };
  return {
    hide,
    update(d, cam) {
      const s = d.dyno; if (!s) return hide();
      g.style.display = ''; for (const k in E) set(k, ''); text('', 0, 0);
      worldToScreen(d.pose.hips, cam, P); const hx = Math.min(innerWidth - 40, P.x + 54), hy = P.y;
      if (s.state === 'notice') return text(t('dyno').low, Math.max(110, Math.min(innerWidth - 110, P.x)), hy + 46);
      if (s.state === 'charge') {
        const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
        set('tr', arc(hx, hy, 22, a0, a0 + span), s.blocked ? '#a9aca0' : '#f8f0da');
        if (s.charge > 0.02) set('fl', arc(hx, hy, 22, a0, a0 + span * s.charge));
        if (s.blocked) return text(t('dyno').low, Math.max(110, Math.min(innerWidth - 110, P.x)), hy + 46);
        if (!s.ok) return;
        worldToScreen(s.origin, cam, P); worldToScreen(s.aim, cam, Q); set('ln', `M${n(P.x)} ${n(P.y)}L${n(Q.x)} ${n(Q.y)}`); set('am', ring(Q.x, Q.y, 15));
        if (found(d, s.cand)) burst(d, cam, s.cand);
        return;
      }
      worldToScreen(s.aim, cam, Q); const left = Math.max(0, 1 - s.t / s.apex), on = s.tap === null && Math.abs(s.t - s.apex) <= s.window, x = Q.x, y = Q.y;
      set('am', ring(x, y, 15)); set('fl', ring(x, y, 19 + 42 * left), on ? GOLD : W);
      if (found(d, s.cand)) burst(d, cam, s.cand);
      if (on) text(t('dyno')[input.mouse ? 'click' : 'tap'], x, y - 34);
    },
  };
}
