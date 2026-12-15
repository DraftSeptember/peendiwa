// Paper bubbles with an inked outline and a tail (ink.js). Positioned through lens.worldToScreen: place() keeps the box inside the screen (16 px) and slides the tail so its tip stays on the anchor.
// Dialogue mode (el.dataset.npc, set by the NPC owner): name tab, page dots, nodding arrow (close mark on the last page). Tappable bubbles are real buttons.
import * as THREE from 'three';
import { worldToScreen, lens } from '../render/lens.js';
import { inkEl } from './ink.js';
import { keepOut } from './theme.js';   // N8
import { NPCS, pageInfo } from '../data/dialogue.js';
import { t, onLang, pname, fmtDate } from '../data/lang.js';
import { getAttempts, getTicks, getProj, isBelayTired } from '../core/save.js';
import { isProject, metres } from '../climb/project.js';

export const peerBelay = { name: '' };   // M1: with a friend in the room (net/friend.js) the belay pill is theirs
const ui = () => document.getElementById('ui'), v2 = new THREE.Vector2(), MARGIN = 16;
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
const graphemes = s => (seg ? Array.from(seg.segment(s), q => q.segment) : Array.from(s));
const span = (c, p) => { const e = document.createElement('span'); e.className = c; e.setAttribute('aria-hidden', 'true'); p.appendChild(e); return e; };

