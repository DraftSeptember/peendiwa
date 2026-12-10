// N13 seasonal events. Owner: "seasonal events: a boulder stamp rally, a DWS event, a tall-wall event, a trekking event round the island".
// One event at a time, chosen by the real date: the week (counted from a Monday in 1970, so the turn never skips at a year's end) picks one of the four, a new one each Monday. ?event=<id> or events.force(id) overrides it (debug, checks).
// Each event has a banner on the camp boards (ui/boardPanel.js), a page in the journal (the Event tab) and a small cosmetic reward from the N9 gear list (data/gear.js, `ev`).
// Progress: the rally and the splash week count what you do while the event is on (sends of different boulders; DWS tops and boat watches); the big wall and the trek count
// the island's own records (the Monolith's pitches and summit reached, the trails walked to their last cairn), which are once-only. Lazy (with the boards): JS at start <= 320 KB.
import D from './island.json';
import { getBoard, setBoard, getReached, getHike } from '../core/save.js';
import { gear } from './gear.js';
import { t } from './lang.js';
import './stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

export const EVENTS = [
  { id: 'rally', goal: 8, reward: 'chR', col: '#e0607e' },
  { id: 'dws', goal: 7, reward: 'hS', col: '#3fb0d9' },
  { id: 'wall', goal: 4, reward: 't4', col: '#a94722' },
  { id: 'trek', goal: 3, reward: 'p3', col: '#6b7f3a' },
];
const byId = Object.fromEntries(EVENTS.map(e => [e.id, e])), DAY = 864e5;
const stamp = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// the Monday of a date, and its week number counted from Monday 5 Jan 1970
const monday = d => { const m = new Date(d.getFullYear(), d.getMonth(), d.getDate()); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); return m; };
export const weekOf = d => { const m = monday(d); return Math.round((Date.UTC(m.getFullYear(), m.getMonth(), m.getDate()) - Date.UTC(1970, 0, 5)) / (7 * DAY)); };

let forced = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('event')) || null;
if (!byId[forced]) forced = null;
// the event of the week of `date` (or the forced one): { id, goal, reward, col, key (its save key: id-w<week>), from (Monday), to (Sunday) }
export function eventOf(date = new Date()) {
  const w = weekOf(date), e = byId[forced] ?? EVENTS[w % EVENTS.length], from = monday(date), to = new Date(from); to.setDate(from.getDate() + 6);
  return { ...e, key: `${e.id}-w${w}`, from, to };
}
// the next events after this week's (for the journal's "Coming up")
export const nextEvents = (n = 3, date = new Date()) => Array.from({ length: n }, (_, i) => { const d = new Date(monday(date)); d.setDate(d.getDate() + 7 * (i + 1)); return { ...EVENTS[weekOf(d) % EVENTS.length], from: d }; });

const rec = e => getBoard().ev[e.key] ?? { got: [], watch: 0, done: null };
const WALL = ['pitch1', 'pitch2', 'pitch3', 'summit'];
// how far along an event is (0..goal)
export function progressOf(e = eventOf()) {
  const r = rec(e); let n = 0;
  if (e.id === 'rally') n = r.got.length;
  else if (e.id === 'dws') n = r.got.length + r.watch;
  else if (e.id === 'wall') { const R = getReached(); n = WALL.filter(k => R[k]).length; }
  else if (e.id === 'trek') { const H = getHike(); n = D.hikes.filter(h => H.trails[h.id]?.done).length; }
  return Math.min(e.goal, n);
}
export const nameOf = id => t('ev')[id] ?? [id, ''];
export const rewardName = e => t('evItem')[e.reward] ?? e.reward;

// env: kindOf(id) -> 'boulder' | 'lead' | 'dws' | 'pitch' | null (islandMain knows the walls), watched() -> how many boat rounds watched (climb/dws.js), say(text) (a note on screen)
export function createEvents(env) {
  let lastWatch = env.watched(), acc = 0;
  const api = {
    EVENTS, get now() { return eventOf(); }, progress: () => progressOf(eventOf()), rec: () => rec(eventOf()),
    force(id) { forced = byId[id] ? id : null; api.check(); return eventOf(); },
    // a deed that counts for this week's event
    count(kind, id) {
      const e = eventOf(); if (!((e.id === 'rally' && kind === 'boulder') || (e.id === 'dws' && kind === 'dws') || (e.id === 'dws' && kind === 'watch'))) return false;
      setBoard(b => { const r = b.ev[e.key] ?? (b.ev[e.key] = { got: [], watch: 0, done: null }); if (kind === 'watch') r.watch = Math.min(99, r.watch + 1); else if (!r.got.includes(id)) r.got.push(id); });
      api.check(); return true;
    },
    // the goal met: the reward goes into your gear (once)
    check() {
      const e = eventOf(); if (progressOf(e) < e.goal) return false;
      if (rec(e).done && gear.owns(e.reward)) return false;
      setBoard(b => { const r = b.ev[e.key] ?? (b.ev[e.key] = { got: [], watch: 0, done: null }); r.done ||= stamp(new Date()); });
      if (gear.grant(e.reward)) env.say?.(t('evToast', rewardName(e)));
      return true;
    },
    // once a second: boat watches and the once-only records (the Monolith, the trails) are read, not told
    tick(dt) {
      if ((acc += dt) < 1) return; acc = 0;
      const w = env.watched(); if (w > lastWatch) { for (let i = lastWatch; i < w; i++) api.count('watch'); lastWatch = w; }
      api.check();
    },
  };
  addEventListener('climb:complete', e => { if (!e.detail?.nok) api.count(env.kindOf(e.detail.id), e.detail.id); });
  api.check();
  return api;
}
