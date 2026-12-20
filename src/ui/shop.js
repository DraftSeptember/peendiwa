// N9 the shop: the gear hut at the camp (island.json camp.rest.shop; the Blender island already has it) with the pill "Shop" (E). You buy gear with chalk coins, the ones the rock gives: +5 for the first send of a problem, +1 for every send after.
// No real money, ever. A lazy chunk (JS at start <= 320 KB gzip): the pill and the panel come when you walk near the camp.
import { modes } from '../core/modes.js';
import { t, onLang } from '../data/lang.js';
import { gear, ITEMS, SLOTS } from '../data/gear.js';
import { panel, btn, head, itemName, slotName, effectLine, openGear, gearApi, dressOnly } from './inventory.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

const T = gearApi.T, HUT = 5.9, REACH = 3.3;   // the gazebo of the Blender island stands at rest.shop, 7.4 m wide (F2: you walk in under its roof to the counter): the pill shows within HUT + REACH of its centre

export function createShop({ pos, isLive, hero, camera, input, makeBubble, groundHeight }) {   // (makeBubble and groundHeight come from the island: modules that import `three` stay out of this chunk)
  const gy = groundHeight(pos[0], pos[1]), V = new camera.position.constructor();   // (a Vector3: no `three` import in the lazy chunk)
  const open = () => openShop(), pill = makeBubble('', { fill: '#f2b441', onClick: () => open(), seed: 87 }); pill.el.classList.add('shoppill');
  const setPill = () => pill.set(`<div class="t1">${t('shopBtn')}${document.documentElement.dataset.kb ? '<span class="key" data-key="E"></span>' : ''}</div>`);   // N8: the cap is drawn by CSS (data-kb is set now), so the pill's text stays its name
  const near = () => isLive() && modes.mode === 'walk' && !modes.uiOpen && Math.hypot(hero.s.x - pos[0], hero.s.z - pos[1]) < HUT + REACH;
  onLang(setPill); setPill();
  input.on('key', c => { if (c === 'KeyE' && near() && !hero.s.busy && pill.visible) open(); });
  function openShop() {
    const F = panel();
    return F.show(body => {
      head(body, T('shopT'));
      const hint = document.createElement('div'); hint.className = 'n9h'; hint.textContent = T('shopHint'); body.append(hint);
      let any = false;
      for (const s of SLOTS) {
        const list = ITEMS.filter(i => i.slot === s && !i.ev && !gear.owns(i.id) && !dressOnly(i));   // HM2c: colour-only clothes are not on sale while C.creator is off; a slot with nothing left shows no row
        if (!list.length) continue; any = true;
        const row = document.createElement('div'); row.className = 'n9s'; row.dataset.slot = s; row.innerHTML = '<b></b><div class="n9o"></div>'; row.children[0].textContent = slotName(s);
        for (const it of list) {
          const card = document.createElement('div'); card.style.cssText = 'display:flex;flex-direction:column;gap:3px;margin:0 0 8px;width:100%'; const small = document.createElement('small'); small.textContent = `${itemName(it.id)}: ${effectLine(it)}`;
          const ok = gear.coins >= it.price; const wrap = document.createElement('div'); wrap.className = 'n9o'; card.append(small, wrap);
          btn(wrap, ok ? T('buy', it.price) : `${T('buy', it.price)} · ${T('short')}`, ok ? '#f2b441' : '#e9e2cf', 60 + ITEMS.indexOf(it), ok ? () => { if (gear.buy(it.id)) { F.render(); body.querySelector('[data-k="gear"]')?.focus(); } } : null, 'buy-' + it.id, !ok);
          row.append(card);
        }
        body.append(row);
      }
      if (!any) { const e = document.createElement('div'); e.className = 'n9h'; e.textContent = T('empty'); body.append(e); }
      const go = document.createElement('div'); go.className = 'n9o'; body.append(go); btn(go, T('toGear'), '#e9e2cf', 79, () => { F.close(); openGear(); }, 'gear');
    });
  }
  return {
    pill, open: openShop, get near() { return near(); },
    update() { const on = near(); pill.show(on); if (on) { setPill(); V.set(pos[0], gy + HUT + 0.6, pos[1]); pill.place(V, camera); } },
  };
}
