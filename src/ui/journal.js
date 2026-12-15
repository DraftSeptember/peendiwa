// Field-notebook journal and the "Sent" card. N4, on the island: three tabs. Map (ui/map.js; a place opens its route list), Routes (every boulder and lead route), Climber. Two pages landscape, one portrait. Both are dialogs: Esc closes, Tab stays inside, focus returns to the opener,
// walking input is blocked while one is open (modes.uiOpen). Rows read ticks/attempts from core/save.js; the topo is drawn from the real hold data (climb/problems.js).
import { C } from '../config.js';
import { modes } from '../core/modes.js';
import { getSharp, getTicks, getAttempts, holdTiers, getBeta, getProj, load, getLead, getClipMode, setClipMode, getKeepRings, setKeepRings, getBelay, getPrompts, setPrompts, getHike } from '../core/save.js';
import { routeLine } from '../climb/topo.js';
import { PROBLEMS } from '../climb/problems.js';
import { inkEl, INK, HI, TYPES } from './ink.js';
import { pebble, ICONS, icon } from './buttons.js';
import { panels } from './panels.js';
import { dock } from './theme.js';   // N8
import { t, lang, setLang, onLang, pname, fmtDate } from '../data/lang.js';
import { isProject } from '../climb/project.js';
import { topoMarks, star, projLine, seenHp, createProjStamp } from './projUI.js';
import { drawMap, hat, placeName, problemsOf, sentIn, PROBS, monoName, routeZone, HCOL } from './map.js';
import D from '../data/island.json';
import { findProblem } from '../world/gen/layout.js';
import { ROUTES } from '../world/gen/names.js';
import { NOTES } from '../world/gen/routeNotes.js';   // P3: each route's journal line and crux name (split from ROUTES: only the journal shows them)
import { modifiers, levelOf, ATTRS } from '../climb/progress.js';
import { trainHook } from '../climb/trainHook.js';
import { album, downloadPng } from '../photo/store.js';   // N14: the Photos page
import { EVENTS, eventOf, progressOf, nameOf, rewardName, nextEvents } from '../data/events.js';   // N13
import { gear } from '../data/gear.js';
import { warp, WARP_ZONES } from './warp.js';   // O6: a place's page has the map's Go
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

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
  const hs = b.holds || PROBLEMS[b.id]?.holds; if (!hs) return '';
  const tier = holdTiers(b.id, hs.length), i = (b.lead ? 1 : b.sector ? (Number(String(b.id).split('-').pop().replace(/\D/g, '')) || 0) : C.boulders.findIndex(q => q.id === b.id)) % OUT.length, P = h => [87 + h.u * 130, 190 - h.y / b.h * 170];
  return `<svg class="${cls}" viewBox="0 0 180 214" aria-hidden="true"><g fill="none" stroke="${PEN}" stroke-linejoin="round" stroke-linecap="round"><path d="${OUT[i]}" stroke-width="1.8"/><path d="${OUT[i]}" stroke-width="1" opacity=".45" transform="translate(1.4 -.8)"/><path d="M50 150q-8-40 4-80M120 170q8-30 0-60M62 60l14 14M78 52l16 16M100 150l14 14" stroke-width="1" opacity=".4"/></g>`
    + `<path d="M8 197q40-4 82 0t82-1" stroke="${PEN}" stroke-width="1.8" fill="none" stroke-linecap="round"/>` + route(b, hs, P, cls)
    + hs.map(h => { const [x, y] = P(h), k = TYPES.indexOf(h.type), s = tier[h.i]; /* nothing until found, then a pencil dot; the type glyph faint at Familiar, full at Dialed-in */ if (!s) return ''; const g = s > 1 ? `<g class="gl t${s}" transform="translate(${(x - 9).toFixed(0)} ${(y - 9).toFixed(0)}) scale(.75)" opacity="${s === 3 ? 1 : 0.38}" fill="none" stroke="${PEN}" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round">${HI[k]}</g>` : `<circle class="gl t1" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="2.9" fill="${PEN}"/>`; return `${g}${h.i < 2 ? `<circle class="st" cx="${x.toFixed(0)}" cy="${(y - 1).toFixed(0)}" r="2.7" fill="#fff" stroke="${PEN}" stroke-width=".7"/>` : ''}`; }).join('') + '</svg>';
}
// L1: how a lead route was sent
const styleOf = (b, tk) => { if (!b.lead || !tk[b.id]) return ''; const s = getLead(b.id).style; return s ? t('style')[s] : t('rested'); };
const tick = on => `<svg class="box" viewBox="0 0 34 34" fill="none" stroke="${INK}" stroke-width="2.4" aria-hidden="true"><path d="M5 6l24-1 1 24-25 1z" fill="#fff8"/>${on ? '<path d="M8 17l7 8L31 3" stroke="#a94722" stroke-width="4" stroke-linecap="round"/>' : ''}</svg>`;
const FOCUS = 'button:not([disabled])';
const ME = '@me';   // G15a: the Climber page, beside the places of the map
const EVT = '@event';   // N13: the Event page (this week's event, its progress and reward, the ones coming up)
const HIKE = '@hike';   // N10: the Trails page (trails walked, places seen, wild camps)
const PHOTOS = '@photos';   // N14: the Photos page (photo mode's shots and the rope photos)
const PCSS = '.phg{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;margin-top:8px}.phg figure{margin:0}.phg img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border:2.5px solid var(--ink);border-radius:8px;background:#26312f22}.phg figcaption{margin:5px 0 6px;font-size:14px;font-weight:700;line-height:1.3}.phg figcaption small{display:block;font-weight:600}.phg button{font-size:14px}.phnone{margin:16px 4px;font-size:16px;line-height:1.45}';
// N10: a trail's length and its number of cairns (as world/trails.js cairnsOf: one every 24 m, both ends, a loop does not repeat its start)
const hikeLen = h => h.points.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - h.points[i - 1][0], p[1] - h.points[i - 1][1]) : 0), 0);
const hikeN = h => { const n = Math.max(2, Math.round(hikeLen(h) / 24)); return h.loop ? n : n + 1; };
const HCSS = '.hk{padding:7px 0;border-bottom:2px dashed #26312f55;position:relative}.hk b{display:flex;align-items:center;gap:8px;font-size:17px}.hk b i{width:22px;height:5px;border-radius:3px;flex:none}.hk small{display:block;font-size:14px;line-height:1.35}.hk .xb{margin:4px 0 2px}'
  + '.hk .stamp{position:static;display:inline-block;margin:4px 0 0;transform:rotate(-4deg);font-size:13px}.vl{list-style:none;margin:0;padding:0}.vl li{padding:6px 0;border-bottom:2px dashed #26312f55}.vl li b{font-size:16px}.vl li small{display:block;font-size:14px;line-height:1.35}.vl li.no{opacity:.62}.vl li .eye{display:inline-block;width:14px;height:10px;margin-right:6px;border:2px solid var(--ink);border-radius:50%;background:#fffaec;vertical-align:-1px}.vl li.yes .eye{background:#f2b441}'
  + '.wk{font-size:13px;font-weight:800;color:#a94722;margin-left:6px}.jin.hkv:not(.wide) .pg{flex:none}';
