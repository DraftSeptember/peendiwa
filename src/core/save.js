import { C } from '../config.js';
import { cleanLook } from '../data/look.js';
import { cleanName } from '../net/protocol.js';
const KEY = 'peendiwa.v1';
const isObj = o => o && typeof o === 'object' && !Array.isArray(o);
// Always returns a plain object, whatever is (or is not) in localStorage.
// S1: a browser that refuses storage (blocked cookies, a sandboxed frame) keeps the save in `mem` for this visit only: nothing is saved, and what you did still counts until you leave.
let mem = null;
export function load() { try { const d = JSON.parse(mem ?? localStorage.getItem(KEY)); return isObj(d) ? d : {}; } catch { return {}; } }
export function save(d) { let s; try { s = JSON.stringify(d); } catch { return; } try { localStorage.setItem(KEY, s); mem = null; } catch { mem = s; } }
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
// stage of hold i (G13c): 0 never found, 1 found, 2 Familiar, 3 Dialed-in. G15a: route reading lowers the attempts needed by `cut` (never below 1); climb/progress.js registers it.
let tierCut = () => 0;
export const setTierCut = f => { tierCut = f; };
export const tierAt = (base, cut = tierCut()) => Math.max(1, base - cut);
export function holdTiers(id, n) {
  const M = C.climb.mastery, r = getMastery(id), ticked = new Set(getTickMarks(id).map(t => t.h)), d = tierAt(M.dialed), f = tierAt(M.familiar);
  return Array.from({ length: n }, (_, i) => (ticked.has(i) || (r[i] || 0) >= d ? 3 : (r[i] || 0) >= f ? 2 : r[i] ? 1 : 0));
}
// G13c route knowledge: beta {id: {n: top-outs, line: [hold indices of the first top-out, in order of first use], help: [holds the stuck help pointed at]}}. Corrupt values read as none.
const idxList = v => (Array.isArray(v) ? [...new Set(v.filter(i => Number.isInteger(i) && i >= 0 && i < 200))].slice(0, 64) : []);
export function getBeta(id) {
  const m = load().beta, r = isObj(m) && isObj(m[id]) ? m[id] : {}, line = idxList(r.line);
  return { n: line.length > 1 ? count(r.n) : 0, line, help: idxList(r.help) };
}
function setBeta(id, f) { const s = load(), m = isObj(s.beta) ? s.beta : {}, r = getBeta(id); f(r); m[id] = r; s.beta = m; save(s); }
export const recordTop = (id, line) => setBeta(id, r => { if (!r.n || r.line.some(i => i > Math.max(...line))) { r.line = idxList(line); r.n = 1; } else r.n = Math.min(999, r.n + 1); });   // a stored line naming holds the route lacks is replaced
export const recordHelp = (id, i) => setBeta(id, r => { if (!r.help.includes(i)) r.help.push(i); });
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
// P1 projects: proj {id: {tries (from the ground), hp (best hand-grip height, face y; 0 = none), date (of that best), fresh (the topo has not shown it yet), days [[date, best y that day]], worked (section tries), secs: {done: [dialed section indices], link: [k = sections k and k+1 done in one go]}}}. Missing or corrupt reads as none.
const secList = v => (Array.isArray(v) ? [...new Set(v.filter(i => Number.isInteger(i) && i >= 0 && i < C.climb.proj.maxSecs))].sort((a, b) => a - b) : []);
const height = v => (typeof v === 'number' && v > 0 && v < 100 ? v : 0);
export function getProj(id) {
  const m = load().proj, r = isObj(m) && isObj(m[id]) ? m[id] : {}, x = isObj(r.secs) ? r.secs : {};
  return { tries: count(r.tries), hp: height(r.hp), date: typeof r.date === 'string' ? r.date : '', fresh: r.fresh === true, worked: count(r.worked),
    days: Array.isArray(r.days) ? r.days.filter(d => Array.isArray(d) && typeof d[0] === 'string' && height(d[1])).slice(-C.climb.proj.days) : [],
    secs: { done: secList(x.done), link: secList(x.link) } };
}
export function updateProj(id, f) { const s = load(), m = isObj(s.proj) ? s.proj : {}, r = getProj(id); f(r); m[id] = r; s.proj = m; save(s); return r; }
// G6b location: `sector` = where you were last ('hub' or a sector id), `genVersion` = generator version those sector ids belong to
export const getSector = () => load().sector;
export function setSector(id) { const s = load(); s.sector = id; s.genVersion = C.world.genVersion; save(s); }
// G4 language: 'en' | 'th' | null (not chosen yet)
export const getLang = () => { const l = load().lang; return l === 'en' || l === 'th' ? l : null; };
export function setSavedLang(l) { const s = load(); s.lang = l; save(s); }
// B1 belaying Nok: belays {id: {n: belays on this line, good: clips given in time, short: short-ropes, soft, hard: catches, rate: 'great' | 'ok' | 'scary' (B1c), date}} (the last belay's counts). Missing or corrupt reads as none.
// B1c: belayTired {day, slot}: she is done belaying for that slot of the in-game clock (a Scary belay).
export function getBelay(id) {
  const m = load().belays, r = isObj(m) && isObj(m[id]) ? m[id] : {};
  return { n: count(r.n), good: count(r.good), short: count(r.short), soft: count(r.soft), hard: count(r.hard), rate: ['great', 'ok', 'scary'].includes(r.rate) ? r.rate : '', star: r.star === true, date: typeof r.date === 'string' ? r.date : '' };
}
export function recordBelay(id, { good, short, soft, hard }, rate = '', star = false) { const s = load(), m = isObj(s.belays) ? s.belays : {}; m[id] = { n: getBelay(id).n + 1, good, short, soft, hard, rate, star, date: today() }; s.belays = m; save(s); }
// B1d: belayPrompts: the quick-time key caps and the ring by Nok while you belay (default on). A Great belay with them off earns a star in the journal note (belays[id].star).
export const getPrompts = () => load().belayPrompts !== false;
export function setPrompts(v) { const s = load(); s.belayPrompts = !!v; save(s); }
export function setBelayTired(on) { const s = load(), c = getCond(); if (on) s.belayTired = { day: c ? c.day : -1, slot: c ? c.slot : -1 }; else delete s.belayTired; save(s); }
export function isBelayTired() { const t = load().belayTired, c = getCond(); return isObj(t) && t.day === (c ? c.day : -1) && t.slot === (c ? c.slot : -1); }
// a hold Nok used is a hold you have seen: stage 1 on that line (G13c), never more than that
export function recordSeen(id, i) { if (getMastery(id)[i]) return false; recordMastery(id, [i]); return true; }
// L1 lead ticks: lead {id: {style: 'onsight' | 'flash' | 'redpoint', date, looked}}. A clean ascent (no fall, no take) on the first try is an onsight, or a flash with beta (looked at it, chalk ticks);
// a clean one after earlier tries is a redpoint. A send with rests on the rope gets no style yet. The first style earned is kept. Corrupt values read as none.
export const LEAD_STYLES = ['onsight', 'flash', 'redpoint'];
export function getLead(id) {
  const m = load().lead, r = isObj(m) && isObj(m[id]) ? m[id] : {};
  return { style: LEAD_STYLES.includes(r.style) ? r.style : null, date: typeof r.date === 'string' ? r.date : '', looked: r.looked === true };
}
function setLead(id, r) { const s = load(), m = isObj(s.lead) ? s.lead : {}; m[id] = r; s.lead = m; save(s); }
export function recordLook(id) { setLead(id, { ...getLead(id), looked: true }); }
export function recordLead(id, { clean, first, looked }) {
  const r = getLead(id); if (!clean) return null;
  const style = first ? (looked ? 'flash' : 'onsight') : 'redpoint'; if (!r.style) setLead(id, { ...r, style, date: today() }); return style;
}
export const getClipMode = () => (load().clipMode === 'manual' ? 'manual' : 'easy');
export function setClipMode(v) { const s = load(); s.clipMode = v === 'manual' ? 'manual' : 'easy'; save(s); }
// G14c grab-point rings: shown on the first K.limbs.ringClimbs climbs; the journal setting keeps them
export const getKeepRings = () => load().keepRings === true;
export function setKeepRings(v) { const s = load(); s.keepRings = !!v; save(s); }
// PERF1: the full-resolution picture on a touch screen (config render)
export const getSharp = () => load().sharp === true;
export function setSharp(v) { const s = load(); s.sharp = !!v; save(s); }
export function ringClimb() { const s = load(), n = count(s.ringClimbs); s.ringClimbs = Math.min(999, n + 1); save(s); return s.keepRings === true || n < C.climb.limbs.ringClimbs; }
// W1: where the in-game clock stands: cond {day, slot 0 morning / 1 afternoon / 2 evening}; null = none yet or corrupt
export function getCond() { const c = load().cond; return isObj(c) && Number.isInteger(c.day) && c.day >= 0 && c.day < 1e5 && [0, 1, 2].includes(c.slot) ? { day: c.day, slot: c.slot } : null; }
export function setCond({ day, slot }) { const s = load(); s.cond = { day, slot }; save(s); }
export function recordTick(id) { const s = load(), t = isObj(s.ticks) ? s.ticks : {}; if (!t[id]) t[id] = today(); s.ticks = t; save(s); }