// O3 (owner 2026-12-11: "speech bubbles float across scenes"): a speech bubble (a said line: not a pill, a label or a sign) shows only while its speaker is in the zone you
// are in, on screen and within SPEECH.far m of you; a change of zone clears every one at once (one that is said again after it shows).
// islandMain sets here () -> your zone's id, inZone (x, z) -> the point is in your zone, from () -> where you are {x, y, z}.
export const SPEECH = { far: 25, inZone: null, here: null, from: null, zone: undefined, epoch: 0, all: new Set() };
export function setSpeechGate(o) { Object.assign(SPEECH, o); }
const NOT_SPEECH = ['gatelb', 'routesign', 'pitchpill', 'socpill', 'lookpill', 'belaypill'];
const _sv = new THREE.Vector3();
function zoneTick() {   // a new zone: every speech bubble out of date
  const z = SPEECH.here?.(); if (z === SPEECH.zone) return; const was = SPEECH.zone; SPEECH.zone = z; if (was === undefined) return;
  SPEECH.epoch++; for (const b of SPEECH.all) if (b.visible) b.el.style.visibility = 'hidden';
}
function speechOk(b, world, camera, sx, sy) {   // (SPEECH.why: the last reason one was hidden, for the checks)
  if (b.ep !== SPEECH.epoch) return !(SPEECH.why = 'old');
  const f = SPEECH.from?.(); if (f && Math.hypot(world.x - f.x, world.y - (f.y + 1.4), world.z - f.z) > SPEECH.far) return !(SPEECH.why = 'far');
  camera.updateMatrixWorld(); _sv.copy(world).applyMatrix4(camera.matrixWorldInverse); if (_sv.z > -0.05) return !(SPEECH.why = 'behind');   // behind the camera (its matrix as it is now: the frame may not be drawn yet)
  if (sx < 0 || sx > lens.size.w || sy < 0 || sy > lens.size.h) return !(SPEECH.why = 'off screen');
  if (SPEECH.inZone && !SPEECH.inZone(world.x, world.z)) return !(SPEECH.why = 'zone');
  return true;
}
// how many speech bubbles are up on the screen now (checks)
export const speechShown = () => [...SPEECH.all].filter(b => b.visible && b.el.style.visibility !== 'hidden').length;
if (typeof requestAnimationFrame === 'function') { const loop = () => { zoneTick(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

export function makeBubble(html, { fill = '#f8f0da', onClick = null, seed = 7 } = {}) {
  const el = document.createElement(onClick ? 'button' : 'div'); el.className = 'inked bub'; el.style.display = 'none'; el.style.transform = 'translate(0,-100%)';
  const txt = document.createElement('div'); el.appendChild(txt);
  const tab = span('name', el), dots = span('dots', el), go = span('go', el), npcOf = () => el.dataset.npc;
  if (!onClick) el.style.pointerEvents = 'none'; // non-tappable bubbles must not capture drags
  else { el.addEventListener('pointerdown', e => e.stopPropagation()); el.addEventListener('click', () => onClick()); }
  ui().appendChild(el);
  let last = '', tailX = -1, typed = null, rest = null, chars = [], shown = 0, acc = 0, cps = 40;
  const speech = () => fill !== '#f2b441' && !NOT_SPEECH.some(c => el.classList.contains(c));   // (the classes come after makeBubble: asked each time)
  const b = {
    el, visible: false, typing: false, tip: { x: 0, y: 0 }, ep: SPEECH.epoch, // tip: screen position of the tail tip after place(); ep: the zone epoch it was said in (O3)
    set(h) {
      typed = rest = null; this.typing = false; el.classList.remove('talk');
      if (npcOf()) el.setAttribute('aria-label', NPCS[npcOf()].name);
      if (h !== last) { last = h; txt.innerHTML = h; this.redraw(); zoneTick(); this.ep = SPEECH.epoch; }
    },
    // type plain text on, character by character; the box is sized for the full text from the start
    say(text, speed = 40) {
      last = ''; chars = graphemes(text); shown = 0; acc = 0; cps = reduced() ? 1e6 : speed; this.typing = true; el.removeAttribute('aria-label'); zoneTick(); this.ep = SPEECH.epoch;
      const npc = npcOf(); if (npc) { el.classList.add('talk'); const p = pageInfo(npc, text); tab.textContent = NPCS[npc].name; dots.textContent = Array.from({ length: p.n }, (_, i) => (i === p.i ? '●' : '○')).join(''); go.textContent = p.i === p.n - 1 ? '✕' : '▾'; }
      txt.textContent = ''; typed = document.createElement('span'); rest = document.createElement('span'); rest.style.visibility = 'hidden'; rest.textContent = text;
      txt.append(typed, rest); this.redraw(); if (reduced()) this.skip();   // reduced motion: the whole line at once
    },
    tick(dt) {
      if (!this.typing) return; acc += dt * cps; const n = Math.floor(acc); if (n <= 0) return; acc -= n;
      shown = Math.min(chars.length, shown + n); this.paint(); if (shown >= chars.length) this.typing = false;
    },
    skip() { if (!this.typing) return; shown = chars.length; this.typing = false; this.paint(); },
    paint() { typed.textContent = chars.slice(0, shown).join(''); rest.textContent = chars.slice(shown).join(''); },
    redraw() { inkEl(el, { fill, seed, tail: true, tx: tailX < 0 ? undefined : tailX, r: 14 }); },
    show(v) { if (v === this.visible) return; this.visible = v; el.style.display = v ? 'block' : 'none'; if (v) { zoneTick(); this.ep = SPEECH.epoch; if (speech()) SPEECH.all.add(this); this.redraw(); } },
    place(world, camera, dy = 0) {
      worldToScreen(world, camera, v2);
      if (speech()) { SPEECH.all.add(this); zoneTick(); const on = speechOk(this, world, camera, v2.x, v2.y); el.style.visibility = on ? '' : 'hidden'; if (!on) return; }   // O3
      const w = el.offsetWidth, h = el.offsetHeight, W = lens.size.w, H = lens.size.h;
      let left = Math.max(MARGIN, Math.min(W - w - MARGIN, v2.x - w / 2));
      let top = v2.y + dy; if (top - h < MARGIN) top = Math.min(h + MARGIN, H - MARGIN); // head near the top edge: drop the box down
      const [ox, oy] = keepOut(left, top - h, left + w, top, W, H); left = Math.max(MARGIN, Math.min(W - w - MARGIN, left + ox)); top = Math.max(h + MARGIN, top + oy);   // N8: never over a corner's HUD
      for (const o of el.parentElement.children) {   // P4: a pill never covers one shown before it (a wild camp's "Pitch tent" and its board's "Read board"): it steps above it, else below
        if (o === el) break; if (!o.classList.contains('bub') || o.style.display === 'none' || o.style.visibility === 'hidden') continue;   // F2: any bubble, said or tapped (Nok's "Slack!" and the Cheer pill at a belay)
        const ol = o.offsetLeft, ob = parseFloat(o.style.top), ot = ob - o.offsetHeight;
        if (left < ol + o.offsetWidth + 6 && left + w > ol - 6 && top - h < ob + 6 && top > ot - 6) top = ot - 6 - h >= MARGIN ? ot - 6 : ob + 6 + h;
      }
      const tx = Math.max(26, Math.min(w - 26, v2.x - left));
      el.style.left = left + 'px'; el.style.top = top + 'px';
      if (Math.abs(tx - tailX) > 0.5) { tailX = tx; this.redraw(); }
      this.tip.x = left + tx; this.tip.y = top;
    },
  };
  b.set(html); return b;
}

// G13: a second pebble, "Look", that rides beside the Climb label (right, else left, else above or below it), clear of the walk pebbles
const cross = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
function addLook(bub, p, onLook, seed) {
  const b = document.createElement('button'); b.className = 'inked lookpill'; b.style.display = 'none'; const txt = document.createElement('span'); b.appendChild(txt);
  b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', () => onLook()); ui().appendChild(b);
  let drawn = '';
  const draw = () => { const key = `${b.offsetWidth}x${b.offsetHeight} ${txt.innerHTML}`; if (b.offsetWidth && key !== drawn) { drawn = key; inkEl(b, { r: 16, fill: '#e9e2cf', seed }); } };
  bub.relook = () => { txt.innerHTML = `${t('look')}${kb.on ? '<span class="key">L</span>' : ''}`; b.setAttribute('aria-label', `${t('look')}: ${pname(p)}`); draw(); };
  const show = bub.show, place = bub.place;
  bub.show = function (v) { if (v !== this.visible) b.style.display = v ? 'block' : 'none'; show.call(this, v); if (v) draw(); };
  bub.place = function (world, camera, dy) {
    place.call(this, world, camera, dy); draw();
    const el = this.el, x = el.offsetLeft, W = lens.size.w, H = lens.size.h, w = el.offsetWidth, h = el.offsetHeight - 14, y = parseFloat(el.style.top) - el.offsetHeight, bw = b.offsetWidth, bh = b.offsetHeight;
    const pebs = [...document.querySelectorAll('.wpeb')].map(e => { const r = e.getBoundingClientRect(); return [r.left - 6, r.top - 6, r.right + 6, r.bottom + 6]; }), cx = Math.max(16, Math.min(W - 16 - bw, x + (w - bw) / 2));
    const spots = [[x + w + 10, y + (h - bh) / 2], [x - 10 - bw, y + (h - bh) / 2], [cx, y - bh - 8], [cx, y + el.offsetHeight + 8], [x, y + el.offsetHeight + 8]];
    const ok = ([sx, sy]) => sx >= 16 && sx + bw <= W - 16 && sy >= 16 && sy + bh <= H - 16 && !pebs.some(r => cross([sx, sy, sx + bw, sy + bh], r));
    const s = spots.find(ok) || spots[2]; b.style.left = s[0].toFixed(1) + 'px'; b.style.top = Math.max(16, s[1]).toFixed(1) + 'px';
  };
  bub.lookEl = b;
}

// B1: a third pebble on a lead route, "Belay Nok" (key B): the other side of the label from "Look", else above or below it
function addSide(bub, p, onBelay, seed) {
  const b = document.createElement('button'); b.className = 'inked belaypill'; b.style.display = 'none'; const txt = document.createElement('span'); b.appendChild(txt);
  b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', () => onBelay()); ui().appendChild(b);
  let drawn = '';
  const draw = () => { const key = `${b.offsetWidth}x${b.offsetHeight} ${txt.innerHTML}`; if (b.offsetWidth && key !== drawn) { drawn = key; inkEl(b, { r: 16, fill: '#e9e2cf', seed }); } };
  const relook = bub.relook, show = bub.show, place = bub.place;
  // B1d: after a Scary belay Nok rests until the next slot: the pill says so and is greyed (read again when it shows and every half second)
  let resting = null, tick = 0;
  const sync = () => {
    const name = peerBelay.name, r = !name && isBelayTired(), key = `${r}|${name}`; if (key === resting) return; resting = key; b.classList.toggle('rest', r); b.setAttribute('aria-disabled', String(r));
    const text = name ? t('belayWith', name) : t(r ? 'nokRest' : 'belayNok'); txt.textContent = text;   // (a friend's name is text, never markup)
    if (kb.on && !r) { const cap = document.createElement('span'); cap.className = 'key'; cap.textContent = 'B'; txt.appendChild(cap); }
    b.setAttribute('aria-label', `${text}: ${pname(p)}`); draw();
  };
  bub.relook = () => { relook?.(); resting = null; sync(); };
  bub.show = function (v) { if (v !== this.visible) b.style.display = v ? 'block' : 'none'; show.call(this, v); if (v) { sync(); draw(); } };
  bub.place = function (world, camera, dy) {
    place.call(this, world, camera, dy); if (++tick % 30 === 0) sync(); draw();
    const el = this.el, x = el.offsetLeft, W = lens.size.w, H = lens.size.h, w = el.offsetWidth, h = el.offsetHeight - 14, y = parseFloat(el.style.top) - el.offsetHeight, bw = b.offsetWidth, bh = b.offsetHeight;
    const taken = [...document.querySelectorAll('.wpeb'), ...(this.lookEl ? [this.lookEl] : [])].map(e => { const r = e.getBoundingClientRect(); return [r.left - 6, r.top - 6, r.right + 6, r.bottom + 6]; }), cx = Math.max(16, Math.min(W - 16 - bw, x + (w - bw) / 2));
    const spots = [[x - 10 - bw, y + (h - bh) / 2], [x + w + 10, y + (h - bh) / 2], [cx, y - bh - 8], [cx, y + el.offsetHeight + 8], [cx, y + el.offsetHeight + bh + 16]];
    const ok = ([sx, sy]) => sx >= 16 && sx + bw <= W - 16 && sy >= 16 && sy + bh <= H - 16 && !taken.some(r => cross([sx, sy, sx + bw, sy + bh], r));
    const s = spots.find(ok) || spots[3]; b.style.left = s[0].toFixed(1) + 'px'; b.style.top = Math.max(16, s[1]).toFixed(1) + 'px';
  };
  bub.belayEl = b;
}

// "Climb" / "Climb again" label above a boulder marker: action, then name, grade and tries. The E key shows only after the first key press.
export const kb = { on: false };
const labels = [];
export function makeLabel(p, onClick, seed, onLook, onBelay) {
  const bub = makeBubble('', { fill: '#f2b441', onClick, seed });
  if (onLook) addLook(bub, p, onLook, seed + 4);
  if (onBelay) addSide(bub, p, onBelay, seed + 8);
  bub.refresh = () => { const n = getAttempts()[p.id] | 0, again = n > 0 && !getTicks()[p.id], k = t(again ? 'again' : 'climb'); bub.el.setAttribute('aria-label', `${k}: ${pname(p)}`); const hp = p.lead && !p.karst && isProject(p) && !getTicks()[p.id] && getProj(p.id);   // P1: the camp wall has no route sign, so its label carries the high point
    bub.set(`<div class="t1">${k}${kb.on ? '<span class="key">E</span>' : ''}</div><div class="t2">${pname(p)} · ${p.grade} · ${n ? t('tries', n) : t('noTries')}</div>${hp && hp.hp ? `<div class="t2 hp">${t('hpAt', metres(hp.hp).toFixed(1), fmtDate(hp.date))}</div>` : ''}`); bub.relook?.(); };
  labels.push(bub); bub.refresh(); return bub;
}
onLang(() => labels.forEach(l => l.refresh()));
addEventListener('keydown', () => { kb.on = true; labels.forEach(l => l.visible && l.refresh()); }, { once: true });