const CSS = PCSS + HCSS + '.me h3{margin:12px 0 4px;font-size:19px;line-height:1.3}.at{padding:7px 0;border-bottom:2px dashed #26312f55}.at .hd{display:flex;justify-content:space-between;gap:10px;font-weight:800;font-size:16px}.at small,.me li small{display:block;font-size:14px;line-height:1.35}'
  + '.xb{height:12px;margin:5px 0 3px;border:2px solid var(--ink);border-radius:8px;background:#fff8;overflow:hidden}.xb i{display:block;height:100%;background:var(--mari)}.me ul{list-style:none;margin:0;padding:0}.me li{padding:5px 0;font-size:15px}.me li.own b::before{content:"\\2713  ";color:var(--stamp)}.me li.warn{color:var(--stamp);font-weight:700}'
  + '.jin.mev.wide{gap:0}.jin.mev:not(.wide) .pg{flex:none}.me .pg .top{display:flex;align-items:center;gap:10px}.me .top h2{padding-right:0}'
  + '.zgo{position:relative;margin-left:auto;flex:none;display:flex;align-items:center;gap:4px;min-height:44px;padding:4px 14px;border:0;background:none;font:inherit;font-size:16px;font-weight:800;color:inherit;cursor:pointer;touch-action:manipulation}.zgo:focus-visible{outline:3px solid #a94722;outline-offset:2px}'
  + '.jc.sentc{display:flex;flex-direction:column}.sentc>.sin{min-height:0;overflow:auto;touch-action:pan-y}@media (max-height:520px){.sin{padding:10px 16px 14px}.sin .big{font-size:24px}.sin .tp.s{width:118px;margin:4px auto}.sin .jt.s{width:118px;height:140px}.sin .stamp.big2{left:20px!important;top:52px!important;font-size:18px}.sin .tr{margin-bottom:8px}}'
  + '.rnote{margin:2px 0 6px;font-size:15px;line-height:1.4;text-align:center}.rnote p{margin:3px 0}'
  + '.toast{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:45;width:max-content;max-width:min(360px,calc(100vw - 32px));padding:9px 16px 11px;pointer-events:none;line-height:1.35}.toast b{display:block;font-size:17px}.toast small{display:block;font-size:14px;font-weight:600}';
