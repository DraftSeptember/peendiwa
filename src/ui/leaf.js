// W1: the "rock feel" leaf: a fresh upright leaf (sticky), a plain one (ok), a drooping one with a drop (greasy). Shape and colour both tell the state.
import { INK } from './ink.js';
const BODY = 'M4 20Q3 7 20 4Q21 19 8 19Z', RIB = 'M3 21Q10 14 16 9';
const P = {
  sticky: ['#7db25a', `<path d="${BODY}" fill="#7db25a"/><path d="${RIB}M9 15l-1-5M12 12l5 1"/><path d="M20 12l2 1M18 1l1-1M22 6l2 0"/>`],
  ok: ['#e9e2cf', `<path d="${BODY}" fill="#d8c98a"/><path d="${RIB}"/>`],
  greasy: ['#d9683c', `<g transform="rotate(88 12 12)"><path d="${BODY}" fill="#e09a52"/><path d="${RIB}"/></g><path d="M5 15q-4 5 0 7q4-2 0-7z" fill="#2fa3a0"/>`],
};
export const leaf = (feel, s = 17) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px">${P[feel][1]}</svg>`;
