// Inked limestone pebbles (56x56) on the right edge from the top, 68 px apart: journal, gear (ui/n9.js), map, music (UI.md; N8: in the top-right corner of ui/theme.js, a key cap for a keyboard player).
import { inkEl, INK } from './ink.js';
import { t, onLang } from '../data/lang.js';
import { dock } from './theme.js';

export const ICONS = {
  book: '<path d="M4 5l8 1.5L20 5v13l-8 1.5L4 18z M12 6.5v13"/><path d="M14.2 11.5l1.3 1.6 2.3-3.6" stroke="#a94722"/>',
  note: '<path d="M9 17.5V6l9-2v11.5"/><circle cx="6.7" cy="17.5" r="2.3"/><circle cx="15.7" cy="15.5" r="2.3"/>',
  mute: '<path d="M3.5 3.5l17 17" stroke="#a94722" stroke-width="2.8"/>',
  map: '<path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z M9 4.5v13 M15 6.5v13"/><path d="M11 10.5l2 2m0-2l-2 2" stroke="#a94722"/>',   // N8: a folded map, the cross where you are
  down: '<path d="M12 4v13 M6.5 12l5.5 6 5.5-6"/>', back: '<path d="M15 5l-7 7 7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
};
export const icon = p => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="${INK}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
// a round pebble button; `label` is a function so the accessible name follows the language
export function pebble(parent, cls, seed, label, fn, key) {   // key: the key cap shown by it for a keyboard player (N8)
  const b = document.createElement('button'); b.className = 'inked peb ' + cls; parent.appendChild(b); inkEl(b, { r: 28, fill: '#e9e2cf', seed, w: 56, h: 56 });
  if (key) { const k = document.createElement('span'); k.className = 'pk'; k.setAttribute('aria-hidden', 'true'); k.textContent = key; b.appendChild(k); b.setAttribute('aria-keyshortcuts', key); }
  b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', fn);
  b.relabel = () => b.setAttribute('aria-label', label()); b.relabel(); onLang(b.relabel); return b;
}
export function createButtons({ onJournal, onMap, onMusic, music = true }) {
  const ui = document.getElementById('ui'); let on = music;
  const at = (order, seed, label, fn, key) => dock(pebble(ui, 'wpeb', seed, label, fn, key), 'tr', order);   // (the gear pebble, order 2, comes with the lazy chunk)
  const j = at(1, 5, () => t('openBook'), onJournal, 'J'), mp = onMap && at(3, 29, () => t('openMap'), onMap), m = onMusic && at(4, 13, () => `${t('music')}: ${t(on ? 'on' : 'off')}`, () => onMusic());   // no onMusic: sound is off in config, no music pebble
  j.insertAdjacentHTML('beforeend', icon(ICONS.book)); mp?.insertAdjacentHTML('beforeend', icon(ICONS.map)); m?.setAttribute('role', 'switch');
  const api = { journal: j, map: mp, music: m, setMusic(v) { on = v; if (!m) return; m.querySelector('.ic')?.remove(); m.insertAdjacentHTML('beforeend', icon(ICONS.note + (on ? '' : ICONS.mute))); m.setAttribute('aria-checked', on); m.relabel(); } };
  api.setMusic(on); return api;
}
