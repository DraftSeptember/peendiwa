// G-I3b1: the guided rappel (docs/world/CLIFFS.md section 2). No way to fail and no gauge: you go down by yourself at `slow` m/s, S (or the Faster pebble) goes `fast` m/s, W (or Stop) stops.
// Your feet push off the wall in a rhythm (one hop each `hop` m of rope), the camera hangs to the side of you as in a lead climb (L4), and on the ledge the rope comes off.
// The wall is handed in as {x, z, yaw, depth(y)}: the rock is depth(y) m in front of (x, z), `yaw` the way the wall faces (sin, cos), so b3's Monolith can use the same code.
// Used by islandMain.js: start() when the link is walked into, update() every frame while modes.mode === 'rappel'.
// G-I3b3 (the Monolith): start({ ..., photo: { snap() -> PNG data URL, save(png) } }) adds the photo on the rope: P (or the Photo pebble) stops you where you hang and frees the camera
// (drag to orbit round yourself, the wheel to zoom: climb/belayCam.js); P again (Snap) takes the picture, Esc (Back) goes on down.
import * as THREE from 'three';
import { C } from '../config.js';
import { ik2 } from '../char/rig.js';
import { B as BD, setBody, HERO } from '../char/body.js';   // HM2: you rappel with the model's own limbs
import { input } from '../core/input.js';
import { t, onLang } from '../data/lang.js';
import { inkEl } from '../ui/ink.js';
import { createBelayCam } from './belayCam.js';   // G-I3b3: the photo on the rope looks round with the belay's free orbit camera
import { damp } from '../core/ease.js';

