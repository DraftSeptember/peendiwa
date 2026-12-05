// L1c: the lead routes fixed on the cliff. Built once at load, never shown / hidden by distance, never merged again:
// the rock strips in a few chunks, the small hardware (bolts, signs, ledges, chalk ticks) in one mesh per chunk, the pads in one.
// While walking no hold of a lead route is drawn: its chalk (what you and others have found) is painted on the rock from one texture.
// The one route inspected or climbed shows its own 3D holds (climb/wall.js), switched on when that starts and off when you leave; leaving repaints it in place.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { toon } from '../render/toon.js';
import { holdMat, NOISE } from './wall.js';

const RES = 0.03, W = 2048, PAD = 8, LOW = 1.2;   // paint texture: metres a texel, width, gap between walls; the strips start LOW below their base
const SLOTS = C.climb.mastery.ticks, TV = 21, TS = 6;   // player tick marks a wall: slots, vertices and segments each (climb/wall.js tick)
const MAXS = 64;

// vertex data of plain painted geometry in the form of the holds' mesh (climb/wall.js): never morphs, no chalk, always shown
export function asHold(g) {
  const n = g.attributes.position.count, add = (k, s, v) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s).fill(v), s));
  add('uv', 2, 0); for (const k of ['ch', 'br', 'dch']) add(k, 1, 0); for (const k of ['rv', 'ca', 'bd']) add(k, 1, 1); for (const k of ['dp', 'dn', 'dc']) add(k, 3, 0); return g;
}
// vertices [a, b) of an indexed geometry as a geometry of their own
function slice(g, a, b) {
  const out = new THREE.BufferGeometry(), ix = g.index.array, keep = [];
  for (const [k, q] of Object.entries(g.attributes)) out.setAttribute(k, new THREE.BufferAttribute(q.array.slice(a * q.itemSize, b * q.itemSize), q.itemSize));
  for (let i = 0; i < ix.length; i += 3) if (ix[i] >= a && ix[i] < b) keep.push(ix[i] - a, ix[i + 1] - a, ix[i + 2] - a);
  out.setIndex(keep); return out;
}
// an empty player tick, filled in place when the wall has one
function slot(from) {
  const out = new THREE.BufferGeometry(), idx = [];
  for (const [k, q] of Object.entries(from.attributes)) out.setAttribute(k, new THREE.BufferAttribute(new Float32Array(TV * q.itemSize), q.itemSize));
  for (let s = 0; s < TS; s++) for (let l = 0; l < 2; l++) { const a = s * 3 + l; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  out.setIndex(idx); return out;
}

export function createCliff(group) {
  const list = [], chunks = new Map(), pads = [];
  // wall: climb/wall.js; rock: the strip's own mesh (data only, never in the scene) or null for a lead wall with its own rock; extra: hold-form geometry that goes with it
  function add(wall, rock, chunk, extra = []) {
    const e = { wall, rock, extra, base: wall.holdMesh.geometry.attributes.position.count, ticks: 0, wid: list.length };
    list.push(e); if (!chunks.has(chunk)) chunks.set(chunk, []); chunks.get(chunk).push(e);
    wall.holdMesh.visible = false; wall.paint(true);
    if (rock) { const p = wall.pad.mesh; p.removeFromParent(); p.updateMatrix(); pads.push(p.geometry.applyMatrix4(p.matrix)); wall.pad.mesh = null; }
    return e;
  }
  let tex = null, data = null, H = 0;
  // one rect a strip, in rows
  function pack() {
    let x = PAD, y = PAD, row = 0;
    for (const e of list) if (e.rock) { const b = e.wall.b, nx = Math.ceil(b.w / RES), ny = Math.ceil((b.h + LOW) / RES); if (x + nx + PAD > W) { x = PAD; y += row + PAD; row = 0; } e.rect = { x, y, nx, ny }; x += nx + PAD; row = Math.max(row, ny); }
    H = y + row + PAD; data = new Uint8Array(W * H * 2);
    tex = new THREE.DataTexture(data, W, H, THREE.RGFormat); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  }
  // the same smear as the rock shader's (climb/wall.js rockChalk): R = weight, G = strength of the strongest smear there
  function paint(e) {
    const { x: x0, y: y0, nx, ny } = e.rect, w = e.wall.b.w;
    for (let j = 0; j < ny; j++) data.fill(0, ((y0 + j) * W + x0) * 2, ((y0 + j) * W + x0 + nx) * 2);
    for (const { A, B } of e.wall.chalk) {
      if (A.w <= 0) continue;
      const i0 = Math.max(0, Math.floor((A.x - B.x * 1.8 + w / 2) / RES)), i1 = Math.min(nx - 1, Math.ceil((A.x + B.x * 1.8 + w / 2) / RES)), j0 = Math.max(0, Math.floor((A.y - B.y * 2.4 + LOW) / RES)), j1 = Math.min(ny - 1, Math.ceil((A.y + B.y * 2.4 + LOW) / RES));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const u = (i + 0.5) * RES - w / 2, y = (j + 0.5) * RES - LOW; let dy = (y - A.y - 0.012) / B.y; const dx = (u - A.x) / B.x - B.z * dy; dy += 0.28 * (dx * dx + dy * dy); const t = Math.hypot(dx, dy);
        const k = ((y0 + j) * W + x0 + i) * 2, v = t >= 1 ? 0 : t < 0.333 ? 1 - 0.3 * t : t < 0.667 ? 0.9 - 0.35 * (t * 3 - 1) : 0.55 * (3 - t * 3), r = Math.round(v * 255);
        if (r > data[k]) data[k] = r; if (t < 1.4) data[k + 1] = Math.max(data[k + 1], Math.round(A.w * 255));
      }
    }
    tex.needsUpdate = true;
  }
  // the strips' material: the rock, plus chalk from the paint texture; the active wall keeps its own smear list (it fades as its holds come out)
  const U = { uPaint: { value: null }, uAct: { value: -1 }, sA: { value: Array.from({ length: MAXS }, () => new THREE.Vector4()) }, sB: { value: Array.from({ length: MAXS }, () => new THREE.Vector4(1, 1, 0, 0)) }, sN: { value: 0 } };
  function rockMat() {
    const was = toon('vc', { pal: 'rock' }), m = was.clone();
    m.onBeforeCompile = (sh, r) => {
      was.onBeforeCompile(sh, r); Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lk; attribute vec2 puv; attribute float wid; varying vec3 vRk; varying vec3 vW; varying vec2 vPuv; varying float vWid;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRk = lk; vW = transformed; vPuv = puv; vWid = wid;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRk; varying vec3 vW; varying vec2 vPuv; varying float vWid; uniform sampler2D uPaint; uniform float uAct; uniform vec4 sA[${MAXS}], sB[${MAXS}]; uniform int sN;
${NOISE}`).replace('#include <dithering_fragment>', `#include <dithering_fragment>
 { float a = 0.0; vec2 pt = texture2D(uPaint, vPuv).rg;
   vec3 q = vW * vec3(70., 22., 70.);
   if (abs(vWid - uAct) < 0.5) {
     for (int i = 0; i < sN; i++) {
       vec4 A = sA[i], B = sB[i]; if (A.w <= 0.0 || abs(vRk.x - A.x) > B.x * 1.8 || abs(vRk.y - A.y) > B.y * 2.4 || abs(vRk.z - A.z) > 0.2) continue;
       float v = vRk.y - A.y - 0.012, dy = v / B.y, dx = (vRk.x - A.x) / B.x - B.z * dy, t = length(vec2(dx, dy)); dy += 0.28 * t * t; t = length(vec2(dx, dy));
       if (t >= 1.0) continue;
       float w = t < 0.333 ? mix(1.0, 0.9, t * 3.0) : t < 0.667 ? mix(0.9, 0.55, t * 3.0 - 1.0) : mix(0.55, 0.0, t * 3.0 - 2.0);
       float n = n3(q) * 0.65 + n3(q * 2.7 + 7.) * 0.35;
       a = max(a, smoothstep(0.1, 0.5, w + (n - 0.5) * 0.55) * A.w);
     }
   } else if (pt.r > 0.01) {
     float n = n3(q) * 0.65 + n3(q * 2.7 + 7.) * 0.35;
     a = smoothstep(0.1, 0.5, pt.r + (n - 0.5) * 0.55) * pt.g;
   }
   gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.855, 0.825, 0.76), a); }`);
    };
    m.customProgramCacheKey = () => was.customProgramCacheKey() + '-l1c';
    return m;
  }
  // after every wall has been added: the static meshes
  function finish() {
    pack(); U.uPaint.value = tex; const mat = rockMat();
    for (const [name, es] of chunks) {
      const rocks = es.filter(e => e.rock).map(e => {
        const m = e.rock; m.updateMatrixWorld(); const g = m.geometry.clone(), p = m.geometry.attributes.position, n = p.count, { x, y, nx, ny } = e.rect, w = e.wall.b.w;
        const puv = new Float32Array(n * 2); for (let i = 0; i < n; i++) puv.set([(x + (p.getX(i) + w / 2) / (nx * RES) * nx) / W, (y + (p.getY(i) + LOW) / (ny * RES) * ny) / H], i * 2);
        g.setAttribute('lk', p.clone()); g.setAttribute('puv', new THREE.BufferAttribute(puv, 2)); g.setAttribute('wid', new THREE.BufferAttribute(new Float32Array(n).fill(e.wid), 1));
        return g.applyMatrix4(m.matrixWorld);
      });
      if (rocks.length) { const m = new THREE.Mesh(mergeGeometries(rocks), mat); m.name = 'rock-' + name; group.add(m); }
      // hardware: everything fixed first, each wall's start ticks, then the player tick slots (last, so that the draw range can end with the ones in use)
      const parts = []; let v = 0; const put = g => { const at = v; parts.push(g); v += g.attributes.position.count; return at; };
      for (const e of es) { e.extra.forEach(put); const g = e.wall.holdMesh.geometry; e.start = e.wall.holds.filter(h => h.tr).map(h => ({ from: h.tr, at: put(slice(g, ...h.tr)) })); }
      const fixed = parts.reduce((a, g) => a + g.index.count, 0);
      for (const e of es) e.slots = Array.from({ length: SLOTS }, () => put(slot(e.wall.holdMesh.geometry)));
      const geo = mergeGeometries(parts), m = new THREE.Mesh(geo, holdMat()); m.name = 'karst-' + name; group.add(m); parts.forEach(g => g.dispose());
      const c = { mesh: m, geo, fixed, list: es }; for (const e of es) e.chunk = c;
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      for (const e of es) { const b = e.wall; geo.boundingBox.expandByPoint(b.base).expandByPoint(b.base.clone().setY(b.base.y + b.h)); }   // the empty tick slots lie on their walls once filled
      geo.boundingBox.getBoundingSphere(geo.boundingSphere); geo.boundingSphere.radius += 1;
    }
    const pm = new THREE.Mesh(mergeGeometries(pads), toon('vc')); pm.name = 'karst-pads'; group.add(pm); pads.forEach(g => g.dispose());
    for (const e of list) sync(e);
  }
  // bring a wall's ticks and painted chalk up to its present state, in place
  function sync(e) {
    const src = e.wall.holdMesh.geometry, c = e.chunk, dst = c.geo.attributes;
    const copy = (a, b, at) => { for (const [k, q] of Object.entries(src.attributes)) { const d = dst[k]; d.array.set(q.array.subarray(a * q.itemSize, b * q.itemSize), at * d.itemSize); d.needsUpdate = true; } };
    for (const s of e.start) copy(...s.from, s.at);
    e.ticks = Math.min(SLOTS, Math.floor((src.attributes.position.count - e.base) / TV));
    for (let j = 0; j < e.ticks; j++) copy(e.base + j * TV, e.base + (j + 1) * TV, e.slots[j]);
    const ix = c.geo.index; let n = c.fixed;
    for (const q of c.list) for (let j = 0; j < (q.ticks || 0); j++) for (let s = 0; s < TS; s++) for (let l = 0; l < 2; l++) { const a = q.slots[j] + s * 3 + l; ix.array.set([a, a + 1, a + 3, a + 1, a + 4, a + 3], n); n += 6; }
    c.geo.setDrawRange(0, n); ix.needsUpdate = true;
    if (e.rock) paint(e);
  }
  let cur = null;
  // id: the problem inspected or climbed, or null
  function update(id) {
    const next = id ? list.find(e => e.wall.id === id) || null : null;
    if (next !== cur) {
      if (cur) { cur.wall.holdMesh.visible = false; cur.wall.paint(true); sync(cur); }
      cur = next; U.uAct.value = cur && cur.rock ? cur.wid : -1;
      if (cur) { cur.wall.paint(false); cur.wall.holdMesh.visible = true; }
    }
    if (cur && cur.rock) { const s = cur.wall.smears, n = s.sN.value; for (let i = 0; i < n; i++) { U.sA.value[i].copy(s.sA.value[i]); U.sB.value[i].copy(s.sB.value[i]); } U.sN.value = n; }
  }
  return { add, finish, update, get active() { return cur?.wall.id ?? null; }, list, get paint() { return { tex, width: W, height: H }; } };
}
