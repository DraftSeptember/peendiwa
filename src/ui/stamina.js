// Climb overlay (createClimbUI keeps its API: show, set, fade, hint, tick). Exit pebble, name chip, stamina rope, three first-climb hints, fall chip, and the wall overlay:
// while a hand drags: dashed chalk circle at the true reach, ring on the hand, marigold burst on the hold that would grip now. Nothing else on the wall, no numbers.
// main.js calls bind(climb.debug, camera) once and update(dt) every frame in climb/fall (read-only access to climber state).
import * as THREE from 'three';
import { C } from '../config.js';
import { INK, HI, inkEl } from './ink.js';
import { pebble, icon, ICONS } from './buttons.js';
import { t, onLang, pname } from '../data/lang.js';
import { findProblem } from '../world/gen/layout.js';
import { input } from '../core/input.js';
import { worldToScreen, lens } from '../render/lens.js';
import { load, save } from '../core/save.js';

const V = () => new THREE.Vector3(), P = new THREE.Vector2(), A = { p: V(), n: V(), t: V() }, q = V(), SIDES = ['L', 'R'], W2 = '#fffdf2';
const RAYS = Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4 + 0.2, x = Math.cos(a), y = Math.sin(a); return `M${(x * 31).toFixed(1)} ${(y * 31).toFixed(1)}L${(x * 39).toFixed(1)} ${(y * 39).toFixed(1)}`; }).join('');
const handG = k => `<g id="oh${k}" style="display:none"><path class="r1" stroke="${INK}" stroke-opacity=".45" stroke-width="7" stroke-dasharray="4 14"/><path class="r2" stroke="${W2}" stroke-width="4" stroke-dasharray="4 14"/><path class="gd" stroke="${W2}" stroke-width="4" stroke-dasharray="1 9"/>`
  + `<circle class="h1" r="16" stroke="${INK}" stroke-width="6"/><circle class="h2" r="16" stroke="${W2}" stroke-width="3"/><g class="bu pulse" style="display:none"><circle r="23" stroke="${INK}" stroke-width="8"/><circle r="23" stroke="#f2b441" stroke-width="4.5"/><path d="${RAYS}" stroke="${INK}" stroke-width="7"/><path d="${RAYS}" stroke="#f2b441" stroke-width="4"/></g></g>`;
const zone = () => (innerWidth >= 768 ? [260, 300] : [150, 230]);
const thumb = touch => (touch ? '<path d="M-10 22V-6q0-14 10-14t10 14v28" fill="#f8f0da"/><path d="M-5-10q5-5 10 0"/>' : '<rect x="-13" y="-20" width="26" height="40" rx="13" fill="#f8f0da"/><path d="M-13-4v-3a13 13 0 0 1 13-13v16z" fill="#f2b441"/><path d="M0-20V-4M-13-4H13"/>');
const big = x => `<svg x="${x}" y="14" width="38" height="38" viewBox="0 0 24 24" fill="#2fa3a0" stroke-width="2">${HI[0]}</svg>`;
const pic = (i, touch) => [`<g transform="translate(30 36)">${thumb(touch)}</g><path d="M50 30q20-20 32-8" stroke-dasharray="2 7"/><circle cx="98" cy="24" r="9" fill="#f2b441"/>`,
  `<g transform="translate(36 40)">${thumb(touch)}</g><circle cx="86" cy="24" r="9" fill="#f2b441"/><path d="M86 8V4M100 14l4-3M72 14l-4-3M100 36l4 3"/>`, big(14) + big(62)][i];

