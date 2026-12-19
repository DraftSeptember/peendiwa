// N9 gear, the inventory and the camp shop: everything that is not a number the climb reads lives in this lazy chunk (JS at start <= 320 KB gzip), loaded as the island starts (a moment after the first frame).
// It puts the numbers behind climb/gearHook.js, dresses the rig, and makes the pebble under the music one and the I key (the gear panel), and the shop at the camp's gear hut (rest.shop; the Blender island has it) when you come near.
import { modes } from '../core/modes.js';
import { S } from '../data/strings.js';
import { t } from '../data/lang.js';
import { pebble, icon } from './buttons.js';
import { dock } from './theme.js';
import { panels } from './panels.js';
import { gear, rocks, rockOf } from '../data/gear.js';
import { hook } from '../climb/gearHook.js';
import { openGear, gearApi } from './inventory.js';
import { createShop } from './shop.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

Object.assign(S.en, { gearBtn: 'Gear', shopBtn: 'Shop' }); Object.assign(S.th, { gearBtn: 'ชุดปีน', shopBtn: 'ร้านค้า' });

// a bigger crash pad: the pad's own box (the floor and the landing use it) and a copy of the pad, a hair higher and scaled, drawn over it (the pads of a zone are merged into one mesh: that one cannot be scaled). No `three` import in this chunk:
// that would pull three out of the start chunk (+3 KB gzip), so the copy is made from the pad's own mesh.
function padScale(w, k) {
  const p = w.pad; if (w.b.lead || w.b.dws || !p) return; p.base ??= [p.hw, p.hd]; if (p.k === k || (!p.k && k === 1)) return; p.k = k;
  if (!p.ext && k > 1) {
    const m = p.mesh, g = m.geometry.clone(), baked = !m.parent;   // baked: a zone's pad was taken out of its group, its geometry already in the group's space
    p.ext = new m.constructor(g, m.material); p.ext.castShadow = true;
    if (baked) { g.translate(-p.x, 0, -p.z); p.ext.position.set(p.x, 0.012, p.z); } else { p.ext.position.copy(m.position); p.ext.position.y += 0.012; p.ext.rotation.copy(m.rotation); }
    w.group.add(p.ext);
  }
  if (p.ext) { p.ext.visible = k > 1; p.ext.scale.set(k, 1, k); }
  p.hw = p.base[0] * k; p.hd = p.base[1] * k;
}

export function init({ D, zones, live, hero, camera, input, can, OUTFITS, makeBubble, groundHeight }) {
  gearApi.env = arguments[0]; gear.init(OUTFITS); for (const z of D.zones) rocks[z.id] = z.rock;
  hook.fx = gear.fx.bind(gear); hook.rock = rockOf; hook.pad = padScale;
  const N = {
    gear, stall: D.zones.find(z => z.id === 'camp').rest.shop, shop: null, busy: false,
    toggle() { if (gearApi.isOpen) gearApi.close(); else { if (panels.open === 'journal') panels.claim('gear'); if (can()) openGear(); } },   // N8: from the journal, I swaps to the gear panel
    tick() {   // the shop is made when the camp is shown and you are near it
      const Z = zones.get('camp');
      if (!N.shop && live.has(Z) && Math.hypot(hero.s.x - N.stall[0], hero.s.z - N.stall[1]) < 60) N.shop = createShop({ pos: N.stall, isLive: () => live.has(Z), hero, camera, input, makeBubble, groundHeight });
      N.shop?.update();
    },
  };
  const p = dock(pebble(document.getElementById('ui'), 'wpeb', 21, () => t('gearBtn'), () => N.toggle(), 'I'), 'tr', 2);   // N8: second in the top-right corner, under the journal
  p.insertAdjacentHTML('beforeend', icon('<path d="M8 4L3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-1 2-3 2-4 2S9 6 8 4z"/>'));
  input.on('key', c => { if (c === 'KeyI') N.toggle(); });
  return N;
}
