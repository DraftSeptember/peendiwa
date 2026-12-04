// G14c grab points: small soft rings on both feet and the hips while climbing, so the player sees what can be dragged. Shown on the first climbs only (the journal setting keeps them);
// the hips ring also shows while the hips are being dragged. DOM/SVG overlay: no draw calls.
import * as THREE from 'three';
import { INK } from './ink.js';
import { worldToScreen, lens } from '../render/lens.js';
import { ringClimb } from '../core/save.js';

const P = new THREE.Vector2(), IDS = [['foot', 'L'], ['foot', 'R'], ['hips', 'H']];

export function createGrabRings(ui) {
  const ov = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ov.id = 'grabrings'; ov.setAttribute('class', 'ov'); ov.setAttribute('fill', 'none'); ov.style.display = 'none';
  ov.innerHTML = IDS.map(([, k]) => `<g id="gp${k}"><circle r="13" stroke="${INK}" stroke-opacity=".35" stroke-width="5"/><circle r="13" fill="#fffdf2" fill-opacity=".14" stroke="#fffdf2" stroke-opacity=".85" stroke-width="2.500"/></g>`).join(''); ui.prepend(ov);   // under every other overlay and pebble
  const G = IDS.map(([, k]) => ov.querySelector('#gp' + k));
  let on = false;
  return {
    begin() { on = ringClimb(); },
    hide() { ov.style.display = 'none'; },
    update(d, cam) {
      ov.style.display = ''; if (ov.getAttribute('viewBox') !== `0 0 ${lens.size.w} ${lens.size.h}`) ov.setAttribute('viewBox', `0 0 ${lens.size.w} ${lens.size.h}`);
      IDS.forEach(([kind, k], i) => {
        const hips = kind === 'hips', held = hips ? d.grab.hipsHeld : d.feet[k].state === 'drag', show = hips ? on || held : on && !held;   // a dragged foot has its own ring
        G[i].style.display = show ? '' : 'none'; if (!show) return;
        worldToScreen(d.grab.point(kind, k), cam, P); G[i].setAttribute('transform', `translate(${P.x.toFixed(1)} ${P.y.toFixed(1)}) scale(${hips && held ? 1.4 : 1})`);
      });
    },
  };
}