export function createClimbUI({ onBack }) {
  const ui = document.getElementById('ui'), mk = (tag, id, cls) => { const e = document.createElement(tag); e.id = id; e.className = cls; e.style.display = 'none'; ui.appendChild(e); return e; };
  let kk = 'back', d = null, cam = null, shown = false, entered = false, step = 0, active = false, touch = matchMedia('(pointer: coarse)').matches, fallT = 0, lv = -1, prevPh = '', rx = 0, ry = 0;
  const back = pebble(ui, 'cback', 7, () => t(kk), () => onBack()); back.id = 'climbback'; back.style.display = 'none';
  const chip = mk('div', 'climbchip', 'inked chip'), hint = mk('div', 'climbhint', 'inked hint'), fall = mk('div', 'fallchip', 'inked chip fall'), rope = mk('div', 'rope', 'rope');
  rope.setAttribute('role', 'img'); rope.innerHTML = `<svg viewBox="0 0 190 34" width="190" height="34" fill="none" aria-hidden="true"><path class="tk" d="M10 17H180" stroke="${INK}" stroke-width="20" stroke-linecap="round"/><path class="tp" d="M10 17H180" stroke="#f8f0da" stroke-width="14" stroke-linecap="round"/><path class="rf" stroke="#f2b441" stroke-width="14"/><path class="rt" stroke="#8a4a22" stroke-width="2"/><path class="rr" stroke="#a94722" stroke-width="2.6" stroke-linecap="round"/></svg>`;
  const rq = s => rope.querySelector(s), rf = rq('.rf'), rt = rq('.rt'), rr = rq('.rr'), tk = rq('.tk'), tp = rq('.tp');
  const ov = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ov.id = 'climbov'; ov.setAttribute('class', 'ov'); ov.setAttribute('fill', 'none'); ov.setAttribute('stroke-linecap', 'round'); ov.style.display = 'none';
  ov.innerHTML = SIDES.map(handG).join(''); ui.appendChild(ov);
  const fade = document.createElement('div'); fade.id = 'climbfade'; document.body.appendChild(fade);
  const G = Object.fromEntries(SIDES.map(k => { const g = ov.querySelector('#oh' + k), s = x => g.querySelector(x); return [k, { g, r1: s('.r1'), r2: s('.r2'), gd: s('.gd'), h1: s('.h1'), h2: s('.h2'), bu: s('.bu') }]; }));

  const onChip = () => { const b = d?.id && findProblem(d.id); if (b) { chip.textContent = `${pname(b)} · ${b.grade}`; if (shown) inkEl(chip, { seed: 23 }); } };
  const setRope = v => {
    const key = Math.round(v * 10); if (key === lv) return; lv = key;
    const f = Math.max(0, Math.min(1, v / 100)), len = 170 * f, x = 10 + len, low = f < 0.22;
    rf.setAttribute('d', len > 0.4 ? `M10 17H${x.toFixed(1)}` : ''); rf.setAttribute('stroke', low ? '#d9683c' : '#f2b441'); rf.setAttribute('stroke-width', low ? 8 : 14);
    rt.setAttribute('d', Array.from({ length: Math.floor(len / 11) }, (_, i) => `M${10 + i * 11} ${low ? 21 : 22}l6-${low ? 6 : 10}`).join(''));
    rr.setAttribute('d', low && len > 0.4 ? `M${x} 17q8-8 15-7M${x} 17q10 0 17 1M${x} 17q8 7 14 7` : '');
    tk.setAttribute('stroke-width', low ? 15 : 20); tp.setAttribute('stroke-width', low ? 9 : 14); rope.classList.toggle('low', low); rope.setAttribute('aria-label', `${t('stamina')} ${Math.round(f * 100)}%`);
  };
  const renderHint = () => {
    if (!active) { hint.style.display = 'none'; return; }
    hint.innerHTML = `<svg width="108" viewBox="0 0 116 64" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${pic(step, touch)}</svg><span style="flex:1">${t(touch ? 'hT' : 'hM')[step]}</span><span class="cnt">${step + 1}/3</span>`;
    hint.style.display = 'flex'; inkEl(hint, { seed: 27 });
  };
  input.on('down', p => { const tc = p.type !== 'mouse'; if (tc !== touch) { touch = tc; renderHint(); } });
  onLang(() => { onChip(); renderHint(); if (fall.style.display !== 'none') { fall.textContent = t('oof'); inkEl(fall, { seed: 31 }); } lv = -1; setRope(d?.stamina ?? 100); });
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
    for (const k of SIDES) {
      const h = d.hands[k], o = G[k], on = h.state === 'drag'; o.g.style.display = on ? '' : 'none'; if (!on) continue;
      const dd = circle(h, 40); o.r1.setAttribute('d', dd); o.r2.setAttribute('d', dd);
      worldToScreen(h.pos, cam, P); const hx = P.x, hy = P.y; for (const e of [o.h1, o.h2]) { e.setAttribute('cx', hx.toFixed(1)); e.setAttribute('cy', hy.toFixed(1)); }
      if (h.cand) { d.S.wall.gripPos(h.cand.hold, h.cand.slot, q); worldToScreen(q, cam, P); o.bu.setAttribute('transform', `translate(${P.x.toFixed(1)} ${P.y.toFixed(1)})`); o.bu.style.display = ''; o.gd.setAttribute('d', `M${hx.toFixed(1)} ${hy.toFixed(1)}Q${((hx + P.x) / 2 + 14).toFixed(1)} ${((hy + P.y) / 2 - 14).toFixed(1)} ${P.x.toFixed(1)} ${P.y.toFixed(1)}`); }
      else { o.bu.style.display = 'none'; o.gd.setAttribute('d', ''); }
    }
  }
  function placeRope(dt) {
    const W = lens.size.w, H = lens.size.h, [zw, zh] = zone(), pz = d.pose; let fy = -1e9;
    for (const j of [pz.lFoot, pz.rFoot]) { worldToScreen(j, cam, P); fy = Math.max(fy, P.y); } worldToScreen(pz.hips, cam, P);
    let x = Math.max(16 + 95, Math.min(W - 16 - 95, P.x)), y = fy + 14; if (y + 34 > H - 16) y = H - 16 - 34;
    if (x - 95 < zw && y + 34 > H - zh) y = H - zh - 34 - 8; if (x + 95 > W - zw && y + 34 > H - zh) y = H - zh - 34 - 8;   // stays above the thumb zones
    const kk2 = Math.min(1, dt * 12); rx = rope.dataset.on ? rx + (x - rx) * kk2 : x; ry = rope.dataset.on ? ry + (y - ry) * kk2 : y; rope.dataset.on = 1;
    rope.style.left = rx.toFixed(1) + 'px'; rope.style.top = ry.toFixed(1) + 'px';
  }
  const doneStep = () => (step === 0 ? SIDES.some(k => d.hands[k].state === 'drag' && d.hands[k].moved > 14) : step === 1 ? d.moves >= 1 : d.rest && d.stamina < 99);   // rest = both hands on big holds while recovering
  const api = {
    bind(dbg, camera) { d = dbg; cam = camera; },
    show(v) {
      shown = v; document.querySelectorAll('.wpeb').forEach(b => { b.style.display = v ? 'none' : ''; });   // walk pebbles would swallow right-thumb drags
      if (v) { entered = true; const s = load(); step = Math.min(3, s.hints | 0); active = !s.hintsOver && step < 3; onChip(); }
      else { if (entered) store({ hintsOver: true }); entered = active = false; for (const e of [back, chip, hint, fall, rope, ov]) e.style.display = 'none'; rope.dataset.on = ''; }
    },
    set(v, gl, gr, label) { if (label) setBack(label === 'Back' ? 'back' : 'drop'); },   // labels come from data/strings.js; the English words climb.js passes are only keys
    fade(to, ms = 250) { fade.style.transition = `opacity ${ms}ms`; fade.style.opacity = to ? '1' : '0'; },
    hint() {}, tick() {},
    update(dt) {
      if (!shown || !d) return; const ph = d.phase, pre = ph === 'approach' || ph === 'blend', cl = ph === 'climb';
      back.style.display = pre || cl ? '' : 'none'; chip.style.display = pre || cl ? 'block' : 'none'; if ((pre || cl) && !chip.firstElementChild) inkEl(chip, { seed: 23 });
      if (ph === 'fall') { if (prevPh !== 'fall') { fallT = 0; fall.textContent = t('oof'); } fallT += dt; const on = fallT < 2.4; if (on && fall.style.display === 'none') { fall.style.display = 'block'; inkEl(fall, { seed: 31 }); } fall.style.display = on ? 'block' : 'none'; } else fall.style.display = 'none';
      prevPh = ph;
      rope.style.display = ov.style.display = cl ? '' : 'none';
      if (!cl) { if (hint.style.display !== 'none') hint.style.display = 'none'; rope.dataset.on = ''; return; }
      if (active) { let ch = false; while (step < 3 && doneStep()) { step++; ch = true; } if (ch) { store({ hints: step, hintsOver: step >= 3 }); active = step < 3; renderHint(); } else if (hint.style.display === 'none') renderHint(); }
      setRope(d.stamina); placeRope(dt); overlay();
    },
  };
  return api;
}
