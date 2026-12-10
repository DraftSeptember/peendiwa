// N6: the buttons of My Camp, inked like the rest: Rest at the tent, Build / Light fire, Add wood, Sit, Stand up, hold-to-roast, Decorate (and its palette), the roasting bar, the Cozy
// buff icon, a toast line and a warm vignette while you sit by the fire. Part of the camp's lazy chunk (world/myCamp.js loads it when the game is idle).
import { inkEl } from './ink.js';
import { dock } from './theme.js';   // N8
import { t, onLang } from '../data/lang.js';
import { getCamp, CAMP_ITEMS } from '../core/save.js';
import { input } from '../core/input.js';
import { clock, SLOTS } from '../world/conditions.js';
import { K } from '../world/campfire.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

const CSS = `
#camphud,#decohud{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(20px + env(safe-area-inset-bottom));z-index:6;display:flex;gap:10px;align-items:center;pointer-events:none;max-width:calc(100vw - 24px)}
#camphud{flex-direction:column-reverse}#decohud{flex-direction:column-reverse}
#camphud .cpill,#decohud .cpill{position:relative;min-width:150px;min-height:54px;padding:8px 22px 10px;font-weight:800;font-size:var(--fs-h);line-height:1.2;white-space:nowrap;pointer-events:auto}
.cpill small{display:block;font-size:var(--fs-s);font-weight:700}
html[data-kb] .cpill[data-e]::after{content:'E';position:absolute;right:-8px;top:-9px;display:grid;place-items:center;min-width:22px;height:22px;border:2px solid var(--ink);border-radius:6px;background:var(--paper);font-size:13px;font-weight:800;line-height:1}
.drow{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;pointer-events:none}
#decohud .dbtn{position:relative;min-width:68px;min-height:48px;padding:6px 12px 8px;font-weight:800;font-size:16px;line-height:1.15;white-space:nowrap;pointer-events:auto}
#decohud .dbtn[aria-pressed=true]{font-size:17px;text-decoration:underline wavy #a94722 2px;text-underline-offset:4px}
#decostat{position:relative;padding:6px 16px 8px;font-weight:700;font-size:var(--fs-s);white-space:nowrap;pointer-events:none;max-width:calc(100vw - 24px);white-space:normal;text-align:center}
#decohud .dbtn.lk{color:#6f6a5c}#decohud .dbtn.lk::before{content:'';display:inline-block;width:11px;height:9px;margin-right:6px;border:2px solid currentColor;border-radius:2px;vertical-align:-1px;box-shadow:0 -5px 0 -2px #f8f0da,0 -6px 0 -1px currentColor}
#decohud .dpg{min-width:44px;padding:6px 8px 8px}
#decohud{width:min(620px,calc(100vw - 24px))}#decohud .drow{width:100%}   /* N19: the bottom dock sits at left 50%, so without a width the palette wrapped to one button a row on a phone */
#decostat.bad{color:#a94722}#decostat small{display:block;font-size:12px;font-weight:600;opacity:.75}
#roastbar{position:relative;width:min(300px,calc(100vw - 40px));padding:10px 14px 12px;pointer-events:none;display:none}
#roastbar .tr{position:relative;height:18px;border:2.5px solid var(--ink);border-radius:10px;background:linear-gradient(90deg,#fbf7ee 0%,#f2e4c4 40%,#ebc25a 55%,#d99a2b 70%,#8a5a2a 82%,#3b2a22 93%,#1d1714 100%)}
#roastbar .gz{position:absolute;top:-6px;bottom:-6px;border:2.5px solid #a94722;border-radius:8px}
#roastbar .mk{position:absolute;top:-9px;width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:12px solid var(--ink);transform:translateX(-7px)}
#roastbar small{display:block;margin-top:8px;font-size:12px;font-weight:700;text-align:center;opacity:.8}
#cozy{position:fixed;left:calc(16px + env(safe-area-inset-left));top:calc(34px + env(safe-area-inset-top));z-index:6;width:50px;height:50px;display:none;place-items:center;pointer-events:auto}
#cozy svg.ic{width:30px;height:30px}#cozy small{position:absolute;left:50%;transform:translateX(-50%);bottom:-18px;font-size:12px;font-weight:800;white-space:nowrap}
.ctoast{z-index:7;display:none}
#cosyv{position:fixed;inset:0;z-index:3;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 58%,rgba(255,170,80,.0) 28%,rgba(120,50,20,.18) 62%,rgba(40,16,8,.5) 100%)}
`;

