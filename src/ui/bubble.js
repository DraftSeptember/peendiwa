// Warm paper speech bubbles with a wobbly hand-drawn SVG outline and a tail. Positioned through lens.worldToScreen.
// place() keeps the box inside the screen and slides the tail so its tip stays on the anchor point.
import * as THREE from 'three';
import { worldToScreen, lens } from '../render/lens.js';
import { C } from '../config.js';

const NS = 'http://www.w3.org/2000/svg', ui = () => document.getElementById('ui'), v2 = new THREE.Vector2();
const TAIL = 10, R = 12, MARGIN = 8;
function wobble(w, h, seed, tx) {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 3.2, hh = h - TAIL, n = 7;
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([R + (w - 2 * R) * i / n, 0]);
  pts.push([w, R]); for (let i = 0; i <= 2; i++) pts.push([w, R + (hh - 2 * R) * i / 2]); pts.push([w - R * 0.3, hh - R * 0.3]);
  let placed = false;
  for (let i = n; i >= 0; i--) {
    const x = R + (w - 2 * R) * i / n;
    if (Math.abs(x - tx) < 16) { if (!placed) { placed = true; pts.push([tx + 10, hh], [tx, h], [tx - 8, hh]); } } else pts.push([x, hh]);
  }
  if (!placed) pts.push([tx + 10, hh], [tx, h], [tx - 8, hh]);
  pts.push([R * 0.3, hh - R * 0.3]); for (let i = 2; i >= 0; i--) pts.push([0, R + (hh - 2 * R) * i / 2]); pts.push([R * 0.3, R * 0.3]);
  // keep the tail tip exact (no jitter) so it can be measured against the head
  const q = pts.map(([x, y]) => (y === h ? [x, y] : [x + r(), y + r()]));
  return 'M' + q.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L') + ' Z';
}
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
const graphemes = t => (seg ? Array.from(seg.segment(t), s => s.segment) : Array.from(t));

export function makeBubble(html, { fill = '#f8f0da', onClick = null, seed = 7, maxWidth = 0 } = {}) {
  const el = document.createElement('div'); el.className = 'bub'; el.style.display = 'none'; el.style.transform = 'translate(0,-100%)';
  if (maxWidth) el.style.maxWidth = maxWidth + 'px';
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  path.setAttribute('fill', fill); path.setAttribute('stroke', C.pal.ink); path.setAttribute('stroke-width', '2.6'); path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path); el.appendChild(svg); const txt = document.createElement('div'); el.appendChild(txt);
  if (!onClick) el.style.pointerEvents = 'none'; // non-tappable bubbles (toast) must not capture drags
  if (onClick) { el.style.cursor = 'pointer'; el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); onClick(); }); }
  ui().appendChild(el);
  let last = '', tailX = -1, typed = null, rest = null, chars = [], shown = 0, acc = 0, cps = 40;
  const b = {
    el, visible: false, typing: false, tip: { x: 0, y: 0 }, // tip: screen position of the tail tip after place()
    set(h) { typed = rest = null; this.typing = false; if (h !== last) { last = h; txt.innerHTML = h; this.redraw(); } },
    // type plain text on, character by character; the box is sized for the full text from the start
    say(text, speed = 40) {
      last = ''; chars = graphemes(text); shown = 0; acc = 0; cps = speed; this.typing = true;
      txt.textContent = ''; typed = document.createElement('span'); rest = document.createElement('span'); rest.style.visibility = 'hidden'; rest.textContent = text;
      txt.append(typed, rest); this.redraw();
    },
    tick(dt) {
      if (!this.typing) return; acc += dt * cps; const n = Math.floor(acc); if (n <= 0) return; acc -= n;
      shown = Math.min(chars.length, shown + n); this.paint(); if (shown >= chars.length) this.typing = false;
    },
    skip() { if (!this.typing) return; shown = chars.length; this.typing = false; this.paint(); },
    paint() { typed.textContent = chars.slice(0, shown).join(''); rest.textContent = chars.slice(shown).join(''); },
    redraw() { const w = el.offsetWidth, h = el.offsetHeight; if (!w) return; svg.setAttribute('viewBox', `0 0 ${w} ${h}`); path.setAttribute('d', wobble(w, h, seed, tailX < 0 ? w / 2 : tailX)); },
    show(v) { if (v === this.visible) return; this.visible = v; el.style.display = v ? 'block' : 'none'; if (v) this.redraw(); },
    place(world, camera, dy = 0) {
      worldToScreen(world, camera, v2);
      const w = el.offsetWidth, h = el.offsetHeight, W = lens.size.w, H = lens.size.h;
      const left = Math.max(MARGIN, Math.min(W - w - MARGIN, v2.x - w / 2));
      let top = v2.y + dy; if (top - h < MARGIN) top = Math.min(h + MARGIN, H - MARGIN); // head near the top edge: drop the box down
      const tx = Math.max(R + 6, Math.min(w - R - 6, v2.x - left));
      el.style.left = left + 'px'; el.style.top = top + 'px';
      if (Math.abs(tx - tailX) > 0.5) { tailX = tx; this.redraw(); }
      this.tip.x = left + tx; this.tip.y = top;
    },
  };
  b.set(html); return b;
}
