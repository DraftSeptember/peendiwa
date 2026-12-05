// G13 Inspect ("Look"): from a problem's marker the camera orbits the face (drag; wheel or pinch = distance, 0.6-2.5 m off the rock). A tap on a hold or a bare foot spot draws a chalk tick
// under it, or wipes it (max 4 per problem, saved; a ticked hold is Dialed-in). Back pebble, Esc or L returns to walking. The climber is not drawn meanwhile.
import * as THREE from 'three';
import { C } from '../config.js';
import { input } from '../core/input.js';
import { modes } from '../core/modes.js';
import { getTickMarks, setTickMarks } from '../core/save.js';
import { isProject } from './project.js';
import { screenToRay, worldToScreen } from '../render/lens.js';
import { createInspectCam } from './climbCam.js';
import { inkEl } from '../ui/ink.js';
import { pebble, icon, ICONS } from '../ui/buttons.js';
import { t, onLang } from '../data/lang.js';

const I = C.climb.inspect, M = C.climb.mastery, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const gp = new THREE.Vector3(), sp = new THREE.Vector2(), at = new THREE.Vector3(), plane = new THREE.Plane(), rc = new THREE.Raycaster(), A = { p: new THREE.Vector3(), n: new THREE.Vector3(), t: new THREE.Vector3() };

