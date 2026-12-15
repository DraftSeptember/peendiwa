// Climb overlay (createClimbUI: show, set, fade, puff). Exit pebble, chalk-up pebble, name chip, two gauges (thin core bar + pump rope, G12), three first-climb hints, the one-time shake-out card, Shake pebble (G12b), fall chip, and the wall overlay:
// while a hand drags: dashed chalk circle at the true reach, ring on the hand, marigold burst on the hold that would grip now. Nothing else on the wall, no numbers.
// main.js calls bind(climb.debug, camera) once and update(dt) every frame in climb/fall (read-only access to climber state).
import * as THREE from 'three';
import { C } from '../config.js';
import { INK, HI, inkEl } from './ink.js';
import { pebble, icon, ICONS } from './buttons.js';
import { t, onLang, pname, lang } from '../data/lang.js';
import { findProblem } from '../world/gen/hub.js';   // P3: the light lookup (layout.js is the old world's generator)
import { input } from '../core/input.js';
import { worldToScreen, lens } from '../render/lens.js';
import { load, save } from '../core/save.js';
import { NPCS, belayLine, nokHere } from '../data/dialogue.js';
import { holdHalf } from '../climb/wall.js';
import { createGripRing } from './gripRing.js';
import { createGrabRings } from './grabRings.js';
import { createDynoUI } from './dynoUI.js';
import { feelOf } from '../world/conditions.js';
import { leaf } from './leaf.js';
import { dock, cornerRects } from './theme.js';   // N8: the UI kit's corners
import { damp } from '../core/ease.js';

const V = () => new THREE.Vector3(), P = new THREE.Vector2(), A = { p: V(), n: V(), t: V() }, q = V(), SIDES = ['L', 'R'], W2 = '#fffdf2';
const RAYS = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4 + 0.2, x = Math.cos(a), y = Math.sin(a); return `M${(x * 31).toFixed(1)} ${(y * 31).toFixed(1)}L${(x * 39).toFixed(1)} ${(y * 39).toFixed(1)}`; }).join('');
const handG = k => `<g id="oh${k}" style="display:none"><path class="r1" stroke="${INK}" stroke-opacity=".45" stroke-width="7" stroke-dasharray="4 14"/><path class="r2" stroke="${W2}" stroke-width="4" stroke-dasharray="4 14"/><path class="gd" stroke="${W2}" stroke-width="4" stroke-dasharray="1 9"/>`
  + `<circle class="h1" r="16" stroke="${INK}" stroke-width="6"/><circle class="h2" r="16" stroke="${W2}" stroke-width="3"/><g class="bu pulse" style="display:none"><circle vector-effect="non-scaling-stroke" r="23" stroke="${INK}" stroke-width="8"/><circle vector-effect="non-scaling-stroke" r="23" stroke="#f2b441" stroke-width="4.5"/><path vector-effect="non-scaling-stroke" d="${RAYS}" stroke="${INK}" stroke-width="7"/><path vector-effect="non-scaling-stroke" d="${RAYS}" stroke="#f2b441" stroke-width="4"/></g></g>`;
const zone = () => (innerWidth >= 768 ? [260, 300] : [150, 230]);
const thumb = touch => (touch ? '<path d="M-10 22V-6q0-14 10-14t10 14v28" fill="#f8f0da"/><path d="M-5-10q5-5 10 0"/>' : '<rect x="-13" y="-20" width="26" height="40" rx="13" fill="#f8f0da"/><path d="M-13-4v-3a13 13 0 0 1 13-13v16z" fill="#f2b441"/><path d="M0-20V-4M-13-4H13"/>');
const big = x => `<svg x="${x}" y="14" width="38" height="38" viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round">${HI[0]}</svg>`;
const pic = (i, touch) => [`<g transform="translate(30 36)">${thumb(touch)}</g><path d="M50 30q20-20 32-8" stroke-dasharray="2 7"/><circle cx="98" cy="24" r="9" fill="none"/><circle cx="98" cy="24" r="3" fill="#fff" stroke-width="1"/>`,
  `<g transform="translate(36 40)">${thumb(touch)}</g><circle cx="86" cy="24" r="9" fill="none"/><circle cx="86" cy="24" r="3" fill="#fff" stroke-width="1"/><path d="M86 8V4M100 14l4-3M72 14l-4-3M100 36l4 3"/>`, big(14) + big(62)][i];

const FOREARM = '<path d="M3 20c4-1 7-4 9-8l2-5 2.500 1V4l2-1v4l2-3 1.500 1-2 4q1 5-3 7-5 4-11 6z"/>';
const BAG = '<path d="M7 9h10l1.500 9q0 3-6.500 3t-6.500-3zM6.500 9h11M9 6q0-2 1-3M13 6V3M16 6l1-2"/>';
const GH = 48;   // height of the gauge pair

const BINER = '<path d="M8 4q8-3 9 5l-1 7q-2 6-7 4t-3-8z"/><path d="M15.500 9l-1 7" stroke="#a94722"/>';
const SHAKE = '<path d="M8 20l-2-6V9q1-1 2 0l.500 3V5q1-1 2 0v5V4q1-1 2 0v6V5q1-1 2 0v7l1.500-2q2 0 1 2l-3 8z"/><path d="M4 3Q2 5 2 8M20 4q2 2 2 5M19 17q2-1 3-3" stroke="#a94722"/>';