export const RAPPEL = { slow: 1.5, fast: 3, accel: 5, wait: 1.2, hop: 1.3, standOut: 0.62, hopOut: 0.3, side: 3.6, back: 1.2, up: 0.5, ease: 4, end: 0.5 };
const UP = new THREE.Vector3(0, 1, 0), sstep = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export function createRappel({ scene, hero, cam, modes, ui = () => document.getElementById('ui') }) {
  const K = RAPPEL, camera = cam.camera, pose = hero.pose;
  const f = new THREE.Vector3(), r = new THREE.Vector3(), surf = new THREE.Vector3(), tie = new THREE.Vector3(), dir = new THREE.Vector3(), pole = new THREE.Vector3(), hand = new THREE.Vector3(), root = new THREE.Vector3(), look = new THREE.Vector3(), want = new THREE.Vector3(), tmp = new THREE.Vector3();
  // the rope: one thin bar from the anchor to the harness
  const rope = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1, 0.035), new THREE.MeshBasicMaterial({ color: C.pal.marigold })); rope.visible = false; rope.frustumCulled = false; scene.add(rope);
  // the pebbles (touch and mouse): Faster / Stop, held; and a one-line card at the top
  const held = { fast: false, stop: false };
  const pebble = (key, txt) => {
    const b = document.createElement('button'); b.className = 'inked rappelpeb'; b.style.cssText = 'position:fixed;bottom:22px;z-index:30;display:none;padding:10px 20px;font:600 17px system-ui,sans-serif;color:#26312f;touch-action:none;user-select:none'; b.style.cssText += key === 'fast' ? ';right:calc(50% + 12px)' : ';left:calc(50% + 12px)';
    const on = v => e => { held[key] = v; e.stopPropagation(); if (v) e.preventDefault(); };
    b.addEventListener('pointerdown', on(true)); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, on(false));
    ui().appendChild(b); return { b, txt };
  };
  const pebs = [pebble('fast', 'rappelFast'), pebble('stop', 'rappelStop')];
  // G-I3b3: the photo pebbles (taps): Photo while going down; Snap and Back while the camera is free
  const tap = (txt, side, fn) => {
    const b = document.createElement('button'); b.className = 'inked rappelpeb photopeb'; b.dataset.k = txt; b.style.cssText = `position:fixed;bottom:${side === 'up' ? 78 : 22}px;z-index:30;display:none;padding:10px 20px;font:600 17px system-ui,sans-serif;color:#26312f;touch-action:none;user-select:none;` + (side === 'up' ? 'left:50%;transform:translateX(-50%)' : side === 'r' ? 'left:calc(50% + 12px)' : 'right:calc(50% + 12px)');
    b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); fn(); });
    ui().appendChild(b); return { b, txt };
  };
  const taps = { photo: tap('photo', 'up', () => photoOn()), snap: tap('snap', 'r', () => snap()), back: tap('photoBack', 'l', () => photoOff()) };
  const view = createBelayCam(camera), at = new THREE.Vector3();
  input.hooks.down.push(p => { if (R?.pm) p.role = 'orbit'; });   // while the camera is free a drag looks round
  let toastT = 0;
  const card = document.createElement('div'); card.className = 'inked rappelcard'; card.style.cssText = 'position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:30;display:none;padding:8px 18px;font:600 16px system-ui,sans-serif;color:#26312f;pointer-events:none;white-space:nowrap'; ui().appendChild(card);
  const label = () => { pebs.forEach(p => { p.b.textContent = t(p.txt); }); Object.values(taps).forEach(p => { p.b.textContent = t(p.txt); }); card.textContent = t(toastT > 0 ? 'photoSaved' : R?.pm ? 'photoHint' : 'rappelHint'); };
  const shown = () => { const ph = !!R?.photo; pebs.forEach(p => { p.b.style.display = R && !R.pm ? 'block' : 'none'; }); taps.photo.b.style.display = ph && !R.pm ? 'block' : 'none'; taps.snap.b.style.display = taps.back.b.style.display = ph && R.pm ? 'block' : 'none'; };
  const paint = () => { shown(); label(); [...pebs, ...Object.values(taps)].forEach((p, i) => { if (p.b.style.display !== 'none') inkEl(p.b, { r: 16, fill: p.txt === 'snap' ? '#f2b441' : '#f8f0da', seed: 91 + i }); }); inkEl(card, { r: 14, fill: '#f8f0da', seed: 95 }); };
  onLang(() => { if (R) paint(); });
  let R = null;

  function start(o) {
    const w = o.wall; f.set(Math.sin(w.yaw), 0, Math.cos(w.yaw)); r.set(f.z, 0, -f.x);
    R = { ...o, y: o.top, s: 0, v: 0, t: 0, k: 0, ph: 0, done: false, blend: 0, camP: null, speedAvg: 0, pm: false, log: { frames: 0, maxV: 0, minOut: 9, maxOut: 0, time: 0, photos: 0, photoT: 0 } };
    R.anchor = o.anchor ?? new THREE.Vector3(w.x + f.x * w.depth(o.top + 0.8), o.top + 0.8, w.z + f.z * w.depth(o.top + 0.8));
    modes.setMode('rappel'); modes.uiOpen = true;
    card.style.display = 'block'; paint(); rope.visible = true;   // shown first: the ink outline measures the box
    place(0); camSnap();
  }
  const out = k => K.standOut + K.hopOut * k * Math.sin(Math.PI * R.ph);   // how far the hips are out from the rock
  // body and rope for the present y / phase
  function place(dt) {
    const w = R.wall, y = R.y, d = w.depth(y), o = out(R.k);
    R.out = o; surf.set(w.x + f.x * d, y, w.z + f.z * d);
    const hips = pose.hips.copy(surf).addScaledVector(f, o);
    pose.tail.copy(hips).addScaledVector(f, 0.18).addScaledVector(UP, -0.05);
    pose.chest.copy(hips).addScaledVector(UP, BD.hc * 0.857).addScaledVector(f, 0.2);
    pose.neck.copy(pose.chest).addScaledVector(UP, BD.cn).addScaledVector(f, 0.07);
    pose.head.copy(pose.neck).addScaledVector(UP, BD.nh).addScaledVector(f, 0.04);
    tie.copy(hips).addScaledVector(UP, 0.12).addScaledVector(f, -0.12); dir.subVectors(R.anchor, tie).normalize();
    for (const [k, sd] of [['l', 1], ['r', -1]]) {
      const sh = pose[k + 'Sh'].copy(pose.chest).addScaledVector(r, sd * BD.shW).addScaledVector(UP, BD.shUp);
      // arms: the guide hand up the rope, the brake hand low at the harness
      hand.copy(tie).addScaledVector(dir, sd > 0 ? 0.42 : -0.24).addScaledVector(r, sd * 0.07);
      pole.copy(r).multiplyScalar(sd * 0.8).addScaledVector(UP, -0.4).addScaledVector(f, 0.3);
      pose[k + 'Hand'].copy(hand); ik2(sh, hand, BD.armU, BD.armF, pole, pose[k + 'El']);
      // legs: the feet on the rock, level with the hips; in the hop they leave it and come in under the body
      const yf = y - 0.1, df = w.depth(yf) + 0.1, lift = sstep((Math.sin(Math.PI * R.ph) - 0.35) / 0.4) * R.k;
      const foot = pose[k + 'Foot'].set(w.x + f.x * df + r.x * sd * 0.2, yf, w.z + f.z * df + r.z * sd * 0.2);
      foot.addScaledVector(f, lift * 0.28).addScaledVector(UP, lift * 0.1);
      root.copy(hips).addScaledVector(r, sd * BD.hipW); root.y -= BD.hipDown;
      const reach = root.distanceTo(foot), max = (BD.legU + BD.legL) * 0.995; if (reach > max) foot.copy(root).addScaledVector(tmp.subVectors(foot, root).normalize(), max);
      pole.copy(UP).multiplyScalar(0.9).addScaledVector(r, sd * 0.25).addScaledVector(f, 0.15); foot.y += BD.gap; ik2(root, foot, BD.legU, BD.legL, pole, pose[k + 'Knee']); foot.y -= BD.gap;
    }
    // keep the hero where the sun, the labels and the walk will look for it
    hero.s.x = hips.x; hero.s.z = hips.z; hero.s.y = y - 0.9; hero.s.yaw = Math.atan2(-f.x, -f.z);
    // the rope: anchor to harness
    tmp.addVectors(R.anchor, tie).multiplyScalar(0.5); const L = R.anchor.distanceTo(tie);
    rope.position.copy(tmp); rope.scale.set(1, L, 1); rope.quaternion.setFromUnitVectors(UP, tmp.subVectors(R.anchor, tie).normalize());
    R.log.maxOut = Math.max(R.log.maxOut, o); R.log.minOut = Math.min(R.log.minOut, o);
  }
  // camera: out from the rock and to the side of the climber, looking at the hips (the same view as the long lead lines)
  function camTarget() {
    look.set(pose.hips.x, pose.hips.y + 0.1, pose.hips.z);
    want.copy(look).addScaledVector(r, K.side).addScaledVector(f, K.back).addScaledVector(UP, K.up);
    return want;
  }
  function camSnap() { camTarget(); camera.position.copy(want); camera.lookAt(look); camera.updateMatrixWorld(); R.camP = camera.position.clone(); }
  function camStep(dt) {
    camTarget(); R.camP.lerp(want, 1 - Math.exp(-K.ease * dt)); camera.position.copy(R.camP); camera.lookAt(look); camera.updateMatrixWorld();
  }

  function end() {
    const w = R.wall, o = R, d = w.depth(o.bottom + 1.2), spot = [w.x + f.x * (d + 1.0), w.z + f.z * (d + 1.0)];
    if (R.pm) view.end(); rope.visible = false; card.style.display = 'none'; pebs.forEach(p => { p.b.style.display = 'none'; held.fast = held.stop = false; }); Object.values(taps).forEach(p => { p.b.style.display = 'none'; });
    const yaw = Math.atan2(-f.x, -f.z);   // facing the wall
    modes.uiOpen = false; modes.setMode('walk'); hero.settle(0.4); hero.teleport(spot[0], spot[1], yaw); hero.s.speed = 0; cam.st.yaw = yaw; cam.st.pitch = 0;
    hero.update(0, { x: 0, y: 0, mag: 0, run: false }, cam.st.yaw); cam.update(1, hero, 0);
    const res = { ...R.log, time: R.t, spot }; const cb = R.onEnd; R = null; cb?.(res);
  }

  // G-I3b3: the photo on the rope
  function photoOn() { if (!R?.photo || R.pm) return false; R.pm = true; R.v = 0; input.orbit.dx = input.orbit.dy = 0; view.begin(); paint(); return true; }
  function photoOff() { if (!R?.pm) return false; R.pm = false; view.end(); R.camP = camera.position.clone(); paint(); return true; }
  function snap() {
    if (!R?.pm) return null; const png = R.photo.snap(); if (!png) return null;
    R.photo.save?.(png); R.log.photos++; R.log.lastPng = png.length; toastT = 2.2; label(); return png;
  }
  input.on('key', c => { if (!R?.photo || modes.mode !== 'rappel') return; if (c === 'KeyP') { if (R.pm) snap(); else photoOn(); } else if (c === 'Escape') photoOff(); });
  function update(dt) {
    if (!R) return;
    setBody(HERO);
    if (toastT > 0 && (toastT -= dt) <= 0) label();
    if (R.pm) {   // hanging still on the rope, the camera free (climb/belayCam.js: the centre is you)
      R.log.photoT += dt; R.v = 0; R.k += (0 - R.k) * damp(6, dt); place(dt);
      at.set(pose.hips.x, pose.hips.y - 1.2, pose.hips.z);
      view.update(dt, { wall: { front: f, right: r }, belayer: at, hips: pose.hips, head: pose.head, feet: [pose.lFoot, pose.rFoot], clip: pose.hips, fall: false, drag: [...input.pointers.values()].some(p => p.role === 'orbit') });
      return;
    }
    R.t += dt; R.log.frames++;
    const fast = held.fast || input.keys.has('KeyS') || input.keys.has('ArrowDown'), stop = held.stop || input.keys.has('KeyW') || input.keys.has('ArrowUp');
    let to = R.t < K.wait ? 0 : stop ? 0 : fast ? K.fast : K.slow;
    const left = R.y - R.bottom; if (left < 1.2) to = Math.min(to, Math.max(0.35, left * 1.2));   // the last metre: down to the ledge gently
    R.v += Math.sign(to - R.v) * Math.min(Math.abs(to - R.v), K.accel * dt);
    R.y = Math.max(R.bottom, R.y - R.v * dt); R.s = R.top - R.y; R.log.maxV = Math.max(R.log.maxV, R.v);
    // the hop: one each `hop` m of rope; no hop when you stand still
    R.ph = (R.s / K.hop) % 1; R.k += (Math.min(1, R.v / K.slow) - R.k) * damp(6, dt);
    place(dt); camStep(dt);
    if (R.y <= R.bottom + 1e-3 && R.v < 0.5) { R.wait = (R.wait || 0) + dt; if (R.wait > K.end) end(); }
  }
  return { start, update, get active() { return !!R; }, get state() { return R && { y: R.y, v: R.v, t: R.t, s: R.s, out: R.out, ph: R.ph, pm: R.pm, photos: R.log.photos }; }, held, photoOn, photoOff, snap, view: view.st };
}
