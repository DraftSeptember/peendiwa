// CC1 the character creator: body (three shapes, never tied to a gender), skin, hair, face, clothes and their colours, and the name friends see. A lazy chunk (JS at start <= 320 KB gzip):
// the game loads it after the first frame when nobody has made a figure yet, and the gear panel's "Change look" button opens it again later.
// The figure you see is the hero in the game itself (the camera swings round it: render/cam.js st.show), so what you pick is what you play: every change is saved and drawn at once; Cancel puts the old one back.
// Principles: docs/research/CHARACTER_CREATOR.md (steps in order near to far, few good options, a random button, one thumb on a phone, nothing locked to a body).
import { modes } from '../core/modes.js';
import { lang, onLang } from '../data/lang.js';
import { getLook, setLook, hasLook, setLookDone, getName, setName } from '../core/save.js';
import { N, SKIN, HAIR, CLOTH, applyLook } from '../data/look.js';
import { randomLook } from '../data/lookTools.js';
import { gear, ITEMS } from '../data/gear.js';
import { NAME_MAX, cleanName } from '../net/protocol.js';

const T = {
  en: { title: 'Your climber', Body: 'Body', Head: 'Head', Clothes: 'Clothes', Name: 'Name', body: 'Body shape', skin: 'Skin', hair: 'Hair', hairc: 'Hair colour', eyes: 'Eyes', brows: 'Brows', top: 'Top', topc: 'Top colour', pants: 'Trousers', pantsc: 'Trousers colour', hat: 'Hat', hatc: 'Hat colour',
    b: n => `Body ${n + 1}`, hs: ['Bald', 'Messy', 'Buzz', 'Long', 'Ponytail', 'Bun', 'Curly'], ey: ['Round', 'Sleepy', 'Wide', 'Smiling'], br: ['Soft', 'Thick', 'Thin', 'Arched'], tp: ['Tee', 'Tank', 'Hoodie', 'Shirt'], pn: ['Climbing', 'Shorts', 'Leggings'], ht: ['None', 'Beanie', 'Wide brim', 'Cap'],
    random: 'Random', randomAll: 'Random all', done: 'Done', cancel: 'Cancel', left: 'Turn left', right: 'Turn right', nameL: 'Name (friends see it)', nameHint: 'Up to 16 characters. You can change it later.', earned: 'earned from climbing', mine: 'Your colour', swatch: n => `Colour ${n}` },
  th: { title: 'นักปีนของคุณ', Body: 'รูปร่าง', Head: 'ศีรษะ', Clothes: 'เสื้อผ้า', Name: 'ชื่อ', body: 'แบบรูปร่าง', skin: 'สีผิว', hair: 'ทรงผม', hairc: 'สีผม', eyes: 'ตา', brows: 'คิ้ว', top: 'เสื้อ', topc: 'สีเสื้อ', pants: 'กางเกง', pantsc: 'สีกางเกง', hat: 'หมวก', hatc: 'สีหมวก',
    b: n => `แบบรูปร่าง ${n + 1}`, hs: ['โล้น', 'ยุ่ง', 'สั้นเกรียน', 'ยาว', 'หางม้า', 'มวย', 'หยิก'], ey: ['กลม', 'ง่วง', 'ตาโต', 'ยิ้ม'], br: ['เรียบ', 'หนา', 'บาง', 'โก่ง'], tp: ['เสื้อยืด', 'เสื้อกล้าม', 'ฮู้ด', 'เสื้อเชิ้ต'], pn: ['ขายาวปีนผา', 'ขาสั้น', 'เลกกิ้ง'], ht: ['ไม่ใส่', 'บีนนี่', 'ปีกกว้าง', 'แคป'],
    random: 'สุ่ม', randomAll: 'สุ่มทั้งตัว', done: 'เสร็จ', cancel: 'ยกเลิก', left: 'หมุนซ้าย', right: 'หมุนขวา', nameL: 'ชื่อ (เพื่อนจะเห็น)', nameHint: 'ไม่เกิน 16 ตัวอักษร เปลี่ยนทีหลังได้', earned: 'ได้จากการปีน', mine: 'สีของคุณ', swatch: n => `สี ${n}` },
};
const tr = (k, a) => { const v = (T[lang] || T.en)[k] ?? T.en[k]; return typeof v === 'function' ? v(a) : v; };
const CSS = `.ccd{position:fixed;inset:0;z-index:51;touch-action:none;cursor:grab;pointer-events:auto}
.cc{position:fixed;z-index:52;box-sizing:border-box;background:#f8f0da;color:#26312f;border:3px solid #26312f;font-weight:700;pointer-events:auto;display:flex;flex-direction:column;touch-action:pan-y;font-family:var(--f,inherit);-webkit-user-select:none;user-select:none}
.cc *{box-sizing:border-box}
@media (min-width:700px){.cc{top:max(14px,env(safe-area-inset-top));right:max(14px,env(safe-area-inset-right));bottom:max(14px,env(safe-area-inset-bottom));width:min(440px,44vw);border-radius:20px 14px 21px 15px;padding:14px 16px}}
@media (max-width:699px){.cc{left:0;right:0;bottom:0;height:min(54vh,430px);border-radius:20px 18px 0 0;border-bottom:0;padding:10px 12px max(10px,env(safe-area-inset-bottom))}}
.cc h2{margin:0 0 6px;font-size:21px;line-height:1.2}
.cc-tabs{display:flex;gap:6px;margin:0 0 8px}.cc-tabs button{flex:1;min-height:44px;font:inherit;font-weight:800;font-size:15px;border:2.5px solid #26312f;border-radius:12px 10px 13px 9px;background:#e9e2cf;color:#26312f;cursor:pointer;padding:4px 2px}
.cc-tabs button[aria-selected=true]{background:#f2b441}
.cc-body{flex:1;overflow-y:auto;overscroll-behavior:contain;margin:0 -4px;padding:0 4px;-webkit-user-select:none;user-select:none}
.cc-row{margin:0 0 10px}.cc-row>b{display:flex;align-items:center;justify-content:space-between;font-size:14px;margin:0 0 4px}
.cc-row>b button.cc-rnd{min-height:44px;font-size:13px;padding:2px 12px}
.cc-o{display:flex;flex-wrap:wrap;gap:6px}
.cc button{font:inherit;font-weight:800;color:#26312f;cursor:pointer}
.cc-chip{min-height:44px;min-width:44px;padding:4px 12px;font-size:15px;border:2.5px solid #26312f;border-radius:11px 9px 12px 8px;background:#e9e2cf}
.cc-chip[aria-pressed=true]{background:#f2b441;box-shadow:inset 0 0 0 2px #fff7e0}
.cc-sw{width:44px;height:44px;padding:0;border:2.5px solid #26312f;border-radius:50%;position:relative}
.cc-sw[aria-pressed=true]{box-shadow:0 0 0 3px #f8f0da,0 0 0 6px #26312f}
.cc-sw .st{position:absolute;right:-3px;top:-6px;font-size:14px;line-height:1;color:#26312f;text-shadow:0 0 3px #fff}
.cc-body svg{display:block;margin:0 auto}
.cc-foot{display:flex;gap:6px;margin:8px 0 0;align-items:stretch}
.cc-foot button{min-height:46px;padding:6px 12px;font-size:16px;border:2.5px solid #26312f;border-radius:12px 10px 13px 9px;background:#e9e2cf}
.cc-foot .go{flex:1;background:#f2b441}.cc-foot .rot{min-width:46px;padding:6px 0}
.cc input{width:100%;font:inherit;font-weight:700;font-size:20px;padding:9px 12px;border:2.5px solid #26312f;border-radius:10px;background:#fffaec;color:#26312f;-webkit-user-select:text;user-select:text}
.cc small{display:block;font-size:13px;opacity:.8;margin:4px 0 0;font-weight:600}
.cc button:focus-visible,.cc input:focus-visible{outline:3px solid #26312f;outline-offset:2px}`;
const BODY_SVG = [   // neutral grey figures (no skin, no clothes): broad shoulders / narrow shoulders and fuller hips / straight. They name nothing: Body 1, 2, 3
  'M7 19 L33 19 L27 54 L13 54 Z', 'M13 19 L27 19 L34 54 L6 54 Z', 'M10 19 L30 19 L31 54 L9 54 Z'];
