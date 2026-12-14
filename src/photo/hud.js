// N14 photo mode's controls, in the N8 kit (paper, ink, marigold for "on"; three type sizes). Not on the canvas, so never in a photo.
// Top-left: Auto | Pro. Top-right: close. Bottom-centre: the shutter. Auto: the filters above it, Selfie beside it, the poses while in Selfie, the zoom. Pro: a panel on the right with the
// focal length, exposure, focus and blur sliders, the grid and Hide HUD. Hidden: only a small "show" button is left (Esc or H brings the rest back).
import { inkEl } from '../ui/ink.js';
import { icon, ICONS } from '../ui/buttons.js';
import { t } from '../data/lang.js';
import { FOCAL } from './index.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

const CSS = `
#photohud{position:fixed;inset:0;z-index:30;pointer-events:none;font-family:var(--f);color:var(--ink)}
#photohud button,#photohud .phpro{pointer-events:auto}
#photohud .phb{position:relative;min-width:48px;min-height:48px;padding:9px 15px;border:0;background:none;font:800 var(--fs-b)/1.1 var(--f);color:var(--ink);cursor:pointer;white-space:nowrap}
#photohud .phb>span{position:relative}
#photohud .phb svg.fr{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
#photohud .phrow{position:absolute;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap}
.phtop{left:calc(var(--edge) + env(safe-area-inset-left));top:calc(var(--edge) + env(safe-area-inset-top));width:max-content}
.phclose{right:calc(var(--edge) + env(safe-area-inset-right));top:calc(var(--edge) + env(safe-area-inset-top));width:max-content}
#photohud .phclose .phb{min-width:56px;min-height:56px;padding:0;display:grid;place-items:center}
#photohud .phclose svg.ic{position:relative;width:26px;height:26px}
.phbot{left:50%;translate:-50% 0;width:max-content;max-width:calc(100vw - 16px);bottom:calc(16px + env(safe-area-inset-bottom));flex-direction:column}
#photohud .shut{width:78px;height:78px;min-width:78px;border-radius:50%;padding:0}
#photohud .shut i{position:absolute;inset:13px;border-radius:50%;border:3px solid var(--ink);background:var(--paper)}
#photohud .shut:active i{background:var(--mari)}
.phline{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;max-width:calc(100vw - 24px)}
.phzoom{font:800 var(--fs-s)/1 var(--f);background:var(--paper);border:2px solid var(--ink);border-radius:999px;padding:6px 10px;min-width:54px;text-align:center}
.phhint{font:700 var(--fs-s)/1.35 var(--f);background:rgba(248,240,218,.9);border:2px solid var(--ink);border-radius:10px;padding:4px 10px;text-align:center;max-width:min(560px,calc(100vw - 24px))}
.phpro{position:absolute;right:calc(var(--edge) + env(safe-area-inset-right));top:calc(86px + env(safe-area-inset-top));width:min(290px,calc(100vw - 32px));padding:14px 16px 12px;background:var(--paper);border:2.8px solid var(--ink);border-radius:var(--r);box-shadow:3px 4px 0 var(--sh);overflow:auto;touch-action:pan-y}
.phpro label{display:block;margin:0 0 10px;font:800 var(--fs-s)/1.2 var(--f)}
.phpro label b{float:right;font-weight:800}
.phpro input[type=range]{display:block;width:100%;height:30px;margin:2px 0 0;accent-color:#a94722}
.phpro .phline{justify-content:flex-start}
.phgrid{position:absolute;inset:0;display:none;pointer-events:none;background:
 linear-gradient(90deg,transparent calc(33.333% - 1px),rgba(248,240,218,.85) calc(33.333% - 1px),rgba(248,240,218,.85) calc(33.333% + 1px),transparent calc(33.333% + 1px),transparent calc(66.666% - 1px),rgba(248,240,218,.85) calc(66.666% - 1px),rgba(248,240,218,.85) calc(66.666% + 1px),transparent calc(66.666% + 1px)),
 linear-gradient(0deg,transparent calc(33.333% - 1px),rgba(248,240,218,.85) calc(33.333% - 1px),rgba(248,240,218,.85) calc(33.333% + 1px),transparent calc(33.333% + 1px),transparent calc(66.666% - 1px),rgba(248,240,218,.85) calc(66.666% - 1px),rgba(248,240,218,.85) calc(66.666% + 1px),transparent calc(66.666% + 1px))}
.phflash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;transition:opacity .35s ease-out}
.phtoast{position:absolute;left:50%;translate:-50% 0;top:calc(var(--edge) + 70px + env(safe-area-inset-top));padding:8px 14px;background:var(--paper);border:2.5px solid var(--ink);border-radius:12px;font:800 var(--fs-b)/1.3 var(--f);display:none;max-width:calc(100vw - 32px);text-align:center}
#photohud.hid>*:not(.phshow):not(.phflash):not(.phgrid):not(.phtoast){display:none!important}
#photohud .phshow{display:none;width:max-content;right:calc(var(--edge) + env(safe-area-inset-right));top:calc(var(--edge) + env(safe-area-inset-top))}
#photohud.hid .phshow{display:flex}
body.photo-on>*:not(canvas):not(#photohud):not(#dbg):not(script):not(style),body.photo-on>*:not(canvas):not(#photohud):not(#dbg) *{visibility:hidden!important}
:lang(th) #photohud .phb{line-height:1.3}
@media (max-width:700px){.phpro{top:auto;bottom:calc(112px + env(safe-area-inset-bottom));right:50%;translate:50% 0;padding:10px 12px 8px}.phpro label{margin-bottom:6px}}
@media (max-height:520px){.phpro{padding:8px 14px}.phpro label{margin-bottom:2px}.phpro input[type=range]{height:24px}}
`;
const CAM = '<path d="M3.5 8.5h4l1.6-2.5h5.8l1.6 2.5h4v10h-17z"/><circle cx="12" cy="13.2" r="3.4"/>';
const EYE = '<path d="M2.5 12q9.5-10 19 0-9.5 10-19 0z"/><circle cx="12" cy="12" r="2.6"/>';

