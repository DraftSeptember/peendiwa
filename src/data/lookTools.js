// CC1 helpers only the lazy chunks use (the creator, the friend line); data/look.js is in the start chunk and stays as small as it can.
import { N, KEYS, COLS, CLOTH, DEFAULT_LOOK, cleanLook, applyLook } from './look.js';
// a random look from the curated lists only (every pick is a good one); `rnd` gives 0..1
export function randomLook(rnd = Math.random) {
  const r = { ...DEFAULT_LOOK }; for (const k of KEYS) r[k] = Math.min(N[k] - 1, Math.floor(rnd() * N[k]));
  for (const k of COLS) r[k] = CLOTH[Math.min(CLOTH.length - 1, Math.floor(rnd() * CLOTH.length))];
  return r;
}
// the keys a copy of the hero's outfit must follow while the creator is open
export const OUTFIT_KEYS = ['skin', 'hair', 'top', 'pants', 'hat', 'bag', 'lk'];
export const syncOutfit = (dst, src) => { for (const k of OUTFIT_KEYS) dst[k] = src[k]; return dst; };
// what a friend sees of you: the look with the colours settled (a '' colour is the one you wear): every field is a number or a #rrggbb colour
export function wireLook(look, worn) {
  const r = { ...cleanLook(look) }; r.tc = r.tc || worn.top; r.pc = r.pc || worn.pants; r.hk = r.hk || worn.hat; return cleanLook(r);
}
// a full outfit for a drawn friend from a (cleaned) look
export function outfitOf(look, base) {
  const o = { ...base, top: look.tc || base.top, pants: look.pc || base.pants, hat: look.hk || base.hat }; return applyLook(o, look);
}
