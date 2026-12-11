// N6: Decorate mode at My Camp, and the first piece of the surface grid. Six things (lantern, rug, flag, chair, plant pot, crash pad stack) snap to a 0.5 m grid; a ghost shows where the
// next one goes (green fits, red does not) and a 7x7 grid of 0.5 m cells under it shows what the ground allows: slope under 15 degrees, flat enough under the footprint, nothing in the
// way (the colliders of the island and of the camp), inside the camp, above the water. N19: twelve more things (world/decor.js), six to a page of the palette, some locked until play
// opens them; sitting on the bench and the hammock (world/decorSit.js). N17: the grid wears the surface scan's look (world/scanLook.js). The placed things are two merged meshes (N19: with and without a shadow) and are saved with the game (core/save.js camp.items).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { screenToRay } from '../render/lens.js';
import { input } from '../core/input.js';
import { groundHeight } from './terrain.js';
import { L } from './campLayout.js';
import { part, tri, propMat } from './campProps.js';
import { getCamp, setCamp, CAMP_ITEMS, CAMP_MAX } from '../core/save.js';
import { t } from '../data/lang.js';
import { C } from '../config.js';
import { gridMesh } from './scanLook.js';   // N17
import { DECOR, lockOf, buy } from './decor.js';   // N19
import { createDecorSit } from './decorSit.js';   // N19

export const MAX_SLOPE = 15, CELL = 0.5, GRID = 7, PAGE = 6;
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), Y = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
// r: footprint radius (m), h: height, flat: walked over (no collider); make(): the geometry, base at y = 0
export const ITEMS = {
  lantern: { r: 0.3, h: 0.5, make: () => [part(Y(0.14, 0.16, 0.06), '#3b3a36', 0, 0.03, 0), part(B(0.18, 0.26, 0.18), '#ffd36b', 0, 0.2, 0), part(Y(0.02, 0.14, 0.1, 4), '#3b3a36', 0, 0.38, 0), part(B(0.2, 0.025, 0.2), '#3b3a36', 0, 0.075, 0)] },
  rug: { r: 1.15, h: 0.04, flat: true, make: () => [part(B(2.0, 0.03, 1.4), '#d9683c', 0, 0.015, 0), part(B(1.7, 0.034, 1.1), '#f4ecd8', 0, 0.017, 0), part(B(1.3, 0.038, 0.7), '#2fa3a0', 0, 0.019, 0)] },
  flag: { r: 0.3, h: 1.9, make: () => [part(Y(0.16, 0.2, 0.14, 7), '#a8a38e', 0, 0.07, 0), part(Y(0.03, 0.03, 1.8, 5), '#8a6f55', 0, 0.95, 0), tri([0, 1.8, 0], [0, 1.35, 0], [0.62, 1.58, 0.04], '#f2b441')] },
  chair: { r: 0.45, h: 0.95, make: () => [part(B(0.5, 0.05, 0.5), '#2fa3a0', 0, 0.42, 0), part(B(0.5, 0.5, 0.05), '#2a9794', 0, 0.7, -0.23), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => part(Y(0.025, 0.025, 0.42, 5), '#8a6f55', a * 0.22, 0.21, b * 0.22))] },
  pot: { r: 0.32, h: 0.7, make: () => [part(Y(0.2, 0.14, 0.3, 8), '#d9683c', 0, 0.15, 0), part(Y(0.19, 0.19, 0.03, 8), '#6b4f3a', 0, 0.3, 0), part(new THREE.IcosahedronGeometry(0.2, 0), '#5f9b4c', 0, 0.48, 0), part(new THREE.ConeGeometry(0.09, 0.4, 5), '#3f7a45', 0.1, 0.55, 0.02, 0, 0, -0.3), part(new THREE.ConeGeometry(0.09, 0.36, 5), '#7db25a', -0.1, 0.52, -0.04, 0, 0, 0.3)] },
  pad: { r: 0.9, h: 0.5, make: () => [part(B(1.25, 0.14, 0.95), '#2fa3a0', 0, 0.07, 0), part(B(1.2, 0.14, 0.9), '#f2b441', 0.04, 0.21, 0.02, 0.18), part(B(1.15, 0.14, 0.85), '#d9683c', -0.03, 0.35, -0.02, -0.12)] },
};
Object.assign(ITEMS, DECOR);   // N19: twelve more (world/decor.js); a long thing (hammock, lights, flag line, awning) has a collider per post: cols
ITEMS.chair.shade = ITEMS.pad.shade = true;   // N19: only the large things cast a shadow (decor.js shade); the small ones and a thing's small bits are drawn in a second mesh without one
const geos = {}, geoOf = k => (geos[k] ||= mergeGeometries([...ITEMS[k].make(), ...(ITEMS[k].bits?.() ?? [])]));
const partsOf = k => (geos['s:' + k] ||= { lit: ITEMS[k].shade ? mergeGeometries(ITEMS[k].make()) : null, flat: ITEMS[k].shade ? (ITEMS[k].bits ? mergeGeometries(ITEMS[k].bits()) : null) : geoOf(k) });
export const DECOR_CULL = 45;   // m: the decorations are not drawn when the camera is farther than this from them
const snap = v => Math.round(v / CELL) * CELL, deg = a => a * 180 / Math.PI;
// a thing's colliders in island metres: [[x, z, r]] (local cols turned by its yaw; one circle of r at its middle when it has none)
const colsOf = (k, x, z, yaw) => (ITEMS[k].cols ?? [[0, 0, ITEMS[k].r]]).map(([a, b, r]) => [x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw), r]);

