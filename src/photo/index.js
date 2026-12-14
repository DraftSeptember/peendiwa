// N14 photo mode (owner: "a photo system where the player picks Auto mode (a phone camera) or goes straight to Pro mode"). A lazy chunk: islandMain.js loads it on the first P or tap
// of the camera pebble. While it is open the game is paused (islandMain's logic runs frame() instead): the hero, the climb, Nok and the boat hold still, the wind, the grass, the
// birds and the sea keep moving (world/life.js, the sea), so the picture is alive but nothing runs away.
//   Auto (a phone): the camera stays where it was and turns where you drag; the wheel or a pinch zooms (16..64 mm); a tap on the picture or the shutter shoots; three filters
//     (Warm, Cool, Film); Selfie turns the camera round to face the hero, who can wave, give a thumbs-up or clap the chalk off (standing only).
//   Pro: a free orbit round the hero (climb/belayCam.js, the belay's camera: drag orbits, the wheel moves in and out, it never goes into the rock or the ground), the focal length
//     16..85 mm on the game's own wide lens (render/lens.js: the bend fades out by 35 mm), exposure +-2 EV, depth of field (focus distance and amount: a cheap blur in render/post.js),
//     a rule-of-thirds grid, and Hide HUD.
// A shot is the canvas as drawn (no HUD in it): a PNG for "Download PNG" and a small JPEG for the journal's Photos page, kept in IndexedDB (photo/store.js).
import * as THREE from 'three';
import { C } from '../config.js';
import { lens } from '../render/lens.js';
import { createBelayCam } from '../climb/belayCam.js';
import { groundHeight } from '../world/terrain.js';
import { t, onLang } from '../data/lang.js';
import { addShot } from './store.js';
import { posed, POSES } from './poses.js';
import { newPose } from '../char/rig.js';
import { buildHud } from './hud.js';
import './text.js';
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4();
const MODE_KEY = 'peendiwa.photoMode';
export const FOCAL = { min: 16, autoMax: 64, max: 85, bendTo: 35 };

