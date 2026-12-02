// Tiny WebAudio ambience: lapping waves (filtered noise + slow swell) and sparse pentatonic plucks.
let ctx = null, master = null, on = true, timer = 0;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
function pluck() {
  if (!ctx || !on) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = 220 * Math.pow(2, SCALE[(Math.random() * SCALE.length) | 0] / 12);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + 2.2);
  o.connect(g).connect(master); o.start(t); o.stop(t + 2.4);
}
export function startAudio() {
  if (ctx) { ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = on ? 0.5 : 0; master.connect(ctx.destination);
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = buf.getChannelData(0); let b = 0;
  for (let i = 0; i < d.length; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.12; d[i] = b; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
  const sw = ctx.createGain(); sw.gain.value = 0.5; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.35;
  lfo.connect(lg).connect(sw.gain); src.connect(lp).connect(sw).connect(master); src.start(); lfo.start();
  timer = setInterval(pluck, 3800);
}
// the saved setting is applied before the first tap (music saved off: no sound until the player turns it on, one tap does it)
export function setAudio(v) { on = v; if (master) master.gain.value = on ? 0.5 : 0; }
export const audioInfo = () => ({ on, ctx: ctx ? ctx.state : null, gain: master ? master.gain.value : null });
export function toggleAudio() { on = !on; if (!ctx) startAudio(); if (master) master.gain.value = on ? 0.5 : 0; return on; }