export function createPlacer({ group, hero, camera, modes, colliders, camp, journal, input: inp = input }) {
  const sea = C.world.seaLevel, rect = L.rect, items = [], api = { items, on: false, kind: 'lantern', yaw: 0, aim: [0, 0], code: 'ok', MAX_SLOPE, max: CAMP_MAX };
  const slope = (x, z, e = 0.5) => deg(Math.atan(Math.hypot(groundHeight(x + e, z) - groundHeight(x - e, z), groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e)));
  const foot = (k, x, z) => { const r = ITEMS[k].r * 0.8; return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => groundHeight(x + a, z + b)); };
  const near = (x, z, R = 7) => colliders.filter(c => c.h > 0.15 && Math.abs(c.x - x) < R + c.r && Math.abs(c.z - z) < R + c.r);
  // the surface check: 'ok' or why not
  function check(k, x, z, list = near(x, z), yaw = api.yaw) {
    const it = ITEMS[k], own = colsOf(k, x, z, yaw); if (!lockOf(k).open) return 'locked'; if (items.length >= CAMP_MAX) return 'full';
    if ([[x, z, 0.8], ...own.map(([a, b]) => [a, b, 0.4])].some(([a, b, m]) => a < rect[0] + m || a > rect[2] - m || b < rect[1] + m || b > rect[3] - m)) return 'edge';
    const hs = foot(k, x, z), lo = Math.min(...hs), hi = Math.max(...hs); if (lo < sea + 0.3) return 'edge';
    if (Math.max(slope(x, z), ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => slope(x + a * it.r * 0.8, z + b * it.r * 0.8))) > MAX_SLOPE || hi - lo > 0.1 + it.r * 0.28) return 'slope';
    if (own.some(([a, b, r]) => list.some(c => Math.hypot(a - c.x, b - c.z) < c.r + r) || Math.hypot(hero.s.x - a, hero.s.z - b) < r + 0.3)) return 'hit';
    if (k === 'rug' && items.some(i => i.k === 'rug' && Math.hypot(i.x - x, i.z - z) < 1.7)) return 'hit';
    return 'ok';
  }
  api.check = check;

  // ---- the placed things: two merged meshes, the large things with their shadow ('camp-decor') and the small ones without ('camp-decor-small')
  const mk = (name, shadow) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), propMat()); m.castShadow = shadow; m.receiveShadow = true; m.visible = false; m.name = name; group.add(m); return m; };
  const mesh = mk('camp-decor', true), small = mk('camp-decor-small', false), meshes = [mesh, small];
  // O1: a thing stands 3 cm into the ground where its footprint is lowest (none of its foot floats); a flat thing (the rug) lies on the ground's plane under it (tiltOf), 1 cm up
  const yOf = (k, x, z) => { const hs = foot(k, x, z); return ITEMS[k].flat ? hs.reduce((a, b) => a + b, 0) / hs.length + 0.012 : Math.min(...hs) - 0.03; };
  const tiltOf = (k, x, z, g) => { if (!ITEMS[k].flat) return g; const hs = foot(k, x, z), r = ITEMS[k].r * 0.8; return g.rotateZ(Math.atan((hs[1] - hs[2]) / (2 * r))).rotateX(-Math.atan((hs[3] - hs[4]) / (2 * r))); };
  function rebuild() {
    for (const [m, key] of [[mesh, 'lit'], [small, 'flat']]) {
      for (const i of items) i.y = yOf(i.k, i.x, i.z);   // O1: (a save made before keeps its things too: they settle again)
      const gs = items.map(i => { const g = partsOf(i.k)[key]?.clone(); return g && tiltOf(i.k, i.x, i.z, g.rotateY(i.yaw)).translate(i.x, i.y, i.z); }).filter(Boolean); m.geometry.dispose(); m.geometry = gs.length ? mergeGeometries(gs) : new THREE.BufferGeometry(); m.geometry.computeBoundingSphere(); m.userData.n = gs.length;
    }
    cull();
  }
  // far away (more than DECOR_CULL m from the camera to the nearest edge of what is placed): not drawn
  const cull = () => { for (const m of meshes) { const b = m.geometry.boundingSphere; m.visible = m.userData.n > 0 && !!b && camera.position.distanceTo(b.center) - b.radius < DECOR_CULL; } };
  const save = () => setCamp(c => { c.items = items.map(({ k, x, z, yaw }) => ({ k, x, z, yaw })); });
  function add(k, x, z, yaw) {
    const it = ITEMS[k], o = { k, x, z, yaw, y: yOf(k, x, z), cols: it.flat ? [] : colsOf(k, x, z, yaw).map(([a, b, r]) => ({ x: a, z: b, r: it.cols ? r : r * 0.85, h: it.h, deco: true })) };
    items.push(o); colliders.push(...o.cols); return o;
  }
  for (const i of getCamp().items) add(i.k, i.x, i.z, i.yaw); rebuild();
  api.place = () => {
    if (!api.on) return 'off'; const [x, z] = api.aim, code = check(api.kind, x, z);
    if (code === 'locked') { const l = lockOf(api.kind); if (l.why === 'coins' && buy(api.kind)) { camp.toast(t('decoBought', t('campItems')[api.kind])); gridAt = ''; return 'bought'; } camp.toast(t('decoHint')[l.why](l.need, l.have)); return code; }
    if (code !== 'ok') return code;
    add(api.kind, x, z, api.yaw); rebuild(); save(); camp.toast(t('campPlaced')); return 'ok';
  };
  api.take = () => {
    const [x, z] = api.aim; let best = null, bd = 1e9; for (const i of items) { const d = Math.hypot(i.x - x, i.z - z) - ITEMS[i.k].r; if (d < bd) { bd = d; best = i; } }
    if (!best || bd > 0.6) { camp.toast(t('campNone')); return false; }
    items.splice(items.indexOf(best), 1); for (const c of best.cols) if (colliders.includes(c)) colliders.splice(colliders.indexOf(c), 1); rebuild(); save(); camp.toast(t('campTaken')); return true;
  };
  api.select = k => { if (!ITEMS[k]) return false; api.kind = k; api.page = Math.floor(CAMP_ITEMS.indexOf(k) / PAGE); setGhost(); return true; };
  api.lock = k => lockOf(k ?? api.kind); api.page = 0; api.pages = Math.ceil(CAMP_ITEMS.length / PAGE);
  api.flip = d => { api.page = (api.page + d + api.pages) % api.pages; camp.hud?.deco(true); return api.page; };
  // N19: sitting on the bench and the hammock
  api.seats = createDecorSit({ hero, modes, camp, journal, colliders, items, ITEMS, inp });
  api.turn = () => { api.yaw = (api.yaw + Math.PI / 4) % (Math.PI * 2); return api.yaw; };

  // ---- the ghost and the grid
  const green = new THREE.MeshBasicMaterial({ color: '#4fd16a', transparent: true, opacity: 0.5, depthWrite: false, fog: false }), red = new THREE.MeshBasicMaterial({ color: '#e5483b', transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  const ghost = new THREE.Mesh(geoOf('lantern'), green); ghost.visible = false; ghost.renderOrder = 5; group.add(ghost);
  function setGhost() { ghost.geometry = geoOf(api.kind); }
  // N17: the grid has the surface scan's look (world/scanLook.js): soft tiles with an ink line, green where it fits, coral where it does not
  const grid = gridMesh({ Color: THREE.Color, ShaderMaterial: THREE.ShaderMaterial, BufferGeometry: THREE.BufferGeometry, BufferAttribute: THREE.BufferAttribute, Mesh: THREE.Mesh, DoubleSide: THREE.DoubleSide }, GRID * GRID, 'camp-grid'); group.add(grid); let gridAt = '', cellOk = [];   // (the classes, never the whole namespace: that keeps all of three.js, +41 KB gzip)
  function paintGrid(x, z) {
    const key = x + ',' + z + ',' + api.kind + items.length + ',' + api.yaw; if (key === gridAt) return; gridAt = key; const list = near(x, z, 5), half = GRID / 2 * CELL; cellOk = [];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const cx = x - half + (i + 0.5) * CELL, cz = z - half + (j + 0.5) * CELL, good = cx > rect[0] + 0.3 && cx < rect[2] - 0.3 && cz > rect[1] + 0.3 && cz < rect[3] - 0.3 && groundHeight(cx, cz) > sea + 0.3 && slope(cx, cz, 0.25) <= MAX_SLOPE && !list.some(c => Math.hypot(cx - c.x, cz - c.z) < c.r + 0.2);
      cellOk.push(good); const s = CELL * 0.48;
      grid.put(j * GRID + i, [[-s, -s], [s, -s], [s, s], [-s, s]].map(([a, b]) => [cx + a, groundHeight(cx + a, cz + b) + 0.05, cz + b]), good ? 'flat' : 'no', Math.hypot(cx - x, cz - z));
    }
    grid.done(GRID * GRID);
  }
  api.cells = () => cellOk.slice(); api.ghost = ghost; api.grid = grid; api.decor = mesh; api.decorSmall = small; api.cull = cull;

  // ---- aim: the point 2.6 m in front of the hero, or the ground under the mouse (after the mouse moved)
  let lm = null, mouse = false;
  function groundUnder(sx, sy) {
    const ray = screenToRay(sx, sy, camera), p = new THREE.Vector3(); let prev = 0.3;
    for (let d = 0.3; d < 30; d += 0.25) { ray.at(d, p); if (p.y <= groundHeight(p.x, p.z)) { for (let k = 0; k < 5; k++) { const m = (prev + d) / 2; ray.at(m, p); if (p.y <= groundHeight(p.x, p.z)) d = m; else prev = m; } return [p.x, p.z]; } prev = d; }
    return null;
  }
  api.aimAt = (x, z) => { api.aim = [snap(x), snap(z)]; mouse = false; api.fixed = true; };
  api.update = function (dt) {
    api.seats.update(dt); cull();
    if (!api.on) { ghost.visible = grid.visible = false; return; }
    const m = inp.mouse; if (m && (!lm || lm.x !== m.x || lm.y !== m.y)) { lm = { x: m.x, y: m.y }; mouse = true; api.fixed = false; } if (hero.s.speed > 0.4 || inp.keys.has('KeyW') || inp.keys.has('KeyS')) { mouse = false; api.fixed = false; }
    if (!api.fixed) {
      let x = hero.s.x + Math.sin(hero.s.yaw) * 2.6, z = hero.s.z + Math.cos(hero.s.yaw) * 2.6;
      if (mouse && lm) { const g = groundUnder(lm.x, lm.y); if (g && Math.hypot(g[0] - hero.s.x, g[1] - hero.s.z) < 12) [x, z] = g; }
      api.aim = [snap(x), snap(z)];
    }
    const [x, z] = api.aim, list = near(x, z); api.code = check(api.kind, x, z, list);
    ghost.visible = grid.visible = true; ghost.material = api.code === 'ok' ? green : red; ghost.position.set(x, yOf(api.kind, x, z), z); ghost.rotation.y = api.yaw; paintGrid(x, z);
  };
  api.enter = () => { if (api.on || camp.own.size || modes.mode !== 'walk') return false; api.on = true; api.fixed = false; setGhost(); gridAt = ''; camp.hud?.deco(true); return true; };
  api.exit = () => { if (!api.on) return false; api.on = false; ghost.visible = grid.visible = false; camp.hud?.deco(false); return true; };
  inp.on('key', c => {
    if (!api.on || journal.open || journal.sent) return;
    if (c === 'Enter') api.place(); else if (c === 'KeyR') api.turn(); else if (c === 'KeyX') api.take(); else if (c === 'Escape') api.exit();
    else if (/^Digit[1-6]$/.test(c)) { const k = CAMP_ITEMS[api.page * PAGE + +c.slice(5) - 1]; if (k) { api.select(k); camp.hud?.deco(true); } }
    else if (c === 'BracketRight' || c === 'PageDown') api.flip(1); else if (c === 'BracketLeft' || c === 'PageUp') api.flip(-1);
  });
  return api;
}
