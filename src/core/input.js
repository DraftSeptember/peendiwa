// Walk intent + raw pointers. Touch: left half = joystick, right half = orbit. Mouse: drag anywhere orbits.
// Other modes read `pointers` / `on` hooks (climb uses raw pointers by pointerId).
import { modes } from './modes.js';
import { panels } from '../ui/panels.js';

export const input = {
  keys: new Set(), pointers: new Map(), mouse: null /* last mouse position over the canvas, pressed or not */, stick: { active: false, id: -1, ox: 0, oy: 0, x: 0, y: 0, mag: 0 }, orbit: { dx: 0, dy: 0 },
  hooks: { down: [], move: [], up: [], key: [] }, lastOrbitT: -99,
  on(ev, fn) { this.hooks[ev].push(fn); },
  move() { // -> {x,y,mag,run}: unit direction + magnitude 0..1
    const k = this.keys; let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let l = Math.hypot(x, y), mag = l > 0 ? 1 : 0; if (l > 0) { x /= l; y /= l; }
    const s = this.stick; if (s.active && s.mag > 0.08) { x = s.x / s.mag; y = s.y / s.mag; mag = s.mag; }
    return { x, y, mag, run: k.has('ShiftLeft') || k.has('ShiftRight') || (s.active && s.mag > 0.85) };
  },
};
export const STICK_R = 55;
export function initInput(canvas) {
  const P = input.pointers;
  addEventListener('contextmenu', e => e.preventDefault());   // F3: the right button plays (right hand): no browser menu anywhere on the page, buttons and cards included
  canvas.addEventListener('pointerdown', e => {
    const w = canvas.clientWidth; let role = 'raw';
    if (modes.mode === 'walk') role = (e.pointerType !== 'mouse' && e.clientX < w / 2) ? (input.stick.active ? 'none' : 'stick') : 'orbit';
    else if (modes.mode === 'belay') role = 'orbit';   // B1: drag to look round while you belay (B1c: the keyboard belays, the mouse is free)
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, type: e.pointerType, role };
    P.set(e.pointerId, p);
    if (role === 'stick') Object.assign(input.stick, { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, mag: 0 });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
    input.hooks.down.forEach(f => f(p, e)); e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') input.mouse = { x: e.clientX, y: e.clientY };
    const p = P.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.dx = dx; p.dy = dy;
    if (p.role === 'stick') { const s = input.stick, vx = p.x - s.ox, vy = p.y - s.oy, l = Math.hypot(vx, vy), m = Math.min(1, l / STICK_R); s.mag = m; s.x = l ? vx / l * m : 0; s.y = l ? -vy / l * m : 0; }
    else if (p.role === 'orbit') { input.orbit.dx += dx; input.orbit.dy += dy; input.lastOrbitT = performance.now() / 1000; }
    input.hooks.move.forEach(f => f(p, e));
  });
  const up = e => {
    const p = P.get(e.pointerId); if (!p) return; P.delete(e.pointerId);
    if (p.role === 'stick') Object.assign(input.stick, { active: false, id: -1, x: 0, y: 0, mag: 0 });
    input.hooks.up.forEach(f => f(p, e));
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  // B2: while a card is open (journal, gear, shop, board) the game's key hooks stay quiet, or W/E/F... acted on the world behind it; only J and I still switch cards.
  // Space and the arrows are left to the card then (they press its focused button and scroll it).
  addEventListener('keydown', e => { input.keys.add(e.code); const card = panels.open; if (!e.repeat && (!card || e.code === 'KeyJ' || e.code === 'KeyI')) input.hooks.key.forEach(f => f(e.code, e)); if (!card && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault(); });
  addEventListener('keyup', e => input.keys.delete(e.code));
  addEventListener('blur', () => input.keys.clear());
}
