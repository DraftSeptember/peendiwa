// N6: My Camp, the player's own small zone `home` (island.json, south of Basecamp): a tent to rest in, a sign, three logs round a fire pit, a pile of wood.
// The tent, the sign and the logs are one mesh (world/campProps.js, one draw call). The fire (campfire.js), the decorations (placer.js) and the buttons (ui/campHud.js) are a lazy chunk, loaded when the game is idle.
// This file is in the start chunk because the zone's ground style has to exist before islandMain builds the ground; keep it small.
import * as THREE from 'three';
import { HOME, L } from './campLayout.js';
import { STYLE } from './islandField.js';
import { groundHeight } from './terrain.js';
import { makeBubble } from '../ui/bubble.js';
import { t, onLang, lang } from '../data/lang.js';
import { getCamp, setCamp, getProgress, setProgress, today, setBelayTired } from '../core/save.js';
import { clock, rest as nextSlot, SLOTS } from './conditions.js';

STYLE.home = { ...STYLE.camp, tufts: 650, flowers: 90, pebbles: 90 };   // a grassy clearing like Basecamp's (a zone with no style would get the sand of Azure)

export { HOME, L };

// ---- the camp
export function createMyCamp(env) {
  const { group, hero, camera, modes, input, veil, colliders, journal, live, debug = false } = env;
  const api = { HOME, L, own: new Set(), fire: null, placer: null, hud: null, near: { door: false, fire: false, seat: -1, home: false }, restT: -1, busy: false };
  const sign = makeBubble('', { seed: 61 }); sign.el.classList.add('gatelb'); const signAt = new THREE.Vector3(L.sign[0], groundHeight(L.sign[0], L.sign[1]) + 2.2, L.sign[1]);
  const signText = () => `<div class="t1">${t('campSign')}</div>`; onLang(() => { if (sign.visible) sign.set(signText()); });
  const d2 = (x, z) => Math.hypot(hero.s.x - x, hero.s.z - z);
  const free = () => modes.mode === 'walk' && !modes.uiOpen;
  api.toast = m => api.hud?.toast(m);

  // resting: the screen fades, the day moves on one slot, the day's wear is gone (pumped-out pops, crimp grips, training sessions), Nok is rested, and it is saved
  const R = { t: 1.7, range: 2.8 };
  api.canRest = () => live() && free() && !api.fire?.sitting && !api.placer?.on && d2(L.door[0], L.door[1]) < R.range;
  api.rest = () => { if (api.restT >= 0 || !api.canRest()) return false; api.restT = 0; api.own.add('rest'); modes.uiOpen = true; api.done = false; return true; };
  function sleep() {
    nextSlot();
    const p = getProgress(); p.day = { date: today(), pops: 0, grips: 0, sessions: 0 }; setProgress(p);
    setBelayTired(false);
    const c = setCamp(c => { c.rests++; });
    hero.teleport(L.door[0] + 0.4, L.door[1], Math.PI / 2);
    const slot = t('slot')[SLOTS[clock.slot]]; api.lastRest = { rests: c.rests, slot: SLOTS[clock.slot], at: Date.now() };
    api.toast(t('campRested', lang === 'th' ? slot : slot.toLowerCase()));
  }

  // lazy part: the fire, the placer and the buttons
  let ld = null;
  api.ready = () => (ld ||= import('./campLazy.js').then(m => {
    m.buildCamp(group, colliders); api.fire = m.createCampfire({ ...env, camp: api }); api.placer = m.createPlacer({ ...env, camp: api }); api.hud = m.createCampHud(api, env); return api;
  }));
  if (!debug) (cb => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 2500)))(() => api.ready());   // with ?debug the checks call camp.ready() themselves, so the load never lands inside another check's timing

  api.update = function (dt, t0) {
    const on = live();
    if (api.restT >= 0) {
      api.restT += dt; const k = api.restT / R.t; veil.style.opacity = Math.max(0, Math.min(1, (0.5 - Math.abs(k - 0.5)) * 2.5));
      if (!api.done && k >= 0.5) { api.done = true; sleep(); }
      if (k >= 1) { api.restT = -1; veil.style.opacity = 0; api.own.delete('rest'); modes.uiOpen = journal.open || journal.sent || api.own.size > 0; }
    }
    const show = on && !!api.hud && free() && d2(L.sign[0], L.sign[1]) < 12;
    if (show) { sign.set(signText()); sign.show(true); sign.place(signAt, camera); } else sign.show(false);
    const N = api.near; N.home = on && hero.s.x > L.rect[0] && hero.s.x < L.rect[2] && hero.s.z > L.rect[1] && hero.s.z < L.rect[3];
    N.door = on && d2(L.door[0], L.door[1]) < R.range; N.fire = on && d2(L.fire[0], L.fire[1]) < 3.6; N.seat = -1;
    if (on) { let bd = 2.4; L.seats.forEach((s, i) => { const d = d2(s.x, s.z); if (d < bd) { bd = d; N.seat = i; } }); }
    if (on) { api.fire?.update(dt, t0); api.placer?.update(dt); }
    api.hud?.update(dt, on);
    // a camp activity (resting, sitting, roasting) keeps the walk input off; closing the journal must not hand it back
    if (api.own.size && !journal.open && !journal.sent) modes.uiOpen = true;
  };
  return api;
}