// N6 My Camp: camp {fire: the stone ring is built, items: [{k, x, z, yaw}] the decorations (x, z on the 0.5 m grid), rests: nights slept, buff: {id, until (ms)} | null, bought: [item ids] (N19)}. Corrupt or missing reads as empty.
// N19: twelve more (world/decor.js), the palette shows them six to a page; bought: the things bought with chalk coins
export const CAMP_ITEMS = ['lantern', 'rug', 'flag', 'chair', 'pot', 'pad', 'bench', 'table', 'flowers', 'cairn', 'awning', 'flagline', 'chalk', 'hangboard', 'padstack', 'rack', 'lights', 'hammock'], CAMP_MAX = 24;
export function getCamp() {
  const c = isObj(load().camp) ? load().camp : {}, b = isObj(c.buff) && typeof c.buff.id === 'string' && Number.isFinite(c.buff.until) ? { id: c.buff.id.slice(0, 16), until: c.buff.until } : null;
  const items = (Array.isArray(c.items) ? c.items : []).filter(i => isObj(i) && CAMP_ITEMS.includes(i.k) && Number.isFinite(i.x) && Number.isFinite(i.z)).slice(0, CAMP_MAX).map(i => ({ k: i.k, x: Math.round(i.x * 2) / 2, z: Math.round(i.z * 2) / 2, yaw: Number.isFinite(i.yaw) ? Math.round(i.yaw * 1000) / 1000 : 0 }));
  return { fire: c.fire === true, items, rests: count(c.rests), buff: b, bought: (Array.isArray(c.bought) ? c.bought : []).filter(k => CAMP_ITEMS.includes(k)) };
}
export function setCamp(f) { const s = load(), c = getCamp(); f(c); s.camp = c; save(s); return c; }

