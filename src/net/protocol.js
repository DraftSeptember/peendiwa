// M1 part 2: what goes between the two players, and the only door in: whatever the other machine sends is untrusted. clean(d) gives back a new object built field by field from
// values of the right type inside their range, or null. Nothing of `d` itself is kept, so no extra key, no HTML and no huge string gets further than here.
// (Imports only data/look.js, which has none itself: the node checks and the dev relay use this file too.)
import { cleanLook } from '../data/look.js';
export const NAME_MAX = 16, POSE_N = 45, CODE_LEN = 5, CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // no I, L, O, 0, 1: read out loud without a mistake
export const MODES = ['walk', 'climb', 'belay', 'other'], PHASES = ['start', 'climb', 'catch', 'lower', 'end'], STEPS = ['tie', 'climb', 'catch', 'hang', 'top', 'lower', 'untie', 'done'];

const obj = x => typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x, lo, hi) => (typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi ? x : null);
const int = (x, lo, hi) => (Number.isInteger(x) && x >= lo && x <= hi ? x : null);
const one = (x, list) => (list.includes(x) ? x : null);
const bool = x => (typeof x === 'boolean' ? x : null);
const route = x => (x === '' || (typeof x === 'string' && x.length <= 16 && /^[a-z0-9-]+$/.test(x)) ? x : null);
const all = o => (Object.values(o).includes(null) ? null : o);

// a name is shown with textContent only; control and direction characters go, 16 characters at most
export function cleanName(x) {
  if (typeof x !== 'string') return '';
  return Array.from(x.slice(0, 200).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '').trim()).slice(0, NAME_MAX).join('').trim();
}
export const cleanCode = x => { const s = typeof x === 'string' ? x.trim().toUpperCase() : ''; return s.length === CODE_LEN && [...s].every(c => CODE_ABC.includes(c)) ? s : ''; };

// 15 joints as whole centimetres, x y z each; every joint within 4 m of the hips (joint 3)
function pose(p) {
  if (!Array.isArray(p) || p.length !== POSE_N) return null;
  for (let i = 0; i < POSE_N; i++) if (int(p[i], -100000, 100000) === null) return null;
  for (let i = 0; i < POSE_N; i++) if (Math.abs(p[i] - p[9 + (i % 3)]) > 400) return null;
  return p.slice();
}
// the climber's side of a belay
function climber(c) {
  if (!obj(c) || !Array.isArray(c.cl) || c.cl.length > 40 || c.cl.some(i => int(i, 0, 39) === null)) return null;
  let f = null; if (c.f !== null) { if (!obj(c.f)) return null; f = all({ t0: num(c.f.t0, 0, 1e14), y0: num(c.f.y0, -100, 500), rest: num(c.f.rest, -100, 500) }); if (!f) return null; }
  const o = all({ ph: one(c.ph, PHASES), wc: int(c.wc, -1, 39), ck: one(c.ck, ['L', 'R', '']), hg: bool(c.hg), sn: bool(c.sn), fn: int(c.fn, 0, 9999), ta: int(c.ta, 0, 9999), la: int(c.la, 0, 9999) });
  return o && { ...o, cl: c.cl.slice(), f };
}
// the belayer's side: the rope
function belayer(b) {
  if (!obj(b)) return null;
  return all({ st: one(b.st, STEPS), sl: num(b.sl, -20, 20), sp: num(b.sp, 0, 10), br: bool(b.br), tk: bool(b.tk), lw: bool(b.lw), sf: int(b.sf, 0, 9999), rn: int(b.rn, 0, 9999) });
}

export function clean(d) {
  if (!obj(d)) return null;
  if (d.k === 'hi') { const name = cleanName(d.name); return name ? { k: 'hi', name, re: d.re === true, look: obj(d.look) ? cleanLook(d.look) : null } : null; }   // CC1: their look, every field back to its default when out of range; none sent = null
  if (d.k === 'bye') return { k: 'bye' };
  if (d.k === 'ping') { const t0 = num(d.t0, 0, 1e14); return t0 === null ? null : { k: 'ping', t0 }; }
  if (d.k === 'pong') { const o = all({ t0: num(d.t0, 0, 1e14), t1: num(d.t1, 0, 1e14) }); return o && { k: 'pong', ...o }; }
  if (d.k !== 's') return null;
  const o = all({ t: num(d.t, 0, 1e14), n: int(d.n, 0, 1e9), m: one(d.m, MODES), r: route(d.r), p: pose(d.p) });
  if (!o) return null;
  let c = null, b = null;
  if (d.c !== null) { c = climber(d.c); if (!c) return null; }
  if (d.b !== null) { b = belayer(d.b); if (!b) return null; }
  return { k: 's', ...o, c, b };
}
