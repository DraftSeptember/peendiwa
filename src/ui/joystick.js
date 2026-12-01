import { input, STICK_R } from '../core/input.js';
// Visual only: input.js owns the stick state. Appears under the left thumb.
export function updateJoystick() {
  const el = document.getElementById('stick'), kn = document.getElementById('knob'), s = input.stick;
  if (!s.active) { el.style.display = 'none'; return; }
  el.style.display = 'block'; el.style.left = s.ox + 'px'; el.style.top = s.oy + 'px';
  kn.style.transform = `translate(${s.x * STICK_R * 0.8}px,${-s.y * STICK_R * 0.8}px)`;
}
