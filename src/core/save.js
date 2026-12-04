import { C } from '../config.js';
const KEY = 'peendiwa.v1';
const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
// Always returns a plain object, whatever is (or is not) in localStorage.
export function load() { try { const d = JSON.parse(localStorage.getItem(KEY)); return isObj(d) ? d : {}; } catch { return {}; } }
export function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ } }
// G3 journal data: ticks {problemId: 'YYYY-MM-DD'}, attempts {problemId: n}. Safe against hand-edited / corrupt values.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const getTicks = () => { const t = load().ticks; return isObj(t) ? t : {}; };
export const getAttempts = () => { const a = load().attempts; return isObj(a) ? a : {}; };
export function recordAttempt(id) { const s = load(), a = isObj(s.attempts) ? s.attempts : {}; a[id] = (Number(a[id]) || 0) + 1; s.attempts = a; save(s); }
// G13: mastery {problemOrBoulderId: {holdIndex: attempts in which it was gripped}}, tickMarks {id: [{h: holdIndex} | {u, y}]} (face coords). Corrupt values read as empty.
const count = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(999, Math.floor(v)) : 0);
export function getMastery(id) {
  const m = load().mastery, r = isObj(m) && isObj(m[id]) ? m[id] : {}, out = {};
  for (const k in r) if (/^\d+$/.test(k) && count(r[k])) out[k] = count(r[k]);
  return out;
}
export function recordMastery(id, holds) {
  const s = load(), m = isObj(s.mastery) ? s.mastery : {}, r = getMastery(id);
  for (const i of holds) r[i] = (r[i] || 0) + 1; m[id] = r; s.mastery = m; save(s);
}
const isTick = t => isObj(t) && (Number.isInteger(t.h) ? t.h >= 0 : Number.isFinite(t.u) && Number.isFinite(t.y));
export function getTickMarks(id) {
  const m = load().tickMarks, l = isObj(m) && Array.isArray(m[id]) ? m[id] : [];
  return l.filter(isTick).slice(0, C.climb.mastery.ticks).map(t => (Number.isInteger(t.h) ? { h: t.h } : { u: t.u, y: t.y }));
}
export function setTickMarks(id, list) { const s = load(), m = isObj(s.tickMarks) ? s.tickMarks : {}; m[id] = list.slice(0, C.climb.mastery.ticks); s.tickMarks = m; save(s); }
// tier of hold i: 0 Unknown, 1 Familiar, 2 Dialed-in. G15a: route reading lowers the attempts needed by `cut` (never below 1); climb/progress.js registers it.
let tierCut = () => 0;
export const setTierCut = f => { tierCut = f; };
export const tierAt = (base, cut = tierCut()) => Math.max(1, base - cut);
export function holdTiers(id, n) {
  const M = C.climb.mastery, r = getMastery(id), ticked = new Set(getTickMarks(id).map(t => t.h)), d = tierAt(M.dialed), f = tierAt(M.familiar);
  return Array.from({ length: n }, (_, i) => (ticked.has(i) || (r[i] || 0) >= d ? 2 : (r[i] || 0) >= f ? 1 : 0));
}
// G15a progress {xp: {finger, endurance, flex, read}, callus, day: {date, pops, grips, sessions}}. Anything missing or corrupt reads as fresh.
export const ATTRS = ['finger', 'endurance', 'flex', 'read'];
export { today };
const amount = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(1e6, v) : 0);
export function getProgress() {
  const raw = load().progress, p = isObj(raw) ? raw : {}, x = isObj(p.xp) ? p.xp : {}, d = isObj(p.day) ? p.day : {};
  return { xp: Object.fromEntries(ATTRS.map(k => [k, amount(x[k])])), callus: Math.min(C.climb.train.callusMax, count(p.callus)),
    day: { date: typeof d.date === 'string' ? d.date : '', pops: count(d.pops), grips: count(d.grips), sessions: count(d.sessions) } };
}
export function setProgress(p) { const s = load(); s.progress = p; save(s); }
// G6b location: `sector` = where you were last ('hub' or a sector id), `genVersion` = generator version those sector ids belong to
export const getSector = () => load().sector;
export function setSector(id) { const s = load(); s.sector = id; s.genVersion = C.world.genVersion; save(s); }
// G4 language: 'en' | 'th' | null (not chosen yet)
export const getLang = () => { const l = load().lang; return l === 'en' || l === 'th' ? l : null; };
export function setSavedLang(l) { const s = load(); s.lang = l; save(s); }
export function recordTick(id) { const s = load(), t = isObj(s.ticks) ? s.ticks : {}; if (!t[id]) t[id] = today(); s.ticks = t; save(s); }
