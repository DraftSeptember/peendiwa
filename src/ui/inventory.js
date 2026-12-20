// N9 the gear panel (key I, the pebble under the music one): eight slots, the item you wear with its one effect line, and the ones you own to change to.
// Also the texts of all gear (names, effect lines) and the panel frame the shop uses. A lazy chunk: JS at start <= 320 KB gzip. Nothing here changes a number: data/gear.js does.
import { S } from '../data/strings.js';
import { t, onLang } from '../data/lang.js';
import { inkEl } from './ink.js';
import { pebble, icon, ICONS } from './buttons.js';
import { modes } from '../core/modes.js';
import { C } from '../config.js';
import { panels } from './panels.js';
import { gear, ITEMS, SLOTS, byId } from '../data/gear.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

// names: id -> [en, th]; made-up brands, never real ones
const NAMES = {
  ch0: ['Plain chalk', 'ชอล์กธรรมดา'], dune: ['Dune Dust chalk', 'ชอล์กทรายเนิน'], haul: ['Long Haul block', 'ก้อนชอล์กทน'],
  sh0: ['Trail Allround shoes', 'รองเท้าปีนทั่วไป'], edge: ['Edgeline shoes', 'รองเท้าเอ็จไลน์'], soft: ['Softpaw shoes', 'รองเท้าซอฟต์พอว์'],
  rp0: ['Stock rope', 'เชือกมาตรฐาน'], cord: ['Softline rope', 'เชือกนุ่มซอฟต์ไลน์'],
  bd0: ['Plain plate', 'อุปกรณ์เบลย์ธรรมดา'], brk: ['Easybrake device', 'อุปกรณ์เบลย์อีซี่เบรก'],
  pd0: ['Basic pad', 'เบาะธรรมดา'], foam: ['Big Foam pad', 'เบาะโฟมใหญ่'],
  t0: ['Teal tee', 'เสื้อยืดเขียวน้ำทะเล'], t1: ['Sunset tee', 'เสื้อยืดพระอาทิตย์ตก'], t2: ['Moss hoodie', 'ฮู้ดสีมอส'], t3: ['Tide-blue tee', 'เสื้อยืดฟ้าน้ำขึ้น'],
  p0: ['Marigold trousers', 'กางเกงดาวเรือง'], p1: ['Sand shorts', 'กางเกงขาสั้นสีทราย'], p2: ['Ink trousers', 'กางเกงสีหมึก'],
  h0: ['Gold bucket hat', 'หมวกบักเก็ตสีทอง'], h1: ['Red cap', 'หมวกแก๊ปแดง'], h2: ['Leaf hat', 'หมวกใบไม้'],
};
const SLOTN = { chalk: ['Chalk', 'ชอล์ก'], shoes: ['Shoes', 'รองเท้า'], rope: ['Rope', 'เชือก'], belay: ['Belay device', 'อุปกรณ์เบลย์'], pad: ['Crash pad', 'เบาะรอง'], top: ['Top', 'เสื้อ'], pants: ['Trousers', 'กางเกง'], hat: ['Hat', 'หมวก'] };
const pc = v => Math.round(Math.abs(v) * 100);
// one effect line per effect: the numbers come from the item itself, so the line and the climb never disagree
const FXT = {
  en: { fric: v => `Friction +${pc(v)}%`, last: v => `Chalk lasts ${pc(v)}% longer`, crimp: v => `Crimps and pinches cost ${pc(v)}% less pump`, smear: v => `Feet hold ${pc(v)}% steeper smears and slab`, tol: v => `Softer catch: the good slack band is ${Math.round(v * 100)} cm wider`, short: v => `A short clip costs ${pc(v)}% less pump`, pad: v => `Crash pad ${pc(v)}% bigger`, none: 'No special effect', look: 'Looks only', rock: { granite: 'granite', limestone: 'limestone' }, suit: r => `Made for ${r}: half as much on other rock` },
  th: { fric: v => `แรงเสียดทาน +${pc(v)}%`, last: v => `ชอล์กอยู่นานขึ้น ${pc(v)}%`, crimp: v => `คริมป์และพินช์เหนื่อยน้อยลง ${pc(v)}%`, smear: v => `เท้าเกาะสเมียร์และสแลบชันขึ้น ${pc(v)}%`, tol: v => `รับตกนุ่มขึ้น: ช่วงสายหย่อนที่ถือว่าดีกว้างขึ้น ${Math.round(v * 100)} ซม.`, short: v => `คลิปสั้นเหนื่อยน้อยลง ${pc(v)}%`, pad: v => `เบาะใหญ่ขึ้น ${pc(v)}%`, none: 'ไม่มีผลพิเศษ', look: 'สวยอย่างเดียว', rock: { granite: 'หินแกรนิต', limestone: 'หินปูน' }, suit: r => `ทำมาเพื่อ${r}: บนหินอื่นได้ครึ่งเดียว` },
};
const UI = {
  en: { gearT: 'Gear', coins: n => `${n} chalk coins`, slot: s => SLOTN[s][0], item: id => NAMES[id]?.[0] ?? S.en.evItem?.[id] ?? id, wear: 'Wear', wearing: 'Wearing', buy: p => `Buy · ${p}`, own: 'Yours', shopT: 'Chalk corner', shopHint: 'First send of a problem: +5 coins. Every send after: +1. Coins are only ever earned on the rock.', short: 'Not enough coins', toGear: 'Open gear', empty: 'You have everything here', chalkCoin: 'chalk coins', none: 'Nothing for sale in this slot' },
  th: { gearT: 'ชุดปีน', coins: n => `${n} เหรียญชอล์ก`, slot: s => SLOTN[s][1], item: id => NAMES[id]?.[1] ?? S.th.evItem?.[id] ?? id, wear: 'ใส่', wearing: 'ใส่อยู่', buy: p => `ซื้อ · ${p}`, own: 'ของคุณ', shopT: 'มุมชอล์ก', shopHint: 'ผ่านโจทย์ครั้งแรก +5 เหรียญ ผ่านครั้งต่อไปครั้งละ +1 เหรียญได้จากบนหินเท่านั้น', short: 'เหรียญไม่พอ', toGear: 'เปิดชุดปีน', empty: 'คุณมีครบแล้ว', chalkCoin: 'เหรียญชอล์ก', none: 'ช่องนี้ไม่มีของขาย' },
};
UI.en.lookBtn = 'Change look'; UI.th.lookBtn = 'เปลี่ยนหน้าตา';   // CC1: opens the character creator (ui/creator.js)
for (const L of ['en', 'th']) for (const k in UI[L]) S[L]['n9_' + k] = UI[L][k];
const T = (k, ...a) => t('n9_' + k, ...a);
export const itemName = id => T('item', id), slotName = s => T('slot', s);
export function effectLine(it) {
  const F = FXT[document.documentElement.lang === 'th' ? 'th' : 'en'], ks = Object.keys(it.fx).filter(k => k !== 'col');
  if (!ks.length) return it.fx.col ? F.look : F.none;
  return ks.map(k => F[k](it.fx[k])).join(' · ') + (it.suit ? ` · ${F.suit(F.rock[it.suit])}` : '');
}

