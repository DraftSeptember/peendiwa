// Field-notebook journal and the "Sent" card. The journal opens on the Map page (ui/map.js); a place opens its problem list (two pages landscape, one page portrait). Both are dialogs: Esc closes, Tab stays inside, focus returns to the opener,
// walking input is blocked while one is open (modes.uiOpen). Rows read ticks/attempts from core/save.js; the topo is drawn from the real hold data (climb/problems.js).
import { C } from '../config.js';
import { modes } from '../core/modes.js';
import { getSharp, getTicks, getAttempts, holdTiers, getBeta, getProj, load, getLead, getClipMode, setClipMode, getKeepRings, setKeepRings, getBelay, getPrompts, setPrompts } from '../core/save.js';
import { routeLine } from '../climb/topo.js';
import { PROBLEMS } from '../climb/problems.js';
import { inkEl, INK, HI, TYPES } from './ink.js';
import { pebble, ICONS, icon } from './buttons.js';
import { t, lang, setLang, onLang, pname, fmtDate } from '../data/lang.js';
import { isProject } from '../climb/project.js';
import { topoMarks, star, projLine, seenHp, createProjStamp } from './projUI.js';
import { drawMap, hat, placeName, problemsOf, sentIn, PLACES } from './map.js';
import { findProblem } from '../world/gen/layout.js';
import { ROUTES } from '../world/gen/names.js';
import { modifiers, levelOf, ATTRS } from '../climb/progress.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// G11 / G13c: the topo is a pencil sketch: grey graphite, no fill colours. At first only the line somebody drew (start, general way up, top); a found hold gets a dot, a learned one its type glyph.
// After the first top-out the line is redrawn through the holds you used (your beta), and each later top-out darkens it a step.
const PEN = '#5f625c', BETA = '#a94722';
const pt = p => p.map(v => v.toFixed(1)).join(' ');
const smooth = p => { let d = 'M' + pt(p[0]); for (let i = 1; i < p.length - 1; i++) d += 'Q' + pt(p[i]) + ' ' + pt([(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]); return d + 'L' + pt(p.at(-1)); };
function route(b, hs, P, cls) {
  const beta = getBeta(b.id), pencil = routeLine(b.id, hs).map(([u, y]) => P({ u, y })), used = beta.line.filter(i => hs[i]).map(i => P(hs[i])), mine = beta.n > 0 && used.length > 1;
  const path = mine ? used : pencil, d = mine ? 'M' + used.map(pt).join('L') : smooth(pencil), step = Math.min(C.climb.bare.topSteps, beta.n - 1);
  const line = (cls, col, wd, op, extra = '') => `<path class="${cls}" d="${d}" fill="none" stroke="${col}" stroke-width="${wd}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"${extra}/>`;
  const [sx, sy] = path[0], [tx, ty] = path.at(-1);
  let out = mine ? line(`rl beta s${step}`, BETA, [1.9, 2.4, 2.9, 3.5][step], [0.5, 0.67, 0.84, 1][step]) : line('rl pencil', PEN, 1.5, 0.72) + line('rl pencil2', PEN, 0.8, 0.35, ' transform="translate(1.3 .6)"');
  // the stuck help leaned harder on the pencil there
  if (!mine) for (const i of beta.help) if (hs[i]) { const [hx, hy] = P(hs[i]); out += `<clipPath id="hc${b.id}-${i}"><circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="19"/></clipPath>` + line('rl help', '#26312f', 3, 0.95, ` clip-path="url(#hc${b.id}-${i})"`); }
  const ink = mine ? BETA : PEN;
  out += topoMarks(b, hs, P, mine ? 'M' + used.map(pt).join('L') : d, mine ? used : pencil, cls.replace(/\W/g, ''));
  return out + `<g class="ends" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"><path d="M${(sx - 8).toFixed(1)} ${(sy + 4).toFixed(1)}l16-1M${(sx - 6).toFixed(1)} ${(sy + 8).toFixed(1)}l12-1"/><path d="M${(tx - 5).toFixed(1)} ${(ty - 11).toFixed(1)}l10 8M${(tx + 5).toFixed(1)} ${(ty - 11).toFixed(1)}l-10 8"/></g>`;
}
const shape = (i, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="${PEN}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${HI[i]}</svg>`;
const OUT = ['M34 196 L40 110 L58 30 L112 20 L136 60 L140 196Z', 'M30 196 L32 90 L46 24 L122 22 L138 80 L136 196Z', 'M44 196 L40 150 L30 90 L46 26 L146 24 L160 70 L142 120 L132 196Z'];
function topo(b, cls) {
  const hs = b.holds || PROBLEMS[b.id].holds, tier = holdTiers(b.id, hs.length), i = (b.lead ? 1 : b.sector ? Number(b.id.split('-')[1]) : C.boulders.findIndex(q => q.id === b.id)) % OUT.length, P = h => [87 + h.u * 130, 190 - h.y / b.h * 170];
  return `<svg class="${cls}" viewBox="0 0 180 214" aria-hidden="true"><g fill="none" stroke="${PEN}" stroke-linejoin="round" stroke-linecap="round"><path d="${OUT[i]}" stroke-width="1.8"/><path d="${OUT[i]}" stroke-width="1" opacity=".45" transform="translate(1.4 -.8)"/><path d="M50 150q-8-40 4-80M120 170q8-30 0-60M62 60l14 14M78 52l16 16M100 150l14 14" stroke-width="1" opacity=".4"/></g>`
    + `<path d="M8 197q40-4 82 0t82-1" stroke="${PEN}" stroke-width="1.8" fill="none" stroke-linecap="round"/>` + route(b, hs, P, cls)
    + hs.map(h => { const [x, y] = P(h), k = TYPES.indexOf(h.type), s = tier[h.i]; /* nothing until found, then a pencil dot; the type glyph faint at Familiar, full at Dialed-in */ if (!s) return ''; const g = s > 1 ? `<g class="gl t${s}" transform="translate(${(x - 9).toFixed(0)} ${(y - 9).toFixed(0)}) scale(.75)" opacity="${s === 3 ? 1 : 0.38}" fill="none" stroke="${PEN}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${HI[k]}</g>` : `<circle class="gl t1" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="2.9" fill="${PEN}"/>`; return `${g}${h.i < 2 ? `<circle class="st" cx="${x.toFixed(0)}" cy="${(y - 1).toFixed(0)}" r="2.7" fill="#fff" stroke="${PEN}" stroke-width=".7"/>` : ''}`; }).join('') + '</svg>';
}
// L1: how a lead route was sent
const styleOf = (b, tk) => { if (!b.lead || !tk[b.id]) return ''; const s = getLead(b.id).style; return s ? t('style')[s] : t('rested'); };
const tick = on => `<svg class="box" viewBox="0 0 34 34" fill="none" stroke="${INK}" stroke-width="2.4" aria-hidden="true"><path d="M5 6l24-1 1 24-25 1z" fill="#fff8"/>${on ? '<path d="M8 17l7 8L31 3" stroke="#a94722" stroke-width="4" stroke-linecap="round"/>' : ''}</svg>`;
const FOCUS = 'button:not([disabled])';
const ME = '@me';   // G15a: the Climber page, beside the places of the map
const CSS = '.me h3{margin:12px 0 4px;font-size:19px;line-height:1.3}.at{padding:7px 0;border-bottom:2px dashed #26312f55}.at .hd{display:flex;justify-content:space-between;gap:10px;font-weight:800;font-size:16px}.at small,.me li small{display:block;font-size:14px;line-height:1.35}'
  + '.xb{height:12px;margin:5px 0 3px;border:2px solid var(--ink);border-radius:8px;background:#fff8;overflow:hidden}.xb i{display:block;height:100%;background:var(--mari)}.me ul{list-style:none;margin:0;padding:0}.me li{padding:5px 0;font-size:15px}.me li.own b::before{content:"\\2713  ";color:var(--stamp)}.me li.warn{color:var(--stamp);font-weight:700}'
  + '.jin.mev.wide{gap:0}.jin.mev:not(.wide) .pg{flex:none}.me .pg .top{display:flex;align-items:center;gap:10px}.me .top h2{padding-right:0}'
  + '.rnote{margin:2px 0 6px;font-size:15px;line-height:1.4;text-align:center}.rnote p{margin:3px 0}'
  + '.toast{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:45;width:max-content;max-width:min(360px,calc(100vw - 32px));padding:9px 16px 11px;pointer-events:none;line-height:1.35}.toast b{display:block;font-size:17px}.toast small{display:block;font-size:14px;font-weight:600}';
// L1d: what a lead route is like: its line in the notebook, the name of its crux, its feature
const about = b => { const r = ROUTES[b.id], k = lang === 'th' ? 1 : 0; return r ? `<div class="rnote"><p>${esc(r.line[k])}</p><p><b>${esc(t('cruxIs'))}:</b> ${esc(r.crux[k])} · ${esc(t('feat')[r.feat])}</p></div>` : ''; };
const pct = x => Math.round(x * 100);
// G15a: the Climber page: four attributes with level and XP bar, today's counts, tendons and skin, perks owned and still to come
function mePages() {
  const T = C.climb.train, m = modifiers(), one = v => +v.toFixed(1), fl = Math.floor;
  const fx = { finger: t('fxFinger', pct(1 - m.fingerPump), one(m.popAdd)), endurance: t('fxEndurance', m.coreMax, m.shake), flex: t('fxFlex', pct(m.reachAdd), pct(m.hipsAdd)), read: t('fxRead', m.cut) };
  const at = ATTRS.map(a => { const l = levelOf(m.xp[a]), k = l.need ? l.into / l.need : 1; return `<div class="at" data-a="${a}"><div class="hd"><span>${esc(t('attr')[a])}</span><span class="lv">${esc(t('lvl', l.level))}</span></div><div class="xb" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct(k)}" aria-label="${esc(t('attr')[a])}"><i style="width:${pct(k)}%"></i></div><small><b>${esc(l.need ? t('xp', fl(l.into), l.need) : t('xpMax'))}</b> · ${esc(fx[a])}</small><small>${esc(t('attrHow')[a])}</small></div>`; }).join('');
  const li = (txt, warn) => `<li${warn ? ' class="warn"' : ''}>${esc(txt)}</li>`;
  const day = `<h3>${esc(t('todayT'))}</h3><ul class="day">${li(t('sessions', m.day.sessions, T.sessions))}${li(t('popsT', m.day.pops, T.pops))}${li(t('gripsT', m.day.grips, T.grips))}${li(`${t('tendon')}: ${t(m.tired ? 'tendonTired' : 'tendonOk')}`, m.tired)}${li(`${t('skinT')}: ${t(m.thin ? 'skinThin' : 'skinOk')}`, m.thin)}${li(t('callus', m.callus))}</ul>`;
  const perks = `<h3>${esc(t('perkT'))}</h3><ul class="perks">${Object.entries(T.perks).map(([k, [a, n]]) => `<li data-p="${k}" class="${m.perks[k] ? 'own' : 'next'}"><b>${esc(t('perk')[k][0])}</b> · ${esc(m.perks[k] ? t('perkHas') : t('perkAt', t('attr')[a], n))}<small>${esc(t('perk')[k][1])}</small></li>`).join('')}</ul>`;
  return [at, day + perks];
}
// a small paper note when a perk unlocks. It waits until you are walking with no card open, so it never lies over the rock you are climbing.
function createToast(ui) {
  const e = document.createElement('div'); e.id = 'perktoast'; e.className = 'inked toast'; e.style.display = 'none'; e.setAttribute('role', 'status'); ui.appendChild(e);
  const queue = []; let timer = 0, cur = null, left = 0;
  const draw = () => { e.innerHTML = '<b></b><small></small>'; e.children[0].textContent = `${t('perkNew')}: ${t('perk')[cur][0]}`; e.children[1].textContent = t('perk')[cur][1]; inkEl(e, { r: 14, seed: 83 }); };
  const tick = () => {
    const free = modes.mode === 'walk' && !modes.uiOpen;
    if (!cur) { if (!free || !queue.length) return; cur = queue.shift(); left = C.climb.train.toastSec * 1000; }
    e.style.display = free ? 'block' : 'none'; if (!free) return; if (!e.firstChild) draw(); left -= 100;
    if (left <= 0) { cur = null; e.style.display = 'none'; e.innerHTML = ''; if (!queue.length) { clearInterval(timer); timer = 0; } }
  };
  addEventListener('perk:unlock', ev => { queue.push(ev.detail.key); timer ||= setInterval(tick, 100); tick(); });
  onLang(() => { if (cur && e.style.display !== 'none') draw(); });
}

export function createJournal({ onMusic = () => false, isMusic = () => true, onSharp = null } = {}) {   // onSharp: given only where the picture setting changes anything
  const ui = document.getElementById('ui'); let place = null, sel = null, opener = null, sentId = null;   // place null = the Map page; sel = selected problem id
  if (!document.getElementById('mecss')) { const st = document.createElement('style'); st.id = 'mecss'; st.textContent = CSS; document.head.appendChild(st); }
  createToast(ui); createProjStamp(ui);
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
  const settings = () => set(jin.querySelector('.set'), [['me', t('cl'), '#f2b441', 54, () => go(ME, 'back')], ...(onMusic ? [['m', `${t('music')}: ${t(isMusic() ? 'on' : 'off')}`, '#e9e2cf', 51, () => { onMusic(); api.render(); focusTo(jb, 'm'); }]] : []), ['c', `${t('clipSet')}: ${t(getClipMode() === 'manual' ? 'clipDrag' : 'clipEasy')}`, '#e9e2cf', 55, () => { setClipMode(getClipMode() === 'manual' ? 'easy' : 'manual'); api.render(); focusTo(jb, 'c'); }], ['r', `${t('rings')}: ${t(getKeepRings() ? 'ringsKeep' : 'ringsAuto')}`, '#e9e2cf', 56, () => { setKeepRings(!getKeepRings()); api.render(); focusTo(jb, 'r'); }], ...(onSharp ? [['p', `${t('picture')}: ${t(getSharp() ? 'picSharp' : 'picSmooth')}`, '#e9e2cf', 57, () => { onSharp(!getSharp()); api.render(); focusTo(jb, 'p'); }]] : []), ['bp', `${t('belayPrompts')}: ${t(getPrompts() ? 'on' : 'off')}`, '#e9e2cf', 58, () => { setPrompts(!getPrompts()); api.render(); focusTo(jb, 'bp'); }], ['l', t('langBtn'), '#e9e2cf', 52, () => setLang(lang === 'en' ? 'th' : 'en')]]);
  function renderMap(wide) {
    const tk = getTicks(), all = PLACES.flatMap(problemsOf), qd = load().quest?.daeng === 'done';
    jin.className = 'jin mapv' + (wide ? ' wide' : '');
    jin.innerHTML = `<div class="top"><h2>${esc(t('book'))}</h2></div><div class="sub"><b>${esc(t('mapT'))}</b> · ${esc(t('tally', all.filter(b => tk[b.id]).length, all.length))} · ${esc(t('mapHint'))}</div><div class="mapbox"></div>`
      + `<div class="key2"><span><i class="on"></i>${esc(t('keyOn'))}</span><span><i></i>${esc(t('keyOff'))}</span><span>${hat(22)}${esc(t('here'))}</span></div><div class="mfoot"><p class="qs"><b>${esc(t('questT'))}:</b> ${esc(t(qd ? 'questDone' : 'quest'))}</p><div class="set"></div></div>`;
    settings();
    drawMap(jin.querySelector('.mapbox'), { ticks: tk, tall: !wide, onPick: id => go(id, 'back') });
  }
  // B1: the last time you belayed her on this line
  const belayNote = p => { const r = getBelay(p.id); return r.n ? `<div class="bnote"><b>${esc(t('belayNote', pname(p)))}</b><small>${r.star ? '★ ' : ''}${esc(t('belayStats', r.rate, r.good, r.short, r.soft, r.hard))}${r.date ? ' · ' + esc(fmtDate(r.date)) : ''}</small></div>` : ''; };
  function renderList(wide) {
    const tk = getTicks(), at = getAttempts(), list = place === 'hub' ? [...problemsOf(place), ...C.leadWalls, ...C.karstWalls] : place === 'drip' ? [...problemsOf(place), ...C.caveWalls] : problemsOf(place), p = list.find(b => b.id === sel) || list[0], from = place;
    const rows = list.map((b, i) => { const a = Math.max(0, Math.floor(Number(at[b.id]) || 0)); return `<button class="row${b === p ? ' on' : ''}" data-k="r${i}" aria-current="${b === p}">${tick(!!tk[b.id])}<span style="flex:1"><b>${esc(pname(b))}${isProject(b) ? star() : ''}</b><small>${tk[b.id] ? esc(t('sentOn', fmtDate(tk[b.id]))) + ' · ' : ''}${styleOf(b, tk) ? `<em class="sty">${esc(styleOf(b, tk))}</em> · ` : ''}${esc(a ? t('tries', a) : t('noTries'))}</small></span><span class="gr">${esc(b.grade)}</span></button>`; }).join('');
    const pic = `<div class="tp">${topo(p, 'jt')}${tk[p.id] ? `<span class="stamp" style="left:-26px;top:20px">${esc(t('stamp'))}</span>` : isProject(p) && getProj(p.id).fresh ? `<span class="stamp hpnew" style="left:-14px;top:12px">${esc(t('hpStamp'))}</span>` : ''}</div>${about(p)}${projLine(p)}${belayNote(p)}<div class="leg">${TYPES.map((k, i) => `<span>${shape(i)}${esc(t('h_' + k))}</span>`).join('')}</div>`;
    jin.className = 'jin listv' + (wide ? ' wide' : '');
    jin.innerHTML = `<div class="pg"><div class="top"><span class="bk"></span><h2>${esc(placeName(place))}</h2></div><div class="sub">${esc(t('tally', list.filter(b => tk[b.id]).length, list.length))}</div>${rows}</div>${wide ? '<div class="sep"></div>' : ''}<div class="pg pic">${pic}</div>`;
    backTo('p-' + from); if (isProject(p)) seenHp(p.id);
    jin.querySelectorAll('.row').forEach((r, i) => r.addEventListener('click', () => { sel = list[i].id; api.render(); focusTo(jb, 'r' + i); }));
  }
  const backTo = k => {
    const bh = jin.querySelector('.bk'); set(bh, [['back', t('mapT'), '#e9e2cf', 53, () => go(null, k)]]);
    const bk = bh.firstElementChild; bk.setAttribute('aria-label', t('mapBack')); bk.querySelector('.fr').insertAdjacentHTML('afterend', icon(ICONS.back)); inkEl(bk, { r: 14, fill: '#e9e2cf', seed: 53 });
  };
  function renderMe(wide) {
    const [at, rest] = mePages();
    jin.className = 'jin me mev' + (wide ? ' wide' : '');
    jin.innerHTML = `<div class="pg"><div class="top"><span class="bk"></span><h2>${esc(t('cl'))}</h2></div><div class="sub">${esc(t('clSub'))}</div>${at}</div>${wide ? '<div class="sep"></div>' : ''}<div class="pg">${rest}</div>`;
    backTo('me');
  }
  api.render = () => {
    const wide = innerWidth >= 720, focusK = document.activeElement?.dataset?.k;
    jc.classList.toggle('wide', wide); jc.setAttribute('aria-label', t('book'));
    place === ME ? renderMe(wide) : place ? renderList(wide) : renderMap(wide);
    inkEl(jc, { r: 20, seed: 41, so: 0.35 }, true);
    if (focusK) focusTo(jb, focusK);
  };
  api.show = () => { if (api.open || modes.mode !== 'walk') return; opener = document.activeElement; api.open = true; place = null; sync(); jb.style.display = 'flex'; api.render(); jin.scrollTop = 0; focusTo(jb, 'x'); };
  api.hide = () => { if (!api.open) return; api.open = false; seenHp(); jb.style.display = 'none'; done(); };
  api.toggle = () => (api.open ? api.hide() : api.show());
  api.showSent = id => {
    if (!findProblem(id)) return; sentId = id; sel = id; if (!api.open) opener = opener || document.activeElement;
    if (api.sent) return; api.sent = true; sync(); sb.style.display = 'flex'; renderSent(); focusTo(sb, 'k');
  };
  function renderSent() {
    const b = findProblem(sentId), a = Math.max(0, Math.floor(Number(getAttempts()[b.id]) || 0));
    sc.setAttribute('aria-label', t('sentT'));
    sin.className = 'sin'; sin.innerHTML = `<div class="big">${esc(t('sentT'))}</div><div class="nm"><b>${esc(pname(b))}</b> <span class="gr">${esc(b.grade)}</span></div><div class="tp s">${topo(b, 'jt s')}<span class="stamp big2" style="left:50px;top:96px">${esc(t('stamp'))}</span></div><div class="tr">${styleOf(b, getTicks()) ? `<b class="sty">${esc(styleOf(b, getTicks()))}</b> · ` : ''}${esc(t('tries', a))}</div><div class="set c"></div>`;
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
