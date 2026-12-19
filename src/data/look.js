// CC1 the character's look: what you chose in the creator (ui/creator.js, a lazy chunk), kept in the save (core/save.js: look) and sent to a friend (net/protocol.js: hi.look).
// No imports: the node checks and net/protocol.js use this file too. Every field is a small whole number (an index into a list below) or a colour; cleanLook() puts a bad value back to the default,
// so a hand-edited save or a friend's message can never give the rig something it does not know.
// Nothing here is tied to a gender: the three bodies are only shapes (Body 1 / 2 / 3) and every top, trousers, hat and hairstyle fits all of them.
export const SKIN = ['#f3d2b3', '#e8b98f', '#d49a6a', '#b9805a', '#9a6a48', '#7d5236', '#5e3b27', '#46291c'];
export const HAIR = ['#26312f', '#141414', '#4a3020', '#8a4a2a', '#d6b25e', '#b0432d', '#bdbab2', '#3f6fb0'];
export const CLOTH = ['#2fa3a0', '#e8743b', '#5f8f4e', '#4a73c4', '#f2b441', '#c0392b', '#e0607e', '#7a5cc7', '#f4ecd8', '#3a4240'];   // the free colours of a top, trousers or hat
// how many of each (the creator and the rig read these): body shapes, hairstyles (0 bald, 1 messy short, 2 buzz, 3 long, 4 ponytail, 5 bun, 6 curly), eyes, brows, tops (0 tee, 1 tank, 2 hoodie, 3 shirt), trousers (0 climbing, 1 shorts, 2 leggings), hats (0 none, 1 beanie, 2 wide brim, 3 cap)
export const N = { b: 3, sk: SKIN.length, hs: 7, hc: HAIR.length, ey: 4, br: 4, tp: 4, pn: 3, ht: 4 };
export const KEYS = Object.keys(N), COLS = ['tc', 'pc', 'hk'];   // tc, pc, hk: top, trousers and hat colour; '' = the colour of the shop item you wear
export const DEFAULT_LOOK = Object.freeze({ b: 0, sk: 3, hs: 1, hc: 0, ey: 0, br: 0, tp: 0, pn: 0, ht: 2, tc: '', pc: '', hk: '' });   // the hero as it was before the creator
const HEX = /^#[0-9a-f]{6}$/;
const idx = (v, n, d) => (Number.isInteger(v) && v >= 0 && v < n ? v : d);
export function cleanLook(x) {
  const o = x && typeof x === 'object' && !Array.isArray(x) ? x : {}, r = {};
  for (const k of KEYS) r[k] = idx(o[k], N[k], DEFAULT_LOOK[k]);
  for (const k of COLS) r[k] = typeof o[k] === 'string' && HEX.test(o[k]) ? o[k] : '';
  return r;
}
// lay a look on an outfit (the rig's {skin, top, pants, hat, bag, hair, ...}): skin, hair and the style numbers; `lk` is one object that stays the same, so every copy of the outfit shares it
const LK = ['b', 'hs', 'ey', 'br', 'tp', 'pn', 'ht'];
export function applyLook(o, look) {
  o.skin = SKIN[look.sk]; o.hair = HAIR[look.hc]; const q = (o.lk ??= {}); for (const k of LK) q[k] = look[k];
  return o;
}