// G-I3b3 the Monolith: places reached (pitch1..3, summit: island.json unlock rule `reached:<id>`), the summit register, and the photos taken on the rope (PNG data URLs, newest first, at most PHOTO_MAX)
export const getReached = () => { const r = load().reached; return isObj(r) ? r : {}; };
export function recordReached(id) { const s = load(), r = isObj(s.reached) ? s.reached : {}; if (!r[id]) r[id] = today(); s.reached = r; save(s); }
export const getSummits = () => (Array.isArray(load().summits) ? load().summits.filter(isObj).slice(0, 99) : []);
export function recordSummit(o = {}) { const s = load(), l = getSummits(); l.unshift({ date: today(), ...o }); s.summits = l.slice(0, 99); save(s); return l.length; }
export const PHOTO_MAX = 4;
export const getPhotos = () => (Array.isArray(load().photos) ? load().photos.filter(p => isObj(p) && typeof p.png === 'string' && p.png.startsWith('data:image/png')) : []);
export function addPhoto(png, where = '') { const s = load(); s.photos = [{ png, date: today(), where }, ...getPhotos()].slice(0, PHOTO_MAX); save(s); return load().photos?.length === s.photos.length; }

// N10 hiking: hike { trails: { id: { got: [cairn index ...], done: date | null } }, seen: { poi id: date } (the journal's Views), camps: { id: { pitched: date, rests: n } },
// respawn: the wild camp you last rested at (a reload wakes you there) | null }. Ids are checked by the caller against island.json; a corrupt save reads as empty.
const ids = o => (isObj(o) ? Object.keys(o).filter(k => /^[a-z0-9-]{1,24}$/.test(k)) : []);
export function getHike() {
  const h = isObj(load().hike) ? load().hike : {}, trails = {}, seen = {}, camps = {};
  for (const k of ids(h.trails)) { const v = h.trails[k]; if (!isObj(v)) continue; trails[k] = { got: (Array.isArray(v.got) ? v.got : []).filter(i => Number.isInteger(i) && i >= 0 && i < 99).slice(0, 99), done: typeof v.done === 'string' ? v.done.slice(0, 10) : null }; }
  for (const k of ids(h.seen)) if (typeof h.seen[k] === 'string') seen[k] = h.seen[k].slice(0, 10);
  for (const k of ids(h.camps)) { const v = h.camps[k]; if (isObj(v) && typeof v.pitched === 'string') camps[k] = { pitched: v.pitched.slice(0, 10), rests: count(v.rests) }; }
  return { trails, seen, camps, respawn: typeof h.respawn === 'string' && camps[h.respawn] ? h.respawn : null };
}
export function setHike(f) { const s = load(), h = getHike(); f(h); s.hike = h; save(s); return h; }

