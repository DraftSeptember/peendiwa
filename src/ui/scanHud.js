// N17: the buttons of the surface scan and the crash pads, inked like the rest (N8 kit): the grid pebble (top right, key Q), the legend of the tiles (top left, while the grid shows,
// also in My Camp's Decorate), the "Crash pads" pill at a boulder and the pad bar (Place / Turn / Pick up / Done, why a spot is red, how many pads are down). Part of the scan's lazy chunk.
import { KIND, KINDS } from '../world/scanLook.js';   // (inkEl, dock, pebble, icon, t, onLang come from islandMain in env.kit: see world/scan.js)

const CSS = `
#padhud{display:flex;flex-direction:column-reverse;gap:8px;align-items:center;pointer-events:none;max-width:calc(100vw - 24px)}
#padhud .prow{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;pointer-events:none}
.ppill{position:relative;min-width:150px;min-height:54px;padding:8px 22px 10px;font-weight:800;font-size:var(--fs-h);line-height:1.2;white-space:nowrap;pointer-events:auto}
.ppill small{display:block;font-size:var(--fs-s);font-weight:700}
#padhud .pbtn{position:relative;min-width:72px;min-height:48px;padding:6px 12px 8px;font-weight:800;font-size:16px;line-height:1.15;white-space:nowrap;pointer-events:auto}
#padstat{position:relative;padding:6px 16px 8px;font-weight:700;font-size:var(--fs-s);pointer-events:none;max-width:calc(100vw - 24px);white-space:normal;text-align:center}
#padstat.bad{color:#a94722}#padstat small{display:block;font-size:12px;font-weight:600;opacity:.75}
#scanleg{position:relative;padding:8px 12px 9px;pointer-events:none;display:none;font-size:12.5px;font-weight:700;line-height:1.25}
#scanleg div{display:flex;align-items:center;gap:7px;margin:2px 0;white-space:nowrap}
#scanleg.lrow{gap:9px;padding:6px 10px 7px;font-size:12px}#scanleg.lrow div{margin:0;gap:4px}
#scanleg i{display:inline-block;width:15px;height:15px;border-radius:5px;border:2px solid rgba(38,49,47,.75);flex:none}
.ptoast{display:none}
`;

