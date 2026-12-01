// Warm paper speech bubbles with a wobbly hand-drawn SVG outline and a tail. Positioned through lens.worldToScreen.
import * as THREE from 'three';
import { worldToScreen } from '../render/lens.js';
import { C } from '../config.js';

const NS = 'http://www.w3.org/2000/svg', ui = () => document.getElementById('ui'), v2 = new THREE.Vector2();
function wobble(w, h, seed) {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 3.2, R = 12, tail = 10, hh = h - tail;
  const pts = [], n = 7;
  for (let i = 0; i <= n; i++) pts.push([R + (w - 2 * R) * i / n, 0]);
  pts.push([w, R]); for (let i = 0; i <= 2; i++) pts.push([w, R + (hh - 2 * R) * i / 2]); pts.push([w - R * 0.3, hh - R * 0.3]);
  for (let i = n; i >= 0; i--) { const x = R + (w - 2 * R) * i / n; if (Math.abs(x - w / 2) < 14) { if (i === Math.round(n / 2)) { pts.push([w / 2 + 10, hh]); pts.push([w / 2, h]); pts.push([w / 2 - 8, hh]); } } else pts.push([x, hh]); }
  pts.push([R * 0.3, hh - R * 0.3]); for (let i = 2; i >= 0; i--) pts.push([0, R + (hh - 2 * R) * i / 2]); pts.push([R * 0.3, R * 0.3]);
  const q = pts.map(([x, y], i) => [x + (i === 0 ? 0 : r()), y + r()]);
  return 'M' + q.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L') + ' Z';
}
export function makeBubble(html, { fill = '#f8f0da', onClick = null, seed = 7 } = {}) {
  const el = document.createElement('div'); el.className = 'bub'; el.style.display = 'none';
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  path.setAttribute('fill', fill); path.setAttribute('stroke', C.pal.ink); path.setAttribute('stroke-width', '2.6'); path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path); el.appendChild(svg); const txt = document.createElement('div'); el.appendChild(txt);
  if (onClick) { el.style.cursor = 'pointer'; el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); onClick(); }); }
  ui().appendChild(el);
  let last = '';
  const b = {
    el, visible: false,
    set(h) { if (h !== last) { last = h; txt.innerHTML = h; this.redraw(); } },
    redraw() { const w = el.offsetWidth, h = el.offsetHeight; if (!w) return; svg.setAttribute('viewBox', `0 0 ${w} ${h}`); path.setAttribute('d', wobble(w, h, seed)); },
    show(v) { if (v === this.visible) return; this.visible = v; el.style.display = v ? 'block' : 'none'; if (v) this.redraw(); },
    place(world, camera, dy = 0) { worldToScreen(world, camera, v2); el.style.left = v2.x + 'px'; el.style.top = (v2.y + dy) + 'px'; },
  };
  b.set(html); return b;
}