export function buildHud(api, env) {
  const S = api.S;
  if (!document.getElementById('photocss')) { const st = document.createElement('style'); st.id = 'photocss'; st.textContent = CSS; document.head.appendChild(st); }
  const root = document.createElement('div'); root.id = 'photohud'; root.style.display = 'none'; root.setAttribute('role', 'region'); document.body.appendChild(root);
  const div = (cls, parent = root) => { const d = document.createElement('div'); d.className = cls; parent.appendChild(d); return d; };
  const stop = e => e.stopPropagation();
  const btn = (parent, k, fn, seed) => { const b = document.createElement('button'); b.className = 'inked phb'; b.dataset.k = k; b.seed = seed; b.innerHTML = '<span></span>'; b.addEventListener('pointerdown', stop); b.addEventListener('click', e => { e.stopPropagation(); fn(); }); parent.appendChild(b); return b; };
  const paint = (b, on, r = 14) => { const key = (on ? 1 : 0) + '|' + b.offsetWidth + 'x' + b.offsetHeight; if (b.inkKey === key) return; b.inkKey = key; inkEl(b, { r, seed: b.seed, fill: on ? '#f2b441' : '#f8f0da' }); b.setAttribute('aria-pressed', !!on); };
  const label = (b, txt) => { const s = b.querySelector('span'); if (s.textContent !== txt) { s.textContent = txt; b.inkKey = ''; } };

  const grid = div('phgrid');
  const top = div('phrow phtop'); top.setAttribute('role', 'group');
  const bAuto = btn(top, 'ph-auto', () => api.setMode('auto'), 401), bPro = btn(top, 'ph-pro', () => api.setMode('pro'), 403);
  const cl = div('phrow phclose'), bClose = btn(cl, 'ph-close', () => api.close(), 405); bClose.querySelector('span').innerHTML = icon(ICONS.x); bClose.noLabel = true;
  const sh = div('phrow phshow'), bShow = btn(sh, 'ph-show', () => api.set('hidden', false), 407); bShow.querySelector('span').innerHTML = icon(EYE);
  const bot = div('phrow phbot');
  const poses = div('phline', bot), filters = div('phline', bot), main = div('phline', bot), hint = div('phhint', bot);
  const bPose = [0, 1, 2, 3].map(i => btn(poses, 'ph-pose' + i, () => api.setPose(i), 420 + i));
  const bFil = [0, 1, 2, 3].map(i => btn(filters, 'ph-f' + i, () => api.setFilter(i), 410 + i));
  const bSelf = btn(main, 'ph-selfie', () => api.setSelfie(!S.selfie), 431);
  const bShoot = btn(main, 'ph-shoot', () => api.shoot(), 433); bShoot.classList.add('shut'); bShoot.querySelector('span').remove(); bShoot.insertAdjacentHTML('beforeend', '<i></i>');
  const zoom = div('phzoom', main); zoom.setAttribute('aria-live', 'off');
  // Pro
  const pro = div('phpro'); pro.addEventListener('pointerdown', stop);
  const slider = (k, min, max, step, get, setv, fmt) => {
    const l = document.createElement('label'), b = document.createElement('b'), i = document.createElement('input'); l.append(document.createTextNode(''), b, i); pro.appendChild(l);
    Object.assign(i, { type: 'range', min, max, step }); i.dataset.k = 'ph-' + k; i.addEventListener('input', () => setv(+i.value));
    return { l, b, i, sync: name => { l.firstChild.textContent = name; b.textContent = fmt(); const v = get(); if (document.activeElement !== i || Math.abs(+i.value - v) > step) i.value = v; i.setAttribute('aria-valuetext', fmt()); } };
  };
  const logF = { to: v => Math.log(v), from: v => Math.exp(v) };
  const sFocal = slider('focal', Math.log(FOCAL.min), Math.log(FOCAL.max), 0.005, () => logF.to(S.focal), v => api.setFocal(logF.from(v)), () => t('phMm', S.focal));
  const sEv = slider('ev', -2, 2, 0.1, () => S.ev, v => api.set('ev', v), () => t('phEv', S.ev));
  const sFocus = slider('focus', Math.log(0.5), Math.log(60), 0.01, () => Math.log(S.focus), v => api.set('focus', Math.exp(v)), () => t('phM', S.focus));
  const sDof = slider('dof', 0, 1, 0.01, () => S.dof, v => api.set('dof', v), () => t('phPct', S.dof));
  const toggles = div('phline', pro), bGrid = btn(toggles, 'ph-grid', () => api.set('grid', !S.grid), 441), bHide = btn(toggles, 'ph-hide', () => api.set('hidden', true), 443);
  const flash = div('phflash'), toastEl = div('phtoast'); toastEl.setAttribute('role', 'status');
  let toastT = 0;

  function sync() {
    const on = S.on, pro_ = S.mode === 'pro';
    root.classList.toggle('hid', S.hidden); grid.style.display = on && pro_ && S.grid ? 'block' : 'none';
    root.setAttribute('aria-label', t('phModeL'));
    label(bAuto, t('phAuto')); label(bPro, t('phPro')); bClose.setAttribute('aria-label', t('phClose')); bShow.setAttribute('aria-label', t('phShow')); bShoot.setAttribute('aria-label', t('phShoot'));
    label(bSelf, S.selfie ? t('phBack') : t('phSelfie'));
    bFil.forEach((b, i) => label(b, t('phFilters')[i])); bPose.forEach((b, i) => label(b, t('phPoses')[i]));
    label(bGrid, t('phGrid')); label(bHide, t('phHide'));
    filters.style.display = pro_ ? 'none' : 'flex'; bSelf.style.display = pro_ ? 'none' : ''; zoom.style.display = pro_ ? 'none' : ''; poses.style.display = !pro_ && S.selfie ? 'flex' : 'none';
    pro.style.display = pro_ ? 'block' : 'none';
    zoom.textContent = t('phZoom', S.focal / FOCAL.min);
    hint.textContent = (pro_ ? t('phHintPro') : t('phHintAuto')) + (document.documentElement.dataset.kb ? ' · ' + t('phKeys') : '');
    sFocal.sync(t('phFocal')); sEv.sync(t('phExpo')); sFocus.sync(t('phFocus')); sDof.sync(t('phBlur'));
    requestAnimationFrame(inkAll);
  }
  // B2: the Pro panel keeps clear of the other controls at any screen size. Narrow (a phone upright): it sits above the shutter and its hint, however tall they are.
  // Otherwise it hangs under the close button, no taller than the screen, and the bottom bar is centred in the room left of it.
  function place(pro_) {
    pro.style.bottom = pro.style.maxHeight = bot.style.left = bot.style.maxWidth = hint.style.maxWidth = '';
    if (!pro_ || S.hidden) return;
    const top = pro.offsetParent ? (innerWidth <= 700 ? 86 : pro.getBoundingClientRect().top) : 86;
    if (innerWidth <= 700) { const b = bot.getBoundingClientRect().top; pro.style.bottom = innerHeight - b + 10 + 'px'; pro.style.maxHeight = Math.max(120, b - 10 - top) + 'px'; return; }
    pro.style.maxHeight = innerHeight - top - 14 + 'px';
    const left = pro.getBoundingClientRect().left;
    if (bot.getBoundingClientRect().right > left - 8) { bot.style.left = left / 2 + 'px'; bot.style.maxWidth = hint.style.maxWidth = left - 16 + 'px'; }
  }
  function inkAll() {
    if (!S.on) return; const pro_ = S.mode === 'pro', poseOk = api.canPose();
    paint(bAuto, !pro_); paint(bPro, pro_); paint(bClose, false, 28); paint(bShow, false, 24); paint(bSelf, S.selfie); paint(bShoot, false, 39);
    bFil.forEach((b, i) => paint(b, S.filter === i)); bPose.forEach((b, i) => { paint(b, S.pose === i); b.setAttribute('aria-disabled', i > 0 && !poseOk); });
    paint(bGrid, S.grid); paint(bHide, false);
    place(pro_);
  }
  return {
    el: root, sync,
    show(v) { root.style.display = v ? 'block' : 'none'; if (v) sync(); else { toastEl.style.display = 'none'; flash.style.opacity = 0; } },
    flash() { flash.style.transition = 'none'; flash.style.opacity = 0.85; requestAnimationFrame(() => { flash.style.transition = 'opacity .35s ease-out'; flash.style.opacity = 0; }); },
    toast(s) { toastEl.textContent = s; toastEl.style.display = 'block'; toastT = 2.4; },
    frame(dt) { if (toastT > 0 && (toastT -= dt) <= 0) toastEl.style.display = 'none'; },
  };
}
