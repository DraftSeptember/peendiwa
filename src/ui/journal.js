// Paper journal card: 3 problems with grade, attempts, tick date and a hand-drawn topo.
// Topo uses hold data from climb/problems.js when that module exists (optional glob, nothing is imported by name);
// otherwise a plain wall outline. Reads ticks/attempts from core/save.js. Blocks walking while open (modes.uiOpen).
import { C } from '../config.js';
import { modes } from '../core/modes.js';
import { getTicks, getAttempts, load } from '../core/save.js';
import { JOURNAL as J } from '../data/dialogue.js';

const opt = import.meta.glob('../climb/problems.js', { eager: true });
function problemData(id) {
  try {
    const m = Object.values(opt)[0]; if (!m) return null;
    const all = m.problems ?? m.PROBLEMS ?? m.default; const p = Array.isArray(all) ? all.find(q => q.id === id) : all?.[id];
    const hs = (p?.holds ?? []).map(h => { const q = h.pos ?? h.p ?? h; const x = q.x ?? q[0] ?? q.u, y = q.y ?? q[1] ?? q.v; return Number.isFinite(x) && Number.isFinite(y) ? { x, y, type: h.type ?? h.kind ?? '' } : null; }).filter(Boolean);
    return hs.length >= 2 ? hs : null;
  } catch { return null; }
}
const HOLD_COL = { jug: '#2fa3a0', tufa: '#f2b441', pocket: '#d9683c', pinch: '#5f9b4c', sloper: '#a9aca0', crimp: '#26312f' };
let seedN = 3; const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647 - 0.5);