export function createCampHud(camp, env) {
  const ui = document.getElementById('ui'), N = camp.near, fire = camp.fire, pl = camp.placer, hud = {};
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  const el = (tag, id, parent = ui, cls = '') => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; parent.appendChild(e); return e; };
  const box = el('div', 'camphud'), deco = el('div', 'decohud'), bar = el('div', 'roastbar', ui, 'inked'), vig = el('div', 'cosyv'), cozy = el('div', 'cozy', ui, 'inked wpeb');
  dock(box, 'bc', 1); dock(deco, 'bc', 2); dock(cozy, 'tl', 5);   // N8: the pills in the bottom row, the Cozy buff under the place card
  deco.style.display = 'none'; bar.innerHTML = `<div class="tr"><i class="gz" style="left:${K.roast.gold[0] * 100}%;width:${(K.roast.gold[1] - K.roast.gold[0]) * 100}%"></i><i class="mk"></i></div><small></small>`;
  const mk = bar.querySelector('.mk'), barTxt = bar.querySelector('small');
  const stopDown = e => e.stopPropagation();
  // ---- pills
  const drawn = new WeakMap();
  const redraw = (b, seed = 5) => { const key = b.offsetWidth + 'x' + b.offsetHeight + '|' + b.textContent; if (b.offsetWidth && drawn.get(b) !== key) { drawn.set(b, key); inkEl(b, { r: 16, fill: '#f8f0da', seed }); } };
  const pills = [];
  function pill(id, show, html, act, { hold = false, seed = 5 } = {}) {
    const b = el('button', '', box, 'inked wpeb cpill'); b.dataset.k = 'camp-' + id; b.style.display = 'none'; let last = '';
    b.addEventListener('pointerdown', e => { e.stopPropagation(); if (hold) { try { b.setPointerCapture(e.pointerId); } catch { /* synthetic */ } act(true); } });
    if (hold) for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => act(false)); else b.addEventListener('click', () => act());
    pills.push({ id, b, show, html, hold, act, set() { const h = html(); if (h !== last) { last = h; b.innerHTML = h; drawn.delete(b); b.setAttribute('aria-label', b.textContent); } } }); return b;
  }
  const sitting = () => fire.sitting && fire.seatK > 0.05, seated = () => fire.sitting && fire.seatK > 0.9;
  pill('rest', () => camp.canRest() && !pl.on, () => `<b style="display:block">${t('rest')}</b><small>${t('restTo')[SLOTS[(clock.slot + 1) % 3]]}</small>`, () => camp.rest(), { seed: 97 });
  pill('build', () => N.fire && !sitting() && !pl.on && fire.state !== 'lit' && !camp.own.size, () => t(fire.state === 'none' ? 'campBuild' : 'campLight'), () => fire.build(), { seed: 31 });
  pill('wood', () => (N.fire || sitting()) && fire.state === 'lit' && !pl.on && (!camp.own.size || sitting()), () => t('campWood'), () => fire.addWood(), { seed: 43 });
  pill('sit', () => N.seat >= 0 && !sitting() && !pl.on && !camp.own.size && camp.canSit?.() !== false, () => t('campSit'), () => fire.sit(N.seat), { seed: 53 });
  pill('roast', () => seated() && fire.state === 'lit', () => `<b style="display:block">${t(fire.roasting ? 'campEat' : 'campHold')}</b><small>${t('campRoast')}</small>`, on => (on ? fire.roastStart() : fire.roastEnd()), { hold: true, seed: 67 });
  pill('dsit', () => !!pl.seats.near() && !pl.seats.on && !sitting() && !pl.on && !camp.own.size && !camp.busy, () => t(pl.seats.label()), () => pl.seats.sit(), { seed: 59 });   // N19: the bench and the hammock
  pill('stand', () => sitting() || pl.seats.on, () => t('campStand'), () => (pl.seats.on ? pl.seats.stand() : fire.stand()), { seed: 71 });
  pill('deco', () => N.home && !sitting() && !pl.on && !camp.own.size && !camp.busy, () => t('campDeco'), () => pl.enter(), { seed: 83 });
  box.appendChild(bar);   // last in the column-reverse stack = on top
  // Space = hold to roast; E = the first action in reach
  addEventListener('keyup', e => { if (e.code === 'Space') fire.roastEnd(); });
  input.on('key', c => {
    if (c === 'Space' && seated() && fire.state === 'lit') fire.roastStart();
    if (c === 'KeyE') { const p = pills.find(q => ['rest', 'build', 'wood', 'sit', 'dsit', 'deco'].includes(q.id) && q.b.style.display !== 'none'); if (p) p.act(); }
  });

  // ---- the Decorate palette
  const stat = el('div', 'decostat', deco, 'inked'), rows = [el('div', '', deco, 'drow'), el('div', '', deco, 'drow')];
  const dbtn = (row, k, html, act, seed) => { const b = el('button', '', row, 'inked wpeb dbtn'); b.dataset.k = k; b.addEventListener('pointerdown', stopDown); b.addEventListener('click', act); b.html = html; b.seed = seed; return b; };
  // N19: six things to a page (‹ › or [ ] flip it); only the page's six buttons are in the row. A locked thing wears a padlock; its hint is in the status line.
  const itemB = CAMP_ITEMS.map((k, i) => dbtn(rows[1], 'item-' + k, () => t('campItems')[k], () => { pl.select(k); }, 11 + i)), pgB = [dbtn(rows[1], 'page-prev', () => '‹', () => pl.flip(-1), 5), dbtn(rows[1], 'page-next', () => '›', () => pl.flip(1), 7)];
  for (const b of pgB) b.classList.add('dpg');
  let shownPage = -1; const showPage = () => { if (shownPage === pl.page) return; shownPage = pl.page; rows[1].replaceChildren(pgB[0], ...itemB.slice(pl.page * 6, pl.page * 6 + 6), pgB[1]); for (const b of pgB) b.title = t('decoPage', pl.page + 1, pl.pages); };
  showPage();
  const lockLine = k => { const l = pl.lock(k); return l.open ? '' : t('decoHint')[l.why](l.need, l.have); };
  const act = [dbtn(rows[0], 'place', () => { const l = pl.lock(); return l.open ? t('campPlace') : l.why === 'coins' ? t('decoBuy', l.need) : t('campPlace'); }, () => pl.place(), 71), dbtn(rows[0], 'turn', () => t('campTurn'), () => pl.turn(), 73), dbtn(rows[0], 'take', () => t('campTake'), () => pl.take(), 79), dbtn(rows[0], 'done', () => t('campDone'), () => pl.exit(), 83)];
  const touch = matchMedia('(pointer: coarse)').matches; let sLast = '';
  function drawDeco() {
    showPage();
    for (const b of [...itemB.slice(pl.page * 6, pl.page * 6 + 6), ...pgB, ...act]) { const k = b.dataset.k.slice(5), lk = b.dataset.k.startsWith('item-') && !pl.lock(k).open, h = b.html() + (lk ? '|' : '') + (pgB.includes(b) ? t('decoPage', pl.page + 1, pl.pages) : ''); if (b.dataset.h !== h) { b.dataset.h = h; b.textContent = b.html(); drawn.delete(b); b.classList.toggle('lk', lk); b.setAttribute('aria-label', lk ? b.html() + ' · ' + t('decoLocked') + ': ' + lockLine(k) : pgB.includes(b) ? b.html() + ' ' + t('decoPage', pl.page + 1, pl.pages) : b.html()); if (lk) b.title = lockLine(k); else b.removeAttribute('title'); } b.setAttribute('aria-pressed', b.dataset.k === 'item-' + pl.kind); redraw(b, b.seed); }
    const why = pl.code === 'locked' ? lockLine() : t('campWhy')[pl.code] ?? '', s = `<span>${pl.code === 'ok' ? '' : '✗ '}${why}</span> · ${t('campCount', pl.items.length, pl.max)}${touch ? '' : `<small>${t('campKeys')}</small>`}`;
    if (s !== sLast) { sLast = s; stat.innerHTML = s; drawn.delete(stat); } stat.classList.toggle('bad', pl.code !== 'ok'); redraw(stat, 9);
  }
  hud.deco = on => { deco.style.display = on ? 'flex' : 'none'; if (on) { sLast = ''; drawDeco(); } };
  for (const b of act) b.setAttribute('role', 'button');

  // ---- the toast, the buff icon, the bar
  const toastEl = dock(el('div', 'ctoast', ui, 'inked chip'), 'bc', 21); let toastT = 0;   // N8: a toast sits above the pill row
  hud.toast = msg => { toastEl.textContent = msg; toastEl.style.display = 'block'; toastEl.style.zIndex = 7; toastT = 3; inkEl(toastEl, { r: 14, fill: '#f8f0da', seed: 21 }); };
  const mallow = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="#26312f" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="8" width="12" height="9" rx="4" fill="#f2c24f"/><path d="M12 3v5"/><path d="M9 20h6"/></svg>';
  let bLast = '';
  hud.buff = () => {
    const b = getCamp().buff, on = !!b && b.until > Date.now(); cozy.style.display = on ? 'grid' : 'none'; if (!on) { bLast = ''; return; }
    const left = Math.ceil((b.until - Date.now()) / 1000), txt = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, key = txt + t('campCozy');
    if (key !== bLast) { bLast = key; cozy.innerHTML = `${mallow}<small>${t('campCozy')} ${txt}</small>`; cozy.setAttribute('role', 'img'); cozy.setAttribute('aria-label', t('campCozyTip')); cozy.title = t('campCozyTip'); inkEl(cozy, { r: 25, fill: '#f8f0da', seed: 17, w: 50, h: 50 }); }
  };
  let bt = 0;

  hud.update = (dt, on) => {
    const show = on;
    box.style.display = show ? 'flex' : 'none';
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.style.display = 'none'; }
    bt -= dt; if (bt < 0) { bt = 1; hud.buff(); }
    vig.style.opacity = on ? (fire.cosyK * 0.9).toFixed(2) : '0';
    if (!show) { bar.style.display = 'none'; if (pl.on) pl.exit(); return; }
    for (const p of pills) { const v = !!p.show(); if (v !== (p.b.style.display !== 'none')) p.b.style.display = v ? 'block' : 'none'; if (v) { p.set(); redraw(p.b, 5 + p.id.length * 7); } }
    const eK = pills.find(q => ['rest', 'build', 'wood', 'sit', 'dsit', 'deco'].includes(q.id) && q.b.style.display !== 'none'); for (const p of pills) p.b.toggleAttribute('data-e', p === eK);   // N8: the E key cap goes on the pill E would press
    if (pl.on) drawDeco();
    const rb = fire.roasting; if (rb !== (bar.style.display !== 'none')) { bar.style.display = rb ? 'block' : 'none'; }
    if (rb) { mk.style.left = (fire.roastP * 100).toFixed(1) + '%'; if (barTxt.textContent !== t('campBar')) { barTxt.textContent = t('campBar'); drawn.delete(bar); } redraw(bar, 3); }
  };
  onLang(() => { for (const p of pills) p.set(); bLast = ''; sLast = ''; if (pl.on) drawDeco(); });
  hud.pills = pills; hud.box = box;
  return hud;
}
