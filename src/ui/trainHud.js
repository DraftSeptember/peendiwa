// N16 the training corner's panel and the massage hut's moments (part of the lazy chunk of world/training.js). One panel (the N8 kit, one panel at a time, Esc closes it)
// holds the two board games: the hangboard (hold to hang 5 s, let go to rest 3 s, three reps) and the campus ladder (six beats: tap on the beat to go up a rung).
// Both run on the game's own clock (update(dt) from the island's logic), so a check can step them. Space or the big button: hold / tap.
// Also here: the buff chip (top-left corner, under the place card), a short note above the pill row, and the warm scene the screen fades to for a massage or a stretch.
import { modes } from '../core/modes.js';
import { t, onLang } from '../data/lang.js';
import { pebble, icon, ICONS } from './buttons.js';
import { inkEl } from './ink.js';
import { dock } from './theme.js';
import { panels } from './panels.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

export const GAME = { hang: { reps: 3, hangSec: 5, restSec: 3, pass: 2 }, campus: { beats: 6, beat: 0.8, lead: 1.2, win: 0.17, pass: 4 } };
const CSS = `.trb{position:fixed;inset:0;z-index:50;display:none;justify-content:flex-end;align-items:stretch;pointer-events:auto;touch-action:none;background:rgba(38,49,47,.14);padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) 16px}
.trb .jc{width:min(100%,430px);height:100%;text-align:left;overflow:auto}
.trt{font-size:var(--fs-h);font-weight:800;margin:0 62px 4px 0}.trh{font-size:var(--fs-s);opacity:.85;margin:0 0 6px;line-height:1.35}.trd{font-size:var(--fs-s);font-weight:700;margin:0 0 4px}
.trg{display:block;width:100%;height:min(34vh,250px);margin:2px 0 6px}.trs{font-size:var(--fs-b);font-weight:800;min-height:1.5em;margin:2px 0 8px}
.trbw{position:relative}.trb .trbw button.big{position:relative!important;inset:auto!important;display:block;width:100%;min-height:76px;font-size:var(--fs-h);font-weight:800;touch-action:none;user-select:none;-webkit-user-select:none}
.trb button.big.on{filter:brightness(.92);translate:0 2px}.tro{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0}.tro button{min-height:44px;font-size:var(--fs-s);padding:6px 14px}
#trainbuff{display:none;align-items:center;gap:8px;padding:6px 12px 6px 8px;pointer-events:none}#trainbuff svg.ic{width:28px;height:28px}#trainbuff b{display:block;font-size:var(--fs-b)}#trainbuff small{display:block;font-size:var(--fs-s)}
#traintoast{display:none;padding:8px 14px;font-size:var(--fs-b);font-weight:700;max-width:min(92vw,520px);text-align:center}
#trainscene{position:fixed;inset:0;z-index:60;display:none;pointer-events:none;place-items:center;align-content:center;gap:10px;background:radial-gradient(circle at 72% 26%,#ffe3a1 0,#f2b441 16%,#b9683a 54%,#4a3026 100%)}
#trainscene svg{width:min(82vw,520px);height:auto}#trainscene p{margin:0;font:800 var(--fs-h) var(--f);color:#f8f0da;text-align:center;text-shadow:0 2px 0 rgba(38,49,47,.45)}`;

// the warm scenes (our own drawings): lying on the mat under the lamp; a forward fold on the stretching mat
const INKC = '#26312f';
const SCENE = {
  rub: `<svg viewBox="0 0 320 180" fill="none" stroke="${INKC}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="246" cy="30" r="26" fill="#ffe9b0" stroke="none" opacity=".7"/><path d="M246 0v14M228 18h36l-6 16h-24z" fill="#f2b441"/>
<path d="M20 150h280" /><rect x="40" y="122" width="240" height="22" rx="10" fill="#a94722"/><path d="M58 122q0-8 10-8h28q8 0 8 8z" fill="#f8f0da"/><circle cx="82" cy="104" r="14" fill="#e9b48a"/>
<path d="M98 112q40-16 88-10q40 4 72 10q10 4 0 10H100z" fill="#5d7f8f"/><path d="M150 100q10-14 24-10M176 96q10-12 22-6" stroke="#f8f0da"/><path d="M200 60q-6-8 0-16t0-16M216 64q-6-8 0-16t0-16" stroke="#f8f0da" stroke-width="2.4" opacity=".8"/></svg>`,
  mat: `<svg viewBox="0 0 320 180" fill="none" stroke="${INKC}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 150h280"/><rect x="50" y="134" width="220" height="12" rx="6" fill="#6f9a6a"/>
<circle cx="200" cy="96" r="14" fill="#e9b48a"/><path d="M110 132q20-30 78-34" stroke-width="16" stroke="#5d7f8f"/><path d="M110 132h120" stroke-width="12" stroke="#3f5160"/><path d="M190 104q24 10 40 26" stroke="#e9b48a" stroke-width="7"/>
<circle cx="244" cy="40" r="20" fill="#ffe9b0" stroke="none" opacity=".6"/><path d="M60 70q20-10 40 0t40 0" stroke="#f8f0da" stroke-width="2.4" opacity=".8"/></svg>`,
};
// the buff chip's icon: an arm with loose wavy lines
const LOOSE_IC = '<path d="M4 17q5-1 8-5t8-6"/><path d="M14 18q2-1 3-3M17 20q2-1 3-3M11 16q2-1 3-3" stroke-width="1.8"/>';

