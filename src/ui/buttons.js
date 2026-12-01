// Round limestone-pebble buttons (journal, outfit, music). Journal/outfit are stubs for later cards.
const ICONS = {
  journal: '<path d="M6 5h9a3 3 0 0 1 3 3v11H9a3 3 0 0 1-3-3z M6 16a3 3 0 0 1 3-3h9"/>',
  outfit: '<path d="M4 15c0-1 2-1.5 8-1.5s8 .5 8 1.5M8 14c0-4 1.5-7 4-7s4 3 4 7M9 8l-1-3h8l-1 3"/>',
  music: '<path d="M9 17V6l9-2v11M9 17a2.5 2.5 0 1 1-2.5-2.5M18 15a2.5 2.5 0 1 1-2.5-2.5"/>',
};
export function createButtons({ onJournal, onOutfit, onMusic }) {
  const mk = (id, i, fn) => {
    const b = document.createElement('button'); b.className = 'pebble'; b.id = 'btn-' + id; b.setAttribute('aria-label', id);
    b.style.right = 'calc(16px + env(safe-area-inset-right))'; b.style.top = `calc(${16 + i * 68}px + env(safe-area-inset-top))`; // right edge from the top, 68 px apart (UI.md); never in the bottom thumb zones
    b.innerHTML = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#26312f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</svg>`;
    b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', fn); document.getElementById('ui').appendChild(b); return b;
  };
  mk('journal', 0, onJournal); /* outfit stays out until it works (UI.md) */ const m = mk('music', 1, () => { const on = onMusic(); m.style.opacity = on ? 1 : 0.55; });
  document.querySelectorAll('.pebble').forEach((b, i) => { b.style.borderRadius = ['48% 52% 46% 54%/55% 45% 55% 45%', '46% 54% 50% 50%/52% 48% 52% 48%'][i]; });
}
