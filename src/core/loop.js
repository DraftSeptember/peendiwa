export function startLoop(fn) {
  let last = performance.now();
  const f = now => { const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000)); last = now; fn(dt, now / 1000); requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
