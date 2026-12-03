// Field-notebook journal and the "Sent" card. The journal opens on the Map page (ui/map.js); a place opens its problem list (two pages landscape, one page portrait). Both are dialogs: Esc closes, Tab stays inside, focus returns to the opener,
// walking input is blocked while one is open (modes.uiOpen). Rows read ticks/attempts from core/save.js; the topo is drawn from the real hold data (climb/problems.js).
import { C } from '../config.js';
import { modes } from '../core/modes.js';
import { getTicks, getAttempts, holdTiers, load } from '../core/save.js';
import { PROBLEMS } from '../climb/problems.js';
import { inkEl, INK, HI, TYPES } from './ink.js';
import { pebble, ICONS, icon } from './buttons.js';
import { t, lang, setLang, onLang, pname } from '../data/lang.js';
import { drawMap, hat, placeName, problemsOf, sentIn, PLACES } from './map.js';
import { findProblem } from '../world/gen/layout.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtDate = v => { const d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? new Date(v.slice(0, 10) + 'T12:00:00') : null; return d && !isNaN(d) ? new Intl.DateTimeFormat(lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short' }).format(d) : ''; };
// G11: the topo is a pencil sketch: grey graphite line, no fill colours, hold glyphs by shape, chalk-white dots on the start holds
const PEN = '#5f625c';
const shape = (i, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="${PEN}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${HI[i]}</svg>`;
const OUT = ['M34 196 L40 110 L58 30 L112 20 L136 60 L140 196Z', 'M30 196 L32 90 L46 24 L122 22 L138 80 L136 196Z', 'M44 196 L40 150 L30 90 L46 26 L146 24 L160 70 L142 120 L132 196Z'];
function topo(b, cls) {
  const hs = b.holds || PROBLEMS[b.id].holds, tier = holdTiers(b.id, hs.length), i = (b.sector ? Number(b.id.split('-')[1]) : C.boulders.findIndex(q => q.id === b.id)) % OUT.length, P = h => [87 + h.u * 130, 190 - h.y / b.h * 170];
  return `<svg class="${cls}" viewBox="0 0 180 214" aria-hidden="true"><g fill="none" stroke="${PEN}" stroke-linejoin="round" stroke-linecap="round"><path d="${OUT[i]}" stroke-width="1.8"/><path d="${OUT[i]}" stroke-width="1" opacity=".45" transform="translate(1.4 -.8)"/><path d="M50 150q-8-40 4-80M120 170q8-30 0-60M62 60l14 14M78 52l16 16M100 150l14 14" stroke-width="1" opacity=".4"/></g>`
    + `<path d="M8 197q40-4 82 0t82-1" stroke="${PEN}" stroke-width="1.8" fill="none" stroke-linecap="round"/><polyline points="${hs.map(h => P(h).map(v => v.toFixed(0)).join(',')).join(' ')}" fill="none" stroke="#a94722" stroke-width="2.4" stroke-dasharray="5 5"/>`
    + hs.map(h => { const [x, y] = P(h), k = TYPES.indexOf(h.type); /* G13b: a plain pencil dot until the hold is learned; its type glyph faint at Familiar, full at Dialed-in */ const g = tier[h.i] ? `<g class="gl t${tier[h.i]}" transform="translate(${(x - 9).toFixed(0)} ${(y - 9).toFixed(0)}) scale(.75)" opacity="${tier[h.i] === 2 ? 1 : 0.38}" fill="none" stroke="${PEN}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${HI[k]}</g>` : `<circle class="gl t0" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="2.9" fill="${PEN}"/>`; return `${g}${h.i < 2 ? `<circle cx="${x.toFixed(0)}" cy="${(y - 1).toFixed(0)}" r="2.7" fill="#fff" stroke="${PEN}" stroke-width=".7"/>` : ''}`; }).join('') + '</svg>';
}
const tick = on => `<svg class="box" viewBox="0 0 34 34" fill="none" stroke="${INK}" stroke-width="2.4" aria-hidden="true"><path d="M5 6l24-1 1 24-25 1z" fill="#fff8"/>${on ? '<path d="M8 17l7 8L31 3" stroke="#a94722" stroke-width="4" stroke-linecap="round"/>' : ''}</svg>`;
const FOCUS = 'button:not([disabled])';

export function createJournal({ onMusic = () => false, isMusic = () => true } = {}) {
  const ui = document.getElementById('ui'); let place = null, sel = null, opener = null, sentId = null;   // place null = the Map page; sel = selected problem id
  const mkBack = (dim, label) => { const b = document.createElement('div'); b.className = 'jr-back'; b.style.background = `rgba(38,49,47,${dim})`; const c = document.createElement('div'); c.className = 'inked jc'; c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); b.appendChild(c); ui.appendChild(b); b.card = c; return b; };
  const jb = mkBack(0.45), sb = mkBack(0.25), jc = jb.card, sc = sb.card, jin = document.createElement('div'), sin = document.createElement('div'); jc.append(jin); sc.append(sin); sc.classList.add('sentc');
  const api = { open: false, sent: false, el: jb, sentEl: sb };
  const focusTo = (back, k) => { const c = back.card; (k && c.querySelector(`[data-k="${k}"]`) || c.querySelector(FOCUS))?.focus(); };
  const sync = () => { modes.uiOpen = api.open || api.sent; ui.classList.toggle('card', modes.uiOpen); };   // an open card hides the walk pebbles (and, in main.js, the boulder label)
  const done = () => { sync(); if (!modes.uiOpen && opener && opener.isConnected && opener !== document.body) opener.focus(); if (!modes.uiOpen) opener = null; };
  const set = (host, items) => items.forEach(([k, txt, fill, seed, fn, cls]) => { const b = document.createElement('button'); b.className = `inked ${cls || 'sm'}`; b.dataset.k = k; b.textContent = txt; host.append(b); inkEl(b, { r: 14, fill, seed }); b.addEventListener('click', fn); });
  const x = pebble(jc, 'closex', 3, () => t('close'), () => api.hide()); x.dataset.k = 'x'; x.insertAdjacentHTML('beforeend', icon(ICONS.x));

  // page change: redraw from the top and put focus on `k`
  const go = (to, k) => { place = to; api.render(); jin.scrollTop = 0; focusTo(jb, k); };
  const settings = () => set(jin.querySelector('.set'), [['m', `${t('music')}: ${t(isMusic() ? 'on' : 'off')}`, '#e9e2cf', 51, () => { onMusic(); api.render(); focusTo(jb, 'm'); }], ['l', t('langBtn'), '#e9e2cf', 52, () => setLang(lang === 'en' ? 'th' : 'en')]]);
  function renderMap(wide) {
    const tk = getTicks(), all = PLACES.flatMap(problemsOf), qd = load().quest?.daeng === 'done';
    jin.className = 'jin mapv' + (wide ? ' wide' : '');
    jin.innerHTML = `<div class="top"><h2>${esc(t('book'))}</h2></div><div class="sub"><b>${esc(t('mapT'))}</b> · ${esc(t('tally', all.filter(b => tk[b.id]).length, all.length))} · ${esc(t('mapHint'))}</div><div class="mapbox"></div>`
      + `<div class="key2"><span><i class="on"></i>${esc(t('keyOn'))}</span><span><i></i>${esc(t('keyOff'))}</span><span>${hat(22)}${esc(t('here'))}</span></div><div class="mfoot"><p class="qs"><b>${esc(t('questT'))}:</b> ${esc(t(qd ? 'questDone' : 'quest'))}</p><div class="set"></div></div>`;
    settings();
    drawMap(jin.querySelector('.mapbox'), { ticks: tk, tall: !wide, onPick: id => go(id, 'back') });
  }
  function renderList(wide) {
    const tk = getTicks(), at = getAttempts(), list = problemsOf(place), p = list.find(b => b.id === sel) || list[0], from = place;
    const rows = list.map((b, i) => { const a = Math.max(0, Math.floor(Number(at[b.id]) || 0)); return `<button class="row${b === p ? ' on' : ''}" data-k="r${i}" aria-current="${b === p}">${tick(!!tk[b.id])}<span style="flex:1"><b>${esc(pname(b))}</b><small>${tk[b.id] ? esc(t('sentOn', fmtDate(tk[b.id]))) + ' · ' : ''}${esc(a ? t('tries', a) : t('noTries'))}</small></span><span class="gr">${esc(b.grade)}</span></button>`; }).join('');
    const pic = `<div class="tp">${topo(p, 'jt')}${tk[p.id] ? `<span class="stamp" style="left:-26px;top:20px">${esc(t('stamp'))}</span>` : ''}</div><div class="leg">${TYPES.map((k, i) => `<span>${shape(i)}${esc(t('h_' + k))}</span>`).join('')}</div>`;
    jin.className = 'jin listv' + (wide ? ' wide' : '');
    jin.innerHTML = `<div class="pg"><div class="top"><span class="bk"></span><h2>${esc(placeName(place))}</h2></div><div class="sub">${esc(t('tally', sentIn(place, tk), list.length))}</div>${rows}</div>${wide ? '<div class="sep"></div>' : ''}<div class="pg pic">${pic}</div>`;
    const bh = jin.querySelector('.bk'); set(bh, [['back', t('mapT'), '#e9e2cf', 53, () => go(null, 'p-' + from)]]);
    const bk = bh.firstElementChild; bk.setAttribute('aria-label', t('mapBack')); bk.querySelector('.fr').insertAdjacentHTML('afterend', icon(ICONS.back)); inkEl(bk, { r: 14, fill: '#e9e2cf', seed: 53 });
    jin.querySelectorAll('.row').forEach((r, i) => r.addEventListener('click', () => { sel = list[i].id; api.render(); focusTo(jb, 'r' + i); }));
  }
  api.render = () => {
    const wide = innerWidth >= 720, focusK = document.activeElement?.dataset?.k;
    jc.classList.toggle('wide', wide); jc.setAttribute('aria-label', t('book'));
    place ? renderList(wide) : renderMap(wide);
    inkEl(jc, { r: 20, seed: 41, so: 0.35 }, true);
    if (focusK) focusTo(jb, focusK);
  };
  api.show = () => { if (api.open || modes.mode !== 'walk') return; opener = document.activeElement; api.open = true; place = null; sync(); jb.style.display = 'flex'; api.render(); jin.scrollTop = 0; focusTo(jb, 'x'); };
  api.hide = () => { if (!api.open) return; api.open = false; jb.style.display = 'none'; done(); };
  api.toggle = () => (api.open ? api.hide() : api.show());
  api.showSent = id => {
    if (!findProblem(id)) return; sentId = id; sel = id; if (!api.open) opener = opener || document.activeElement;
    if (api.sent) return; api.sent = true; sync(); sb.style.display = 'flex'; renderSent(); focusTo(sb, 'k');
  };
  function renderSent() {
    const b = findProblem(sentId), a = Math.max(0, Math.floor(Number(getAttempts()[b.id]) || 0));
    sc.setAttribute('aria-label', t('sentT'));
    sin.className = 'sin'; sin.innerHTML = `<div class="big">${esc(t('sentT'))}</div><div class="nm"><b>${esc(pname(b))}</b> <span class="gr">${esc(b.grade)}</span></div><div class="tp s">${topo(b, 'jt s')}<span class="stamp big2" style="left:50px;top:96px">${esc(t('stamp'))}</span></div><div class="tr">${esc(t('tries', a))}</div><div class="set c"></div>`;
    inkEl(sc, { r: 22, seed: 61 }, true);
    set(sin.querySelector('.set'), [['k', t('keep'), '#f2b441', 71, () => api.hideSent(), 'cta'], ['j', t('openBook'), '#e9e2cf', 72, () => { api.hideSent(true); api.show(); }, 'cta']]);
  }
  api.hideSent = keep => { if (!api.sent) return; api.sent = false; sb.style.display = 'none'; if (keep) sync(); else done(); };
  onLang(() => { if (api.open) api.render(); if (api.sent) renderSent(); });
  addEventListener('resize', () => api.open && api.render());
  for (const b of [jb, sb]) {
    b.addEventListener('pointerdown', e => { e.stopPropagation(); if (!b.card.contains(e.target)) { e.preventDefault(); b === jb ? api.hide() : api.hideSent(); } });
    b.addEventListener('keydown', e => { if (e.code !== 'Tab') return; const f = [...b.card.querySelectorAll(FOCUS)], a = document.activeElement; if (!f.length) return; if (e.shiftKey && a === f[0]) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); } });
  }
  addEventListener('keydown', e => { if (e.code === 'Escape' && (api.open || api.sent)) { e.preventDefault(); api.sent ? api.hideSent() : api.hide(); } }, true);
  return api;
}