export function createClimbUI({ onBack, onChalk, onShake = () => 0, onClip = () => 0, onTake = () => 0, onLower = () => 0 }) {
  const ui = document.getElementById('ui'), mk = (tag, id, cls) => { const e = document.createElement(tag); e.id = id; e.className = cls; e.style.display = 'none'; ui.appendChild(e); return e; };
  let kk = 'back', d = null, cam = null, shown = false, entered = false, step = 0, active = false, touch = matchMedia('(pointer: coarse)').matches, fallT = 0, lv = '', prevPh = '', rx = 0, ry = 0;
  const back = dock(pebble(ui, 'cback', 7, () => t(kk), () => onBack()), 'tl', -1); back.id = 'climbback'; back.style.display = 'none';   // N8: top left (the Monolith's height goes under it)
  const chalk = pebble(ui, 'cchalk', 19, () => t('chalk'), () => onChalk()); chalk.id = 'climbchalk'; chalk.style.display = 'none'; chalk.insertAdjacentHTML('beforeend', icon(BAG));
  dock(chalk, 'tr', 0);   // N8: top right, where the walk pebbles were (they hide while you climb)
  // G12b Shake pebble (also S): while one hand grips and the other hangs; marigold while shaking, grey on a hold too small (a tap says why)
  const shk = pebble(ui, 'cshake', 67, () => t('shake'), () => onShake()); shk.id = 'climbshake'; shk.style.display = 'none'; shk.insertAdjacentHTML('beforeend', icon(SHAKE));
  const why = mk('div', 'shakewhy', 'inked chip'); why.style.cssText += ';top:auto;transform:none;width:max-content;max-width:min(230px,calc(100vw - 32px));font-size:15px;white-space:normal;text-align:center;pointer-events:none'; why.setAttribute('role', 'status');
  let sslot = -1, skey = '', whySeen = 0, whyT = 0, tip = 0, tipSeen = !!load().shakeHint;
  function placeShake(dt) {
    const i = d.shakeInfo; if (i.whyN !== whySeen) { whySeen = i.whyN; whyT = C.climb.shake.whySec; } whyT -= dt;
    shk.style.display = i.show ? '' : 'none'; if (!i.show) { sslot = -1; why.style.display = 'none'; whyT = 0; return; }
    const key = `${i.can} ${i.on}`;
    if (key !== skey) { skey = key; shk.setAttribute('aria-pressed', i.on); shk.setAttribute('aria-disabled', !i.can); shk.querySelector('svg.fr')?.remove(); inkEl(shk, { r: 28, fill: i.on ? '#f2b441' : i.can ? '#e9e2cf' : '#b4b2aa', seed: 67, w: 56, h: 56 }); shk.querySelector('.ic').style.opacity = i.can ? '1' : '0.4'; }
    const W = lens.size.w, H = lens.size.h, m = 16, S2 = [[W - m - 56, 288], [m, 288], [W - m - 56, H * 0.6], [m, H * 0.6], [W - m - 56, 152], [m, 152], [W - m - 56, H * 0.45], [m, H * 0.45], [W - m - 56, H - m - 56], [m, H - m - 56], [W - m - 56, 84], [m, 90], [W - m - 56, H * 0.72], [m, H * 0.72]];
    const busy = [chalk, chip, back, clip].filter(e => e.style.display !== 'none').map(e => { const b = e.getBoundingClientRect(); return [b.left - 4, b.top - 4, b.right + 4, b.bottom + 4]; }), r = s => [s[0], s[1], s[0] + 56, s[1] + 56], ok = (s, pd) => !hit(r(s), pd) && !busy.some(b => cross(r(s), b));
    if (sslot < 0 || !ok(S2[sslot], 0)) { let n = S2.findIndex(s => ok(s, 0)); if (n < 0) n = S2.findIndex(s => ok(s, PADB)); sslot = n < 0 ? 0 : n; }
    const [x, y] = S2[sslot]; shk.style.left = `${x.toFixed(0)}px`; shk.style.top = `${y.toFixed(0)}px`; hr.push(r(S2[sslot]));
    if (whyT <= 0 || i.can) { why.style.display = 'none'; return; }
    if (why.style.display === 'none' || why.textContent !== t('shakeNo')) { why.style.display = 'block'; why.textContent = t('shakeNo'); inkEl(why, { seed: 71 }); }
    const w = why.offsetWidth, h = why.offsetHeight, side = x > W / 2 ? x - w - 8 : x + 64, cx = Math.max(m, Math.min(W - m - w, x + 28 - w / 2));
    const S3 = [[side, y + 28 - h / 2], [cx, y + 64], [cx, y - h - 8], [(W - w) / 2, H - m - h], [(W - w) / 2, 150], [m, H * 0.7], [W - m - w, H * 0.7]], free = ([a, b]) => a >= 0 && a + w <= W && b >= 0 && b + h <= H && !hit([a, b, a + w, b + h]) && !busy.some(q2 => cross([a, b, a + w, b + h], q2));
    const [a, b] = S3.find(free) || S3[1]; why.style.left = `${a.toFixed(0)}px`; why.style.top = `${b.toFixed(0)}px`; hr.push([a, b, a + w, b + h]);
  }
  // G12b: the first time the pump passes K.shake.hint on any climb, one card (once per save); it takes the hint card's place and leaves after hintSec of being seen, or at the first press
  function shakeTip(dt) {
    if (!tipSeen && d.pump > C.climb.shake.hint) { tipSeen = true; tip = C.climb.shake.hintSec; store({ shakeHint: true }); renderHint(); }
    if (tip <= 0) return false;
    if (hint.style.display === 'none') renderHint(); else if (hint.style.visibility !== 'hidden') tip -= dt;
    if (d.shakeInfo.asked) tip = 0;
    if (tip <= 0) { hint.style.display = 'none'; renderHint(); }
    return tip > 0;
  }
  // F3: the first time the body shakes (climb/tired.js), one card says how to rest the tired arm: once per save for a hold that can rest you, once for one too small
  let ft = 0, fk = '';
  function tiredTip(dt) {
    const T = d.tired;
    if (ft <= 0 && d.phase === 'climb' && T?.level > 0) { const k = T.small ? 'small' : 'big', seen = load().tiredHint; if (!seen?.[k]) { fk = k; ft = C.climb.tired.hintSec; tip = 0; tipSeen = true; store({ tiredHint: { ...seen, [k]: true }, shakeHint: true }); renderHint(); } }
    if (ft <= 0) return false;
    if (hint.style.display === 'none') renderHint(); else if (hint.style.visibility !== 'hidden') ft -= dt;
    if (d.shake || (fk === 'small' && T?.k && !T.small)) ft = 0;   // done it
    if (ft <= 0) { hint.style.display = 'none'; renderHint(); }
    return ft > 0;
  }
  // L1: Clip pebble (also K) while a quickdraw is in reach; Take (T) and Lower (X) while hanging on the rope; what Nok says
  const clip = pebble(ui, 'cclip', 53, () => t('clip'), () => onClip()); clip.id = 'climbclip'; clip.style.display = 'none'; clip.insertAdjacentHTML('beforeend', icon(BINER)); inkEl(clip, { r: 28, fill: '#f2b441', seed: 53, w: 56, h: 56 });
  const ropeBtn = (id, seed, fn) => { const b = mk('button', id, 'inked sm'); b.style.cssText += ';position:fixed;z-index:6;min-width:96px;min-height:52px;padding:8px 18px;font-weight:800;font-size:17px'; b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', fn); b.seed = seed; b.txt = ''; return b; };
  const takeB = ropeBtn('climbtake', 57, () => onTake()), lowerB = ropeBtn('climblower', 59, () => onLower()), said = mk('div', 'belaysay', 'inked chip');
  said.style.cssText += ';top:auto;transform:none;width:max-content;max-width:min(330px,calc(100vw - 32px));font-size:15px;white-space:normal;text-align:center;pointer-events:none'; said.setAttribute('role', 'status');
  const label = (b, txt, fill) => { const key = txt + fill; b.style.display = 'block'; if (b.txt === key) return; b.txt = key; b.textContent = txt; inkEl(b, { r: 14, fill, seed: b.seed }); };
  let sayN = 0, sayT = 0, chipKey = '';
  function leadHud(dt) {
    const L = d.lead, W = lens.size.w, H = lens.size.h, ph = d.phase;
    if (!L) { for (const e of [clip, takeB, lowerB, said]) e.style.display = 'none'; return; }
    const key = `${L.height.toFixed(1)} ${L.clips}`; if (key !== chipKey) { chipKey = key; onChip(); }
    const hang = ph === 'climb' && L.hang;
    if (hang) { if (L.stand || L.view) takeB.style.display = 'none'; else label(takeB, t(L.taking ? 'resting' : 'take'), L.taking ? '#f2b441' : '#e9e2cf'); label(lowerB, t('lower'), '#e9e2cf'); const wa = L.stand || L.view ? -12 : takeB.offsetWidth, wb = lowerB.offsetWidth, x = (W - wa - wb - 12) / 2, y = H - 16 - 54; for (const [b, bx] of L.stand ? [[lowerB, x]] : [[takeB, x], [lowerB, x + wa + 12]]) { b.style.left = bx.toFixed(0) + 'px'; b.style.top = y.toFixed(0) + 'px'; hr.push([bx, y, bx + b.offsetWidth, y + 54]); } }
    else { takeB.style.display = lowerB.style.display = 'none'; }
    if (L.line && L.line.n !== sayN) { sayN = L.line.n; sayT = 3.5; said.dataset.k = L.line.key; said.textContent = ''; } sayT -= dt;
    if (sayT > 0) { const txt = nokHere ? `${NPCS.nok.name}: ${belayLine(said.dataset.k)}` : belayLine(said.dataset.k); said.style.display = 'block'; if (said.textContent !== txt) { said.textContent = txt; inkEl(said, { seed: 61 }); }
      const w = said.offsetWidth, h = said.offsetHeight, S3 = [[(W - w) / 2, H - h - (hang ? 84 : 16)], [(W - w) / 2, 150], [16, H - h - 90], [W - w - 16, H - h - 90], [(W - w) / 2, H * 0.62]]; const s = S3.find(([x, y]) => !hit([x, y, x + w, y + h])) || S3[0]; said.style.left = s[0].toFixed(0) + 'px'; said.style.top = s[1].toFixed(0) + 'px'; hr.push([s[0], s[1], s[0] + w, s[1] + h]); }
    else said.style.display = 'none';
  }
  // Clip pebble: down the right edge under the Shake pebble's column, else the left edge: the first spot off the holds in reach; it keeps it while that stays free
  let kslot = -1;
  function placeClip() {
    const L = d.lead, on = d.phase === 'climb' && L && L.mode === 'easy' && (L.can || L.clip); clip.style.display = on ? '' : 'none'; clip.setAttribute('aria-busy', !!L?.clip); clip.style.opacity = L?.clip ? '0.6' : '1'; if (!on) { kslot = -1; return; }
    const W = lens.size.w, H = lens.size.h, m = 16, S2 = [[W - m - 56, 220], [W - m - 56, H * 0.52], [m, 220], [m, H * 0.52], [W - m - 56, 152], [m, 90], [W - m - 56, H * 0.66], [m, H * 0.66], [W - m - 56, H - m - 56], [m, H - m - 56]];
    const busy = [chalk, shk].filter(e => e.style.display !== 'none').map(e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }), r = s => [s[0], s[1], s[0] + 56, s[1] + 56], ok = (s, pd) => !hit(r(s), pd) && !busy.some(b => cross(r(s), b));
    if (kslot < 0 || !ok(S2[kslot], 0)) { let i = S2.findIndex(s => ok(s, 0)); if (i < 0) i = S2.findIndex(s => ok(s, PADB)); kslot = i < 0 ? 0 : i; }
    const [x, y] = S2[kslot]; clip.style.left = `${x.toFixed(0)}px`; clip.style.top = `${y.toFixed(0)}px`; hr.push(r(S2[kslot]));
  }
  const chip = mk('div', 'climbchip', 'inked chip'), hint = mk('div', 'climbhint', 'inked hint'), fall = mk('div', 'fallchip', 'inked chip fall'), rope = mk('div', 'rope', 'rope');
  // core: thin bar (full = fresh). pump: the rope (fills up as the forearms tire), forearm pebble on its left end
  rope.setAttribute('role', 'img'); rope.style.height = GH + 'px';
  rope.innerHTML = `<style>@keyframes pumped{50%{opacity:.5}}.rope .pf.hot{animation:pumped .7s infinite}@keyframes drainp{50%{opacity:.7}}.rope .pf.dr{animation:drainp .45s infinite}.rope .fxrow{position:absolute;left:0;bottom:calc(100% + 4px);display:flex;gap:4px;flex-wrap:wrap;width:300px;pointer-events:none}.rope .fxrow>div{position:relative;display:flex;align-items:center;gap:5px;padding:3px 9px 3px 5px;font-size:14px;font-weight:800;line-height:1.2;white-space:nowrap}.rope .fxrow svg{flex:none}</style><svg viewBox="0 0 190 ${GH}" width="190" height="${GH}" fill="none" aria-hidden="true" stroke-linecap="round">`
    + `<path d="M34 8H180" stroke="${INK}" stroke-width="10"/><path d="M34 8H180" stroke="#f8f0da" stroke-width="6"/><path class="cf" stroke="#2fa3a0" stroke-width="6"/>`
    + `<g class="pf"><path d="M34 31H180" stroke="${INK}" stroke-width="20"/><path d="M34 31H180" stroke="#f8f0da" stroke-width="14"/><path class="rf" stroke="#f2b441" stroke-width="14"/><path class="rt" stroke="#8a4a22" stroke-width="2" stroke-linecap="butt"/></g><g class="tk" style="display:none"><path class="tk1" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/><path class="tk2" stroke="#3aa76d" stroke-width="4.500" stroke-linejoin="round"/></g>`
    + `<text class="tw" x="107" y="60" text-anchor="middle" font-size="14" font-weight="800" fill="${INK}" stroke="#f8f0da" stroke-width="4" stroke-linejoin="round" paint-order="stroke"></text>`
    + `<circle cx="14" cy="31" r="13" fill="#e9e2cf" stroke="${INK}" stroke-width="2.500"/><g transform="translate(4 21) scale(.83)" stroke="${INK}" stroke-width="2" stroke-linejoin="round">${FOREARM}</g></svg>`;
  const fxrow = document.createElement('div'); fxrow.className = 'fxrow'; rope.appendChild(fxrow);
  const mkBadge = id => { const e = document.createElement('div'); e.id = id; e.className = 'inked'; e.style.display = 'none'; e.dataset.k = ''; fxrow.appendChild(e); return e; }, chalkB = mkBadge('chalkbadge'), matchB = mkBadge('matchbadge');
  const badge = (e, key, html, fill, seed) => { if (key === e.dataset.k) return; e.dataset.k = key; if (!key) { e.style.display = 'none'; return; } e.style.display = 'flex'; e.innerHTML = html; e.querySelector('svg.fr')?.remove(); inkEl(e, { r: 12, fill, seed }); };
  const tagEl = mk('div', 'matchtag', 'inked chip'); tagEl.style.cssText += ';top:0;left:0;transform:none;width:max-content;font-size:17px;font-weight:800;padding:4px 12px;pointer-events:none;z-index:7'; let tagKey = '';
  const rq = s => rope.querySelector(s), rf = rq('.rf'), rt = rq('.rt'), cf = rq('.cf'), pf = rq('.pf'), tw = rq('.tw'), tk = rq('.tk'), tk1 = rq('.tk1'), tk2 = rq('.tk2');
  // G14: the foot-technique word sits under the gauges; the box grows by one line only while there is a word
  let gh = GH, word = '';
  const sizeRope = sc => { const sv = rope.querySelector('svg'); rope.style.width = 190 * sc + 'px'; sv.setAttribute('viewBox', `0 0 190 ${gh}`); sv.style.width = 190 * sc + 'px'; sv.style.height = rope.style.height = gh * sc + 'px'; };
  const setWord = w => { if (w === word) return; word = w; tw.textContent = w; gh = w ? GH + 18 : GH; sizeRope(rsc); };
  const ov = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ov.id = 'climbov'; ov.setAttribute('class', 'ov'); ov.setAttribute('fill', 'none'); ov.setAttribute('stroke-linecap', 'round'); ov.style.display = 'none';
  ov.innerHTML = SIDES.map(handG).join('') + SIDES.map(k => handG('f' + k)).join(''); ui.appendChild(ov);
  const grip = createGripRing(ui), rings = createGrabRings(ui);
  // F3: which hand is on which hold, over the body. Loaded at the first climb (not start JS); the slot keeps it above the two rings and under what follows
  const slot = ui.appendChild(document.createComment('handrings'));
  let hands = { hide() {}, update: () => [], info: {} }, handsLoad = null;
  const dynoUI = createDynoUI(ov);
  const fade = document.createElement('div'); fade.id = 'climbfade'; document.body.appendChild(fade);
  const G = Object.fromEntries([...SIDES, 'fL', 'fR'].map(k => { const g = ov.querySelector('#oh' + k), s = x => g.querySelector(x); return [k, { g, r1: s('.r1'), r2: s('.r2'), gd: s('.gd'), h1: s('.h1'), h2: s('.h2'), bu: s('.bu') }]; }));

  const onChip = () => { const b = d?.id && findProblem(d.id); if (b) { chip.textContent = `${pname(b)} · ${b.grade}`; const L = b.lead && d.lead, s = document.createElement('small'), feel = feelOf(d.friction); s.style.cssText = 'display:block;font-size:14px;line-height:1.3'; s.textContent = L ? `${t('leadInfo', L.height.toFixed(1), L.clips, L.total)} · ` : '';
      const f = document.createElement('span'); f.id = 'rockfeel'; f.dataset.feel = feel; f.setAttribute('aria-label', `${t('rockFeel')}: ${t('feel')[feel]}`); f.innerHTML = `${leaf(feel)} ${t('feel')[feel]}`; s.appendChild(f); chip.appendChild(s); if (d.section !== null) { const s2 = document.createElement('small'); s2.style.cssText = 'display:block;font-size:14px;line-height:1.3'; s2.textContent = t('section'); chip.appendChild(s2); } if (shown) inkEl(chip, { seed: 23 }); } };
  const setRope = (pump, core, low, drain = '') => {
    const key = `${Math.round(pump * 10)} ${Math.round(core * 5)} ${low} ${drain}`; if (key === lv) return; lv = key;
    const f = Math.max(0, Math.min(1, pump / 100)), len = 146 * f, x = 34 + len, hot = pump > C.climb.pump.warn, c = Math.max(0, Math.min(1, core / 100));
    rf.setAttribute('d', len > 0.4 ? `M34 31H${x.toFixed(1)}` : ''); rf.setAttribute('stroke', drain ? '#9bd36f' : hot ? '#d9683c' : '#f2b441');   // N3: while it drains (shake, rest, match) the bar is green with a tick at its end
    tk.style.display = drain && len > 0.4 ? '' : 'none'; if (drain) { const tx = Math.max(44, x), d = `M${(tx - 11).toFixed(1)} 25l5 6 9-14`; tk1.setAttribute('d', d); tk2.setAttribute('d', d); }
    rt.setAttribute('d', Array.from({ length: Math.floor(len / 11) }, (_, i) => `M${34 + i * 11} 36l6-10`).join(''));
    cf.setAttribute('d', c > 0.003 ? `M34 8H${(34 + 146 * c).toFixed(1)}` : ''); cf.setAttribute('stroke', low ? '#d9683c' : '#2fa3a0');
    pf.classList.toggle('hot', hot && !drain); pf.classList.toggle('dr', !!drain); rope.setAttribute('aria-label', `${t('pump')} ${Math.round(f * 100)}%, ${t('core')} ${Math.round(c * 100)}%`);
  };
  // chalk dust: a few pale puffs in the overlay (DOM only, no draw calls)
  const puffs = [];
  let tagT = 0;
  function drawPuffs(dt) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const f = puffs[i]; f.t += dt; if (f.t >= f.len) { f.e.remove(); puffs.splice(i, 1); continue; }
      worldToScreen(f.p, cam, P); const k = f.t / f.len;
      if (f.sp) { f.sp.forEach((c, i) => { const q = f.v[i], x = q[0] * f.t, y = q[1] * f.t + 22 * f.t * f.t; c.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(1 + 0.8 * k).toFixed(2)})`); }); f.e.setAttribute('transform', `translate(${P.x.toFixed(1)} ${P.y.toFixed(1)})`); f.e.setAttribute('opacity', (f.a * Math.min(1, (1 - k) * 2)).toFixed(2)); continue; }   // N3: specks fly out and settle
      f.e.setAttribute('transform', `translate(${P.x.toFixed(1)} ${(P.y + 14 * k).toFixed(1)}) scale(${(0.6 + k).toFixed(2)})`); f.e.setAttribute('opacity', (f.a * (1 - k)).toFixed(2));
    }
  }
  const renderHint = () => {
    if (ft > 0) { hint.innerHTML = `<svg class="hp" width="56" viewBox="0 0 24 24" fill="#f8f0da" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${SHAKE}</svg><span style="flex:1"><b>${t('tiredTip')}</b><small style="display:block;font-size:15px;line-height:1.3">${t(fk === 'small' ? 'tiredSmall' : touch ? 'tiredHowT' : 'tiredHowM')}</small></span>`; hint.style.display = 'flex'; measureHint(); inkEl(hint, { seed: 27 }); return; }
    if (tip > 0) { hint.innerHTML = `<svg class="hp" width="56" viewBox="0 0 24 24" fill="#f8f0da" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${SHAKE}</svg><span style="flex:1"><b>${t('shakeTip')}</b><small style="display:block;font-size:14px;line-height:1.3">${t(touch ? 'shakeHowT' : 'shakeHowM')}</small></span>`; hint.style.display = 'flex'; measureHint(); inkEl(hint, { seed: 27 }); return; }
    if (!active) { hint.style.display = 'none'; return; }
    hint.innerHTML = `<svg class="hp" width="108" viewBox="0 0 116 64" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${pic(step, touch)}</svg><span style="flex:1">${t(touch ? 'hT' : 'hM')[step]}</span><span class="cnt">${step + 1}/3</span>`;
    hint.style.display = 'flex'; measureHint(); inkEl(hint, { seed: 27 });
  };
  input.on('down', p => { const tc = p.type !== 'mouse'; if (tc !== touch) { touch = tc; renderHint(); } });
  onLang(() => { chalkB.dataset.k = matchB.dataset.k = ''; onChip(); renderHint(); if (fall.style.display !== 'none') { fall.textContent = t('oof'); inkEl(fall, { seed: 31 }); } lv = ''; setRope(d?.pump ?? 0, d ? d.core * 100 / d.coreMax : 100, !!d?.lowCore); });
  const setBack = k => { if (k === kk) return; kk = k; back.querySelector('.ic')?.remove(); back.insertAdjacentHTML('beforeend', icon(k === 'back' ? ICONS.back : ICONS.down)); back.relabel(); };
  back.insertAdjacentHTML('beforeend', icon(ICONS.back));
  const store = o => { const s = load(); Object.assign(s, o); save(s); };

  // the true reach on the wall: from the shoulder's face coords, along each direction, the surface point whose grip point (13 cm proud) is exactly K.reach from the shoulder (bisection), then through the lens
  const circle = (a, pts) => {
    const w = d.S.wall, sh = d.shoulder(a.k), R = d.reach, s0 = w.uy(sh); let s = '';
    for (let i = 0; i < pts; i++) {
      const a2 = i / pts * Math.PI * 2, cu = Math.cos(a2), cy = Math.sin(a2), at = m => { w.surf(s0.u + cu * m, s0.y + cy * m, A); return q.copy(A.p).addScaledVector(A.n, 0.13); }; let lo = 0, hi = 1.4;
      for (let it = 0; it < 9; it++) { const m = (lo + hi) / 2; if (at(m).distanceTo(sh) < R) lo = m; else hi = m; }
      worldToScreen(at(lo), cam, P); s += (i ? 'L' : 'M') + P.x.toFixed(1) + ' ' + P.y.toFixed(1);
    }
    return s + 'Z';
  };
  function overlay() {
    if (ov.getAttribute('viewBox') !== `0 0 ${lens.size.w} ${lens.size.h}`) ov.setAttribute('viewBox', `0 0 ${lens.size.w} ${lens.size.h}`);
    cam.updateMatrixWorld();
    for (const k of ['L', 'R', 'fL', 'fR']) {   // fL / fR: the dragged foot gets the same ring and burst, without the reach circle
      const foot = k.length > 1, h = foot ? d.feet[k[1]] : d.hands[k], o = G[k], on = h.state === 'drag'; o.g.style.display = on ? '' : 'none'; if (!on) continue;
      if (!foot) { const dd = circle(h, 40); o.r1.setAttribute('d', dd); o.r2.setAttribute('d', dd); }
      worldToScreen(h.pos, cam, P); const hx = P.x, hy = P.y, felt = h.felt >= 0; for (const e of [o.h1, o.h2]) { e.style.display = felt ? 'none' : ''; /* G13: felt = the spread fingers show, the burst opens wider round them */ e.setAttribute('cx', hx.toFixed(1)); e.setAttribute('cy', hy.toFixed(1)); }
      if (h.cand && (foot ? d.tierOf(h.cand.hold.i) > 0 || d.ticked(h.cand.hold) : felt || d.tierOf(h.cand.hold.i) > 0)) { if (foot) d.footPt(h.cand.hold, h.cand.slot, q); else d.S.wall.gripPos(h.cand.hold, h.cand.slot, q); worldToScreen(q, cam, P); o.bu.setAttribute('transform', `translate(${P.x.toFixed(1)} ${P.y.toFixed(1)}) scale(${felt ? 1.6 : 1})`); o.bu.style.display = ''; o.gd.setAttribute('d', `M${hx.toFixed(1)} ${hy.toFixed(1)}Q${((hx + P.x) / 2 + 14).toFixed(1)} ${((hy + P.y) / 2 - 14).toFixed(1)} ${P.x.toFixed(1)} ${P.y.toFixed(1)}`); }
      else { o.bu.style.display = 'none'; o.gd.setAttribute('d', ''); }
    }
  }
  // ---- keep the HUD off the rock you can reach. Boxes = screen rects of every hold within reach (+12 cm), padded 6 px; the rope and the hint card pick a free spot.
  const hr = [], hh = [0, 0], c4 = V(), g4 = V(), PADB = 6;
  const hit = (r, pd = 0) => { for (const b of hr) if (r[0] < b[2] - pd && r[2] > b[0] + pd && r[1] < b[3] - pd && r[3] > b[1] + pd) return true; return false; };   // pd = how much of the 6 px padding to take back
  const cross = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  function holdBoxes() {
    hr.length = 0; const w = d.S.wall, R = d.reach + 0.12, sh = SIDES.map(k => d.shoulder(k));
    for (const h of w.holds) {
      w.gripPos(h, 0, g4); if (!sh.some(s => s.distanceTo(g4) <= R)) continue;
      holdHalf(h, hh); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c4.copy(h.pos).addScaledVector(h.side, a * hh[0]).addScaledVector(h.t, b * hh[1]); worldToScreen(c4, cam, P); x0 = Math.min(x0, P.x); x1 = Math.max(x1, P.x); y0 = Math.min(y0, P.y); y1 = Math.max(y1, P.y); }
      hr.push([x0 - PADB, y0 - PADB, x1 + PADB, y1 + PADB]);
    }
  }
  // hint card: two sizes (full: picture + text, text: text only), tried in turn at top centre, the corners, the sides and the bottom; the first free one wins, the current one is kept while it stays free; none free = hidden
  let hsz = { full: [430, 80], text: [280, 90] }, hslot = '', TOP0 = 80;
  function sizeOf(v) { const W = lens.size.w; hint.style.width = Math.min(v === 'full' ? 430 : 280, W - 32) + 'px'; const pc = hint.querySelector('.hp'); if (pc) pc.style.display = v === 'full' ? '' : 'none'; }
  function measureHint() {
    const was = hint.style.visibility; hint.style.visibility = 'hidden'; hint.style.left = hint.style.top = '0px'; hint.style.transform = 'none';
    for (const v of ['full', 'text']) { sizeOf(v); hsz[v] = [hint.offsetWidth, hint.offsetHeight]; }
    hint.style.visibility = was; hslot = ''; hint.dataset.v = '';
  }
  function placeHint(ropeR) {
    if (!(active || tip > 0 || ft > 0) || hint.style.display === 'none') return;
    const W = lens.size.w, H = lens.size.h, m = 16, [fw, fh] = hsz.full, [tw, th] = hsz.text, ink = [...[chip, back, shk, clip].filter(e => e.style.display !== 'none').map(e => e.getBoundingClientRect()), ...cornerRects()].map(b => [b.left - 4, b.top - 4, b.right + 4, b.bottom + 4]);   // N8: and the corners (the Monolith's height)
    const S = [['full', 'tc', (W - fw) / 2, TOP0, fw, fh], ['text', 'tc', (W - tw) / 2, TOP0, tw, th], ['text', 'tl', m, TOP0, tw, th], ['text', 'tr', W - m - tw, TOP0, tw, th], ['text', 'ml', m, (H - th) / 2, tw, th], ['text', 'mr', W - m - tw, (H - th) / 2, tw, th],
      ['full', 'bc', (W - fw) / 2, H - m - fh, fw, fh], ['text', 'bc', (W - tw) / 2, H - m - th, tw, th], ['text', 'bl', m, H - m - th, tw, th], ['text', 'br', W - m - tw, H - m - th, tw, th], ['text', 'ql', m, H * 0.62, tw, th], ['text', 'qr', W - m - tw, H * 0.62, tw, th]];
    const ok = s => { const r = [s[2], s[3], s[2] + s[4], s[3] + s[5]]; return !hit(r) && !ink.some(b => cross(r, b)) && !(ropeR && cross(r, ropeR)) && r[0] >= 0 && r[2] <= W && r[1] >= 0 && r[3] <= H; };
    let pick = S.find(s => s[0] + s[1] === hslot && ok(s)) || S.find(ok);
    if (!pick) { hint.style.visibility = 'hidden'; hslot = ''; return; }
    if (pick[0] + pick[1] !== hslot) { hslot = pick[0] + pick[1]; sizeOf(pick[0]); }
    hint.style.left = pick[2].toFixed(0) + 'px'; hint.style.top = pick[3].toFixed(0) + 'px'; hint.style.transform = 'none'; hint.style.visibility = 'visible';
    if (hint.dataset.v !== hslot) { hint.dataset.v = hslot; inkEl(hint, { seed: 27 }); }
  }
  // name chip: stays at top centre; when a hold within reach is under it, it slides sideways to the nearest free spot (right of the exit pebble), and keeps that spot while it stays free
  let cdx = 0;
  function placeChip() {
    if (chip.style.display === 'none') return;
    const W = lens.size.w, r = chip.getBoundingClientRect(), w = r.width, x0 = r.left - cdx, bk = back.getBoundingClientRect(), lo = bk.right + 8 - x0, hi = W - 16 - w - x0;
    const free = dx => !hit([x0 + dx - 4, r.top - 4, x0 + dx + w + 4, r.bottom + 4]);
    let pick = cdx >= lo && cdx <= hi && free(cdx) ? cdx : null;
    if (pick === null) for (let k = 0; k <= 40 && pick === null; k++) for (const dx of k ? [k * 24, -k * 24] : [0]) if (dx >= lo && dx <= hi && free(dx)) { pick = dx; break; }
    if (pick === null) pick = 0;
    if (pick !== cdx) { cdx = pick; chip.style.transform = cdx ? `translateX(calc(-50% + ${cdx}px))` : ''; }
  }
  // the gauges stand beside the climber, never over the body or the rock under the feet: climberBox() is what they keep off (joints, dragged limbs, the rock below each foot, the L4 shelf while standing on it)
  let ropeR = null, rsc = 1, spot = null, side = -1;
  const RSZ = [1, 0.6];   // rope scale: full size, or a small one where the big one only fits far away
  const BODY = ['head', 'lHand', 'rHand', 'hips', 'lKnee', 'rKnee', 'lFoot', 'rFoot'], bb = [0, 0, 0, 0], k4 = V();
  const into = p => { worldToScreen(p, cam, P); bb[0] = Math.min(bb[0], P.x); bb[1] = Math.min(bb[1], P.y); bb[2] = Math.max(bb[2], P.x); bb[3] = Math.max(bb[3], P.y); };
  function climberBox() {
    const pz = d.pose, w = d.S.wall; bb[0] = bb[1] = 1e9; bb[2] = bb[3] = -1e9;
    for (const j of BODY) into(pz[j]);
    for (const k of SIDES) { into(d.hands[k].pos); into(d.feet[k].pos); k4.copy(pz[k === 'L' ? 'lFoot' : 'rFoot']); k4.y -= 0.35; into(k4); }
    if (d.lead?.stand) { const g = w.b.ledge; for (const u of [-1.2, 1.2]) for (const y of [g.y + 0.05, g.y - 0.2]) { w.surf(g.u + u, y, A); into(k4.copy(A.p).addScaledVector(w.front, 0.3)); } }
    worldToScreen(pz.hips, cam, P); const hx = P.x, hy = P.y; worldToScreen(k4.setFromMatrixColumn(cam.matrixWorld, 0).add(pz.hips), cam, P);
    const pad = Math.max(18, Math.min(48, 0.13 * Math.hypot(P.x - hx, P.y - hy)));   // a hand or a shoe is about this wide
    return { box: [bb[0] - pad, bb[1] - pad, bb[2] + pad, bb[3] + pad], hy };
  }
  function placeRope(dt) {
    const W = lens.size.w, H = lens.size.h, [zw, zh] = zone(), { box, hy } = climberBox();
    const rect = (x, y, sc) => [x - 95 * sc, y, x + 95 * sc, y + gh * sc], inZone = (x, y, sc) => (x - 95 * sc < zw || x + 95 * sc > W - zw) && y + gh * sc > H - zh;
    const clear = (x, y, sc, pd) => { const r = rect(x, y, sc); return r[0] >= 12 && r[2] <= W - 12 && r[1] >= 88 && r[3] <= H - 12 && !cross(r, box) && !hit(r, pd); };
    const moving = SIDES.find(k => d.hands[k].state === 'drag'), want = moving ? (moving === 'L' ? 1 : -1) : side;   // the side away from the moving hand
    const pref = sc => [want < 0 ? box[0] - 6 - 95 * sc : box[2] + 6 + 95 * sc, hy - gh * sc / 2];
    const far = (x, y, sc) => { const [px, py] = pref(sc); return Math.hypot(x - px, y - py); };
    // N8: the meters' corner first, bottom left (on a touch screen just above the thumb zone), whenever it is clear of the climber and the holds; else the spot beside the climber, as before
    let dk = null; for (const sc of RSZ) { const x = 16 + 95 * sc, y = H - 16 - gh * sc - (touch ? zh : 0); if (clear(x, y, sc, 0)) { dk = [x, y, sc, 0, 0, 1]; break; } }
    if (dk) spot = dk; else if (spot?.[5]) spot = null;
    // keep the spot it has while that stays clear and not far from where it would like to be
    if (!dk && (!spot || !clear(spot[0], spot[1], spot[2], spot[3]) || inZone(...spot) || Math.hypot(spot[0] - (box[0] + box[2]) / 2, spot[1] - hy) > spot[4] + 160)) {
      let best = null, cost = 1e9; const old = rope.dataset.on ? [rx, ry] : null;
      for (const sc of RSZ) for (const pd of [0, PADB]) for (let y = 88; y <= H - 12 - gh * sc; y += 10) for (let x = 12 + 95 * sc; x <= W - 12 - 95 * sc; x += 10) {
        const c = far(x, y, sc) + (old ? 0.8 * Math.hypot(x - old[0], y - old[1]) : 0) /* a short hop beats a jump across the screen */ + (sc < 1 ? 110 : 0) + (pd ? 60 : 0) + (inZone(x, y, sc) ? 500 : 0); if (c < cost && clear(x, y, sc, pd)) { cost = c; best = [x, y, sc, pd]; }
      }
      spot = best; if (spot) { spot[4] = Math.hypot(spot[0] - (box[0] + box[2]) / 2, spot[1] - hy); side = spot[0] < (box[0] + box[2]) / 2 ? -1 : 1; }
    }
    if (!spot) { rope.style.visibility = 'hidden'; rope.dataset.on = ''; ropeR = null; return; }   // no room anywhere: better none than over the climber
    const [x, y, sc, pd] = spot, kk2 = damp(12, dt), same = rope.dataset.on && sc === rsc; let nx = same ? rx + (x - rx) * kk2 : x, ny = same ? ry + (y - ry) * kk2 : y;
    if (!clear(nx, ny, sc, pd)) { nx = x; ny = y; }   // the eased step must not sweep over a hold or the climber either
    rx = nx; ry = ny; rope.dataset.on = 1; rope.style.visibility = '';
    if (sc !== rsc) { rsc = sc; sizeRope(sc); }
    rope.style.left = rx.toFixed(1) + 'px'; rope.style.top = ry.toFixed(1) + 'px'; ropeR = rect(rx, ry, sc);
  }
  // N3: what you can see of chalk, shake and match. Chalk: the white badge with the bag and one pip per grip it still lasts. Match: a green (resting) or orange (tiring) badge, and the "Match" tag by the hands.
  // Shake: a wiggle trail behind the swinging hand. (The green tick on the pump bar is in setRope.)
  const TR = { pts: [], lines: [] };
  function fx(dt) {
    const F = C.climb.fx, m = d.chalkMoves, mt = d.matched;
    badge(chalkB, m ? `c${m}` : '', m ? `<svg width="24" height="24" viewBox="0 0 24 24" fill="#fffdf2" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">${BAG}</svg><b style="letter-spacing:1px;font-size:13px">${'●'.repeat(m)}<span style="opacity:.35">${'●'.repeat(F.moves - m)}</span></b>` : '', '#fffdf2', 83);
    chalkB.setAttribute('aria-label', t('chalked'));
    const mk2 = mt ? `${mt.big && mt.rest ? 'r' : 'c'}${lang}` : '';
    badge(matchB, mk2, mt ? `<span>${t(mt.big && mt.rest ? 'matchRest' : 'matchCost')}</span>` : '', mt && mt.big && mt.rest ? '#cfeab4' : '#f7cfae', 85);
    if (tagT > 0) { tagT -= dt; const L = d.hands.L.pos, R = d.hands.R.pos; q.copy(L).add(R).multiplyScalar(0.5); worldToScreen(q, cam, P);
      if (tagKey !== lang) { tagKey = lang; tagEl.textContent = t('match'); tagEl.dataset.ink = ''; }
      tagEl.style.display = 'block'; tagEl.style.opacity = Math.min(1, tagT / 0.5).toFixed(2); if (!tagEl.dataset.ink) { tagEl.dataset.ink = '1'; inkEl(tagEl, { r: 14, fill: '#f2b441', seed: 87 }); }
      tagEl.style.left = Math.max(8, Math.min(lens.size.w - 8 - tagEl.offsetWidth, P.x - tagEl.offsetWidth / 2)).toFixed(0) + 'px'; tagEl.style.top = Math.max(8, P.y - 64).toFixed(0) + 'px';
    } else tagEl.style.display = 'none';
    // the shake trail
    const pts = TR.pts; for (const o of pts) o.t += dt; while (pts.length && pts[0].t > F.trailSec) pts.shift();
    if (d.shake) { worldToScreen(d.shakeAt, cam, P); pts.push({ x: P.x, y: P.y, t: 0 }); }
    if (!TR.lines.length) for (let i = 0; i < F.trail * 2; i++) { const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); l.setAttribute('stroke-linecap', 'round'); l.style.display = 'none'; ov.appendChild(l); TR.lines.push(l); }
    for (let i = 0; i < F.trail; i++) {
      const a = TR.lines[i * 2], b = TR.lines[i * 2 + 1], j = pts.length - 1 - i, p0 = pts[j], p1 = pts[j - 1];
      if (!p1 || i >= F.trail) { a.style.display = b.style.display = 'none'; continue; }
      const f = 1 - p0.t / F.trailSec; for (const [l, w, c] of [[a, 9, INK], [b, 5, '#8fe3a8']]) { l.style.display = ''; l.setAttribute('x1', p0.x.toFixed(1)); l.setAttribute('y1', p0.y.toFixed(1)); l.setAttribute('x2', p1.x.toFixed(1)); l.setAttribute('y2', p1.y.toFixed(1)); l.setAttribute('stroke', c); l.setAttribute('stroke-width', (w * (0.4 + 0.6 * f)).toFixed(1)); l.setAttribute('stroke-opacity', (c === INK ? 0.5 * f : 0.95 * f).toFixed(2)); }
    }
  }
  const doneStep = () => (step === 0 ? SIDES.some(k => d.hands[k].state === 'drag' && d.hands[k].moved > 14) : step === 1 ? d.moves >= 1 : d.rest && d.pump > 1 || !!d.shake);   // rest = both hands on big holds while recovering
  const api = {
    bind(dbg, camera) { d = dbg; cam = camera; },
    get handRings() { return hands.info; },
    show(v) {
      shown = v; if (v) { tipSeen = !!load().shakeHint; whySeen = d?.shakeInfo.whyN ?? 0; } document.querySelectorAll('.wpeb').forEach(b => { b.style.display = v ? 'none' : ''; });   // walk pebbles would swallow right-thumb drags
      if (v) { entered = true; rings.begin(); const s = load(); step = Math.min(3, s.hints | 0); active = !s.hintsOver && step < 3; onChip(); }
      else { if (entered) store({ hintsOver: true }); entered = active = false; cdx = 0; chip.style.transform = ''; rings.hide(); for (const e of [back, chalk, shk, why, clip, takeB, lowerB, said, chip, hint, fall, rope, ov, tagEl]) e.style.display = 'none'; tagT = 0; TR.pts.length = 0; sayT = 0; kslot = -1; sslot = -1; tip = whyT = 0; skey = ''; chipKey = ''; setWord(''); grip.hide(); hands.hide(); ft = 0; rope.dataset.on = ''; spot = null; side = -1; for (const f of puffs.splice(0)) f.e.remove(); }
    },
    set(label) { setBack(label === 'Back' ? 'back' : label === 'Rest' ? 'ledge' : 'drop'); },   // labels come from data/strings.js; the English words climb.js passes are only keys
    fade(to, ms = 250) { fade.style.transition = `opacity ${ms}ms`; fade.style.opacity = to ? '1' : '0'; },
    hint() {},
    // N3: puff(p, 'chalk') = the cloud when the hand comes out of the bag (FX.puff white specks, a ring of ink to read on bright rock), puff(p, 'bag') = the small one in the bag
    puff(p, faint) {
      if (!shown) return;
      if (faint === 'chalk' || faint === 'bag') {
        const FX = C.climb.fx, n = faint === 'chalk' ? FX.puff : FX.bag, R = faint === 'chalk' ? 9 : 6, e = document.createElementNS('http://www.w3.org/2000/svg', 'g'), v = [], sp = [];
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + (i % 2) * 0.4, sp0 = (faint === 'chalk' ? 46 : 30) * (0.55 + 0.45 * ((i * 7) % 5) / 4), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', (R * (0.6 + 0.4 * ((i * 3) % 4) / 3)).toFixed(1)); c.setAttribute('fill', W2); c.setAttribute('stroke', INK); c.setAttribute('stroke-width', '1.600'); c.setAttribute('stroke-opacity', '.55'); e.appendChild(c); sp.push(c); v.push([Math.cos(a) * sp0, Math.sin(a) * sp0 * 0.8 - 14]); }
        e.setAttribute('opacity', '0'); ov.appendChild(e); puffs.push({ e, p: p.clone(), t: 0, a: 1, len: FX.puffSec * (faint === 'chalk' ? 1 : 0.7), sp, v }); return;
      }
      const e = document.createElementNS('http://www.w3.org/2000/svg', 'g'); e.innerHTML = [[-12, 2, 7], [0, -9, 9], [12, 1, 7], [-3, 9, 5], [9, 11, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffdf2"/>`).join(''); e.setAttribute('opacity', '0'); ov.appendChild(e); puffs.push({ e, p: p.clone(), t: 0, a: faint ? 0.6 : 0.9, len: faint ? 1.3 : 0.7 });
    },
    // N3: the small "Match" tag by the two hands, for sec s (climber.js: once a climb, the first tagClimbs climbs)
    tag(sec) { tagT = sec; },
    update(dt) {
      if (!shown || !d) return; const ph = d.phase, pre = ph === 'approach' || ph === 'blend', air = ph === 'dyno', cl = ph === 'climb' || air;   // G16a: in a dyno flight the gauges stay, the pebbles go (a tap is the catch)
      const onRope = ph === 'catch' || ph === 'lower', hanging = cl && !!d.lead?.hang; back.style.display = (pre || cl) && !hanging ? '' : 'none'; chip.style.display = pre || cl || onRope ? 'block' : 'none'; if ((pre || cl) && !chip.firstElementChild) inkEl(chip, { seed: 23 });
      if (ph === 'fall') { if (prevPh !== 'fall') { fallT = 0; fall.textContent = t(d?.S?.wall?.b?.dws ? 'oofSea' : d?.S?.land?.say ?? 'oof'); }   // (G-I3b2: into the sea it is a splash, not a landing)
      fallT += dt; const on = fallT < 2.4; if (on && fall.style.display === 'none') { fall.style.display = 'block'; inkEl(fall, { seed: 31 }); } fall.style.display = on ? 'block' : 'none'; } else fall.style.display = 'none';
      prevPh = ph;
      rope.style.display = ov.style.display = cl ? '' : 'none';
      if (!cl) { dynoUI.hide(); tagEl.style.display = 'none'; tagT = 0; TR.pts.length = 0; }
      chalk.style.display = cl && d.chalkable ? '' : 'none';
      if (cl) setWord(d.tech.map(k => t('tech')[k]).join(' · ')); else rings.hide();
      if (!cl) { if (onRope) { cam.updateMatrixWorld(); hr.length = 0; } leadHud(dt); clip.style.display = shk.style.display = why.style.display = 'none'; grip.hide(); hands.hide(); ft = 0; if (hint.style.display !== 'none') hint.style.display = 'none'; rope.dataset.on = ''; return; }
      handsLoad ||= import('./handRings.js').then(m => { hands = m.createHandRings(slot); });
      const tipOn = tiredTip(dt) || shakeTip(dt);
      if (!tipOn && active) { let ch = false; while (step < 3 && doneStep()) { step++; ch = true; } if (ch) { store({ hints: step, hintsOver: step >= 3 }); active = step < 3; renderHint(); } else if (hint.style.display === 'none') renderHint(); }
      cam.updateMatrixWorld(); if (air) { rings.hide(); for (const e of [back, chalk, clip, takeB, lowerB, said, hint, shk, why]) e.style.display = 'none'; grip.hide(); hands.hide(); setRope(d.pump, d.core * 100 / d.coreMax, d.lowCore); holdBoxes(); placeRope(dt); overlay(); dynoUI.update(d, cam); drawPuffs(dt); return; }
      if (d.lead?.view) { for (const e of [back, chalk, clip, shk, why, hint, rope]) e.style.display = 'none'; grip.hide(); hands.hide(); rings.hide(); holdBoxes(); placeChip(); leadHud(dt); spot = null; rope.dataset.on = ''; overlay(); drawPuffs(dt); return; }   // L4 look-out: nothing over the view but the name, Nok and Lower
      holdBoxes(); hr.push(...grip.update(d, cam), ...hands.update(d, cam)); placeChip(); rings.update(d, cam); placeShake(dt); placeClip(); leadHud(dt); setRope(d.pump, d.core * 100 / d.coreMax, d.lowCore, d.drain > 0 ? d.drainKind : ''); placeRope(dt); placeHint(ropeR); overlay(); dynoUI.update(d, cam); drawPuffs(dt); fx(dt);
    },
  };
  return api;
}
