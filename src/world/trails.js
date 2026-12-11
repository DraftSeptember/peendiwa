// N10 hiking (owner: "hiking / trekking on routes around the island", "stop and camp at spots along the way to climb nearby", "add viewpoints and POIs").
// A lazy chunk (with poi.js and wildCamp.js): islandMain loads it when the game is idle, or before the first frame when you wake up at a wild camp.
// - Three named trails (island.json `hikes`: walkable lines measured on the island's own ground): a cairn every ~24 m, its top stone in the trail's colour. Walking within
//   C_PASS m of a cairn counts it (save.js hike.trails); every cairn of a trail -> the trail's stamp (TRAIL WALKED, its name and the date). The order does not matter.
// - Places to see (poi.js) and wild camps (wildCamp.js).
// Every cairn, the posts of the places to see and the stone rings of the camp spots are ONE mesh (one draw call, no shadow). No fast travel anywhere: you walk.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { part, propMat } from './campProps.js';
import { makeBubble } from '../ui/bubble.js';
import { inkEl } from '../ui/ink.js';
import { t, onLang, fmtDate } from '../data/lang.js';
import { getHike, setHike, today } from '../core/save.js';
import { createPoi } from './poi.js';
import { createWildCamps } from './wildCamp.js';
import { walkTop } from './walkways.js';   // O4: the cairns keep off the walkways' decks
import { dock } from '../ui/theme.js';   // N8: the UI kit's corners
import '../data/stringsLazy.js';   // P3: the words only the lazy chunks show (data/stringsLazy.js)

export const HIKE = { space: 24, pass: 5, passY: 4, noteSec: 2.6, stampSec: 4.5, pillR: 3.2, show: 140, cell: 48, markShow: 60 };
export const HIKE_COL = { shore: '#2f9c9a', ridge: '#a94722', approach: '#d9a43c' };   // the trail's blaze (cairn tops, the map's line)

// points along a polyline every `space` metres (both ends included; a loop does not repeat its start)
export function cairnsOf(h, space = HIKE.space) {
  const P = h.points, seg = []; let L = 0;
  for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); seg.push([L, l, P[i - 1], P[i]]); L += l; }
  const n = Math.max(2, Math.round(L / space)), out = [];
  for (let k = 0; k <= n; k++) {
    if (h.loop && k === n) break;
    const s = Math.min(L, k * L / n), [s0, l, a, b] = seg.find(q => s <= q[0] + q[1] + 1e-6) ?? seg.at(-1), u = l ? (s - s0) / l : 0;
    const dx = (b[0] - a[0]) / (l || 1), dz = (b[1] - a[1]) / (l || 1);
    out.push({ x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, nx: -dz, nz: dx });
  }
  return { list: out, len: Math.round(L) };
}

// the pills, the note and the stamp of the hiking chunk (shared by poi.js and wildCamp.js)
function createHikeUi(camera) {
  const ui = document.getElementById('ui') || document.body, pills = {}, pv = new THREE.Vector3(), touch = matchMedia('(pointer: coarse)').matches;
  const pill = (key, fn, seed) => { const b = makeBubble('', { fill: '#f2b441', onClick: fn, seed }); b.el.classList.add('hikepill'); b.el.dataset.k = key; pills[key] = { b, html: '', on: false }; return pills[key]; };
  const show = (key, text, v) => { const q = pills[key], html = `<div class="t1">${text}${touch ? '' : '<span class="key">F</span>'}</div>`; if (q.html !== html) { q.b.set(html); q.html = html; } if (!q.b.visible) q.b.show(true); q.b.place(pv.copy(v), camera); q.on = true; };
  const note = document.createElement('div'); note.id = 'hikenote'; note.className = 'inked'; note.setAttribute('role', 'status');
  note.style.cssText = 'position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));transform:translateX(-50%);z-index:30;display:none;padding:7px 16px 9px;pointer-events:none;font:700 16px system-ui,sans-serif;white-space:nowrap';
  const stamp = document.createElement('div'); stamp.id = 'trailstamp'; stamp.className = 'inked';
  stamp.style.cssText = 'position:fixed;left:50%;top:24%;transform:translate(-50%,-50%) rotate(-5deg);z-index:31;display:none;padding:12px 28px;text-align:center;color:#a8452a;pointer-events:none;font:800 34px system-ui,sans-serif;letter-spacing:.08em';
  ui.append(stamp); dock(note, 'tl', 1);   // N8: the trail's progress goes under the place card, top left
  let noteT = 0, stampT = 0, noteTxt = null, stampTxt = null;
  const api = {
    pills, pill, show, note, stamp,
    frame() { for (const q of Object.values(pills)) { if (!q.on && q.b.visible) q.b.show(false); q.on = false; } },
    say(f, sec = HIKE.noteSec) { noteTxt = f; noteT = sec; note.textContent = f(); note.style.display = 'block'; inkEl(note, { r: 12, fill: '#f8f0da', seed: 171 }); },
    stampOn(f, sec = HIKE.stampSec) { stampTxt = f; stampT = sec; stamp.innerHTML = f(); stamp.style.display = 'block'; stamp.style.opacity = 1; inkEl(stamp, { r: 10, fill: '#f8f0da', seed: 173 }); },
    tick(dt) {
      if (noteT > 0 && (noteT -= dt) <= 0) note.style.display = 'none';
      if (stampT > 0) { stampT -= dt; stamp.style.opacity = Math.min(1, stampT / 1.2); if (stampT <= 0) stamp.style.display = 'none'; }
    },
  };
  onLang(() => { for (const q of Object.values(pills)) q.html = ''; if (noteT > 0) note.textContent = noteTxt(); if (stampT > 0) stamp.innerHTML = stampTxt(); });
  return api;
}