export function createScanHud(scan, env) {
  const { inkEl, dock, pebble, icon, t, onLang } = env.kit, ui = document.getElementById('ui'), P = scan.pads, hud = {};
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  const el = (tag, id, parent = ui, cls = '') => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; parent.appendChild(e); return e; };
  const drawn = new WeakMap(), redraw = (b, seed = 5, r = 16) => { const key = b.offsetWidth + 'x' + b.offsetHeight + '|' + b.textContent; if (b.offsetWidth && drawn.get(b) !== key) { drawn.set(b, key); inkEl(b, { r, fill: '#f8f0da', seed }); } };
  const stop = e => e.stopPropagation();

  // ---- the pebble: a tap scans for a few seconds (Q held keeps it on)
  const peb = dock(pebble(ui, 'wpeb scanpeb', 41, () => `${t('scanBtn')} (${t('scanHow')})`, () => scan.start('tap'), 'Q'), 'tr', 6);
  peb.insertAdjacentHTML('beforeend', icon('<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="2"/>'));
  peb.dataset.k = 'scan';

  // ---- the legend
  const leg = dock(el('div', 'scanleg', ui, 'inked hud'), 'tl', 7); leg.setAttribute('role', 'note'); let legKey = '';
  const drawLeg = () => { const row = innerWidth < 700, k = t(row ? 'scanShort' : 'scanKind'), h = KINDS.map(q => `<div title="${t('scanKind')[q]}"><i style="background:${KIND[q]}"></i>${k[q]}</div>`).join(''); if (h !== legKey) { legKey = h; leg.innerHTML = h; leg.classList.toggle('lrow', row); if (leg.parentElement?.id !== (row ? 'hud-bc' : 'hud-tl')) dock(leg, row ? 'bc' : 'tl', row ? 4 : 7); leg.setAttribute('aria-label', KINDS.map(q => t('scanKind')[q]).join('; ')); drawn.delete(leg); } redraw(leg, 151, 12); };   // a phone: one short row at the bottom, above the pads pill (at the top it covered the climb label's Look pill)

  // ---- the "Crash pads" pill and the pad bar
  const box = dock(el('div', 'padhud', ui), 'bc', 3);
  const pill = el('button', '', box, 'inked wpeb ppill'); pill.dataset.k = 'pads'; pill.style.display = 'none'; pill.addEventListener('pointerdown', stop); pill.addEventListener('click', () => P.enter());
  const bar = el('div', '', box, 'prow'), stat = el('div', 'padstat', box, 'inked'); bar.style.display = stat.style.display = 'none';
  const btn = (k, label, act, seed) => { const b = el('button', '', bar, 'inked wpeb pbtn'); b.dataset.k = 'pad-' + k; b.label = label; b.seed = seed; b.addEventListener('pointerdown', stop); b.addEventListener('click', act); return b; };
  const btns = [btn('place', () => t('padPlace'), () => P.place(), 71), btn('turn', () => t('padTurn'), () => P.turn(), 73), btn('take', () => t('padTake'), () => P.take(), 79), btn('done', () => t('padDone'), () => P.exit(), 89)];
  const toast = dock(el('div', 'padtoast', ui, 'inked chip ptoast'), 'bc', 22); let toastT = 0;
  hud.toast = m => { toast.textContent = m; toast.style.display = 'block'; toastT = 2.4; inkEl(toast, { r: 14, fill: '#f8f0da', seed: 27 }); };
  const touch = matchMedia('(pointer: coarse)').matches; let pLast = '', sLast = '';
  hud.pads = on => { bar.style.display = on ? 'flex' : 'none'; stat.style.display = on ? 'block' : 'none'; sLast = ''; };
  function drawBar() {
    for (const b of btns) { const h = b.label(); if (b.dataset.h !== h) { b.dataset.h = h; b.textContent = h; b.setAttribute('aria-label', h); drawn.delete(b); } redraw(b, b.seed); }
    const why = t('padWhy')[P.code] ?? '', s = `<span>${P.code === 'ok' ? '' : '✗ '}${why}</span> · ${t('padsCount', P.list.length, P.max())}<small>${touch ? t('padTap') : t('padKeys')}</small>`;
    if (s !== sLast) { sLast = s; stat.innerHTML = s; drawn.delete(stat); } stat.classList.toggle('bad', P.code !== 'ok'); redraw(stat, 9);
  }
  hud.update = dt => {
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) toast.style.display = 'none'; }
    const walk = env.modes.mode === 'walk' && env.can();
    const pv = walk || (P.on && env.modes.mode === 'walk'); if ((peb.style.display !== 'none') !== pv) peb.style.display = pv ? '' : 'none';
    const lv = (scan.mesh.visible && scan.mesh.material.uniforms.uFade.value > 0.3) || !!env.placerOn?.(); const ld = lv ? (innerWidth < 700 ? 'flex' : 'block') : 'none'; if (leg.style.display !== ld) leg.style.display = ld; if (lv) drawLeg();
    const show = !P.on && P.canEnter(); if ((pill.style.display !== 'none') !== show) pill.style.display = show ? 'block' : 'none';
    if (show) { const h = `<b style="display:block">${t('padsBtn')}</b><small>${t('padsCount', P.list.length, P.max())}</small>`; if (h !== pLast) { pLast = h; pill.innerHTML = h; pill.setAttribute('aria-label', pill.textContent); drawn.delete(pill); } redraw(pill, 37); }
    if (P.on) drawBar();
  };
  onLang(() => { pLast = sLast = legKey = ''; });
  hud.pebble = peb; hud.legend = leg; hud.pill = pill; hud.bar = bar; hud.stat = stat;
  return hud;
}
