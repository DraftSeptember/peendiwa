// Tiny WebAudio ambience: lapping waves (filtered noise + slow swell) and sparse pentatonic plucks.
import { C } from './config.js';
let ctx = null, master = null, on = true, timer = 0;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
function pluck() {
  if (!ctx || !on) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = 220 * Math.pow(2, SCALE[(Math.random() * SCALE.length) | 0] / 12);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + 2.2);
  o.connect(g).connect(master); o.start(t); o.stop(t + 2.4);
}
const wake = () => { Promise.resolve(ctx.resume()).catch(() => {}); };
export function startAudio() {
  if (ctx) { wake(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { ctx = new AC(); } catch { return; }   // S1: refused: the game plays on without sound, the next tap tries again
  wake(); master = ctx.createGain(); master.gain.value = on ? 0.5 : 0; master.connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = buf.getChannelData(0); let b = 0;
  for (let i = 0; i < d.length; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.12; d[i] = b; }
  noise = buf; const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
  const sw = ctx.createGain(); sw.gain.value = 0.5; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.35;
  lfo.connect(lg).connect(sw.gain); src.connect(lp).connect(sw).connect(master); src.start(); lfo.start();
  const w = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), wl = ctx.createOscillator(), wg = ctx.createGain(), gust = ctx.createGain(); w.buffer = buf; w.loop = true; w.playbackRate.value = 1.6;
  bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.7; gust.gain.value = 0.7; wl.frequency.value = 0.19; wg.gain.value = 0.3; wl.connect(wg).connect(gust.gain);
  windG = ctx.createGain(); windG.gain.value = windOn ? WIND : 0; w.connect(bp).connect(gust).connect(windG).connect(master); w.start(0, 1.1); wl.start();
  timer = setInterval(pluck, 3800);
}
// W1: a soft wind loop on windy days (the same noise, higher and gusting)
let windG = null, windOn = false;
const WIND = 0.22;
export function setWind(v) { windOn = v; if (windG) windG.gain.setTargetAtTime(v ? WIND : 0, ctx.currentTime, 0.6); }
// G12: breathing over 60 pump, faster as it rises (one filtered noise swell per breath)
let breathT = 0, breaths = 0, noise = null;
export function breathe(pump, dt) {
  const over = (pump - C.climb.pump.breathe) / (C.climb.pump.max - C.climb.pump.breathe);
  if (over < 0) { breathT = 0; return; }
  if ((breathT -= dt) > 0) return;
  const len = 2.4 - 1.5 * Math.min(1, over); breathT = len; breaths++;
  if (!ctx || !on) return;
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise;
  f.type = 'bandpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(520, t + len * 0.8); f.Q.value = 1.2;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 + 0.07 * over, t + len * 0.3); g.gain.linearRampToValueAtTime(0, t + len * 0.8);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 2); s.stop(t + len);
}
// G13 feel: a short rock-rub under the fingertips. Pale rock is sandy (bright, grainy), grey polished rock is smoother (dull)
let white = null, rubs = 0, rubKind = null, rubType = null;
// G13b: by type: [pitch factor, strokes [start s, length s, loudness]] in the rhythm of that type's vibrate pattern
const RUB = { jug: [0.4, [[0, 0.18, 1.5]]], crimp: [1.35, [[0, 0.05, 1], [0.09, 0.05, 1]]], sloper: [0.7, [[0, 0.34, 0.65]]], pinch: [1, [[0, 0.09, 1], [0.12, 0.09, 1]]], pocket: [0.85, [[0, 0.07, 0.9]]], tufa: [1.15, [[0, 0.09, 1], [0.12, 0.05, 0.75], [0.2, 0.09, 1]]] };
export function rub(polished, type = 'sloper') {
  rubs++; rubKind = polished ? 'polished' : 'sandy'; rubType = type;
  if (!ctx || !on) return;
  if (!white) { white = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const d = white.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.15 ? 1 : 0.35); }
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), [fm, strokes] = RUB[type] || RUB.sloper; s.buffer = white;
  const end = Math.max(...strokes.map(q => q[0] + q[1])), top = polished ? 0.09 : 0.13;
  f.type = 'bandpass'; f.Q.value = polished ? 0.9 : 0.6; f.frequency.setValueAtTime((polished ? 900 : 3200) * fm, t); f.frequency.linearRampToValueAtTime((polished ? 700 : 2200) * fm, t + end);
  g.gain.setValueAtTime(0, t); for (const [at, len, v] of strokes) { g.gain.setValueAtTime(0.001, t + at); g.gain.linearRampToValueAtTime(top * v, t + at + len * 0.25); g.gain.linearRampToValueAtTime(0, t + at + len); }
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.12); s.stop(t + end + 0.02);
}
// the saved setting is applied before the first tap (music saved off: no sound until the player turns it on, one tap does it)
export function setAudio(v) { on = v; if (master) master.gain.value = on ? 0.5 : 0; }
export const audioInfo = () => ({ on, wind: windOn, windGain: windG ? windG.gain.value : null, breaths, rubs, rubKind, rubType, ctx: ctx ? ctx.state : null, gain: master ? master.gain.value : null });
export function toggleAudio() { on = !on; if (!ctx) startAudio(); if (master) master.gain.value = on ? 0.5 : 0; return on; }
