// Paper bubbles with an inked outline and a tail (ink.js). Positioned through lens.worldToScreen: place() keeps the box inside the screen (16 px) and slides the tail so its tip stays on the anchor.
// Dialogue mode (el.dataset.npc, set by the NPC owner): name tab, page dots, nodding arrow (close mark on the last page). Tappable bubbles are real buttons.
import * as THREE from 'three';
import { worldToScreen, lens } from '../render/lens.js';
import { inkEl } from './ink.js';
import { NPCS, pageInfo } from '../data/dialogue.js';
import { t, onLang, pname } from '../data/lang.js';
import { getAttempts, getTicks } from '../core/save.js';

const ui = () => document.getElementById('ui'), v2 = new THREE.Vector2(), MARGIN = 16;
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
const graphemes = s => (seg ? Array.from(seg.segment(s), q => q.segment) : Array.from(s));
const span = (c, p) => { const e = document.createElement('span'); e.className = c; e.setAttribute('aria-hidden', 'true'); p.appendChild(e); return e; };

export function makeBubble(html, { fill = '#f8f0da', onClick = null, seed = 7 } = {}) {
  const el = document.createElement(onClick ? 'button' : 'div'); el.className = 'inked bub'; el.style.display = 'none'; el.style.transform = 'translate(0,-100%)';
  const txt = document.createElement('div'); el.appendChild(txt);
  const tab = span('name', el), dots = span('dots', el), go = span('go', el), npcOf = () => el.dataset.npc;
  if (!onClick) el.style.pointerEvents = 'none'; // non-tappable bubbles must not capture drags
  else { el.addEventListener('pointerdown', e => e.stopPropagation()); el.addEventListener('click', () => onClick()); }
  ui().appendChild(el);
  let last = '', tailX = -1, typed = null, rest = null, chars = [], shown = 0, acc = 0, cps = 40;
  const b = {
    el, visible: false, typing: false, tip: { x: 0, y: 0 }, // tip: screen position of the tail tip after place()
    set(h) {
      typed = rest = null; this.typing = false; el.classList.remove('talk');
      if (npcOf()) el.setAttribute('aria-label', NPCS[npcOf()].name);
      if (h !== last) { last = h; txt.innerHTML = h; this.redraw(); }
    },
    // type plain text on, character by character; the box is sized for the full text from the start
    say(text, speed = 40) {
      last = ''; chars = graphemes(text); shown = 0; acc = 0; cps = reduced() ? 1e6 : speed; this.typing = true; el.removeAttribute('aria-label');
      const npc = npcOf(); if (npc) { el.classList.add('talk'); const p = pageInfo(npc, text); tab.textContent = NPCS[npc].name; dots.textContent = Array.from({ length: p.n }, (_, i) => (i === p.i ? '●' : '○')).join(''); go.textContent = p.i === p.n - 1 ? '✕' : '▾'; }
      txt.textContent = ''; typed = document.createElement('span'); rest = document.createElement('span'); rest.style.visibility = 'hidden'; rest.textContent = text;
      txt.append(typed, rest); this.redraw(); if (reduced()) this.skip();   // reduced motion: the whole line at once
    },
    tick(dt) {
      if (!this.typing) return; acc += dt * cps; const n = Math.floor(acc); if (n <= 0) return; acc -= n;
      shown = Math.min(chars.length, shown + n); this.paint(); if (shown >= chars.length) this.typing = false;
    },
    skip() { if (!this.typing) return; shown = chars.length; this.typing = false; this.paint(); },
    paint() { typed.textContent = chars.slice(0, shown).join(''); rest.textContent = chars.slice(shown).join(''); },
    redraw() { inkEl(el, { fill, seed, tail: true, tx: tailX < 0 ? undefined : tailX, r: 14 }); },
    show(v) { if (v === this.visible) return; this.visible = v; el.style.display = v ? 'block' : 'none'; if (v) this.redraw(); },
    place(world, camera, dy = 0) {
      worldToScreen(world, camera, v2);
      const w = el.offsetWidth, h = el.offsetHeight, W = lens.size.w, H = lens.size.h;
      const left = Math.max(MARGIN, Math.min(W - w - MARGIN, v2.x - w / 2));
      let top = v2.y + dy; if (top - h < MARGIN) top = Math.min(h + MARGIN, H - MARGIN); // head near the top edge: drop the box down
      const tx = Math.max(26, Math.min(w - 26, v2.x - left));
      el.style.left = left + 'px'; el.style.top = top + 'px';
      if (Math.abs(tx - tailX) > 0.5) { tailX = tx; this.redraw(); }
      this.tip.x = left + tx; this.tip.y = top;
    },
  };
  b.set(html); return b;
}

// "Climb" / "Climb again" label above a boulder marker: action, then name, grade and tries. The E key shows only after the first key press.
export const kb = { on: false };
const labels = [];
export function makeLabel(p, onClick, seed) {
  const bub = makeBubble('', { fill: '#f2b441', onClick, seed });
  bub.refresh = () => { const n = getAttempts()[p.id] | 0, again = n > 0 && !getTicks()[p.id], k = t(again ? 'again' : 'climb'); bub.el.setAttribute('aria-label', `${k}: ${pname(p)}`); bub.set(`<div class="t1">${k}${kb.on ? '<span class="key">E</span>' : ''}</div><div class="t2">${pname(p)} · ${p.grade} · ${n ? t('tries', n) : t('noTries')}</div>`); };
  labels.push(bub); bub.refresh(); return bub;
}
onLang(() => labels.forEach(l => l.refresh()));
addEventListener('keydown', () => { kb.on = true; labels.forEach(l => l.visible && l.refresh()); }, { once: true });