// L1d: what a lead route is like: its line in the notebook, the name of its crux, its feature
const about = b => { const r = ROUTES[b.id] && { ...ROUTES[b.id], ...NOTES[b.id] }, k = lang === 'th' ? 1 : 0; return r ? `<div class="rnote"><p>${esc(r.line[k])}</p><p><b>${esc(t('cruxIs'))}:</b> ${esc(r.crux[k])} · ${esc(t('feat')[r.feat])}</p></div>` : ''; };
const pct = x => Math.round(x * 100);
// G15a: the Climber page: four attributes with level and XP bar, today's counts, tendons and skin, perks owned and still to come
function mePages() {
  const T = C.climb.train, m = modifiers(), one = v => +v.toFixed(1), fl = Math.floor;
  const fx = { finger: t('fxFinger', pct(1 - m.fingerPump), one(m.popAdd)), endurance: t('fxEndurance', m.coreMax, m.shake), flex: t('fxFlex', pct(m.reachAdd), pct(m.hipsAdd)), read: t('fxRead', m.cut) };
  const at = ATTRS.map(a => { const l = levelOf(m.xp[a]), k = l.need ? l.into / l.need : 1; return `<div class="at" data-a="${a}"><div class="hd"><span>${esc(t('attr')[a])}</span><span class="lv">${esc(t('lvl', l.level))}</span></div><div class="xb" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct(k)}" aria-label="${esc(t('attr')[a])}"><i style="width:${pct(k)}%"></i></div><small><b>${esc(l.need ? t('xp', fl(l.into), l.need) : t('xpMax'))}</b> · ${esc(fx[a])}</small><small>${esc(t('attrHow')[a])}</small></div>`; }).join('');
  const li = (txt, warn) => `<li${warn ? ' class="warn"' : ''}>${esc(txt)}</li>`;
  const day = `<h3>${esc(t('todayT'))}</h3><ul class="day">${li(t('sessions', m.day.sessions, T.sessions))}${li(t('popsT', m.day.pops, T.pops))}${load().highSplash > 0 ? li(t('highSplash', load().highSplash)) : ''}${li(t('gripsT', m.day.grips, T.grips))}${li(`${t('tendon')}: ${t(m.tired ? 'tendonTired' : 'tendonOk')}`, m.tired)}${li(`${t('skinT')}: ${t(m.thin ? 'skinThin' : 'skinOk')}`, m.thin)}${li(t('callus', m.callus))}</ul>`;
  const perks = `<h3>${esc(t('perkT'))}</h3><ul class="perks">${Object.entries(T.perks).map(([k, [a, n]]) => `<li data-p="${k}" class="${m.perks[k] ? 'own' : 'next'}"><b>${esc(t('perk')[k][0])}</b> · ${esc(m.perks[k] ? t('perkHas') : t('perkAt', t('attr')[a], n))}<small>${esc(t('perk')[k][1])}</small></li>`).join('')}</ul>`;
  // N12: friends made with a fist bump (save `friends` {id: date}, world/social.js); the ones not met yet stay as a quiet line
  const fr = load().friends, ok = id => fr && typeof fr === 'object' && typeof fr[id] === 'string' && /^\d{4}-\d\d-\d\d$/.test(fr[id]), FR = ['mali', 'tong', 'ploy', 'ken', 'nok'], met = FR.filter(ok);
  const friends = `<h3>${esc(t('friendsT'))} <small style="display:inline;font-weight:600">${met.length}/${FR.length}</small></h3><ul class="friends">${met.map(id => `<li data-f="${id}" class="own"><b>${esc(t('people')[id])}</b><small>${esc(t('friendSince', fmtDate(fr[id])))}</small></li>`).join('')}${met.length < FR.length ? `<li class="next"><small>${esc(met.length ? t('notMet') + ': ' + FR.filter(id => !ok(id)).map(id => t('people')[id]).join(', ') : t('friendsSub'))}</small></li>` : ''}</ul>`;
  return [at, day + perks + friends + trainHook.page()];   // N16: the training section (world/training.js)
}
// a small paper note when a perk unlocks. It waits until you are walking with no card open, so it never lies over the rock you are climbing.
function createToast(ui) {
  const e = document.createElement('div'); e.id = 'perktoast'; e.className = 'inked toast'; e.style.display = 'none'; e.setAttribute('role', 'status'); ui.appendChild(e); dock(e, 'bc', 20);   // N8: above the pill row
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

export function createJournal({ onMusic = () => false, isMusic = () => true, onSharp = null, here = () => null, belay = false, onFriend = null } = {}) {   // onSharp: given only where the picture setting changes anything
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
  const settings = () => set(jin.querySelector('.set'), [...(onMusic ? [['m', `${t('music')}: ${t(isMusic() ? 'on' : 'off')}`, '#e9e2cf', 51, () => { onMusic(); api.render(); focusTo(jb, 'm'); }]] : []), ['c', `${t('clipSet')}: ${t(getClipMode() === 'manual' ? 'clipDrag' : 'clipEasy')}`, '#e9e2cf', 55, () => { setClipMode(getClipMode() === 'manual' ? 'easy' : 'manual'); api.render(); focusTo(jb, 'c'); }], ['r', `${t('rings')}: ${t(getKeepRings() ? 'ringsKeep' : 'ringsAuto')}`, '#e9e2cf', 56, () => { setKeepRings(!getKeepRings()); api.render(); focusTo(jb, 'r'); }], ...(onSharp ? [['p', `${t('picture')}: ${t(getSharp() ? 'picSharp' : 'picSmooth')}`, '#e9e2cf', 57, () => { onSharp(!getSharp()); api.render(); focusTo(jb, 'p'); }]] : []), ...(belay ? [['bp', `${t('belayPrompts')}: ${t(getPrompts() ? 'on' : 'off')}`, '#e9e2cf', 58, () => { setPrompts(!getPrompts()); api.render(); focusTo(jb, 'bp'); }]] : []), ['l', t('langBtn'), '#e9e2cf', 52, () => setLang(lang === 'en' ? 'th' : 'en')], ...(onFriend ? [['fr', t('friendPlay'), '#f2b441', 59, () => { api.hide(); onFriend(); }]] : [])]);
  // N4: every page is a head (title; the three tabs on a top-level page, a back button on a place) and a body of one or two pages
  const TABS = [[null, 'mapT'], ['routes', 'tabRoutes'], [ME, 'cl'], [HIKE, 'tabHike'], [EVT, 'tabEvent'], [PHOTOS, 'tabPhotos']];   // N10: Trails; N13/N15: Event; N14: Photos
  const head = (title, back) => `<div class="top">${back ? '<span class="bk"></span>' : ''}<h2>${esc(title)}</h2></div>${back ? '' : '<nav class="tabs" role="tablist"></nav>'}`;
  const finish = (back, k) => {
    if (back) return backTo(k);
    set(jin.querySelector('.tabs'), TABS.map(([p, k2], i) => ['tab-' + i, t(k2), place === p ? '#f2b441' : '#e9e2cf', 60 + i, () => go(p, 'tab-' + i)]));
    jin.querySelectorAll('.tabs button').forEach((b, i) => { b.setAttribute('aria-current', place === TABS[i][0]); b.setAttribute('role', 'tab'); });
  };
  const svgI = (p, fill = 'none') => `<svg viewBox="-10 -10 20 20" width="18" height="18" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${p}</svg>`;
  const KEY = () => `<span><i></i>${esc(t('boulderK'))}</span><span><i class="sq"></i>${esc(t('leadK'))}</span><span><i class="on"></i>${esc(t('keyOn'))}</span><span>${svgI('<path d="M0-8L2.3-2.6 8-2.6 3.4 1 5.2 7 0 3.5-5.2 7-3.4 1-8-2.6-2.3-2.6z"/>', '#f2b441')}${esc(t('viewK'))}</span><span>${svgI('<path d="M-6 1h12l-3 4h-6zM0-7v8M0-7l5 7h-5"/>', '#fffaec')}${esc(t('boatK'))}</span><span><svg viewBox="0 0 22 6" width="26" height="8" aria-hidden="true"><path d="M1 3h20" stroke="#8a5a3a" stroke-width="2.2" stroke-dasharray="6 4" fill="none"/></svg>${esc(t('trailK'))}</span><span><svg viewBox="0 0 22 6" width="26" height="8" aria-hidden="true"><path d="M1 3h20" stroke="#2f9c9a" stroke-width="2.6" stroke-dasharray="2 5" fill="none"/></svg>${esc(t('hikeK'))}</span><span>${svgI('<path d="M-7 0q7-7.5 14 0q-7 7.5-14 0z"/><circle r="2" fill="#26312f"/>', '#fffaec')}${esc(t('poiK'))}</span><span>${svgI('<path d="M-7 5L0-6 7 5Z"/>', '#e2763a')}${esc(t('wcampK'))}</span><span>${hat(22)}${esc(t('here'))}</span>`;
  function renderMap(wide) {
    const tk = getTicks();
    jin.className = 'jin v2 mapv' + (wide ? ' wide' : '');
    jin.innerHTML = head(t('book')) + `<div class="mbody"><div class="mcol mapc"><div class="mapbox"></div></div><div class="mcol side"><div class="sub"><b>${esc(t('islandT'))}</b> · ${esc(t('tally', sentIn(null, tk), PROBS.length))} · ${esc(t('mapHint'))}</div><div class="key2">${KEY()}</div><div class="zrows">${D.zones.map(z => `<button class="row" data-k="z-${z.id}" data-zone="${z.id}" aria-label="${esc(placeName(z.id))}"><b>${esc(placeName(z.id))}</b>${hasRoutes(z.id) ? `<small>${sentIn(z.id, tk)}/${PROBS.filter(p => p.zone === z.id).length}</small>` : ''}${here()?.id === z.id ? hat(20) : ''}</button>`).join('')}</div><div class="mfoot"><div class="set"></div></div></div></div>`;
    finish(false); settings(); jin.querySelectorAll('.zrows .row').forEach(r => r.addEventListener('click', () => go(r.dataset.zone, 'back')));
    drawMap(jin.querySelector('.mapbox'), { ticks: tk, tall: !wide, here: here(), onPick: id => go(id, 'back') });
  }
  // B1: the last time you belayed her on this line
  const belayNote = p => { const r = getBelay(p.id); return r.n ? `<div class="bnote"><b>${esc(t('belayNote', pname(p)))}</b><small>${r.star ? '★ ' : ''}${esc(t('belayStats', r.rate, r.good, r.short, r.soft, r.hard))}${r.date ? ' · ' + esc(fmtDate(r.date)) : ''}</small></div>` : ''; };
  const hasRoutes = id => PROBS.some(p => p.zone === id);
  function renderList(wide) {
    const all = place === 'routes', tk = getTicks(), at = getAttempts(), list = problemsOf(all ? null : place), p = list.find(b => b.id === sel) || list[0], from = place;
    const rows = list.map((b, i) => { const a = Math.max(0, Math.floor(Number(at[b.id]) || 0)); return `<button class="row${b === p ? ' on' : ''}" data-k="r${i}" aria-current="${b === p}">${tick(!!tk[b.id])}<span style="flex:1"><b>${esc(pname(b))}${isProject(b) ? star() : ''}</b><small>${all ? `<span class="rz">${esc(placeName(routeZone(b.id)))}</span> · ` : ''}${tk[b.id] ? esc(t('sentOn', fmtDate(tk[b.id]))) + ' · ' : ''}${styleOf(b, tk) ? `<em class="sty">${esc(styleOf(b, tk))}</em> · ` : ''}${esc(a ? t('tries', a) : t('noTries'))}</small></span><span class="gr">${esc(b.grade)}</span></button>`; }).join('');
    const pic = `<div class="tp">${topo(p, 'jt')}${tk[p.id] ? `<span class="stamp" style="left:-26px;top:20px">${esc(t('stamp'))}</span>` : isProject(p) && getProj(p.id).fresh ? `<span class="stamp hpnew" style="left:-14px;top:12px">${esc(t('hpStamp'))}</span>` : ''}</div>${about(p)}${projLine(p)}${belayNote(p)}<div class="leg">${TYPES.map((k, i) => `<span>${shape(i)}${esc(t('h_' + k))}</span>`).join('')}</div>`;
    jin.className = 'jin v2 listv' + (wide ? ' wide' : '');
    jin.innerHTML = head(all ? t('book') : placeName(place), !all) + `<div class="mbody"><div class="pg"><div class="sub">${esc(t('tally', list.filter(b => tk[b.id]).length, list.length))}</div>${all ? '' : `<p class="znote">${esc(t('zoneNotes')[place])}</p>`}${rows}</div>${wide ? '<div class="sep"></div>' : ''}<div class="pg pic">${pic}</div></div>`;
    finish(!all, 'p-' + from); if (!all) goTag(); if (isProject(p)) seenHp(p.id);
    jin.querySelectorAll('.row').forEach((r, i) => r.addEventListener('click', () => { sel = list[i].id; api.render(); focusTo(jb, 'r' + i); }));
  }
  // a place with no route yet: what is there (viewpoints, boat stops, the trails and ropes that lead out) and, at the Monolith, its pitches
  function renderInfo() {
    const z = D.zones.find(q => q.id === place), li = (a, b) => `<li><span>${a}</span><small>${esc(b)}</small></li>`;
    const rows = [...D.viewpoints.filter(v => v.zone === place).map(() => li('★ ' + esc(t('viewK')), '')), ...D.boatStops.filter(b => b.zone === place).map(() => li(esc(t('boatK')), '')),
      ...D.links.filter(l => (l.a.zone === place || l.b.zone === place) && !/^pitch|^climb$/.test(l.kind === 'climb' ? '' : l.kind)).map(l => li(esc(t({ trail: 'trailK', rappel: 'ropeK', boat: 'boatK' }[l.kind])), placeName(l.a.zone === place ? l.b.zone : l.a.zone))),
      ...(place === 'wallbase' ? [li(esc(monoName()), t('pitchesN', D.pitches.length, Math.round(D.pitches[0].base), Math.round(D.landforms.find(q => q.kind === 'monolith').topY))) + `<li><span>${esc(t('soon'))}</span><small></small></li>`] : [])].join('');
    jin.className = 'jin v2 infov' + (innerWidth >= 720 ? ' wide' : '');
    jin.innerHTML = head(placeName(place), true) + `<div class="mbody"><div class="pg"><div class="sub">${esc(t('noRoutes'))}</div><p class="znote">${esc(t('zoneNotes')[place])}</p><ul class="zl">${rows}</ul></div></div>`;
    finish(true, 'p-' + place); goTag();
  }
  // O6 (lead's decision 6): a place you have reached (and are not at) has a "Go" on its page: the map's warp (ui/warp.js) to its spawn
  const goTag = () => {
    const top = jin.querySelector('.top'); if (!top || !WARP_ZONES.includes(place) || !warp.seen(place) || !warp.can() || warp.here() === place) return;
    const g = document.createElement('button'); g.className = 'inked zgo'; g.dataset.k = 'zgo'; g.dataset.warp = place;
    g.innerHTML = `${esc(t('warpGo'))}<svg viewBox="-6 -6 12 12" width="12" height="12" aria-hidden="true"><path d="M-3-4l6 4-6 4z" fill="${INK}"/></svg>`;
    g.setAttribute('aria-label', t('warpTo', placeName(place))); g.addEventListener('click', () => warp.go(place)); top.appendChild(g); inkEl(g, { r: 12, fill: '#f2b441', seed: 149, so: 0.3 }, true);
  };
  const backTo = k => {
    const bh = jin.querySelector('.bk'); set(bh, [['back', t('mapT'), '#e9e2cf', 53, () => go(null, k)]]);
    const bk = bh.firstElementChild; bk.setAttribute('aria-label', t('mapBack')); bk.querySelector('.fr').insertAdjacentHTML('afterend', icon(ICONS.back)); inkEl(bk, { r: 14, fill: '#e9e2cf', seed: 53 });
  };
  // N10: the Trails page: each trail (cairns passed, its stamp), the wild camps (pitched, where you wake up, the climbing by them), the places to see (seen: the note)
  function renderHike(wide) {
    const H = getHike(), nm = id => { const b = findProblem(id); return b ? pname(b) : id; };
    const trails = D.hikes.map(h => { const r = H.trails[h.id], n = hikeN(h), k = Math.min(n, r?.got.length ?? 0), [title, about] = t('hike')[h.id] ?? [h.id, ''];
      return `<div class="hk" data-hike="${h.id}" data-k2="${k}/${n}"><b><i style="background:${HCOL[h.id]}"></i>${esc(title)}</b><small>${esc(about)}</small><div class="xb" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${k}"><i style="width:${pct(k / n)}%"></i></div><small>${esc(t('cairnsOf', k, n))} · ${(hikeLen(h) / 1000).toFixed(2)} km</small>${r?.done ? `<span class="stamp">${esc(t('trailStamp'))} · ${esc(fmtDate(r.done))}</span>` : ''}</div>`; }).join('');
    const camps = D.wildCamps.map(c => { const r = H.camps[c.id]; return `<div class="hk" data-wcamp="${c.id}" data-on="${r ? 1 : 0}"><b>${esc(t('wcamp')[c.id] ?? c.id)}${H.respawn === c.id ? `<span class="wk">${esc(t('wakeHere'))}</span>` : ''}</b><small>${esc(r ? t('pitchedOn', fmtDate(r.pitched)) : t('notPitched'))} · ${esc(placeName(c.zone))}</small><small>${esc(t('climbNear'))}: ${c.near.map(id => esc(nm(id))).join(', ')}</small></div>`; }).join('');
    const views = D.poi.map(p => { const d = H.seen[p.id], [title, note] = t('poi')[p.id] ?? [p.id, '']; return `<li class="${d ? 'yes' : 'no'}" data-poi="${p.id}" data-seen="${d ? 1 : 0}"><b><span class="eye"></span>${esc(title)}</b><small>${esc(d ? note : t('notSeen') + ' · ' + placeName(p.zone))}</small>${d ? `<small>${esc(t('seenOn', fmtDate(d)))}</small>` : ''}</li>`; }).join('');
    jin.className = 'jin v2 me hkv' + (wide ? ' wide' : '');
    jin.innerHTML = head(t('book')) + `<div class="mbody"><div class="pg"><div class="sub"><b>${esc(t('hikeT'))}</b> · ${esc(t('walkOnly'))}</div>${trails}<h3>${esc(t('campsT'))}</h3>${camps}</div>${wide ? '<div class="sep"></div>' : ''}<div class="pg"><h3>${esc(t('viewsT'))} · ${Object.keys(H.seen).filter(id => D.poi.some(p => p.id === id)).length}/${D.poi.length}</h3><ul class="vl">${views}</ul></div></div>`;
    finish(false);
  }
  // N14: the Photos page: every shot, newest first, with its place and date and a "Download PNG" button (the album is read from IndexedDB, so the grid fills in a moment later)
  let phSeq = 0;
  function renderPhotos(wide) {
    const seq = ++phSeq;
    jin.className = 'jin v2 me phv' + (wide ? ' wide' : '');
    jin.innerHTML = head(t('book')) + `<div class="mbody"><div class="pg"><div class="sub"><b>${esc(t('photosT'))}</b> · <span class="phn">…</span></div><div class="phg" aria-busy="true"></div></div></div>`;
    finish(false);
    album().then(list => {
      if (seq !== phSeq || place !== PHOTOS || !api.open) return;
      const g = jin.querySelector('.phg'); g.removeAttribute('aria-busy'); jin.querySelector('.phn').textContent = t('photosSub', list.length);
      if (!list.length) { g.outerHTML = `<p class="phnone">${esc(t('noPhotos'))}</p>`; return; }
      g.innerHTML = list.map((p, i) => { const where = p.rope ? `${t('ropeShot')} · ${placeName('wallbase')}` : D.zones.some(z => z.id === p.where) ? placeName(p.where) : ''; return `<figure data-ph="${esc(p.id)}"><img src="${p.thumb}" alt="${esc(where + ' ' + fmtDate(p.date))}" loading="lazy"><figcaption>${esc(where)}<small>${esc(fmtDate(p.date))}</small></figcaption><span class="dl" data-i="${i}"></span></figure>`; }).join('');
      g.querySelectorAll('.dl').forEach(h => { const p = list[+h.dataset.i]; set(h, [['dl-' + h.dataset.i, t('dlPng'), '#e9e2cf', 90 + (+h.dataset.i % 9), async () => { const b = h.querySelector('button'), was = b.lastChild.textContent; b.lastChild.textContent = t('dlDone'); b.dataset.done = (+b.dataset.done || 0) + 1; await downloadPng(p.id); setTimeout(() => { if (b.isConnected) b.lastChild.textContent = was; }, 1200); }]]); });
    });
  }
  function renderEvent(wide) {   // N13
    const e = eventOf(), k = progressOf(e), [name, about] = nameOf(e.id), got = gear.owns(e.reward), day = d => fmtDate(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    const now = `<div class="hk" data-ev="${e.id}" data-k2="${k}/${e.goal}"><b><i style="background:${e.col}"></i>${esc(name)}</b><small>${esc(about)}</small><div class="xb" role="progressbar" aria-valuemin="0" aria-valuemax="${e.goal}" aria-valuenow="${k}"><i style="width:${pct(k / e.goal)}%;background:${e.col}"></i></div><small>${esc(t('evOf', k, e.goal))} · ${esc(t('evUntil', day(e.to)))}</small><small>${esc(got ? t('evGot', rewardName(e)) : t('evReward', rewardName(e)))}</small>${got ? `<span class="stamp">${esc(rewardName(e))}</span>` : ''}</div>`;
    const next = nextEvents(3).map(n => `<div class="hk" data-next="${n.id}"><b><i style="background:${n.col}"></i>${esc(nameOf(n.id)[0])}</b><small>${esc(t('evWeekOf', day(n.from)))} · ${esc(t('evReward', rewardName(n)))}</small></div>`).join('');
    const all = EVENTS.map(x => `<li class="${gear.owns(x.reward) ? 'yes' : 'no'}" data-rw="${x.reward}"><b>${esc(rewardName(x))}</b><small>${esc(nameOf(x.id)[0])}</small></li>`).join('');
    jin.className = 'jin v2 me hkv' + (wide ? ' wide' : '');
    jin.innerHTML = head(t('book')) + `<div class="mbody"><div class="pg"><div class="sub"><b>${esc(t('evPageT'))}</b> · ${esc(t('evOne'))}</div><h3>${esc(t('bdWeek'))}</h3>${now}</div>${wide ? '<div class="sep"></div>' : ''}<div class="pg"><h3>${esc(t('evNext'))}</h3>${next}<h3>${esc(t('evAll'))}</h3><ul class="vl">${all}</ul></div></div>`;
    finish(false);
  }
  function renderMe(wide) {
    const [at, rest] = mePages();
    jin.className = 'jin v2 me mev' + (wide ? ' wide' : '');
    jin.innerHTML = head(t('book')) + `<div class="mbody"><div class="pg"><div class="sub"><b>${esc(t('cl'))}</b> · ${esc(t('clSub'))}</div>${at}</div>${wide ? '<div class="sep"></div>' : ''}<div class="pg">${rest}</div></div>`;
    finish(false);
  }
  api.render = () => {
    const wide = innerWidth >= 720, focusK = document.activeElement?.dataset?.k;
    jc.classList.toggle('wide', wide); jc.setAttribute('aria-label', t('book'));
    place === ME ? renderMe(wide) : place === HIKE ? renderHike(wide) : place === EVT ? renderEvent(wide) : place === PHOTOS ? renderPhotos(wide) : place === null ? renderMap(wide) : place === 'routes' || hasRoutes(place) ? renderList(wide) : renderInfo();
    inkEl(jc, { r: 20, seed: 41, so: 0.35 }, true);
    if (focusK) focusTo(jb, focusK);
  };
  // N8: page null = the map, 'last' = where it was left (the map the first time); any other panel closes first
  let lastPage = null;
  api.show = (page = null) => { if (api.open || modes.mode !== 'walk') return; panels.claim('journal'); opener = document.activeElement; api.open = true; place = page === 'last' ? lastPage : page; sync(); jb.style.display = 'flex'; api.render(); jin.scrollTop = 0; focusTo(jb, 'x'); };
  api.hide = () => { if (!api.open) return; api.open = false; lastPage = place; seenHp(); jb.style.display = 'none'; done(); };
  api.toggle = page => (api.open ? api.hide() : api.show(page));
  api.showSent = id => {
    if (!findProblem(id)) return; sentId = id; sel = id; if (!api.open) opener = opener || document.activeElement;
    if (api.sent) return; panels.claim('journal'); api.sent = true; sync(); sb.style.display = 'flex'; renderSent(); focusTo(sb, 'k');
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
  panels.add('journal', { get open() { return api.open || api.sent; }, close() { api.hideSent(); api.hide(); } });
  // (stopPropagation: the Esc that closes the card must not also stand you up from the fire or end the boat's watching)
  addEventListener('keydown', e => { if (e.code === 'Escape' && (api.open || api.sent)) { e.preventDefault(); e.stopPropagation(); api.sent ? api.hideSent() : api.hide(); } }, true);
  return api;
}