export function createInspect({ climb, cam }) {
  const camera = cam.camera, icam = createInspectCam(camera), ui = document.getElementById('ui');
  const S = { on: false, picking: false, spots: [], id: null, wall: null, marks: [], yaw: 0, y: 1.8, dist: I.dist, clock: 0, tap: null, pinch: 0, msgT: 0, touch: matchMedia('(pointer: coarse)').matches };
  const back = pebble(ui, 'cback', 13, () => t('back'), () => exit()); back.id = 'inspectback'; back.insertAdjacentHTML('beforeend', icon(ICONS.back)); back.style.display = 'none';
  const chip = document.createElement('div'); chip.id = 'inspectchip'; chip.className = 'inked chip look'; chip.style.display = 'none'; chip.setAttribute('role', 'status'); ui.appendChild(chip);
  // P1 "Start here" (projects only): a pebble turns picking on; every found hold a section try may start from gets a ring, a tap on one starts there
  const start = document.createElement('button'); start.id = 'startpill'; start.className = 'inked sm'; start.style.cssText = 'position:fixed;right:calc(16px + env(safe-area-inset-right));top:calc(16px + env(safe-area-inset-top));z-index:6;min-height:52px;padding:8px 18px;font-weight:800;font-size:17px;display:none';
  start.addEventListener('pointerdown', e => e.stopPropagation()); start.addEventListener('click', () => { S.picking = !S.picking; startText(); text(); }); ui.appendChild(start);
  const rings = document.createElement('div'); rings.id = 'startrings'; rings.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden'; ui.insertBefore(rings, ui.firstChild);
  function startText() {
    start.style.display = S.on && S.spots.length ? '' : 'none'; rings.style.display = S.on && S.picking ? '' : 'none';
    if (!S.on || !S.spots.length) return;
    start.textContent = t(S.picking ? 'startOff' : 'startHere'); start.setAttribute('aria-pressed', S.picking); inkEl(start, { r: 14, fill: S.picking ? '#e9e2cf' : '#f2b441', seed: 91 });
  }
  const spots = () => { S.spots = isProject(S.wall.b) ? climb.spots(S.id).map(q => q.i) : []; rings.replaceChildren(...S.spots.map(() => { const e = document.createElement('i'); e.style.cssText = 'position:absolute;width:34px;height:34px;margin:-17px;border:3px solid var(--mari);border-radius:50%;box-shadow:0 0 0 2px var(--ink)'; return e; })); startText(); };
  function placeRings() { S.spots.forEach((i, n) => { const w = S.wall, h = w.holds[i], e = rings.children[n]; w.gripPos(h, 0, gp); const seen = at.subVectors(camera.position, gp).dot(h.n) > 0; worldToScreen(gp, camera, sp); e.style.display = seen && sp.x > 0 && sp.y > 0 && sp.x < innerWidth && sp.y < innerHeight ? '' : 'none'; e.style.left = sp.x.toFixed(1) + 'px'; e.style.top = sp.y.toFixed(1) + 'px'; }); }
  function startAt(i) { const id = S.id; exit(); return climb.enter(id, i); }
  const text = () => { if (!S.on) return; const [a, b] = S.picking ? [t('startHere'), t('startPick')] : S.msgT > 0 ? [t('ticks', S.marks.length, M.ticks), t('tickFull')] : [t('ticks', S.marks.length, M.ticks), t(S.touch ? 'lookT' : 'lookM')]; chip.innerHTML = `<b></b><small></small>`; chip.children[0].textContent = a; chip.children[1].textContent = b; inkEl(chip, { seed: 33 }); };
  onLang(() => { text(); startText(); });
  const pills = v => document.querySelectorAll('.wpeb').forEach(b => { b.style.display = v ? '' : 'none'; });

  function enter(id) {
    const w = climb.walls[id]; if (!w || modes.mode !== 'walk' || modes.uiOpen) return false;
    const ys = w.holds.map(h => h.y);
    Object.assign(S, { on: true, id, wall: w, marks: getTickMarks(id), yaw: 0, y: clamp((Math.min(...ys) + Math.max(...ys)) / 2, 0.5, w.h - 0.3), dist: camera.aspect < 1 ? I.distPortrait : I.dist, tap: null, pinch: 0, msgT: 0, picking: false });
    w.setTicks(S.marks); modes.setMode('inspect'); icam.begin(); back.style.display = ''; chip.style.display = 'block'; pills(false); spots(); text(); return true;
  }
  function exit() {
    if (!S.on) return; S.on = false; S.picking = false; startText(); modes.setMode('walk'); back.style.display = chip.style.display = 'none'; pills(true); cam.st.yaw = Math.atan2(-S.wall.front.x, -S.wall.front.z); cam.st.pitch = 0;
  }

  // ---------- tick marks
  const spotWorld = (w, m) => { const s = w.tickSpot(m); return s ? w.surf(s[0], s[1], A).p : null; };
  // what is under the finger: the hold whose grip point the view ray passes closest to (in that hold's depth plane), else the spot of bare rock it hits
  function pick(x, y) {
    const w = S.wall, ray = screenToRay(x, y, camera); let hold = null, bd = M.tickPick;
    for (const h of w.holds) for (let s = 0; h.stage && s < h.slots.length; s++) { /* G13c: a hold never found is bare rock to the eye, a tap there ticks the spot */ w.gripPos(h, s, gp); plane.setFromNormalAndCoplanarPoint(h.n, gp); const d = ray.intersectPlane(plane, at) ? at.distanceTo(gp) : 9; if (d < bd) { bd = d; hold = h; } }
    if (hold) return { hold };
    rc.ray.copy(ray); const hit = rc.intersectObject(w.b.mesh, false)[0]; if (!hit) return null;
    const q = w.uy(hit.point); return Math.abs(q.u) <= w.hw + 0.1 && q.y > 0.1 && q.y < w.h ? { u: +q.u.toFixed(3), y: +q.y.toFixed(3), p: hit.point.clone() } : null;
  }
  function tap(x, y) {
    const w = S.wall, q = pick(x, y); if (!q) return 'miss';
    if (S.picking) { if (!q.hold || !S.spots.includes(q.hold.i)) return 'miss'; startAt(q.hold.i); return 'start'; }
    let k = q.hold ? S.marks.findIndex(m => m.h === q.hold.i) : -1;
    if (!q.hold) { let bd = M.tickWipe; S.marks.forEach((m, i) => { const p = spotWorld(w, m); if (!p) return; const d = p.distanceTo(q.p); if (d < bd) { bd = d; k = i; } }); }   // a tap on a drawn tick wipes it
    let res;
    if (k >= 0) { S.marks.splice(k, 1); res = 'wiped'; S.msgT = 0; }
    else if (S.marks.length >= M.ticks) { res = 'full'; S.msgT = 2.5; }
    else { S.marks.push(q.hold ? { h: q.hold.i } : { u: q.u, y: q.y }); res = 'added'; S.msgT = 0; }
    if (res !== 'full') { setTickMarks(S.id, S.marks); w.setTicks(S.marks); spots(); }
    text(); return res;
  }

  // ---------- pointers: one drags (orbit) or taps, two pinch (distance)
  const zoom = d => { S.dist = clamp(d, I.min, I.max); };
  const spread = () => { const [a, b] = [...input.pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  input.on('down', p => {
    if (modes.mode !== 'inspect') return;
    const touch = p.type !== 'mouse'; if (touch !== S.touch) { S.touch = touch; text(); }
    if (input.pointers.size > 1) { S.tap = null; S.pinch = spread(); } else S.tap = { id: p.id, t: S.clock, moved: 0 };
  });
  input.on('move', p => {
    if (modes.mode !== 'inspect') return;
    if (input.pointers.size > 1) { const d = spread(); if (S.pinch > 0 && d > 0) zoom(S.dist * S.pinch / d); S.pinch = d; return; }
    if (S.tap?.id === p.id) { S.tap.moved += Math.hypot(p.dx, p.dy); if (S.tap.moved < I.tapPx) return; }
    S.yaw = clamp(S.yaw - p.dx * I.turn, -I.yaw, I.yaw); S.y = clamp(S.y + p.dy * I.lift * Math.max(1, S.wall.h / 12), 0.5, S.wall.h - 0.3);   // L4: the long walls scroll faster
  });
  input.on('up', (p, e) => {
    if (modes.mode !== 'inspect') return;
    S.pinch = 0; const q = S.tap; if (!q || q.id !== p.id) return; S.tap = null;
    if (e.type !== 'pointercancel' && q.moved < I.tapPx && S.clock - q.t < I.tapT) tap(p.x, p.y);
  });
  addEventListener('wheel', e => { if (modes.mode === 'inspect') zoom(S.dist * Math.exp(e.deltaY * I.zoom)); }, { passive: true });
  input.on('key', c => { if (c === 'Escape' && S.on) exit(); });

  function update(dt) { S.wall.focus(S.y); S.wall.morph(dt); S.clock += dt; if (S.msgT > 0 && (S.msgT -= dt) <= 0) text(); icam.update(dt, S.wall, S); if (S.picking) placeRings(); }
  return { enter, exit, update, tap, pick, startAt, S, cam: icam };
}
