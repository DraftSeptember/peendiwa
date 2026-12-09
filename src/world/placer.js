// N6: Decorate mode at My Camp, and the first piece of the surface grid. Six things (lantern, rug, flag, chair, plant pot, crash pad stack) snap to a 0.5 m grid; a ghost shows where the
// next one goes (green fits, red does not) and a 7x7 grid of 0.5 m cells under it shows what the ground allows: slope under 15 degrees, flat enough under the footprint, nothing in the
// way (the colliders of the island and of the camp), inside the camp, above the water. The placed things are one merged mesh (one draw call) and are saved with the game (core/save.js camp.items).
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

export const MAX_SLOPE = 15, CELL = 0.5, GRID = 7;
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
const geos = {}, geoOf = k => (geos[k] ||= mergeGeometries(ITEMS[k].make()));
const snap = v => Math.round(v / CELL) * CELL, deg = a => a * 180 / Math.PI;

export function createPlacer({ group, hero, camera, modes, colliders, camp, journal, input: inp = input }) {
  const sea = C.world.seaLevel, rect = L.rect, items = [], api = { items, on: false, kind: 'lantern', yaw: 0, aim: [0, 0], code: 'ok', MAX_SLOPE, max: CAMP_MAX };
  const slope = (x, z, e = 0.5) => deg(Math.atan(Math.hypot(groundHeight(x + e, z) - groundHeight(x - e, z), groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e)));
  const foot = (k, x, z) => { const r = ITEMS[k].r * 0.8; return [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => groundHeight(x + a, z + b)); };
  const near = (x, z, R = 7) => colliders.filter(c => c.h > 0.15 && Math.abs(c.x - x) < R + c.r && Math.abs(c.z - z) < R + c.r);
  // the surface check: 'ok' or why not
  function check(k, x, z, list = near(x, z)) {
    const it = ITEMS[k]; if (items.length >= CAMP_MAX) return 'full';
    if (x < rect[0] + 0.8 || x > rect[2] - 0.8 || z < rect[1] + 0.8 || z > rect[3] - 0.8) return 'edge';
    const hs = foot(k, x, z), lo = Math.min(...hs), hi = Math.max(...hs); if (lo < sea + 0.3) return 'edge';
    if (Math.max(slope(x, z), ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => slope(x + a * it.r * 0.8, z + b * it.r * 0.8))) > MAX_SLOPE || hi - lo > 0.1 + it.r * 0.28) return 'slope';
    if (list.some(c => Math.hypot(x - c.x, z - c.z) < c.r + it.r)) return 'hit';
    if (Math.hypot(hero.s.x - x, hero.s.z - z) < it.r + 0.3) return 'hit';
    if (k === 'rug' && items.some(i => i.k === 'rug' && Math.hypot(i.x - x, i.z - z) < 1.7)) return 'hit';
    return 'ok';
  }
  api.check = check;

  // ---- the placed things: one mesh
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), propMat()); mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; mesh.name = 'camp-decor'; group.add(mesh);
  const yOf = (k, x, z) => { const hs = foot(k, x, z); return ITEMS[k].flat ? Math.max(...hs) + 0.01 : hs.reduce((a, b) => a + b, 0) / hs.length; };
  function rebuild() {
    const gs = items.map(i => geoOf(i.k).clone().rotateY(i.yaw).translate(i.x, i.y, i.z)); mesh.geometry.dispose(); mesh.geometry = gs.length ? mergeGeometries(gs) : new THREE.BufferGeometry(); mesh.visible = gs.length > 0;
  }
  const save = () => setCamp(c => { c.items = items.map(({ k, x, z, yaw }) => ({ k, x, z, yaw })); });
  function add(k, x, z, yaw) {
    const it = ITEMS[k], o = { k, x, z, yaw, y: yOf(k, x, z), col: it.flat ? null : { x, z, r: it.r * 0.85, h: it.h, deco: true } };
    items.push(o); if (o.col) colliders.push(o.col); return o;
  }
  for (const i of getCamp().items) add(i.k, i.x, i.z, i.yaw); rebuild();
  api.place = () => {
    if (!api.on) return 'off'; const [x, z] = api.aim, code = check(api.kind, x, z); if (code !== 'ok') return code;
    add(api.kind, x, z, api.yaw); rebuild(); save(); camp.toast(t('campPlaced')); return 'ok';
  };
  api.take = () => {
    const [x, z] = api.aim; let best = null, bd = 1e9; for (const i of items) { const d = Math.hypot(i.x - x, i.z - z) - ITEMS[i.k].r; if (d < bd) { bd = d; best = i; } }
    if (!best || bd > 0.6) { camp.toast(t('campNone')); return false; }
    items.splice(items.indexOf(best), 1); if (best.col) colliders.splice(colliders.indexOf(best.col), 1); rebuild(); save(); camp.toast(t('campTaken')); return true;
  };
  api.select = k => { if (!ITEMS[k]) return false; api.kind = k; setGhost(); return true; };
  api.turn = () => { api.yaw = (api.yaw + Math.PI / 4) % (Math.PI * 2); return api.yaw; };

  // ---- the ghost and the grid
  const green = new THREE.MeshBasicMaterial({ color: '#4fd16a', transparent: true, opacity: 0.5, depthWrite: false, fog: false }), red = new THREE.MeshBasicMaterial({ color: '#e5483b', transparent: true, opacity: 0.5, depthWrite: false, fog: false });
  const ghost = new THREE.Mesh(geoOf('lantern'), green); ghost.visible = false; ghost.renderOrder = 5; group.add(ghost);
  function setGhost() { ghost.geometry = geoOf(api.kind); }
  const NC = GRID * GRID, gp = new Float32Array(NC * 4 * 3), gc = new Float32Array(NC * 4 * 3), gi = []; for (let i = 0; i < NC; i++) gi.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gg.setAttribute('color', new THREE.BufferAttribute(gc, 3)); gg.setIndex(gi);
  const grid = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide })); grid.frustumCulled = false; grid.visible = false; grid.renderOrder = 4; group.add(grid);
  const okC = new THREE.Color('#58d66f'), noC = new THREE.Color('#e5483b'); let gridAt = '', cellOk = [];
  function paintGrid(x, z) {
    const key = x + ',' + z + ',' + api.kind + items.length; if (key === gridAt) return; gridAt = key; const list = near(x, z, 5), half = GRID / 2 * CELL, r = ITEMS[api.kind].r; cellOk = [];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const cx = x - half + (i + 0.5) * CELL, cz = z - half + (j + 0.5) * CELL, good = cx > rect[0] + 0.3 && cx < rect[2] - 0.3 && cz > rect[1] + 0.3 && cz < rect[3] - 0.3 && groundHeight(cx, cz) > sea + 0.3 && slope(cx, cz, 0.25) <= MAX_SLOPE && !list.some(c => Math.hypot(cx - c.x, cz - c.z) < c.r + 0.2);
      cellOk.push(good); const o = (j * GRID + i) * 4, c = good ? okC : noC, s = CELL * 0.46;
      [[-s, -s], [s, -s], [s, s], [-s, s]].forEach(([a, b], q) => { const k = (o + q) * 3, vx = cx + a, vz = cz + b; gp[k] = vx; gp[k + 1] = groundHeight(vx, vz) + 0.05; gp[k + 2] = vz; gc[k] = c.r; gc[k + 1] = c.g; gc[k + 2] = c.b; });
    }
    gg.attributes.position.needsUpdate = gg.attributes.color.needsUpdate = true;
  }
  api.cells = () => cellOk.slice(); api.ghost = ghost; api.grid = grid; api.decor = mesh;

  // ---- aim: the point 2.6 m in front of the hero, or the ground under the mouse (after the mouse moved)
  let lm = null, mouse = false;
  function groundUnder(sx, sy) {
    const ray = screenToRay(sx, sy, camera), p = new THREE.Vector3(); let prev = 0.3;
    for (let d = 0.3; d < 30; d += 0.25) { ray.at(d, p); if (p.y <= groundHeight(p.x, p.z)) { for (let k = 0; k < 5; k++) { const m = (prev + d) / 2; ray.at(m, p); if (p.y <= groundHeight(p.x, p.z)) d = m; else prev = m; } return [p.x, p.z]; } prev = d; }
    return null;
  }
  api.aimAt = (x, z) => { api.aim = [snap(x), snap(z)]; mouse = false; api.fixed = true; };
  api.update = function (dt) {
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
    else if (/^Digit[1-6]$/.test(c)) { api.select(CAMP_ITEMS[+c.slice(5) - 1]); camp.hud?.deco(true); }
  });
  return api;
}