export function createHike(env) {
  const { D, scene, hero, modes, input, groundHeight, camera } = env;
  const ui = createHikeUi(camera), name = id => t('hike')[id]?.[0] ?? id;
  const trails = D.hikes.map(h => ({ ...h, ...cairnsOf(h) }));

  // ---- the marks: cairns, the places' posts, the camp spots' stone rings. One mesh per 48 m cell, drawn only near the hero (budget: the whole set
  // everywhere cost 3.8k tris at every spot of the island); low-poly stones (an icosahedron at the foot, octahedra above)
  const cells = new Map(), cellOf = (x, z) => `${Math.floor(x / HIKE.cell)},${Math.floor(z / HIKE.cell)}`;
  const put = (geo, x, z) => { const k = cellOf(x, z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(geo); };
  const stone = (r, sy, hex, x, y, z, ry, fine) => { const g = fine ? new THREE.IcosahedronGeometry(r, 0) : new THREE.OctahedronGeometry(r, 0); g.scale(1, sy, 1); return part(g, hex, x, y, z, ry); };
  const G = { push: geo => { geo.computeBoundingBox(); const c = geo.boundingBox.getCenter(new THREE.Vector3()); put(geo, c.x, c.z); } };
  const GREY = ['#a8a394', '#b8b2a2', '#99948a'];
  // O4: every mark is set down on its own base. seat(geos): the vertices of geos[0] within 5 cm of its lowest point are its base; the whole mark is moved up or down so the
  // highest of them is 3 cm under the ground right below it (was the ground at the mark's centre, or at the place's mark 1.1 m away: on a slope the downhill side floated,
  // up to 0.14 m at a camp's fire ring). This is what scripts/o1/meshes.js measures: float over 5 cm and sink over 15 cm are both 0.
  const seat = geos => {
    const a = geos[0].attributes.position; let lo = Infinity; for (let i = 0; i < a.count; i++) lo = Math.min(lo, a.getY(i));
    let d = -Infinity; for (let i = 0; i < a.count; i++) if (a.getY(i) <= lo + 0.05) d = Math.max(d, a.getY(i) - groundHeight(a.getX(i), a.getZ(i)));
    for (const g of geos) g.translate(0, -0.03 - d, 0);
    return geos;
  };
  // O4: a cairn that would stand on a walkway's deck (world/walkways.js: the ramps share the trails with the hikes) is set beside it instead, further out from the line
  const onDeck = (x, z) => [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([u, v]) => walkTop(x + u, z + v) > -Infinity);
  for (const tr of trails) tr.list.forEach((c, i) => {
    const s = i % 2 ? 1 : -1; let o = 1.5; while (o < 8 && onDeck(c.x + c.nx * o * s, c.z + c.nz * o * s)) o += 0.5;
    const x = c.x + c.nx * o * s, z = c.z + c.nz * o * s, y = groundHeight(x, z), ry = i * 1.7;
    c.at = [x, z];
    seat([stone(0.45, 0.5, GREY[i % 3], x, y + 0.15, z, ry, true), stone(0.34, 0.55, GREY[(i + 1) % 3], x + 0.04, y + 0.48, z - 0.03, ry + 1), stone(0.22, 0.6, HIKE_COL[tr.id] ?? '#d9a43c', x - 0.02, y + 0.74, z + 0.02, ry + 2)]).forEach(g => put(g, x, z));
  });
  for (const p of D.poi) {
    if (p.zone === 'summit') continue;   // the summit is its own mark (and the slabs are not built until the wall base is shown)
    const [x, z] = p.at, y = groundHeight(x + 1.1, z);
    const plate = new THREE.CylinderGeometry(0.26, 0.26, 0.06, 8); plate.rotateX(Math.PI / 2);
    const eye = new THREE.CylinderGeometry(0.1, 0.1, 0.07, 8); eye.rotateX(Math.PI / 2);
    seat([part(new THREE.CylinderGeometry(0.07, 0.09, 1.35, 6), '#8a6f55', x + 1.1, y + 0.675, z), part(plate, '#f2b441', x + 1.1, y + 1.42, z), part(eye, '#26312f', x + 1.1, y + 1.42, z + 0.01)]).forEach(G.push);
  }
  for (const c of D.wildCamps) {
    const [fx, fz] = c.fire;
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, x = fx + Math.sin(a) * 0.75, z = fz + Math.cos(a) * 0.75; put(seat([stone(0.2, 0.6, GREY[k % 3], x, groundHeight(x, z) + 0.12, z, k)])[0], x, z); }
    const [x, z] = c.at, y = groundHeight(x, z);
    seat([part(new THREE.CylinderGeometry(0.07, 0.09, 1.2, 6), '#8a6f55', x, y + 0.6, z), part(new THREE.ConeGeometry(0.32, 0.36, 3), HIKE_COL[c.hike] ?? '#2fa3a0', x, y + 1.32, z)]).forEach(G.push);
  }
  const marks = new THREE.Group(), mat = propMat(); marks.name = 'hike-marks'; scene.add(marks);
  for (const [k, list] of cells) {
    const m = new THREE.Mesh(mergeGeometries(list), mat); list.forEach(g => g.dispose()); m.name = 'hike-marks-' + k; m.receiveShadow = true; m.castShadow = false;
    m.geometry.computeBoundingSphere(); const b = m.geometry.boundingSphere; m.userData.at = [b.center.x, b.center.z, b.radius]; m.visible = false; marks.add(m);
  }
  const showMarks = () => { const hx = hero.s.x, hz = hero.s.z; for (const m of marks.children) { const [x, z, r] = m.userData.at; m.visible = Math.hypot(hx - x, hz - z) - r < HIKE.markShow; } };
  showMarks();

  // ---- progress along the trails
  const S = { last: null };
  function passCairns() {
    const hx = hero.s.x, hz = hero.s.z, hy = hero.s.y; let h = null;
    for (const tr of trails) tr.list.forEach((c, i) => {
      if (Math.hypot(hx - c.x, hz - c.z) > HIKE.pass || Math.abs(hy - groundHeight(c.x, c.z)) > HIKE.passY) return;
      h ||= getHike(); const r = h.trails[tr.id] ||= { got: [], done: null };
      if (r.got.includes(i)) return;
      r.got.push(i); r.got.sort((a, b) => a - b);
      const all = r.got.length >= tr.list.length;
      setHike(q => { q.trails[tr.id] = { got: r.got, done: r.done ?? (all ? today() : null) }; });
      if (all && !r.done) { r.done = today(); const d = r.done; ui.stampOn(() => `${t('trailStamp')}<div style="font:600 15px system-ui,sans-serif;letter-spacing:0;color:#26312f;margin-top:4px">${t('trailLine', name(tr.id), fmtDate(d))}</div>`); }
      else { const k = r.got.length, m = tr.list.length; ui.say(() => t('trailNew', name(tr.id), k, m)); }
      S.last = { id: tr.id, i };
    });
  }

  const poi = createPoi({ ...env, ui }), camps = createWildCamps({ ...env, ui });
  const mc = env.myCamp; let mcSeen = mc?.lastRest?.at;   // resting at My Camp: you wake up there again (islandMain's saved zone), not at a wild camp
  let fT = 0;
  input.on('key', c => { if (c !== 'KeyF' || modes.mode !== 'walk' || modes.uiOpen) return; poi.key() || camps.key(); });

  const api = {
    trails, poi, camps, ui, marks, S,
    update(dt, t0) {
      ui.frame(); showMarks();
      if (mc?.lastRest && mc.lastRest.at !== mcSeen) { mcSeen = mc.lastRest.at; if (getHike().respawn) setHike(h => { h.respawn = null; }); }
      if ((fT += dt) > 0.1 && modes.mode === 'walk') { fT = 0; passCairns(); }
      poi.update(dt, t0); camps.update(dt, t0); ui.tick(dt);
    },
    progress: id => { const tr = trails.find(q => q.id === id), r = getHike().trails[id]; return { k: r?.got.length ?? 0, n: tr?.list.length ?? 0, done: r?.done ?? null }; },
  };
  return api;
}