const STEPS = [['Body', ['b', 'sk']], ['Head', ['hs', 'hc', 'ey', 'br']], ['Clothes', ['tp', 'tc', 'pn', 'pc', 'ht', 'hk']], ['Name', []]];
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.appendChild(e); return e; };

let ui = null;   // the open creator, or null
// env: {hero, cam, OUTFITS}; opts.first: nothing to go back to (Done only)
export function openCreator(env, opts = {}) {
  if (opts.auto && (hasLook() || (q => q.has('debug') && !q.has('creator'))(new URLSearchParams(location.search)))) return;   // HM2: the first start of a new player only (with ?debug only when the page also has &creator, so the check suites start as they always did)
  if (ui || modes.uiOpen && !opts.force) return false;
  const { hero, cam, OUTFITS } = env, uiRoot = document.getElementById('ui') || document.body;
  if (!document.getElementById('cccss')) { const s = el('style', '', document.head, CSS); s.id = 'cccss'; }
  const first = !!opts.first, was = getLook(), wasName = getName(), wasText = document.activeElement;
  let look = getLook(), step = 0, ang = 0.35, idleAt = 0, drag = null, raf = 0, last = 0, done = false;
  if (first && !hasLook()) { look = randomLook(); look.ht = 2; }   // a new player starts from a random good-looking figure, with a hat (they can change anything)
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = () => innerWidth < 700;
  const layer = el('div', 'ccd', uiRoot), card = el('div', 'cc', uiRoot);
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
  const h = el('h2', '', card), tabs = el('div', 'cc-tabs', card), body = el('div', 'cc-body', card), foot = el('div', 'cc-foot', card);
  tabs.setAttribute('role', 'tablist');

  const show = () => {   // where the camera looks: the figure to the left of the panel on a wide screen, above the sheet on a phone
    const n = narrow(); cam.st.show = { ang, d: n ? 2.7 : 1.75, aimX: n ? 0 : 0.4, aimY: n ? -1.15 : 0.02 };
  };
  function apply(save = true) {
    if (save) setLook(look); applyLook(OUTFITS.hero, look); gear.dress(); dispatchEvent(new CustomEvent('look:change'));
  }
  const set = (k, v) => { look = { ...look, [k]: v }; apply(); paint(); };
  const rnd = keys => { const r = randomLook(); look = { ...look }; for (const k of keys) look[k] = r[k]; apply(); paint(); };

  // ---- the controls
  function chips(host, key, labels, icons) {
    const o = el('div', 'cc-o', host); o.setAttribute('role', 'group');
    for (let i = 0; i < N[key]; i++) {
      const b = el('button', 'cc-chip', o); b.type = 'button'; b.dataset.k = `${key}-${i}`; b.setAttribute('aria-pressed', look[key] === i);
      if (icons) b.innerHTML = icons(i); const lb = typeof labels === 'function' ? labels(i) : labels[i]; if (lb) { const s = el('span', '', b, lb); if (icons) s.style.cssText = 'display:block;font-size:13px'; }
      b.addEventListener('click', () => set(key, i));
    }
  }
  function swatches(host, key, colours, owned = []) {   // key: a list index (skin, hair) or a colour field (tc, pc, hk)
    const o = el('div', 'cc-o', host); o.setAttribute('role', 'group'); const idxKey = key === 'sk' || key === 'hc';
    const worn = idxKey ? null : { tc: 'top', pc: 'pants', hk: 'hat' }[key];
    for (const it of owned) {   // the colours you earned and own: wearing one is the same as in the gear panel
      const b = el('button', 'cc-sw', o); b.type = 'button'; b.style.background = it.fx.col; b.dataset.k = `${key}-${it.id}`; b.setAttribute('aria-label', `${tr('swatch', it.id)} · ${tr('earned')}`); b.title = tr('earned');
      el('span', 'st', b, '★'); b.setAttribute('aria-pressed', !look[key] && gear.worn(worn).id === it.id);
      b.addEventListener('click', () => { gear.equip(it.id); look = getLook(); apply(false); paint(); });
    }
    colours.forEach((c, i) => {
      const b = el('button', 'cc-sw', o); b.type = 'button'; b.style.background = c; b.dataset.k = `${key}-${i}`; b.setAttribute('aria-label', tr('swatch', i + 1));
      b.setAttribute('aria-pressed', idxKey ? look[key] === i : look[key] === c);
      b.addEventListener('click', () => set(key, idxKey ? i : c));
    });
  }
  const row = (title, keys, draw) => { const r = el('div', 'cc-row', body), b = el('b', '', r); el('span', '', b, title); if (keys) { const q = el('button', 'cc-chip cc-rnd', b, tr('random')); q.type = 'button'; q.dataset.k = 'rnd-' + keys.join(); q.addEventListener('click', () => rnd(keys)); } draw(r); };
  const ownedOf = slot => ITEMS.filter(i => i.slot === slot && gear.owns(i.id) && i.fx.col);
  const pieces = [['top', 'tp', 'tc'], ['pants', 'pn', 'pc'], ['hat', 'ht', 'hk']];

  function paint() {
    h.textContent = tr('title'); card.setAttribute('aria-label', tr('title'));
    tabs.replaceChildren();
    STEPS.forEach(([name], i) => { const b = el('button', '', tabs, tr(name)); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === step); b.dataset.k = 'tab-' + i; b.addEventListener('click', () => { step = i; paint(); }); });
    const keep = body.scrollTop; body.replaceChildren();
    if (step === 0) {
      row(tr('body'), ['b'], r => chips(r, 'b', n => tr('b', n), n => `<svg width="40" height="56" viewBox="0 0 40 56" aria-hidden="true"><circle cx="20" cy="10" r="7" fill="#cfc8b6" stroke="#26312f" stroke-width="2"/><path d="${BODY_SVG[n]}" fill="#cfc8b6" stroke="#26312f" stroke-width="2" stroke-linejoin="round"/></svg>`));
      row(tr('skin'), ['sk'], r => swatches(r, 'sk', SKIN));
    } else if (step === 1) {
      row(tr('hair'), ['hs'], r => chips(r, 'hs', n => tr('hs')[n]));
      row(tr('hairc'), ['hc'], r => swatches(r, 'hc', HAIR));
      row(tr('eyes'), ['ey'], r => chips(r, 'ey', n => tr('ey')[n]));
      row(tr('brows'), ['br'], r => chips(r, 'br', n => tr('br')[n]));
    } else if (step === 2) {
      for (const [slot, sk, ck] of pieces) {
        row(tr(slot), [sk], r => chips(r, sk, n => tr(sk)[n]));
        row(tr(slot + 'c'), [ck], r => swatches(r, ck, CLOTH, ownedOf(slot)));
      }
    } else {
      const r = el('div', 'cc-row', body); el('b', '', r, tr('nameL'));
      const inp = el('input', '', r); inp.type = 'text'; inp.maxLength = NAME_MAX; inp.autocomplete = 'off'; inp.value = getName(); inp.dataset.k = 'name'; inp.setAttribute('aria-label', tr('nameL'));
      for (const ev of ['keydown', 'keyup']) inp.addEventListener(ev, e => { e.stopPropagation(); if (ev === 'keydown' && e.code === 'Enter') finish(true); });   // typing is not playing
      inp.addEventListener('input', () => { setName(inp.value); dispatchEvent(new CustomEvent('look:change')); });
      el('small', '', r, tr('nameHint'));
    }
    body.scrollTop = keep;
    foot.replaceChildren();
    const mk = (cls, text, fn, k) => { const b = el('button', cls, foot, text); b.type = 'button'; b.dataset.k = k; b.addEventListener('click', fn); return b; };
    mk('rot', '◀', () => { ang -= 0.6; idleAt = performance.now(); show(); }, 'rot-l').setAttribute('aria-label', tr('left'));
    mk('rot', '▶', () => { ang += 0.6; idleAt = performance.now(); show(); }, 'rot-r').setAttribute('aria-label', tr('right'));
    mk('', tr('randomAll'), () => { look = randomLook(); apply(); paint(); }, 'rnd-all');
    if (!first) mk('', tr('cancel'), () => finish(false), 'cancel');
    mk('go', tr('done'), () => finish(true), 'done');
    show();
  }

  // ---- turning: drag on the picture, or arrows; it turns slowly by itself when nobody touches it
  layer.addEventListener('pointerdown', e => { drag = { x: e.clientX, id: e.pointerId }; layer.setPointerCapture?.(e.pointerId); layer.style.cursor = 'grabbing'; e.stopPropagation(); });
  layer.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; ang -= (e.clientX - drag.x) * 0.012; drag.x = e.clientX; idleAt = performance.now(); show(); });
  const up = () => { drag = null; layer.style.cursor = ''; }; layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', up);
  card.addEventListener('pointerdown', e => e.stopPropagation());
  const keys = e => {
    if (e.target?.closest?.('input')) return;
    if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(!first ? false : true); }
    else if (e.code === 'ArrowLeft') { ang -= 0.3; idleAt = performance.now(); e.stopPropagation(); } else if (e.code === 'ArrowRight') { ang += 0.3; idleAt = performance.now(); e.stopPropagation(); }
  };
  addEventListener('keydown', keys, true);
  const tick = t => {
    raf = requestAnimationFrame(tick); const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t;
    if (!calm && !drag && performance.now() - idleAt > 2500) ang += dt * 0.45;
    show();
  };
  const onResize = () => paint(); addEventListener('resize', onResize);
  const lg = onLang; let langOff = false; lg(() => { if (!langOff) paint(); });

  function finish(keepIt) {
    if (done) return; done = true;
    if (keepIt) { setLook(look); setName(cleanName(getName())); setLookDone(); } else { setLook(was); setName(wasName); look = was; }
    apply(false); cam.st.show = null; cancelAnimationFrame(raf); removeEventListener('keydown', keys, true); removeEventListener('resize', onResize); langOff = true;
    layer.remove(); card.remove(); modes.uiOpen = false; uiRoot.classList.remove('card'); ui = null; if (wasText?.isConnected && wasText !== document.body) wasText.focus?.();
    dispatchEvent(new CustomEvent('look:change'));
  }
  modes.uiOpen = true; uiRoot.classList.add('card'); apply(); paint(); raf = requestAnimationFrame(tick);
  (card.querySelector('[data-k="done"]') || card).focus?.();
  ui = { close: () => finish(true), card, get look() { return look; }, get open() { return !done; } };
  return ui;
}
export const creatorApi = { get open() { return !!ui?.open; }, close: () => ui?.close(), get el() { return ui?.card; } };
