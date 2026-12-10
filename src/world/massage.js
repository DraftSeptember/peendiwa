// N16 the massage hut and the stretching mat at Basecamp (part of the lazy chunk of world/training.js). "Massage" (E) costs RUB.price chalk coins (N9's coins, earned by sends):
// the screen fades to a warm scene (lying on the mat under the lamp), the day's pump is gone (pumped-out pops and the tired tendons of today: climb/progress.js day.pops, day.sessions)
// and the next climb costs 10% less pump ("Loose", save.js train.buff, climb/trainHook.js). "Stretch" on the mat beside it is free: a shorter fade, 5% less ("Stretched").
// A buff waits for your next climb and is used up by it. A massage is never wasted on a stretch: the mat leaves "Loose" as it is.
import * as THREE from 'three';
import { part, tri } from './campProps.js';
import { modes } from '../core/modes.js';
import { load, save, getProgress, setProgress, setTrain, getTrain, today } from '../core/save.js';
import { gear } from '../data/gear.js';
import { trainHook } from '../climb/trainHook.js';
import { t } from '../data/lang.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

export const RUB = { price: 4, sec: 2.8, matSec: 2, fade: 0.5 };

// a small open hut (local frame: open side at +z), 3.2 m square, a lamp and a red mat inside; 4 posts, a pitched roof, a back wall
export function hutParts() {
  const P = [], W = 3.2, H = 2.3, wood = '#8a6f55', dark = '#6e5035';
  P.push(part(new THREE.BoxGeometry(W, 0.18, W), '#b58a5a', 0, 0.09, 0));   // the floor
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.push(part(new THREE.BoxGeometry(0.16, H, 0.16), wood, x * (W / 2 - 0.1), H / 2, z * (W / 2 - 0.1)));
  P.push(part(new THREE.BoxGeometry(W - 0.2, H - 0.2, 0.08), '#c9a477', 0, H / 2 + 0.05, -W / 2 + 0.12));   // back wall
  const s = Math.hypot(W / 2 + 0.3, 0.9), a = Math.atan2(0.9, W / 2 + 0.3);
  for (const sd of [-1, 1]) P.push(part(new THREE.BoxGeometry(s, 0.08, W + 0.5), sd < 0 ? '#a94722' : '#b9542a', sd * (W / 4 + 0.15), H + 0.45, 0, 0, 0, -sd * a));
  P.push(tri([-W / 2 - 0.3, H, -W / 2 - 0.25], [W / 2 + 0.3, H, -W / 2 - 0.25], [0, H + 0.9, -W / 2 - 0.25], dark));
  P.push(part(new THREE.BoxGeometry(0.9, 0.12, 2.0), '#a94722', 0.3, 0.24, -0.2), part(new THREE.BoxGeometry(0.55, 0.12, 0.3), '#f8f0da', 0.3, 0.33, -0.95));   // the mat and its pillow
  P.push(part(new THREE.BoxGeometry(0.22, 0.3, 0.22), '#ffd98a', -1.05, 1.8, -1.2), part(new THREE.BoxGeometry(0.3, 0.05, 0.3), dark, -1.05, 1.97, -1.2));   // the lamp on the back wall
  P.push(part(new THREE.BoxGeometry(0.7, 0.45, 0.06), '#f8f0da', 1.0, 1.75, 1.55), part(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 8), '#f2b441', 1.0, 1.75, 1.59, 0, Math.PI / 2, 0));   // a sign: a warm dot
  return P;
}
// the stretching mat: a green mat on the grass and a rolled one beside it
export function matParts() {
  return [part(new THREE.BoxGeometry(0.85, 0.04, 1.9), '#6f9a6a', 0, 0.02, 0), part(new THREE.CylinderGeometry(0.13, 0.13, 0.85, 8), '#5b8156', 0.75, 0.13, -0.7, 0, 0, Math.PI / 2)];
}

function spend(n) {   // N9's coins: the gear save, then gear's own copy read again
  const c = gear.coins; if (c < n) return false;
  const s = load(); s.gear = { ...(s.gear && typeof s.gear === 'object' ? s.gear : {}), coins: c - n }; save(s); gear.reset(); dispatchEvent(new CustomEvent('gear:change')); return true;
}

export function createMassage({ hud, hero, cam, standAt }) {
  const M = { S: null, log: [], gear };
  function begin(k) {
    if (M.S || modes.mode !== 'walk' || modes.uiOpen || hero.s.busy) return false;
    M.S = { k, t: 0, done: false, sec: k === 'rub' ? RUB.sec : RUB.matSec }; modes.uiOpen = true; return true;
  }
  M.rub = () => {
    if (M.S || modes.mode !== 'walk' || modes.uiOpen) return false;
    if (gear.coins < RUB.price) { hud.say(() => t('rubShort', RUB.price)); return false; }
    if (!spend(RUB.price)) return false;
    return begin('rub');
  };
  M.stretch = () => {
    if (M.S || modes.mode !== 'walk' || modes.uiOpen) return false;
    if (getTrain().buff === 'loose') { hud.say(() => t('matLoose')); return false; }
    return begin('mat');
  };
  function apply(k) {
    setTrain(r => { r.buff = k === 'rub' ? 'loose' : 'stretch'; }); trainHook.reset();
    if (k === 'rub') { const p = getProgress(); if (p.day.date === today()) { p.day.pops = 0; p.day.sessions = 0; setProgress(p); } }   // the pump of the day is gone (the skin and its callus are not; a climb's own pump starts at 0)
    const s = standAt(k === 'rub' ? 'hut' : 'mat'); hero.teleport(s.x, s.z, s.yaw); hero.s.speed = 0; cam.st.yaw = s.yaw;
    M.log.push({ k, at: Date.now() });
  }
  M.update = dt => {
    const S = M.S; if (!S) return;
    S.t += dt; const f = RUB.fade, a = S.t < f ? S.t / f : S.t > S.sec - f ? (S.sec - S.t) / f : 1;
    hud.scene(S.k, a);
    if (!S.done && S.t >= S.sec / 2) { S.done = true; apply(S.k); }
    if (S.t >= S.sec) { M.S = null; hud.scene(null, 0); modes.uiOpen = false; hud.say(() => t(S.k === 'rub' ? 'rubDone' : 'matDone'), 4); }
  };
  return M;
}
