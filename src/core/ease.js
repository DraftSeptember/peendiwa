// F4: smoothing that gives the same motion at any frame rate. `x += (target - x) * damp(k, dt)` covers at 60 Hz what `* Math.min(1, dt * k)` covered,
// and the same share per second at 30 or 144 Hz. dt over 0.2 s is no frame (a teleport or a test's snap: cam.update(1, ...)): there k = 1 per second still means "all the way".
export const damp = (k, dt) => (dt > 0.2 || k >= 60 ? Math.min(1, dt * k) : 1 - Math.pow(1 - k / 60, dt * 60));
// a critically damped spring on o[key] towards `to`: it starts and stops with no step in speed (an exponential starts at full speed, which reads as a jerk). o[key + 'V'] is its speed.
// w: how quick (1/s). vmax: the fastest it may go (units/s). Exact for a still target at any dt.
export function spring(o, key, to, w, dt, vmax = Infinity) {
  const x = o[key] - to, v = o[key + 'V'] || 0, e = Math.exp(-w * dt), q = (v + w * x) * dt;
  let nx = to + (x + q) * e, nv = (v - w * q) * e;
  const d = nx - o[key], m = vmax * dt; if (d > m || d < -m) { nx = o[key] + Math.sign(d) * m; nv = Math.sign(d) * vmax; }
  o[key] = nx; o[key + 'V'] = nv;
}
