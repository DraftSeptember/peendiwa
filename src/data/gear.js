// N9 gear: eight slots, one small readable effect each. Names and effect lines are in ui/inventory.js (lazy: JS at start <= 320 KB); here only the numbers.
// fx keys: fric (+share of the rock's friction), last (+share on how long chalk lasts), crimp (+ share on the pump of crimps and pinches), smear (+share on the angle a smeared foot holds),
// tol (+m on the belay's good slack band), short (+share on the pump a short clip costs), pad (+share on the crash pad's size); col = the colour on the rig. suit: the rock it is made for (half effect elsewhere).
// (No import of char/rig.js here: it pulls `three` out of the start chunk, +3 KB gzip. init(OUTFITS) is given the rig's colours by ui/n9.js.)
// Brand names are made up (never real ones). Coins ("chalk coins") are earned only by sends; no real money.
import { C } from '../config.js';
import { load, save, getLook, setLook } from '../core/save.js';
import './stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)
// the save (peendiwa.v1): gear {coins, own: [ids], worn: {slot: id}} and sends {problemId: n}; read cleaned below. (Here, not in core/save.js: this stays out of the start chunk.)
const isObj = o => o && typeof o === 'object' && !Array.isArray(o), getGear = () => { const g = load().gear; return isObj(g) ? g : {}; };
const setGear = g => { const s = load(); s.gear = g; save(s); };
function recordSend(id) { const s = load(), m = isObj(s.sends) ? s.sends : {}, n = Number.isInteger(m[id]) && m[id] > 0 ? Math.min(999, m[id]) : 0; m[id] = Math.min(999, n + 1); s.sends = m; save(s); return n; }

export const SLOTS = ['chalk', 'shoes', 'rope', 'belay', 'pad', 'top', 'pants', 'hat'];
export const ITEMS = [
  ['ch0', 'chalk', 0, {}], ['dune', 'chalk', 14, { fric: 0.05 }], ['haul', 'chalk', 12, { last: 0.8 }],
  ['sh0', 'shoes', 0, { col: '#2f6f6a' }], ['edge', 'shoes', 22, { crimp: -0.16, col: '#c9553d' }, 'granite'], ['soft', 'shoes', 22, { smear: 0.25, col: '#7f5fb8' }, 'limestone'],
  ['rp0', 'rope', 0, {}], ['cord', 'rope', 18, { tol: 0.3 }],
  ['bd0', 'belay', 0, {}], ['brk', 'belay', 16, { short: -0.4 }],
  ['pd0', 'pad', 0, {}], ['foam', 'pad', 26, { pad: 0.3 }],
  ['t0', 'top', 0, { col: '#2fa3a0' }], ['t1', 'top', 8, { col: '#e8743b' }], ['t2', 'top', 10, { col: '#5f8f4e' }], ['t3', 'top', 8, { col: '#4a73c4' }],
  ['p0', 'pants', 0, { col: '#d9683c' }], ['p1', 'pants', 8, { col: '#d9b57a' }], ['p2', 'pants', 8, { col: '#34437a' }],
  ['h0', 'hat', 0, { col: '#f2b441' }], ['h1', 'hat', 6, { col: '#c0392b' }], ['h2', 'hat', 6, { col: '#7fae5a' }],
  // N13 event rewards (data/events.js): cosmetic only, never sold (the shop skips `ev`), given by gear.grant when an event's goal is met. A chalk item's col is the bag's colour.
  ['chR', 'chalk', 0, { col: '#e0607e' }, null, 'rally'], ['hS', 'hat', 0, { col: '#3fb0d9' }, null, 'dws'], ['t4', 'top', 0, { col: '#a94722' }, null, 'wall'], ['p3', 'pants', 0, { col: '#6b7f3a' }, null, 'trek'],
].map(([id, slot, price, fx, suit, ev]) => ({ id, slot, price, fx, suit, ev }));
export const byId = Object.fromEntries(ITEMS.map(i => [i.id, i]));
const DEF = Object.fromEntries(SLOTS.map(s => [s, ITEMS.find(i => i.slot === s).id])), ZERO = { fric: 0, last: 0, crimp: 0, smear: 0, tol: 0, short: 0, pad: 0 };
export const NOFX = Object.freeze({ ...ZERO });
export const rocks = {};   // zone id -> its rock (islandMain fills it from island.json): a problem's rock is its zone's
export const rockOf = b => rocks[b?.zone ?? b?.sector] ?? null;
export const COIN = [5, 1];   // a problem's first send, every send after