// N16 training and the massage hut: train { hang: {days: gains so far, last: date of the last gain, best: reps held}, campus: {days, last, best: good taps}, circuits: {id: best time (s)},
// buff: 'loose' | 'stretch' | null (the next climb's pump cost; used up by that climb) }. Missing or corrupt reads as fresh.
export const TRAIN_BUFFS = ['loose', 'stretch'];
const gain = v => { const r = isObj(v) ? v : {}; return { days: Math.min(99, count(r.days)), last: typeof r.last === 'string' ? r.last.slice(0, 10) : '', best: Math.min(99, count(r.best)) }; };
export function getTrain() {
  const r = isObj(load().train) ? load().train : {}, c = isObj(r.circuits) ? r.circuits : {}, circuits = {};
  for (const k of Object.keys(c)) if (/^[a-z0-9-]{1,24}$/.test(k) && typeof c[k] === 'number' && c[k] > 0 && c[k] < 3600) circuits[k] = Math.round(c[k] * 10) / 10;
  return { hang: gain(r.hang), campus: gain(r.campus), circuits, buff: TRAIN_BUFFS.includes(r.buff) ? r.buff : null };
}
export function setTrain(f) { const s = load(), r = getTrain(); f(r); s.train = r; save(s); return r; }
// N15 the camp boards and N13 events: board { plan: your pinned plan { route, zone, day, slot, who, made: date, done } | null, ev: { '<event>-<year>w<week>': { got: [ids], watch: n, done: date | null } } }.
// Ids are checked by the caller (world/board.js, data/events.js); a corrupt save reads as empty.
const sid = v => (typeof v === 'string' && /^[a-z0-9-]{1,32}$/.test(v) ? v : null);
export function getBoard() {
  const b = isObj(load().board) ? load().board : {}, p = b.plan, ev = {};
  const plan = isObj(p) && sid(p.route) && sid(p.zone) && Number.isInteger(p.day) && Number.isInteger(p.slot) ? { route: p.route, zone: p.zone, day: p.day, slot: p.slot, who: sid(p.who) ?? 'fah', made: String(p.made ?? '').slice(0, 10), done: p.done === true } : null;
  for (const k of Object.keys(isObj(b.ev) ? b.ev : {}).filter(sid).slice(0, 40)) { const v = b.ev[k]; if (isObj(v)) ev[k] = { got: (Array.isArray(v.got) ? v.got : []).filter(sid).slice(0, 99), watch: count(v.watch), done: typeof v.done === 'string' ? v.done.slice(0, 10) : null }; }
  return { plan, ev };
}
export function setBoard(f) { const s = load(), b = getBoard(); f(b); s.board = b; save(s); return b; }

// CC1 the character: look {b, sk, hs, hc, ey, br, tp, pn, ht, tc, pc, hk} (data/look.js; read cleaned, a bad field is its default) and the name friends see (16 characters). hasLook(): the creator has been done once.
export const hasLook = () => load().lookDone === true;   // the creator was finished once (Done); a figure half made when the page closed asks again
export function setLookDone() { const s = load(); s.lookDone = true; save(s); }
export const getLook = () => cleanLook(load().look);
export function setLook(l) { const s = load(); s.look = cleanLook(l); save(s); return s.look; }
export const getName = () => cleanName(load().playerName);
export function setName(n) { const s = load(); s.playerName = cleanName(n); save(s); return s.playerName; }
