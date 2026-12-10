// A3: the ground of an island zone (moved out of islandMain.js, card GI3a's graybox ground): one heightfield per zone over its cut-out, painted with a small
// colour texture (grass patches, sand, trodden dirt trails and patches, clover, stony ground), plus the zone's scatter (islandScatter.js).
// Seam: the heightfield blends from the island's true height to the backdrop's own (linear) height between 5 and 10 m outside the zone and ends 4 m under the
// backdrop's cut, so no sea or sky shows between the two; the texture fades into the backdrop's colour over the same stretch.
import * as THREE from 'three';
import { C } from '../config.js';
import D from '../data/island.json';
import { ramp } from '../render/toon.js';
import { smoothstep, lerp } from './noise.js';
import { groundHeight } from './terrain.js';
import { colliders } from './colliders.js';
import { backdropHeight, backdropColor } from './islandBackdrop.js';
import { makeField, fieldNew, groundColor } from './islandField.js';
import { makeScatter } from './islandScatter.js';

const CELL = 2, MARGIN = 14, TEXEL = 0.24, TEX_MAX = 512, SEA = C.world.seaLevel;   // MARGIN: the backdrop's cut is 10 m out, the ground runs 4 m under it
const SEAT = 0.05;   // the ground at the seam sits this far under the backdrop's surface
const rectDist = (x, q, r) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - q, 0, q - r[3]));
const seedOf = id => { let h = 2166136261; for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

export function zoneGround(z, rawHeight = groundHeight) {   // N1: rawHeight = the island's own height (the open island's walk height blends to the backdrop outside the zones)   // z: islandModel zone (has rect). Returns a hidden Group: the ground mesh ('ground-<id>') and the scatter meshes
  const field = makeField(D, z.id), [x0, z0] = [z.rect[0] - MARGIN, z.rect[1] - MARGIN];
  const nx = Math.ceil((z.rect[2] - z.rect[0] + 2 * MARGIN) / CELL), nz = Math.ceil((z.rect[3] - z.rect[1] + 2 * MARGIN) / CELL), Wm = nx * CELL, Hm = nz * CELL;
  const g = new THREE.PlaneGeometry(Wm, Hm, nx, nz).rotateX(-Math.PI / 2), p = g.attributes.position, uv = new Float32Array(p.count * 2), hRel = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + x0 + Wm / 2, q = p.getZ(i) + z0 + Hm / 2, t = smoothstep(5, 10, rectDist(x, q, z.rect)), hb = t > 0 ? backdropHeight(D, x, q) : null;
    let h = rawHeight(x, q);
    if (t > 0) h = hb === null ? h - 0.3 * t : lerp(h, hb + SEA - SEAT, t);   // no backdrop cell here (open sea): the old 0.3 m drop
    p.setXYZ(i, x, h, q); hRel[i] = h - SEA; uv[i * 2] = (x - x0) / Wm; uv[i * 2 + 1] = (q - z0) / Hm;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals();
  const hold = new THREE.DataTexture(new Uint8Array([130, 154, 95, 255]), 1, 1, THREE.RGBAFormat); hold.colorSpace = THREE.SRGBColorSpace; hold.needsUpdate = true;   // until the first draw paints the real one
  const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ map: hold, gradientMap: ramp() })); m.receiveShadow = true; m.name = 'ground-' + z.id;
  const group = new THREE.Group(); group.name = 'groundGroup-' + z.id; group.visible = false; group.add(m);
  const sc = makeScatter(field, ramp); group.add(sc.group);
  // the scatter fills on the zone's first draw too, when the rocks, markers and colliders of the zone are all in place (islandMain builds them after this call)
  // F2 (P4 L7): painting the texture and filling the scatter on the first draw cost the woods ~0.9 s at the zone change. group.prep(ms) does the same work ahead, in slices
  // of about `ms` (the painting a few rows at a time, the scatter in one go), when the game is idle (islandMain.js); whatever is not done yet still happens on the first draw.
  let pt = null;
  const painted = () => m.material.map !== hold, paintStep = ms => { pt ||= painter(field, x0, z0, Wm, Hm, hRel, nx, nz); if (pt.step(ms)) m.material.map = pt.texture; return painted(); };
  const fillNow = () => {
    if (sc.filled) return;
    const markers = []; group.parent?.children.forEach(o => { if (o.isMesh && o.geometry?.type === 'RingGeometry') markers.push([o.position.x, o.position.z]); });
    // N1: the island's colliders are one list; only the zone's own matter
    sc.fill({ height: groundHeight, sea: SEA, colliders: colliders.filter(c => c.x > z.rect[0] - 24 && c.x < z.rect[2] + 24 && c.z > z.rect[1] - 24 && c.z < z.rect[3] + 24).map(c => ({ x: c.x, z: c.z, r: c.r, h: c.h })), markers, seed: seedOf(z.id) });
  };
  m.onBeforeRender = () => { if (!painted()) paintStep(Infinity); fillNow(); };   // the texture is painted when the zone is first drawn (or ahead, by prep), not at load
  group.prep = ms => { const t0 = performance.now(); if (!painted() && !paintStep(ms)) return false; if (!sc.filled && performance.now() - t0 < ms * 0.5) fillNow(); return sc.filled; };
  group.ready = () => painted() && sc.filled;
  return group;
}

// the colour texture of a zone's heightfield (sRGB bytes, mipmapped). F2: painted in steps: step(ms) paints rows for about ms milliseconds, true when the texture is done
function painter(field, x0, z0, Wm, Hm, hRel, nx, nz) {
  const TW = Math.min(TEX_MAX, Math.ceil(Wm / TEXEL)), TH = Math.min(TEX_MAX, Math.ceil(Hm / TEXEL)), data = new Uint8Array(TW * TH * 4), F = fieldNew(), c = [0, 0, 0], bc = [0, 0, 0];
  const hAt = (x, q) => {   // bilinear height (m above the sea) from the heightfield's own vertices
    const fx = Math.min(nx - 1e-6, Math.max(0, (x - x0) / CELL)), fz = Math.min(nz - 1e-6, Math.max(0, (q - z0) / CELL)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, w = fz - j, k = j * (nx + 1) + i;
    return (hRel[k] * (1 - u) + hRel[k + 1] * u) * (1 - w) + (hRel[k + nx + 1] * (1 - u) + hRel[k + nx + 2] * u) * w;
  };
  let j = 0, texture = null;
  const row = j => { for (let i = 0; i < TW; i++) {
    const x = x0 + (i + 0.5) / TW * Wm, q = z0 + (j + 0.5) / TH * Hm;
    field.sample(x, q, hAt(x, q), F);
    // G-I4: the seam fades into the backdrop's own colour there (Blender's terrain colour), not a fixed one
    const seam = F.seam; F.seam = 0; groundColor(F, field.style, x, q, c);
    if (seam > 0 && backdropColor(x, q, bc)) for (let a = 0; a < 3; a++) c[a] += (bc[a] - c[a]) * seam;
    const o = (j * TW + i) * 4; data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
  } };
  return {
    get texture() { return texture; },
    step(ms) {
      if (texture) return true; const t0 = performance.now();
      while (j < TH) { row(j++); if ((j & 7) === 0 && performance.now() - t0 > ms) return false; }
      const t = new THREE.DataTexture(data, TW, TH, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
      texture = t; return true;
    },
  };
}