export function createTrainHud({ onDone }) {
  if (!document.getElementById('traincss')) { const st = document.createElement('style'); st.id = 'traincss'; st.textContent = CSS; document.head.appendChild(st); }
  const ui = document.getElementById('ui');
  // ---- the panel
  const back = document.createElement('div'); back.className = 'trb'; back.id = 'trainp'; const card = document.createElement('div'); card.className = 'inked jc'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
  const body = document.createElement('div'); body.className = 'jin'; card.append(body); back.append(card); ui.appendChild(back);
  const x = pebble(card, 'closex', 5, () => t('close'), () => H.close()); x.dataset.k = 'x'; x.insertAdjacentHTML('beforeend', icon(ICONS.x));
  let kind = null, opener = null, G = null, info = null, bigOn = false;
  const big = () => body.querySelector('button.big');
  function render(first) {
    const k = kind, gm = GAME[k], status = info?.() ?? {};
    body.innerHTML = `<div class="trt"></div><div class="trd" data-k="today"></div><div class="trh"></div><svg class="trg" viewBox="0 0 300 200" aria-hidden="true"></svg><div class="trs" role="status" aria-live="polite"></div>
<div class="trbw"><button class="inked big" data-k="big" data-fill="#f2b441" data-seed="${k === 'hang' ? 131 : 137}"></button></div><div class="tro"></div>`;
    body.querySelector('.trt').textContent = t(k === 'hang' ? 'hangT' : 'campusT');
    body.querySelector('.trd').textContent = [status.today, status.best].filter(Boolean).join(' · ');
    body.querySelector('.trh').textContent = t(k === 'hang' ? 'hangHow' : 'campusHow');
    const b = big(); b.innerHTML = `<span></span><span class="key" data-key="␣"></span>`; b.children[0].textContent = t(k === 'hang' ? 'hangBtn' : 'campusBtn');
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); input(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => input(false));
    const row = body.querySelector('.tro'), go = document.createElement('button'); go.className = 'inked'; go.dataset.k = 'start'; go.dataset.fill = '#e9e2cf'; go.dataset.seed = 139;
    go.textContent = t(G && G.phase !== 'ready' ? 'trAgain' : 'trStart'); go.addEventListener('click', () => start()); row.append(go);
    inkEl(card, { r: 18, seed: 129 }); for (const q of body.querySelectorAll('button.inked')) inkEl(q, { r: 14, fill: q.dataset.fill, seed: +q.dataset.seed });
    draw(true); if (first) b.focus();
    void gm;
  }
  // ---- the two games: G = { phase: 'ready' | 'wait' | 'hang' | 'rest' | 'run' | 'done', ... }
  function start() {
    G = kind === 'hang' ? { phase: 'wait', rep: 0, ok: 0, t: 0, held: bigOn, soon: false } : { phase: 'run', t: -GAME.campus.lead, beats: Array(GAME.campus.beats).fill(0), good: 0, last: '' };
    G.msg = ''; render(); big()?.focus();
  }
  function input(on) {
    if (!G) start();
    const b = big(); bigOn = on; b?.classList.toggle('on', on);
    if (kind === 'hang') {
      if (on && G.phase === 'wait') { G.phase = 'hang'; G.t = 0; G.soon = false; }
      if (!on && G.phase === 'hang') { G.soon = true; G.phase = 'rest'; G.t = 0; }   // let go before the 5 s: that rep is lost
      G.held = on;
    } else if (on && G.phase === 'run') {   // a tap: the nearest beat not judged yet, within the window, is good; else the next beat is lost
      const C = GAME.campus, k = G.beats.findIndex(v => v === 0); if (k < 0) return;
      const at = (k + 1) * C.beat; if (Math.abs(G.t - at) <= C.win) { G.beats[k] = 1; G.good++; G.last = 'good'; } else if (G.t > at - C.beat / 2) { G.beats[k] = -1; G.last = 'miss'; } else G.last = 'miss';
    }
    draw();
  }
  function finish(score) {
    const gm = GAME[kind]; G.phase = 'done'; G.score = score; G.msg = onDone(kind, score, score >= gm.pass) || ''; render();
  }
  function update(dt) {
    if (!G || !H.isOpen) return;
    if (kind === 'hang') {
      const C = GAME.hang;
      if (G.phase === 'hang') { G.t += dt; if (G.t >= C.hangSec) { G.ok++; G.phase = 'rest'; G.t = 0; } }
      else if (G.phase === 'rest') { G.t += dt; if (G.t >= C.restSec) { G.rep++; G.soon = false; if (G.rep >= C.reps) return finish(G.ok); G.phase = G.held ? 'hang' : 'wait'; G.t = 0; } }
    } else if (G.phase === 'run') {
      const C = GAME.campus; G.t += dt;
      G.beats.forEach((v, k) => { if (v === 0 && G.t > (k + 1) * C.beat + C.win) G.beats[k] = -1; });
      if (G.t > C.beats * C.beat + C.win + 0.05) return finish(G.good);
    }
    draw();
  }
  // ---- drawing (the board, the ring, the ladder) and the status line
  function draw() {
    const svg = body.querySelector('svg.trg'), st = body.querySelector('.trs'); if (!svg || !st) return;
    if (kind === 'hang') {
      const C = GAME.hang, g = G || { phase: 'ready', rep: 0, ok: 0, t: 0 }, k = g.phase === 'hang' ? g.t / C.hangSec : g.phase === 'rest' ? 1 - g.t / C.restSec : 0, R = 54, L = 2 * Math.PI * R;
      const hand = g.phase === 'hang' ? 'M120 120v28M180 120v28' : '';
      svg.innerHTML = `<rect x="40" y="40" width="220" height="56" rx="14" fill="#c99a62" stroke="${INKC}" stroke-width="4"/><path d="M62 70h46M192 70h46M130 64h40" stroke="#7a5a3c" stroke-width="8" stroke-linecap="round"/>
<circle cx="150" cy="148" r="${R - 30}" fill="${g.phase === 'hang' ? '#f2b441' : '#f8f0da'}" stroke="${INKC}" stroke-width="3"/><path d="${hand}" stroke="${INKC}" stroke-width="7" stroke-linecap="round"/>
<circle cx="150" cy="148" r="${R - 12}" fill="none" stroke="#e9e2cf" stroke-width="10"/><circle cx="150" cy="148" r="${R - 12}" fill="none" stroke="${g.phase === 'rest' ? '#6f9a6a' : '#a94722'}" stroke-width="10" stroke-dasharray="${(L * (R - 12) / R) * k} 999" transform="rotate(-90 150 148)" stroke-linecap="round"/>
${Array.from({ length: C.reps }, (_, i) => `<circle cx="${120 + i * 30}" cy="20" r="9" fill="${i < g.ok ? '#6f9a6a' : i < g.rep + (g.phase === 'done' ? 0 : 0) ? '#e9e2cf' : '#f8f0da'}" stroke="${INKC}" stroke-width="3"/>`).join('')}`;
      const left = g.phase === 'rest' ? Math.ceil(C.restSec - g.t) : 0;
      st.textContent = g.phase === 'done' ? `${t('trScore', g.ok, C.reps)} · ${g.msg}` : g.phase === 'ready' ? '' : `${t('hangRep', Math.min(g.rep + 1, C.reps), C.reps)} · ${g.phase === 'hang' ? t('hangOn') : g.phase === 'rest' ? (g.soon ? `${t('hangSoon')} · ` : '') + t('hangRest', left) : t('hangBtn')}`;
    } else {
      const C = GAME.campus, g = G || { phase: 'ready', t: 0, beats: Array(C.beats).fill(0), good: 0 }, y = i => 180 - i * 26, at = g.beats.findIndex(v => v === 0);
      const next = at < 0 ? 0 : ((at + 1) * C.beat - g.t) / C.beat, ring = g.phase === 'run' && at >= 0 && next < 1.2 ? 8 + 34 * Math.max(0, next) : 0;
      svg.innerHTML = `<rect x="70" y="8" width="160" height="186" rx="10" fill="#d9b47e" stroke="${INKC}" stroke-width="4"/>${Array.from({ length: C.beats + 1 }, (_, i) => `<path d="M86 ${y(i)}h128" stroke="${i && g.beats[i - 1] === 1 ? '#6f9a6a' : i && g.beats[i - 1] === -1 ? '#a94722' : '#7a5a3c'}" stroke-width="8" stroke-linecap="round"/>`).join('')}
<circle cx="150" cy="${y(g.good)}" r="11" fill="#f2b441" stroke="${INKC}" stroke-width="3"/>${ring ? `<circle cx="150" cy="${y(g.good + 1)}" r="${ring.toFixed(1)}" fill="none" stroke="#a94722" stroke-width="3"/>` : ''}`;
      st.textContent = g.phase === 'done' ? `${t('trScore', g.good, C.beats)} · ${g.msg}` : g.phase === 'run' ? (g.t < 0 ? '…' : `${t('campusRung', g.good, C.beats)}${g.last ? ` · ${t(g.last === 'good' ? 'campusGood' : 'campusMiss')}` : ''}`) : '';
    }
  }
  // ---- open / close (one panel at a time; Esc; focus back to what opened it)
  const H = {
    get isOpen() { return back.style.display === 'flex'; }, get kind() { return kind; }, get game() { return G; },
    open(k, status) {
      panels.claim('train'); if (modes.uiOpen && !H.isOpen) return false;
      kind = k; info = status; G = null; bigOn = false; opener = document.activeElement; back.style.display = 'flex'; modes.uiOpen = true; ui.classList.add('card'); render(true); return true;
    },
    close() { if (!H.isOpen) return; back.style.display = 'none'; modes.uiOpen = false; ui.classList.remove('card'); G = null; kind = null; if (opener?.isConnected && opener !== document.body) opener.focus(); },
    start, input, update,
  };
  panels.add('train', { get open() { return H.isOpen; }, close: () => H.close() });
  addEventListener('keydown', e => {
    if (!H.isOpen) return;
    if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); H.close(); }
    else if (e.code === 'Space' && !e.repeat) { e.preventDefault(); e.stopPropagation(); input(true); }
  }, true);
  addEventListener('keyup', e => { if (H.isOpen && e.code === 'Space') { e.preventDefault(); input(false); } }, true);
  back.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === back) H.close(); });
  onLang(() => { if (H.isOpen) render(); });

  // ---- the buff chip (top-left, under the place card and My Camp's cozy chip)
  const chip = dock(document.createElement('div'), 'tl', 6); chip.id = 'trainbuff'; chip.className = 'inked hud'; chip.setAttribute('role', 'status');
  let chipKey = '';
  H.chip = (b, now) => {   // b: 'loose' | 'stretch' | null; now: it is in use on this climb
    const key = b ? `${b}|${now}|${document.documentElement.lang}` : '';
    if (key === chipKey) return; chipKey = key; chip.style.display = b ? 'flex' : 'none'; if (!b) return;
    const p = b === 'loose' ? 10 : 5; chip.innerHTML = `${icon(LOOSE_IC)}<span><b></b><small></small></span>`;
    chip.querySelector('b').textContent = t(b === 'loose' ? 'buffLoose' : 'buffStretch'); chip.querySelector('small').textContent = t(now ? 'buffNow' : 'buffNext', p); chip.dataset.buff = b; chip.dataset.now = now ? 1 : 0;
    inkEl(chip, { r: 14, fill: b === 'loose' ? '#f2b441' : '#e9e2cf', seed: 141 });
  };
  onLang(() => { chipKey = ''; });
  // ---- a short note above the pill row
  const note = dock(document.createElement('div'), 'bc', 22); note.id = 'traintoast'; note.className = 'inked toast'; note.setAttribute('role', 'status');
  let noteT = 0, noteF = null;
  H.say = (f, sec = 3.4) => { noteF = f; noteT = sec; note.textContent = f(); note.style.display = 'block'; inkEl(note, { r: 12, fill: '#f8f0da', seed: 143 }); };
  H.tickNote = dt => { if (noteT > 0 && (noteT -= dt) <= 0) note.style.display = 'none'; };
  onLang(() => { if (noteT > 0) note.textContent = noteF(); });
  // ---- the warm scene of a massage or a stretch (a: 0..1 how far it has faded in)
  const scene = document.createElement('div'); scene.id = 'trainscene'; scene.setAttribute('aria-hidden', 'true'); document.body.appendChild(scene);
  let sceneK = '';
  H.scene = (k, a) => {
    if (!k || a <= 0) { scene.style.display = 'none'; sceneK = ''; return; }
    if (sceneK !== k + document.documentElement.lang) { sceneK = k + document.documentElement.lang; scene.innerHTML = `${SCENE[k]}<p></p>`; scene.querySelector('p').textContent = t(k === 'rub' ? 'rubAhh' : 'matAhh'); }
    scene.style.display = 'grid'; scene.style.opacity = Math.min(1, a).toFixed(3);
  };
  return H;
}