function topo(b) {
  const W = 104, H = 112, ink = C.pal.ink; seedN = b.pos[0] * 7 + 11; const j = () => rnd() * 2.2;
  const lean = Math.max(-1, Math.min(1, b.angle / 40)) * 16; // overhang leans the wall out over the ground
  const gx0 = 6, gx1 = W - 6, gy = H - 14;
  const pts = [[16, gy], [14 + lean * 0.2, 44], [24 + lean * 0.5, 14 + Math.abs(lean) * 0.2], [58 + lean, 8], [84 + lean * 0.8, 20], [88, 60], [90, gy]];
  const d = 'M' + pts.map(([x, y]) => `${(x + j()).toFixed(1)} ${(y + j()).toFixed(1)}`).join(' L') + ' Z';
  let route = '';
  const hs = problemData(b.id);
  if (hs) {
    const xs = hs.map(h => h.x), ys = hs.map(h => h.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), sx = (x1 - x0) || 1, sy = (y1 - y0) || 1;
    const P = h => [26 + (h.x - x0) / sx * 52, gy - 10 - (h.y - y0) / sy * (gy - 34)];
    route += `<polyline points="${hs.map(h => P(h).map(v => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${ink}" stroke-opacity=".35" stroke-width="1.4" stroke-dasharray="3 3"/>`;
    route += hs.map((h, i) => { const [x, y] = P(h); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === 0 || i === hs.length - 1 ? 4.6 : 3.4}" fill="${HOLD_COL[h.type] || '#f2b441'}" stroke="${ink}" stroke-width="1.4"/>`; }).join('');
  }
  return `<svg class="jr-topo" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${gx0} ${gy} L${gx1} ${gy}" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`
    + `<path d="${d}" fill="#e9e2cf" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/><path d="M22 ${gy - 6} q6 -10 14 -2 M70 ${gy - 8} q8 -8 12 0" fill="none" stroke="#a9aca0" stroke-width="2" stroke-linecap="round"/>${route}</svg>`;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function fmtDate(v) { const d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? new Date(v.slice(0, 10) + 'T12:00:00') : null; return d && !isNaN(d) ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(d) : null; }

const CSS = `
.jr-back{position:fixed;inset:0;z-index:50;background:rgba(38,49,47,.45);display:none;align-items:center;justify-content:center;pointer-events:auto;touch-action:none;padding:12px;box-sizing:border-box}
.jr-card{position:relative;width:min(100%,520px);max-height:100%;overflow:auto;box-sizing:border-box;background:#f8f0da;color:#26312f;border:3px solid #26312f;border-radius:18px 22px 17px 24px/22px 17px 24px 18px;box-shadow:5px 6px 0 #8a6f55;padding:16px 16px 14px;font:16px/1.3 "Segoe UI Variable Text","Comic Sans MS","Chalkboard SE","Leelawadee UI",Tahoma,"Sarabun","Noto Sans Thai",system-ui,sans-serif;touch-action:pan-y}
.jr-card h2{margin:0;font-size:24px;line-height:1.1;padding-right:56px}.jr-card .sub{font-size:14px;opacity:.75;margin-bottom:8px}
.jr-x{position:absolute;top:8px;right:8px;width:48px;height:48px;border:0;padding:0;cursor:pointer;background:#e9e2cf;border-radius:48% 52% 46% 54%/55% 45% 55% 45%;box-shadow:inset -3px -4px 0 #a9aca0,0 3px 0 #8a6f55;font:800 22px inherit;color:#26312f}
.jr-x:active{transform:translateY(2px)}
.jr-row{display:flex;gap:12px;align-items:center;padding:8px 4px;border-top:2px dashed rgba(38,49,47,.35)}
.jr-topo{flex:0 0 96px;width:96px;height:104px}.jr-info{flex:1;min-width:0}
.jr-name{font-weight:800;font-size:18px}.jr-grade{display:inline-block;margin-left:6px;padding:1px 9px;border-radius:12px;background:#f2b441;border:2px solid #26312f;font-size:14px;font-weight:800;vertical-align:2px}
.jr-meta{font-size:15px;margin-top:3px}.jr-stamp{display:inline-block;margin-top:4px;padding:1px 9px;border:2.5px solid #d9683c;color:#d9683c;border-radius:8px;font-weight:800;font-size:14px;transform:rotate(-5deg)}
.jr-foot{border-top:2px dashed rgba(38,49,47,.35);padding:8px 4px 0;font-size:14px}
`;
export function createJournal() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const back = document.createElement('div'); back.className = 'jr-back'; back.id = 'journal';
  const card = document.createElement('div'); card.className = 'jr-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', J.title);
  back.appendChild(card); document.getElementById('ui').appendChild(back);
  const api = {
    open: false, el: back,
    render() {
      const tk = getTicks(), at = getAttempts(), done = C.boulders.filter(b => tk[b.id]).length, qd = load().quest?.daeng === 'done';
      card.innerHTML = `<button class="jr-x" aria-label="${J.close}">✕</button><h2>${esc(J.title)}</h2><div class="sub">${esc(J.subtitle)} · ${esc(J.tally(done, C.boulders.length))}</div>`
        + C.boulders.map(b => {
          const n = Math.max(0, Math.floor(Number(at[b.id]) || 0)), d = tk[b.id] ? (fmtDate(tk[b.id]) || '') : null;
          return `<div class="jr-row" data-id="${b.id}">${topo(b)}<div class="jr-info"><div><span class="jr-name">${esc(b.name)}</span><span class="jr-grade">${esc(b.grade)}</span></div>`
            + `<div class="jr-meta">${esc(n ? J.tries(n) : J.noTries)}</div><div class="jr-meta">${esc(tk[b.id] ? J.sent(d) : J.notSent)}</div>${tk[b.id] ? `<div class="jr-stamp">${esc(J.stamp)}</div>` : ''}</div></div>`;
        }).join('')
        + `<div class="jr-foot"><b>${esc(J.quest.title)}:</b> ${esc(qd ? J.quest.done : J.quest.open)}</div>`;
    },
    show() { if (this.open || modes.mode !== 'walk') return; this.render(); this.open = true; modes.uiOpen = true; back.style.display = 'flex'; },
    hide() { if (!this.open) return; this.open = false; modes.uiOpen = false; back.style.display = 'none'; },
    toggle() { this.open ? this.hide() : this.show(); },
  };
  // tapping the dim area outside the card closes; taps inside do not
  back.addEventListener('pointerdown', e => { e.stopPropagation(); if (!card.contains(e.target)) { e.preventDefault(); api.hide(); } });
  card.addEventListener('click', e => { if (e.target.closest('.jr-x')) api.hide(); });
  addEventListener('keydown', e => { if (api.open && e.code === 'Escape') { e.preventDefault(); api.hide(); } }, true);
  return api;
}