export function createPhoto(env) {
  const { camera, cam, hero, post, canvas, modes, input, life, sea, sky } = env, P = post.photo;
  const bc = createBelayCam(camera), K = C.belay.cam;
  const S = {
    on: false, mode: (() => { try { return localStorage.getItem(MODE_KEY) === 'pro' ? 'pro' : 'auto'; } catch { return 'auto'; } })(),
    focal: 16, zoomAuto: 16, focalPro: 24, ev: 0, focus: 4, dof: 0, filter: 0, selfie: false, pose: 0, grid: true, hidden: false,
    yaw: 0, pitch: 0, sYaw: 0, sPitch: 0.12, sDist: 1.35, t: 0, shots: 0, last: null, busy: false,
  };
  const was = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 75, k: lens.k, ui: false };
  let fov0 = camera.fov, k0 = lens.k, posedDrawn = false;
  const pose = newPose();
  const api = { S, get on() { return S.on; }, open, close, shoot, setMode, setFocal, setFilter, setSelfie, setPose, set, frame, canPose };
  const hud = buildHud(api, env); api.hud = hud;

  // the lens: at 16 mm the game's own view (its field of view and wide-lens bend); longer, the bend fades out by 35 mm and the view narrows like a real lens
  function applyLens() {
    const f = S.focal, k = k0 * Math.max(0, Math.min(1, (FOCAL.bendTo - f) / (FOCAL.bendTo - FOCAL.min))), H = Math.tan(THREE.MathUtils.degToRad(fov0 / 2)) * FOCAL.min / (1 + k0);
    lens.k = k; camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(H * (1 + k) / f)); camera.updateProjectionMatrix();
  }
  addEventListener('resize', () => { if (S.on) { fov0 = camera.fov === was.fov ? fov0 : camera.fov; was.fov = fov0; applyLens(); } });
  const centre = out => out.copy(hero.pose.chest).lerp(hero.pose.head, 0.3);

  function open(mode) {
    if (S.on || !env.can()) return false;
    S.on = true; S.t = 0; S.hidden = false; S.selfie = false; S.pose = 0;
    was.pos.copy(camera.position); was.q.copy(camera.quaternion); was.fov = fov0 = camera.fov; was.k = k0 = lens.k; was.ui = modes.uiOpen; modes.uiOpen = true;
    input.orbit.dx = input.orbit.dy = 0; drag.n = 0;
    camera.getWorldDirection(_v); S.yaw = Math.atan2(_v.x, _v.z); S.pitch = Math.asin(Math.max(-1, Math.min(1, _v.y)));
    document.body.classList.add('photo-on'); P.on = true;
    setMode(mode || S.mode, true); hud.show(true); hud.sync();
    dispatchEvent(new CustomEvent('photo:open', { detail: { mode: S.mode, game: env.mode() } }));
    return true;
  }
  function close() {
    if (!S.on) return false;
    S.on = false; bc.end(); P.on = false; P.dof = 0; P.ev = 0; P.filter = 0;
    camera.position.copy(was.pos); camera.quaternion.copy(was.q); lens.k = was.k; camera.fov = was.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if (posedDrawn) { env.drawFigures(hero.pose); posedDrawn = false; }
    modes.uiOpen = was.ui; input.orbit.dx = input.orbit.dy = 0; input.keys.clear(); document.body.classList.remove('photo-on'); hud.show(false);
    dispatchEvent(new CustomEvent('photo:close'));
    return true;
  }
  function setMode(m, first = false) {
    if (!first && (m === 'pro') === (S.mode === 'pro')) return;   // F4: the one you are in: nothing to set up again (the Pro orbit was rebuilt round the hero, and the picture jumped)
    S.mode = m === 'pro' ? 'pro' : 'auto'; try { localStorage.setItem(MODE_KEY, S.mode); } catch { /* private window */ }
    if (S.mode === 'pro') {
      S.selfie = false; setPoseRaw(0); S.focal = S.focalPro; P.filter = 0;
      // the orbit starts where the camera is: same side, same distance (within the belay camera's limits), no swing
      centre(_w); _v.copy(first ? camera.position : camera.position).sub(_w); const d = Math.max(K.min, Math.min(K.max, _v.length() || K.dist));
      bc.begin(); bc.update(0, orbitInput());
      const st = bc.st; st.yaw = Math.atan2(_v.x, _v.z); st.pitch = Math.max(K.pitchMin, Math.min(K.pitchMax, Math.asin(Math.max(-1, Math.min(1, _v.y / (_v.length() || 1)))))); st.dist = st.eff = d; st.t = st.dur = C.climb.camSwing; st.from.p.copy(camera.position); st.from.q.copy(camera.quaternion);
      S.focus = Math.max(0.5, Math.min(60, d));
    } else { bc.end(); S.focal = S.zoomAuto; S.ev = 0; S.dof = 0; P.filter = S.filter; if (!first) { camera.getWorldDirection(_v); S.yaw = Math.atan2(_v.x, _v.z); S.pitch = Math.asin(Math.max(-1, Math.min(1, _v.y))); } }
    applyLens(); hud.sync();
  }
  function setFocal(f) { const max = S.mode === 'pro' ? FOCAL.max : FOCAL.autoMax; S.focal = Math.max(FOCAL.min, Math.min(max, f)); if (S.mode === 'pro') S.focalPro = S.focal; else S.zoomAuto = S.focal; applyLens(); hud.sync(); }
  function setFilter(i) { S.filter = ((i % 4) + 4) % 4; if (S.mode === 'auto') P.filter = S.filter; hud.sync(); }
  function setSelfie(on) { if (S.mode !== 'auto') return; S.selfie = !!on; S.sYaw = 0; S.sPitch = 0.12; if (!S.selfie) setPoseRaw(0); else { /* face the hero */ } hud.sync(); }
  function canPose() { return S.selfie && modes.mode === 'walk' && !env.boat() && hero.s.speed < 0.5; }
  function setPoseRaw(k) { S.pose = k; if (!k && posedDrawn) { env.drawFigures(hero.pose); posedDrawn = false; } }
  function setPose(k) { if (k && !canPose()) { hud.toast(t('phNoPose')); return false; } setPoseRaw(((k % POSES) + POSES) % POSES); hud.sync(); return true; }
  function set(k, v) {   // the Pro sliders and toggles
    if (k === 'ev') S.ev = Math.max(-2, Math.min(2, v)); else if (k === 'focus') S.focus = Math.max(0.5, Math.min(60, v)); else if (k === 'dof') S.dof = Math.max(0, Math.min(1, v));
    else if (k === 'grid') S.grid = !!v; else if (k === 'hidden') S.hidden = !!v; else if (k === 'focal') return setFocal(v);
    hud.sync();
  }

  // pointers on the picture: drag turns (Auto) or orbits (Pro); two fingers pinch-zoom; a short tap shoots (Auto)
  const drag = { n: 0, pts: new Map(), pinch: 0, moved: 0, t0: 0, dx: 0, dy: 0 };
  canvas.addEventListener('pointerdown', e => { if (!S.on) return; drag.pts.set(e.pointerId, [e.clientX, e.clientY]); drag.n = drag.pts.size; if (drag.n === 1) { drag.moved = 0; drag.t0 = performance.now(); } if (drag.n === 2) drag.pinch = spread(); });
  canvas.addEventListener('pointermove', e => {
    if (!S.on || !drag.pts.has(e.pointerId)) return; const [x0, y0] = drag.pts.get(e.pointerId), dx = e.clientX - x0, dy = e.clientY - y0; drag.pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (drag.pts.size >= 2) { const s = spread(); if (drag.pinch > 0 && s > 0) setFocal(S.focal * s / drag.pinch); drag.pinch = s; drag.moved += 99; return; }
    drag.moved += Math.abs(dx) + Math.abs(dy); drag.dx += dx; drag.dy += dy;
  });
  const lift = e => { if (!drag.pts.has(e.pointerId)) return; drag.pts.delete(e.pointerId); const tap = S.on && drag.n === 1 && drag.moved < 8 && performance.now() - drag.t0 < 450 && S.mode === 'auto'; if (!drag.pts.size) { drag.n = 0; drag.pinch = 0; } if (tap && e.type === 'pointerup') shoot(); };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  const spread = () => { const p = [...drag.pts.values()]; return p.length < 2 ? 0 : Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); };
  addEventListener('wheel', e => { if (!S.on || S.mode !== 'auto' || !e.deltaY) return; setFocal(S.focal * Math.exp(-Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 240) * 0.0016)); }, { passive: true });   // (Pro: the belay camera's own wheel moves in and out)

  function orbitInput() {   // what climb/belayCam.js needs, made from the hero: its centre is the hero's chest (belayer + 1.2 m, half way to the "clip" = the same point)
    centre(_w); const f = { x: Math.sin(hero.s.yaw ?? 0), z: Math.cos(hero.s.yaw ?? 0) };
    return { wall: { front: f, right: { x: -f.z, z: f.x } }, belayer: { x: _w.x, y: _w.y - 1.2, z: _w.z }, clip: _w.clone(), hips: _w.clone(), head: hero.pose.head, feet: [hero.pose.lFoot, hero.pose.rFoot], fall: false, drag: drag.n > 0 };
  }
  // ---- every frame while open (instead of the game's logic)
  function frame(dt, t) {
    S.t += dt; P.t = t;
    life?.update(dt, t); sea.update(camera.position, t); input.orbit.dx = input.orbit.dy = 0;   // life keeps moving; the walk camera gets none of the drag
    const dx = drag.dx, dy = drag.dy; drag.dx = drag.dy = 0;
    if (S.mode === 'pro') {
      input.orbit.dx = dx; input.orbit.dy = dy; bc.update(dt, orbitInput()); input.orbit.dx = input.orbit.dy = 0;
      P.ev = S.ev; P.dof = S.dof; P.focus = S.focus; P.filter = 0;
    } else {
      P.ev = 0; P.dof = 0; P.filter = S.filter;
      const s = C.cam.orbitSpeed * Math.min(1, S.focal / 16 * 0.6 + 0.4) * (16 / S.focal) ** 0.5;   // longer lens, finer turn
      if (S.selfie) {   // the camera at arm's length in front of the hero's face, looking back at it; drag swings it round a little
        S.sYaw = Math.max(-1.1, Math.min(1.1, S.sYaw - dx * 0.006)); S.sPitch = Math.max(-0.25, Math.min(0.7, S.sPitch + dy * 0.004));
        const head = hero.pose.head, y = (hero.s.yaw ?? 0) + S.sYaw;
        _v.set(Math.sin(y) * Math.cos(S.sPitch), Math.sin(S.sPitch), Math.cos(y) * Math.cos(S.sPitch)).multiplyScalar(S.sDist).add(head); _v.y = Math.max(_v.y, groundHeight(_v.x, _v.z) + 0.3);
        camera.position.copy(_v); _w.copy(head).addScaledVector(UP, -0.12); camera.lookAt(_w);
      } else {   // the phone: it stays where you stood and turns
        S.yaw -= dx * s; S.pitch = Math.max(-1.2, Math.min(1.2, S.pitch - dy * s));
        _v.set(Math.sin(S.yaw) * Math.cos(S.pitch), Math.sin(S.pitch), Math.cos(S.yaw) * Math.cos(S.pitch)).add(camera.position); camera.lookAt(_v);
      }
      camera.updateMatrixWorld();
    }
    sky.position.set(camera.position.x, 0, camera.position.z);
    if (S.pose && canPose()) { env.drawFigures(posed(hero.pose, pose, S.pose, hero.s.yaw ?? 0, S.t)); posedDrawn = true; } else if (posedDrawn) { env.drawFigures(hero.pose); posedDrawn = false; }
    hud.frame(dt);
  }

  // ---- the shot: the frame as drawn now (the HUD is not on the canvas), a PNG up to 1920 px wide and a 320 px JPEG for the album
  const full = document.createElement('canvas'), small = document.createElement('canvas');
  async function shoot() {
    if (!S.on || S.busy) return null; S.busy = true;
    try {
      env.draw(); const W = canvas.width, H = canvas.height, k = Math.min(1, 1920 / W);
      full.width = Math.round(W * k); full.height = Math.round(H * k); full.getContext('2d').drawImage(canvas, 0, 0, full.width, full.height);
      small.width = 320; small.height = Math.round(320 * H / W); small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
      hud.flash();
      const thumb = small.toDataURL('image/jpeg', 0.82), png = await new Promise(r => full.toBlob(r, 'image/png'));
      if (!png) throw new Error('no png');
      const id = await addShot({ thumb, png, w: full.width, h: full.height, where: env.here(), game: env.mode(), mode: S.mode, filter: S.mode === 'auto' ? S.filter : 0, focal: Math.round(S.focal), ev: S.mode === 'pro' ? S.ev : 0, dof: S.mode === 'pro' ? S.dof : 0 });
      S.shots++; S.last = { id, w: full.width, h: full.height, bytes: png.size }; hud.toast(t('phSaved'));
      dispatchEvent(new CustomEvent('photo:shot', { detail: S.last }));
      return S.last;
    } catch (err) { hud.toast(t('phFail')); console.warn('[photo]', err); return null; } finally { S.busy = false; }
  }

  // keys while open: Space / Enter / P shoot, M Auto <-> Pro, H hide the controls, G grid, S selfie, F filter, Esc closes. Nothing else reaches the game.
  addEventListener('keydown', e => {
    if (!S.on) return; const c = e.code; if (e.target?.closest?.('input[type=range]') && /Arrow|Home|End|Page/.test(c)) return;
    e.stopImmediatePropagation(); if (c !== 'Tab') e.preventDefault(); if (e.repeat) return;
    if (c === 'Escape') { if (S.hidden) set('hidden', false); else close(); } else if (c === 'Space' || c === 'Enter' || c === 'KeyP') shoot(); else if (c === 'KeyM') setMode(S.mode === 'pro' ? 'auto' : 'pro');
    else if (c === 'KeyH') set('hidden', !S.hidden); else if (c === 'KeyG') set('grid', !S.grid); else if (c === 'KeyS' && S.mode === 'auto') setSelfie(!S.selfie); else if (c === 'KeyF' && S.mode === 'auto') setFilter(S.filter + 1);
    else if (/^Digit[1-4]$/.test(c) && S.mode === 'auto') { const i = +c.slice(5) - 1; if (S.selfie) setPose(i); else setFilter(i); }
    else if (c === 'Equal' || c === 'NumpadAdd') setFocal(S.focal * 1.15); else if (c === 'Minus' || c === 'NumpadSubtract') setFocal(S.focal / 1.15);
  }, true);
  addEventListener('keyup', e => { if (S.on) e.stopImmediatePropagation(); }, true);
  onLang(() => hud.sync());
  return api;
}
