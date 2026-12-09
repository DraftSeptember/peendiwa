// Inked limestone pebbles (56x56) on the right edge from the top, 68 px apart: journal, music. Outfit stays out until it works (UI.md).
import { inkEl, INK } from './ink.js';
import { t, onLang } from '../data/lang.js';

export const ICONS = {
  book: '<path d="M4 5l8 1.5L20 5v13l-8 1.5L4 18z M12 6.5v13"/><path d="M14.2 11.5l1.3 1.6 2.3-3.6" stroke="#a94722"/>',
  note: '<path d="M9 17.5V6l9-2v11.5"/><circle cx="6.7" cy="17.5" r="2.3"/><circle cx="15.7" cy="15.5" r="2.3"/>',
  mute: '<path d="M3.5 3.5l17 17" stroke="#a94722" stroke-width="2.8"/>',
  down: '<path d="M12 4v13 M6.5 12l5.5 6 5.5-6"/>', back: '<path d="M15 5l-7 7 7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export const icon = p => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="${INK}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
// a round pebble button; `label` is a function so the accessible name follows the language
export function pebble(parent, cls, seed, label, fn) {
  const b = document.createElement('button'); b.className = 'inked peb ' + cls; parent.appendChild(b); inkEl(b, { r: 28, fill: '#e9e2cf', seed, w: 56, h: 56 });
  b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', fn);
  b.relabel = () => b.setAttribute('aria-label', label()); b.relabel(); onLang(b.relabel); return b;
}
export function createButtons({ onJournal, onMusic, music = true }) {
  const ui = document.getElementById('ui'); let on = music;
  const at = (i, label, fn) => { const e = pebble(ui, 'wpeb', 5 + i * 8, label, fn); e.style.right = 'calc(16px + env(safe-area-inset-right))'; e.style.top = `calc(${16 + i * 68}px + env(safe-area-inset-top))`; return e; };
  const j = at(0, () => t('openBook'), onJournal), m = onMusic && at(1, () => `${t('music')}: ${t(on ? 'on' : 'off')}`, () => onMusic());   // no onMusic: sound is off in config, no music pebble
  j.insertAdjacentHTML('beforeend', icon(ICONS.book)); m?.setAttribute('role', 'switch');
  const api = { journal: j, music: m, setMusic(v) { on = v; if (!m) return; m.querySelector('.ic')?.remove(); m.insertAdjacentHTML('beforeend', icon(ICONS.note + (on ? '' : ICONS.mute))); m.setAttribute('aria-checked', on); m.relabel(); } };
  api.setMusic(on); return api;
}
