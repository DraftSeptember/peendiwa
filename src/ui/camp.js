// W1: the Rest pill at the camp tents and Daeng's hammock (also R): a short fade, and it is the next slot of the day.
import { C } from '../config.js';
import { modes } from '../core/modes.js';
import { input } from '../core/input.js';
import { inkEl } from './ink.js';
import { t, onLang } from '../data/lang.js';
import { clock, rest, SLOTS } from '../world/conditions.js';

export function createRest({ hero, veil, home, onRest }) {
  const R = C.cond.rest, b = document.createElement('button'); b.id = 'restpill'; b.className = 'inked wpeb'; b.style.display = 'none';
  b.style.cssText += ';position:fixed;left:50%;transform:translateX(-50%);bottom:calc(20px + env(safe-area-inset-bottom));z-index:6;min-width:150px;min-height:56px;padding:8px 22px 10px;white-space:nowrap;line-height:1.25';
  document.getElementById('ui').appendChild(b);
  let drawn = '', T = -1, done = false;
  const near = () => home() && modes.mode === 'walk' && R.spots.some(([x, z]) => Math.hypot(hero.s.x - x, hero.s.z - z) < R.range);
  const draw = () => {
    const to = (clock.slot + 1) % 3, key = `${t('rest')} ${to}`; if (key === drawn) return; drawn = key;
    b.innerHTML = `<b style="display:block;font-size:19px">${t('rest')}</b><small style="display:block;font-size:14px;font-weight:700">${t('restTo')[SLOTS[to]]}</small>`; b.setAttribute('aria-label', `${t('rest')}: ${t('restTo')[SLOTS[to]]}`);
    inkEl(b, { r: 16, fill: '#f8f0da', seed: 97 });
  };
  const start = () => { if (T >= 0 || modes.uiOpen || !near()) return false; T = 0; done = false; modes.uiOpen = true; b.style.display = 'none'; return true; };
  b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', start);
  input.on('key', c => { if (c === 'KeyR') start(); });
  onLang(() => { drawn = ''; });
  function update(dt) {
    if (T >= 0) {   // out, switch, in
      T += dt; const k = T / R.t; veil.style.opacity = Math.max(0, Math.min(1, (0.5 - Math.abs(k - 0.5)) * 2.5));
      if (!done && k >= 0.5) { done = true; rest(); onRest(); }
      if (k >= 1) { T = -1; veil.style.opacity = 0; modes.uiOpen = false; }
      return;
    }
    const on = !modes.uiOpen && near();
    if (on !== (b.style.display !== 'none')) { b.style.display = on ? 'block' : 'none'; if (on) drawn = ''; }
    if (on) draw();
  }
  return { update, start, el: b, get busy() { return T >= 0; } };
}
