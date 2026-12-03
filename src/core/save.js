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
// G6b location: `sector` = where you were last ('hub' or a sector id), `genVersion` = generator version those sector ids belong to
export const getSector = () => load().sector;
export function setSector(id) { const s = load(); s.sector = id; s.genVersion = C.world.genVersion; save(s); }
// G4 language: 'en' | 'th' | null (not chosen yet)
export const getLang = () => { const l = load().lang; return l === 'en' || l === 'th' ? l : null; };
export function setSavedLang(l) { const s = load(); s.lang = l; save(s); }
export function recordTick(id) { const s = load(), t = isObj(s.ticks) ? s.ticks : {}; if (!t[id]) t[id] = today(); s.ticks = t; save(s); }
