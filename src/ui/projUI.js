// P1 projects on paper: the pencil star on a journal row, the topo's extra marks (section cuts, dialed sections in darker pencil, linked brackets, the high-point tick and its date),
// the line under the topo, and the little stamp that shows what a try added once you are back on the ground. Data and rules: climb/project.js.
import { C } from '../config.js';
import { modes } from '../core/modes.js';
import { getProj, updateProj, getTicks } from '../core/save.js';
import { isProject, sections, metres } from '../climb/project.js';
import { findProblem } from '../world/gen/hub.js';   // P3: the light lookup (layout.js is the old world's generator)
import { t, onLang, pname, fmtDate } from '../data/lang.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

const PEN = '#5f625c', DARK = '#17201e', INK = '#26312f', HPC = '#a94722';
const n1 = v => v.toFixed(1);
const css = document.createElement('style');
css.textContent = '.pjl{margin:6px 0 0;font-size:14px;font-weight:700;line-height:1.35;text-align:center}@keyframes hpdraw{from{stroke-dashoffset:28}}.jt .hpt.new path{stroke-dasharray:28;animation:hpdraw .7s .25s ease-out backwards}@media (prefers-reduced-motion:reduce){.jt .hpt.new path{animation:none}}'
  + '.stamp.pstamp{position:fixed;left:50%;top:calc(18px + env(safe-area-inset-top));transform:translateX(-50%) rotate(-4deg);z-index:44;width:max-content;max-width:calc(100vw - 32px);white-space:normal;text-align:center;font-size:24px;line-height:1.3;padding:6px 18px 8px;pointer-events:none}.pstamp small{display:block;font-size:14px;color:var(--ink)}';
document.head.appendChild(css);

export const star = () => `<svg class="pstar" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="${PEN}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" role="img" aria-label="${t('proj')}" style="vertical-align:-3px;margin-left:6px"><path d="M12 3l2.5 6.2 6.6.5-5.1 4.3 1.7 6.4L12 16.9l-5.6 3.6 1.6-6.5-5.1-4.3 6.7-.4z"/><path d="M12.6 4.2l2.2 5.3M8.4 19l3.4-2.2" opacity=".5"/></svg>`;

