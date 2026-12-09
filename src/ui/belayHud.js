// B1 belay HUD, two things only: the slack mark (tight / good / too slack, with the keys) and Nok's line while she is saying one. Neither sits over her.
import * as THREE from 'three';
import { C } from '../config.js';
import { inkEl } from './ink.js';
import { t } from '../data/lang.js';
import { worldToScreen, lens } from '../render/lens.js';

const K = C.belay, v = new THREE.Vector2(), LO = -K.tight, HI = 2, pct = x => (Math.min(1, Math.max(0, (x - LO) / (HI - LO))) * 100).toFixed(1) + '%';
const cross = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

export function createBelayHud(camera) {
  const ui = () => document.getElementById('ui');
  const mk = (id, html) => { const e = document.createElement('div'); e.id = id; e.className = 'inked'; e.innerHTML = html; e.style.display = 'none'; ui().appendChild(e); return e; };
  const mark = mk('belaymark', `<b></b><span class="bar"><i class="z" style="left:0;width:${pct(K.good[0])}"></i><i class="z ok" style="left:${pct(K.good[0])};right:calc(100% - ${pct(K.good[1])})"></i><i class="z" style="left:${pct(K.good[1])};right:0"></i><i class="dot"></i></span><small></small>`);
  const said = mk('belaysay', '<span></span>');
  const word = mark.querySelector('b'), dot = mark.querySelector('.dot'), keys = mark.querySelector('small'), text = said.querySelector('span');
  let markKey = '', sayKey = '';
  const draw = (el, seed, fill) => inkEl(el, { r: 16, fill, seed });
  // her on screen: head, hips, hands and feet, with room round them
  function box(pose) {
    const b = [1e9, 1e9, -1e9, -1e9];
    for (const j of ['head', 'hips', 'chest', 'lHand', 'rHand', 'lFoot', 'rFoot']) { worldToScreen(pose[j], camera, v); b[0] = Math.min(b[0], v.x - 22); b[1] = Math.min(b[1], v.y - 26); b[2] = Math.max(b[2], v.x + 22); b[3] = Math.max(b[3], v.y + 22); }
    return b;
  }
  // the first of the spots that does not cover her
  function put(el, spots, her) {
    const w = el.offsetWidth, h = el.offsetHeight, W = lens.size.w, H = lens.size.h;
    const at = spots.map(([x, y]) => [Math.max(12, Math.min(W - w - 12, x * W - w / 2)), Math.max(12, Math.min(H - h - 12, y * H - h / 2))]);
    const keep = +el.dataset.spot || 0, free = i => !cross([at[i][0], at[i][1], at[i][0] + w, at[i][1] + h], her);
    const i = free(keep) && free(0) === (keep === 0) ? keep : Math.max(0, at.findIndex((_, j) => free(j)));
    el.dataset.spot = i; el.style.left = at[i][0].toFixed(0) + 'px'; el.style.top = at[i][1].toFixed(0) + 'px';
  }
  return {
    show(on) { mark.style.display = on ? 'flex' : 'none'; said.style.display = 'none'; markKey = sayKey = ''; delete mark.dataset.spot; delete said.dataset.spot; },
    // o = {slack, step, speed, line}
    update(o, pose) {
      const down = o.step === 'top' || o.step === 'lower' || o.step === 'untie';
      const zone = down ? 'down' : o.slack < K.good[0] ? 'tight' : o.slack > K.good[1] ? 'much' : 'good', key = zone + t('belayKeys');
      if (key !== markKey) { markKey = key; mark.dataset.zone = zone; word.textContent = down ? t('belayDown') : t('slack_' + zone); keys.textContent = t(down ? 'belayDownKeys' : 'belayKeys'); draw(mark, 41, '#f8f0da'); }
      dot.style.left = down ? pct(LO + (HI - LO) * o.speed / K.lower.v1) : pct(o.slack);
      const her = box(pose);
      put(mark, [[0.5, 0.93], [0.14, 0.93], [0.86, 0.93], [0.14, 0.12]], her);
      said.style.display = o.line ? 'block' : 'none';
      if (o.line) { if (o.line !== sayKey) { sayKey = o.line; text.textContent = o.line; draw(said, 43, '#f2b441'); } put(said, [[0.5, 0.09], [0.2, 0.3], [0.8, 0.3], [0.2, 0.6], [0.8, 0.6]], her); }
    },
  };
}
