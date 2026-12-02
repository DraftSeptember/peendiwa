// One hand-inked outline for every UI shape: an SVG path with points jittered +-0.9 px from a fixed seed (same size + seed = same wobble, never per frame),
// 2.8 px ink stroke, and the same path offset (3,4) in ink at 55% (journal 35%) as shadow. No filters, no images.
export const INK = '#26312f';
const NS = 'http://www.w3.org/2000/svg';

export function inkPath(w, h, { r = 16, seed = 11, tail = false, tx } = {}) {
  let s = seed; const rn = a => ((s = s * 16807 % 2147483647) / 2147483647 - 0.5) * a, H = h - (tail ? 14 : 0), R = Math.min(r, w / 2, H / 2), p = [];
  const arc = (cx, cy, a) => { for (let i = 0; i <= 4; i++) { const q = a + i / 4 * Math.PI / 2; p.push([cx + Math.cos(q) * R, cy + Math.sin(q) * R]); } };
  const side = (x1, y1, x2, y2) => { const n = Math.floor(Math.hypot(x2 - x1, y2 - y1) / 46); for (let i = 1; i < n; i++) p.push([x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n]); };
  arc(R, R, Math.PI); side(R, 0, w - R, 0); arc(w - R, R, -Math.PI / 2); side(w, R, w, H - R); arc(w - R, H - R, 0);
  if (tail) { const x = Math.max(R + 12, Math.min(w - R - 12, tx ?? w / 2)); p.push([x + 13, H], [x, h, 1], [x - 9, H]); } else side(w - R, H, R, H);
  arc(R, H - R, Math.PI / 2); side(0, H - R, 0, R);
  return 'M' + p.map(([x, y, fix]) => (fix ? x : x + rn(1.8)).toFixed(1) + ' ' + (fix ? y : y + rn(1.8)).toFixed(1)).join(' L') + 'Z';   // the tail tip stays exact
}

const watched = new WeakSet();
// (Re)draw the outline + shadow as the first child of `el`. `w`,`h` override the measured size (for elements that are still hidden). watch = redraw when the element resizes.
export function inkEl(el, o = {}, watch = false) {
  const w = o.w || el.offsetWidth, h = o.h || el.offsetHeight;
  if (watch && !watched.has(el)) { watched.add(el); new ResizeObserver(() => inkEl(el, o)).observe(el); }
  if (!w || !h) return;
  let s = el.firstElementChild; if (!s || s.getAttribute('class') !== 'fr') { s = document.createElementNS(NS, 'svg'); s.setAttribute('class', 'fr'); el.prepend(s); }
  const d = inkPath(w, h, o);
  s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  s.innerHTML = `<path d="${d}" transform="translate(3 4)" fill="${INK}" opacity="${o.so ?? 0.55}"/><path d="${d}" fill="${o.fill || '#f8f0da'}" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>`;
}

// hold shapes (24x24), shared by the journal legend, the topo and the hints. Six distinct silhouettes, in the order jug, tufa, pocket, pinch, sloper, crimp.
export const TYPES = ['jug', 'tufa', 'pocket', 'pinch', 'sloper', 'crimp'];
export const HI = ['<path d="M3 8q9-6 18 0-1 10-9 10T3 8zM6 9q6-3 12 0"/>', '<path d="M9 2q-3 10 0 20h6q3-10 0-20z"/>', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="#26312f"/>',
  '<path d="M7 3q4 4 0 9t0 9h10q-4-4 0-9t0-9z"/>', '<path d="M2 17q10-16 20 0z"/>', '<path d="M2 10h20l-2 5H4z"/>'];
