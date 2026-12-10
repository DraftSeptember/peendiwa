// G15a: the climber's four attributes and their XP, the day's wear (tendons, skin, callus) by real local date, and the perks. Numbers: K.train. Stored in save `progress` (core/save.js).
import { C } from '../config.js';
import { ATTRS, getProgress, setProgress, setTierCut, today } from '../core/save.js';
import { trainHook } from './trainHook.js';   // N16

const T = C.climb.train, K = C.climb;
export { ATTRS };
// level from total XP: the step up to level n costs xpPer * n. -> {level, into (XP past that level), need (cost of the next one, 0 at the top)}
export function levelOf(xp) {
  let level = 1, into = xp;
  while (level < T.max && into >= T.xpPer * (level + 1) - 1e-6) { into = Math.max(0, into - T.xpPer * (level + 1)); level++; }
  return { level, into, need: level < T.max ? T.xpPer * (level + 1) : 0 };
}
// the stored progress as of today: a new date empties the day's counters, and a day of thin skin leaves one more point of callus
export function state() {
  const p = getProgress(), now = today();
  if (p.day.date !== now) { if (p.day.grips > T.grips) p.callus = Math.min(T.callusMax, p.callus + 1); p.day = { date: now, pops: 0, grips: 0, sessions: 0 }; }
  return p;
}
const perksOf = lv => Object.fromEntries(Object.entries(T.perks).map(([k, [a, n]]) => [k, lv[a] >= n]));
const levels = p => Object.fromEntries(ATTRS.map(a => [a, levelOf(p.xp[a]).level]));
const cutOf = read => T.readAt.filter(n => read >= n).length;
setTierCut(() => cutOf(levelOf(getProgress().xp.read).level));
// everything the climb (and the journal) reads; a fresh level-1 profile gives exactly the base numbers
export function modifiers() {
  const p = state(), lv = levels(p), tired = p.day.sessions > T.sessions || p.day.pops > T.pops, thin = p.day.grips > T.grips;
  const finger = Math.max(1, lv.finger - (tired ? 1 : 0)), up = a => lv[a] - 1, perks = perksOf(lv);
  return {
    lv, xp: p.xp, day: p.day, callus: p.callus, tired, thin, perks, finger,
    fingerPump: 1 - T.fingerPump * (finger - 1), popAdd: T.popAt * (finger - 1),
    coreMax: K.core.max + T.coreMax * up('endurance') + trainHook.core(), dynoAdd: trainHook.dyno(), shake: K.pump.shake + T.shake * up('endurance'),
    reachAdd: T.reach * up('flex'), hipsAdd: T.hips * up('flex'), cut: cutOf(lv.read),
    gripAdd: thin ? -T.thinSkin : 0, sloperDeg: K.pump.sloperDeg + T.callusDeg * p.callus, snapAdd: perks.silentFeet ? T.snapBonus : 0,
  };
}
// B1: Nok climbs with the base numbers: none of the player's levels, wear or perks
export const nokModifiers = () => ({ lv: {}, xp: {}, day: {}, callus: 0, tired: false, thin: false, perks: {}, finger: 1, fingerPump: 1, popAdd: 0, coreMax: K.core.max, dynoAdd: 0, shake: K.pump.shake, reachAdd: 0, hipsAdd: 0, cut: 0, gripAdd: 0, sloperDeg: K.pump.sloperDeg, snapAdd: 0 });
function write(p) { setProgress(p); }
// returns true when a level changed; a newly unlocked perk is announced once, as it happens (ui/journal.js shows the toast)
export function addXp(attr, n) {
  if (!(n > 0)) return false;
  const p = state(), before = levels(p); p.xp[attr] += n; write(p); const after = levels(p);
  const had = perksOf(before), has = perksOf(after);
  for (const k in has) if (has[k] && !had[k]) dispatchEvent(new CustomEvent('perk:unlock', { detail: { key: k } }));
  return after[attr] !== before[attr];
}
const bump = key => { const p = state(); p.day[key]++; write(p); };
// ---- climb events
export function gripEvent(type) {
  if (type === 'crimp' || type === 'pocket') bump('grips');
  addXp('finger', type === 'crimp' || type === 'pinch' || type === 'pocket' ? T.hardGripXp : T.gripXp);
}
export const pumpPopEvent = () => bump('pops');
export const fallEvent = () => addXp('read', T.fallXp);
export const dialEvent = () => addXp('read', T.dialXp);
export const highFootEvent = () => addXp('flex', T.highXp);
export const wallTime = sec => addXp('endurance', sec / T.wallSec);
export const techTime = sec => addXp('flex', sec / T.techSec);
// a base-camp training session (the mini-games are G15b; today only the ?debug hook calls this)
export function trainSession() { bump('sessions'); return state().day.sessions; }