const CSS = `.n9b{position:fixed;inset:0;z-index:50;display:none;justify-content:flex-end;align-items:stretch;pointer-events:auto;touch-action:none;background:rgba(38,49,47,.14);padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) 16px}
.n9b .jc{width:min(100%,470px);height:100%;text-align:left}
.n9t{display:flex;align-items:center;gap:10px;margin:0 62px 6px 0;font-size:var(--fs-h);font-weight:800}.n9t .co{margin-left:auto;font-size:var(--fs-s);font-weight:700;background:#f2b441;border-radius:12px;padding:2px 10px}
.n9sw{display:flex;gap:6px;margin:0 0 8px}.n9sw i{width:22px;height:22px;border-radius:50%;border:2.5px solid #26312f;display:block}
.n9h{font-size:var(--fs-s);margin:0 0 10px;opacity:.85}
.n9s{margin:0 0 14px}.n9s b{font-size:var(--fs-b)}.n9s small{display:block;font-size:var(--fs-s);margin:2px 0 6px;line-height:1.35}
.n9o{display:flex;gap:8px;flex-wrap:wrap}.n9o button.sm{min-height:44px;font-size:var(--fs-s);padding:6px 12px}.n9o button[disabled]{opacity:.55}`;

// the frame: one panel at a time. `open(draw)` puts the card on screen and calls draw(body); close() hides it (Esc too)
let frame = null;
export function panel() {
  if (frame) return frame;
  const ui = document.getElementById('ui'); if (!document.getElementById('n9css')) { const st = document.createElement('style'); st.id = 'n9css'; st.textContent = CSS; document.head.appendChild(st); }
  const back = document.createElement('div'); back.className = 'n9b'; const card = document.createElement('div'); card.className = 'inked jc'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true');
  const body = document.createElement('div'); body.className = 'jin'; card.append(body); back.append(card); ui.appendChild(back);
  const x = pebble(card, 'closex', 3, () => t('close'), () => F.close()); x.dataset.k = 'x'; x.insertAdjacentHTML('beforeend', icon(ICONS.x));
  let draw = null, opener = null;
  const F = frame = {
    back, card, body, get open() { return back.style.display === 'flex'; },
    show(fn) {
      panels.claim('gear');   // N8: one panel at a time: the journal closes first, so it can never lie under this one (P2's bug)
      if (modes.uiOpen && !F.open) return false;   // something else holds the screen (a rest, a Look, the campfire)
      draw = fn; opener = document.activeElement; back.style.display = 'flex'; modes.uiOpen = true; ui.classList.add('card'); F.render(true); return true;
    },
    // (the buttons are inked once they are in the page: only then they have a size)
    render(first) { body.replaceChildren(); draw(body); inkEl(card, { r: 18, seed: 61 }); for (const b of body.querySelectorAll('button.sm')) inkEl(b, { r: 14, fill: b.dataset.fill, seed: +b.dataset.seed }); if (first) (body.querySelector('button') || x).focus(); },
    close() { if (!F.open) return; back.style.display = 'none'; modes.uiOpen = false; ui.classList.remove('card'); draw = null; if (opener?.isConnected && opener !== document.body) opener.focus(); },
  };
  panels.add('gear', F);
  addEventListener('keydown', e => { if (e.code === 'Escape' && F.open) { e.preventDefault(); e.stopPropagation(); F.close(); } }, true);
  back.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.target === back) F.close(); });
  onLang(() => { if (F.open) F.render(); });
  addEventListener('gear:change', () => { if (F.open) F.render(); });
  return F;
}
// HM2b/HM2c: an item that is only a colour (no effect) dressed the old figure: hidden in the gear panel and the shop while C.creator is off (what you own stays yours)
export const dressOnly = it => !C.creator && !!it.fx.col && Object.keys(it.fx).length === 1;
export const btn = (host, text, fill, seed, fn, k, dis = false) => {
  const b = document.createElement('button'); b.className = 'inked sm'; b.dataset.k = k; b.textContent = text; if (dis) b.disabled = true; b.dataset.fill = fill; b.dataset.seed = seed; host.append(b); if (fn) b.addEventListener('click', fn); return b;
};
// the coin line and the colours you wear (top, trousers, hat, shoes): a small look at the rig while the hero stands behind the panel
export function head(body, title) {
  const h = document.createElement('div'); h.className = 'n9t'; h.innerHTML = '<span></span><span class="co" data-k="coins"></span>'; h.children[0].textContent = title; h.children[1].textContent = T('coins', gear.coins); body.append(h);
  if (!C.creator) return;   // HM2b: the colours only dressed the old figure (the model has its own): no swatches while C.creator is off
  const sw = document.createElement('div'); sw.className = 'n9sw'; sw.dataset.k = 'rig';
  for (const s of ['top', 'pants', 'hat', 'shoes']) { const i = document.createElement('i'); i.style.background = gear.worn(s).fx.col; i.title = slotName(s); sw.append(i); } body.append(sw);
}