// extra marks of a project on its topo. hs = holds, P = hold -> svg point, d = the drawn line, pts = its points bottom to top, tag keeps clip ids apart between drawings
export function topoMarks(b, hs, P, d, pts, tag) {
  if (!isProject(b)) return '';
  const r = getProj(b.id), cuts = sections(hs, b.ledge), n = cuts.length, ys = cuts.map(c => P(hs[c])[1]), id = tag + b.id;
  const low = k => (k ? ys[k] : pts[0][1]), high = k => (k < n - 1 ? ys[k + 1] : pts.at(-1)[1]);   // svg y: a section's first hold (below) and the next one's (above)
  // the point of the line at svg height y
  const at = y => { for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i]; if ((ay - y) * (by - y) <= 0 && ay !== by) return [ax + (bx - ax) * (y - ay) / (by - ay), y]; } return [(Math.abs(y - pts[0][1]) < Math.abs(y - pts.at(-1)[1]) ? pts[0] : pts.at(-1))[0], y]; };
  let out = '';
  for (const k of r.secs.done) {
    if (k >= n) continue;
    const y0 = k ? low(k) : 214, y1 = k < n - 1 ? high(k) : 0;
    out += `<clipPath id="sc${id}-${k}"><rect x="0" y="${n1(y1)}" width="180" height="${n1(Math.max(0, y0 - y1))}"/></clipPath><path class="dialed" data-k="${k}" d="${d}" fill="none" stroke="${DARK}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" clip-path="url(#sc${id}-${k})"/>`;
  }
  for (let k = 1; k < n; k++) { const [x, y] = at(ys[k]); out += `<path class="cut" d="M${n1(x - 5)} ${n1(y + .5)}l10-1" fill="none" stroke="${PEN}" stroke-width="1.4" stroke-linecap="round"/>`; }
  // linked: neighbouring links join into one bracket beside the line
  const groups = []; for (const k of r.secs.link) { if (k >= n - 1) continue; const g = groups.at(-1); if (g && g[1] === k) g[1] = k + 1; else groups.push([k, k + 1]); }
  for (const [a, z] of groups) {
    const y0 = low(a), y1 = high(z), x = Math.max(7, Math.min(at(y0)[0], at(y1)[0], ...pts.filter(p => p[1] <= y0 && p[1] >= y1).map(p => p[0])) - 14), m = (y0 + y1) / 2;
    out += `<path class="linked" data-k="${a}-${z}" d="M${n1(x + 6)} ${n1(y0 - 1)}Q${n1(x)} ${n1(y0 - 1)} ${n1(x)} ${n1(y0 - 7)}V${n1(m + 4)}L${n1(x - 4)} ${n1(m)}L${n1(x)} ${n1(m - 4)}V${n1(y1 + 7)}Q${n1(x)} ${n1(y1 + 1)} ${n1(x + 6)} ${n1(y1 + 1)}" fill="none" stroke="${INK}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (r.hp && !getTicks()[b.id]) {
    const [x, y] = at(P({ u: 0, y: r.hp })[1]);   // in the stamp's colour, so it reads over the dialed pencil; the date sits in the right margin, clear of the holds
    out += `<g class="hpt${r.fresh ? ' new' : ''}"><path d="M${n1(x - 13)} ${n1(y + 2.8)}L${n1(x + 13)} ${n1(y - 2.8)}" fill="none" stroke="${HPC}" stroke-width="2.8" stroke-linecap="round"/>${x + 20 < 142 ? `<line x1="${n1(x + 17)}" y1="${n1(y - 3)}" x2="142" y2="${n1(y - 3)}" stroke="${HPC}" stroke-width=".9" stroke-dasharray="2 3"/>` : ''}<text x="179" y="${n1(y)}" text-anchor="end" font-size="10.5" font-weight="800" fill="${HPC}" stroke="#f8f0da" stroke-width="3.5" paint-order="stroke">${fmtDate(r.date)}</text></g>`;
  }
  return out;
}

export function projLine(b) {
  if (!isProject(b)) return '';
  const r = getProj(b.id), n = sections(b.holds || findProblem(b.id).holds, b.ledge).length;
  const hp = r.hp && !getTicks()[b.id] ? `${t('hpAt', metres(r.hp).toFixed(1), fmtDate(r.date))}<br>` : '';
  return `<p class="pjl">${t('proj')} · ${hp}${t('secsLine', r.secs.done.filter(k => k < n).length, n, r.secs.link.filter(k => k < n - 1).length)}</p>`;
}

// a new high point stays marked new until the book that showed it is closed: seenHp(id) = shown, seenHp() = closed
const shown = new Set();
export function seenHp(id) {
  if (id) { if (getProj(id).fresh) shown.add(id); return; }
  for (const q of shown) updateProj(q, r => { r.fresh = false; }); shown.clear();
}

export function createProjStamp(ui) {
  const e = document.createElement('div'); e.id = 'projstamp'; e.className = 'stamp pstamp'; e.style.display = 'none'; e.setAttribute('role', 'status'); ui.appendChild(e);
  const queue = []; let timer = 0, cur = null, left = 0;
  const draw = () => {
    const b = findProblem(cur.id), title = t(cur.hp ? 'hpStamp' : cur.linked ? 'linkedNew' : cur.dialed ? 'dialedNew' : 'section');
    const lines = [`${pname(b)}${cur.hp ? ` · ${t('hpM', metres(cur.hp).toFixed(1))}` : ''}`];
    if (cur.hp && (cur.linked || cur.dialed)) lines.push(t(cur.linked ? 'linkedNew' : 'dialedNew'));
    if (cur.workedTop) lines.push(t('sectionTop'));
    e.innerHTML = '<b></b>'; e.children[0].textContent = title; for (const s of lines) { const q = document.createElement('small'); q.textContent = s; e.appendChild(q); }
  };
  const tick = () => {
    const free = modes.mode === 'walk' && !modes.uiOpen;
    if (!cur) { if (!free || !queue.length) return; cur = queue.shift(); left = C.climb.proj.stampSec * 1000; draw(); }
    e.style.display = free ? 'block' : 'none'; if (!free) return; left -= 100;
    if (left <= 0) { cur = null; e.style.display = 'none'; if (!queue.length) { clearInterval(timer); timer = 0; } }
  };
  addEventListener('proj:stamp', ev => { queue.push(ev.detail); timer ||= setInterval(tick, 100); tick(); });
  onLang(() => { if (cur) draw(); });
}
