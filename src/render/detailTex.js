// A4: free (CC0, Poly Haven) surface detail for the toon shaders: rock, cliff, ground and cloth/wood. Each is one small webp in public/island (tex_<name>.webp, 512 px),
// a HIGH-PASSED grey detail (the game's own colour stays; the photo only adds the grain) with the rock's normal xy beside it (blender/CREDITS.md lists the sources).
// Nothing here is in the start path: the files load after the first frames (loadDetail), and until then every sampler is a flat 0.5 grey with the amount at 0, so a
// shader draws exactly what it drew before. When they have all arrived the amount fades up (about 1.2 s) so nothing pops.
import * as THREE from 'three';

const flat = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; };
export const DET = { uDet: { value: 0 }, uTR: { value: flat() }, uTC: { value: flat() }, uTG: { value: flat() }, uTK: { value: flat() } };
const FILES = { rock: 'uTR', cliff: 'uTC', ground: 'uTG', cloth: 'uTK' };
export const detailStats = { loaded: 0, bytes: 0, ms: 0, files: Object.keys(FILES).length, done: false };   // bytes: decoded size in memory (RGBA, no mips)
let started = false;
// GLSL piece shared by the shaders (declared once per program)
export const DET_PARS = 'uniform float uDet; uniform sampler2D uTR, uTC, uTG, uTK;\n';
export function loadDetail(then) {
  if (started) return; started = true;
  const t0 = performance.now(), base = `${import.meta.env.BASE_URL}island/`;
  const ld = new THREE.TextureLoader();
  for (const [k, u] of Object.entries(FILES)) {
    ld.load(`${base}tex_${k}.webp`, tex => {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.needsUpdate = true;
      DET[u].value = tex; detailStats.bytes += tex.image.width * tex.image.height * 4;
      if (++detailStats.loaded === detailStats.files) { detailStats.ms = performance.now() - t0; fade(); then?.(); }
    }, undefined, () => console.warn('A4: texture ' + k + ' did not load (the surface stays as it was)'));
  }
}
function fade() {   // a timer, not requestAnimationFrame (the check suites freeze that one)
  const t0 = performance.now(), id = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / 1200); DET.uDet.value = k * k * (3 - 2 * k); if (k >= 1) { clearInterval(id); detailStats.done = true; } }, 33);
}