export function openGear() {
  const F = panel();
  return F.show(body => {
    head(body, T('gearT'));
    const lk = document.createElement('div'); lk.className = 'n9o'; lk.style.margin = '0 0 12px'; if (C.creator) body.append(lk);   // HM2: no "Change look" row while C.creator is off
    if (C.creator) btn(lk, T('lookBtn'), '#f2b441', 77, () => { F.close(); import('./creator.js').then(m => m.openCreator(gearApi.env)); }, 'chlook');   // CC1
    for (const s of SLOTS) {
      if (!C.creator && (s === 'top' || s === 'pants' || s === 'hat')) continue;   // HM2b: clothes are colour only: nothing to choose while the model wears its own (gear and its effects are untouched; C.creator = true brings the rows back)
      const w = gear.worn(s), row = document.createElement('div'); row.className = 'n9s'; row.dataset.slot = s;
      row.innerHTML = '<b></b><small></small><div class="n9o"></div>'; row.children[0].textContent = slotName(s); row.children[1].textContent = `${itemName(w.id)}: ${effectLine(w)}`;
      for (const it of ITEMS) if (it.slot === s && gear.owns(it.id) && (C.creator || !(it.fx.col && Object.keys(it.fx).length === 1 && (it.price || it.ev)))) btn(row.children[2], itemName(it.id) + (it.id === w.id ? ' ✓' : ''), it.id === w.id ? '#f2b441' : '#e9e2cf', 40 + ITEMS.indexOf(it), () => { gear.equip(it.id); F.render(); body.querySelector(`[data-k="eq-${it.id}"]`)?.focus(); }, 'eq-' + it.id);
      body.append(row);
    }
  });
}
export const gearApi = { open: openGear, close: () => frame?.close(), get isOpen() { return !!frame?.open; }, T, effectLine, itemName, byId };