const COLK = { top: 'tc', pants: 'pc', hat: 'hk' };   // the look's free colour of each piece (data/look.js)
let st = null, OUTFITS = null, BAG0 = null;   // (BAG0: the rig's own chalk-bag colour, worn with a chalk item that has none)
function read() {   // whatever is saved, cleaned: coins a count, own = known ids (the free ones always), worn = an owned item of its own slot
  if (st) return st; const g = getGear(), own = new Set([...Object.values(DEF), ...(Array.isArray(g.own) ? g.own.filter(i => byId[i]) : [])]), worn = {};
  for (const s of SLOTS) { const w = g.worn?.[s]; worn[s] = byId[w]?.slot === s && own.has(w) ? w : DEF[s]; }
  return (st = { coins: Number.isFinite(g.coins) && g.coins > 0 ? Math.min(99999, Math.floor(g.coins)) : 0, own: [...own], worn });
}
const put = () => { setGear({ coins: st.coins, own: st.own, worn: st.worn }); dispatchEvent(new CustomEvent('gear:change')); };
export const gear = {
  get coins() { return read().coins; }, owns: id => read().own.includes(id), worn: slot => byId[read().worn[slot]],
  // the effects of what is worn, as numbers added to 1 (or to the base); rock = the rock of the problem (a shoe made for another rock gives half)
  fx(rock = null) {
    const o = { ...ZERO }, w = read().worn;
    for (const s of SLOTS) { const it = byId[w[s]], k = it.suit && rock && it.suit !== rock ? 0.5 : 1; for (const q in it.fx) if (q in o) o[q] += it.fx[q] * k; }
    return o;
  },
  // a send: coins; returns what it gave
  earn(id) { const n = COIN[recordSend(id) ? 1 : 0]; read().coins += n; put(); return n; },
  buy(id) { const it = byId[id], s = read(); if (!it || s.own.includes(id) || s.coins < it.price) return false; s.coins -= it.price; s.own.push(id); put(); return true; },
  grant(id) { const it = byId[id], s = read(); if (!it || s.own.includes(id)) return false; s.own.push(id); put(); return true; },   // N13: an event's reward (no coins)
  // CC1: wearing an item of top, trousers or hat takes back the free colour the creator put on that piece (look.tc / pc / hk), so the item's colour shows
  equip(id) { const it = byId[id], s = read(); if (!it || !s.own.includes(id)) return false; s.worn[it.slot] = id; const k = COLK[it.slot]; if (k && getLook()[k]) setLook({ ...getLook(), [k]: '' }); this.dress(); put(); return true; },
  // the colours on the rig: top, trousers, hat and the shoe upper (the NPCs were made before this and keep theirs)
  dress() { if (!OUTFITS) return; const w = read().worn, o = OUTFITS.hero, l = getLook(); o.top = l.tc || byId[w.top].fx.col; o.pants = l.pc || byId[w.pants].fx.col; o.hat = l.hk || byId[w.hat].fx.col; BAG0 ??= o.bag; o.bag = byId[w.chalk].fx.col ?? BAG0; C.shoes.upper = byId[w.shoes].fx.col; },
  init(outfits) { OUTFITS = outfits; read(); this.dress(); addEventListener('climb:complete', e => { if (!e.detail.nok) this.earn(e.detail.id); }); },
  reset() { st = null; },
};
export const gearFx = rock => gear.fx(rock);
