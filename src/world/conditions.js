// W1: the slot of the day, the seeded conditions of each in-game day, the friction f that follows from them, and the grade of the look. Numbers: K.cond.
// No clock runs while you play: the slot moves when the game starts and when you rest at camp. Real-date daily limits (G15) are not touched.
import * as THREE from 'three';
import { C } from '../config.js';
import { stream } from './gen/rng.js';
import { getCond, setCond } from '../core/save.js';

const K = C.cond;
export const SLOTS = ['morning', 'afternoon', 'evening'];
export function friction(temp, hum, wind) {
  const f = 1 - K.perC * (temp - K.base[0]) - K.perH * (hum - K.base[1]) + K.windF[wind];
  return Math.min(K.clamp[1], Math.max(K.clamp[0], f));
}
export const feelOf = f => (f >= K.sticky - 1e-9 ? 'sticky' : f < K.greasy ? 'greasy' : 'ok');
// the weather of one slot of a day's roll {temp, hum, wind}
function inSlot(day, s, shade) {
  const temp = day.temp + K.shift[s][0] + (shade ? K.shade : 0), hum = day.hum + K.shift[s][1];
  return { temp, hum, wind: day.wind, f: friction(temp, hum, day.wind) };
}
const goodDay = d => inSlot(d, 0).f >= K.good || inSlot(d, 2).f >= K.good;
function roll(seed, i, salt) {
  const r = stream(seed, 'cond', i, ...(salt ? [salt] : []));
  return { temp: +r.range(...K.temp).toFixed(1), hum: Math.round(r.range(...K.hum)), wind: r.pick(K.winds) };
}
const SURE = { temp: K.temp[0], hum: K.hum[0], wind: 'offshore' };   // sticky for certain, if 200 re-rolls never are
// owner: a new game starts on good rock. Day 0 is re-rolled until its morning is sticky on sunny faces. Only what day 0 returns
// changes: the list below keeps the first roll, so the later days come out of the same history.
function opening(seed, d) {
  for (let salt = 1; inSlot(d, 0).f < K.good; salt++) d = salt < 200 ? roll(seed, 0, salt) : SURE;
  return d;
}
// days 0..i in order: a day that would leave goodEvery days with no sticky morning or evening is rolled again
const cache = new Map();
export function dayConditions(i, seed = C.world.seed) {
  let list = cache.get(seed); if (!list) cache.set(seed, (list = []));
  while (list.length <= i) {
    const n = list.length, must = n >= K.goodEvery - 1 && !list.slice(n - K.goodEvery + 1).some(goodDay); let d = roll(seed, n, 0);
    for (let salt = 1; must && !goodDay(d); salt++) d = salt < 200 ? roll(seed, n, salt) : SURE;
    list.push(d);
  }
  return i ? list[i] : opening(seed, list[0]);
}
export const at = (day, slot, shade) => ({ day, slot, ...inSlot(dayConditions(day), slot, shade) });
const after = (day, slot, n = 1) => { const k = day * 3 + slot + n; return [Math.floor(k / 3), k % 3]; };

// where we are: a new game starts on the morning of day 0, a saved one in the slot after the saved one
const saved = getCond();
export const clock = { day: 0, slot: 0 };
const set = (day, slot) => { clock.day = day; clock.slot = slot; setCond(clock); };
set(...(saved ? after(saved.day, saved.slot) : [0, 0]));
export const rest = () => set(...after(clock.day, clock.slot));
export const setClock = set;   // ?debug and checks
export const now = shade => at(clock.day, clock.slot, shade);
export const upcoming = (n = 3) => Array.from({ length: n }, (_, i) => at(...after(clock.day, clock.slot, i + 1)));
// now, the next three slots, and the first sticky one among them (else the kindest)
export function forecast() {
  const next = upcoming(), good = next.find(q => q.f >= K.good) ?? null;
  return { now: now(), next, good, best: good ?? next.reduce((a, b) => (b.f > a.f ? b : a)) };
}

// ---- on the wall. A wall is shaded in the Drip Cave and when it is turned north (away from the sea).
export const shaded = w => w.b.sector === 'drip' || w.b.shade || w.front.z < -K.shadeCos;
let fixed = C.debug ? Number(new URLSearchParams(location.search).get('f')) || null : null;   // ?debug&f=1: every wall at that friction (checks)
export const fix = f => { fixed = f ?? null; };
export const wallF = w => fixed ?? now(shaded(w)).f;
export const handF = (S, h) => S.f + (h.chalked > 0 ? K.chalk : 0);
export const gripK = (type, f) => (K.deaf.includes(type) ? 1 : K.radius[0] + K.radius[1] * f);

// ---- look: only colours, light values and fog distance change. env = world/sector.js ENV entry -> a graded copy
const mix = (hex, to) => (to ? '#' + new THREE.Color(hex).lerp(new THREE.Color(to[0]), to[1]).getHexString() : hex);
export function grade(env) {
  const g = K.grade[clock.slot], haze = now().hum >= K.humid, out = { ...env, haze, cloud: '#ffffff' };
  if (g) Object.assign(out, { top: mix(env.top, g.top), hor: mix(env.hor, g.hor), sun: [mix(env.sun[0], g.sun), env.sun[1] * g.power], amb: [mix(env.amb[0], g.amb), env.amb[1]],
    dir: [env.dir[0], env.dir[1] * g.height, env.dir[2]], cloud: mix('#ffffff', [g.hor[0], g.hor[1] * 0.6]) });
  if (haze) Object.assign(out, { hor: mix(out.hor, [K.haze[1], K.haze[2]]), fog: [env.fog[0], env.fog[1] * K.haze[0]] });
  return out;
}
export const windy = () => now().wind !== 'none';
