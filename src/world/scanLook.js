// N17: the one look of the surface grid, shared by the surface scan (world/scan.js) and the My Camp decorate grid (world/placer.js), so the two read as one system.
// A cell is a soft rounded tile laid on the surface (ground, rock top or rock face), filled flat with its colour and drawn round with a thin ink line, like the rest of
// the toon world. The grid grows out from a centre: a cell is a dot until the front reaches it, then it opens to full size with a light band riding the front.
// One mesh, one draw call (ShaderMaterial: no lights, no fog, no shadow). Our own design: paper tiles and ink, the camp's teal / marigold / coral.
// (THREE is handed in: a lazy chunk that imports `three` splits three.js out of the start chunk, +1 KB gzip at start; T = { Color, ShaderMaterial, BufferGeometry, BufferAttribute, Mesh, DoubleSide })

// what a cell says. flat: you can stand or put something there; steep: you can walk it, nothing stands on it; no: too steep, water or something solid; hold: a hold or an edge to grab
export const KIND = { flat: '#7fd6a0', steep: '#f2b441', no: '#e5604b', water: '#5ab4e0', hold: '#ff9ad5' };
export const KINDS = ['flat', 'steep', 'no', 'hold'];   // the legend (water is a shade of "no")
let COL = null;

const VERT = `
attribute vec3 color; attribute vec2 aUv; attribute float aD; attribute float aA;
varying vec3 vC; varying vec2 vUv; varying float vD; varying float vA;
void main() { vC = color; vUv = aUv; vD = aD; vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = `
uniform float uR, uMax, uFade, uWave; varying vec3 vC; varying vec2 vUv; varying float vD; varying float vA;
void main() {
  float k = clamp((uR - vD) / 1.4, 0.0, 1.0); if (k <= 0.0) discard;
  vec2 q = abs(vUv - 0.5) * 2.0 / mix(0.25, 1.0, k);          // the tile opens from a dot as the front passes
  float r = 0.38, sd = length(max(q - (1.0 - r), 0.0)) - r;    // rounded square: < 0 inside
  if (sd > 0.0) discard;
  float edge = 1.0 - smoothstep(uMax - 3.0, uMax, vD);         // soft rim of the scan
  float band = uWave * exp(-pow((uR - vD) / 0.9, 2.0));        // the light band riding the front
  vec3 ink = vC * 0.42; bool line = sd > -0.16;
  vec3 c = line ? ink : mix(vC, vec3(1.0, 0.98, 0.9), 0.18 + band * 0.55);
  float a = (line ? 0.85 : 0.42 + band * 0.3) * vA * edge * uFade;
  gl_FragColor = vec4(c, a);
}`;
// the material: uR = how far the front has come (m), uMax = the scan's radius, uFade = 0..1, uWave = the front's light band on (1) or off (0)
export function gridMaterial(THREE) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uR: { value: 999 }, uMax: { value: 999 }, uFade: { value: 1 }, uWave: { value: 0 } } });
}
// a grid mesh for up to n cells (4 corners each); write cells with put(), then done(count)
export function gridMesh(THREE, n, name) {
  COL ||= Object.fromEntries(Object.entries(KIND).map(([k, v]) => [k, new THREE.Color(v)]));
  const g = new THREE.BufferGeometry(), P = new Float32Array(n * 12), C = new Float32Array(n * 12), U = new Float32Array(n * 8), Dd = new Float32Array(n * 4), A = new Float32Array(n * 4), ix = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) ix.set([i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2], i * 6);
  for (let i = 0; i < n; i++) U.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aUv', new THREE.BufferAttribute(U, 2)); g.setAttribute('aD', new THREE.BufferAttribute(Dd, 1)); g.setAttribute('aA', new THREE.BufferAttribute(A, 1)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  const mesh = new THREE.Mesh(g, gridMaterial(THREE)); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4; mesh.castShadow = mesh.receiveShadow = false; mesh.name = name;
  // i: cell index, corners: 4 [x, y, z] in order (-,-) (+,-) (+,+) (-,+), kind: a KIND key, d: distance from the centre (the front), a: alpha share
  mesh.put = (i, corners, kind, d, a = 1) => { const c = COL[kind]; for (let q = 0; q < 4; q++) { P.set(corners[q], (i * 4 + q) * 3); C[(i * 4 + q) * 3] = c.r; C[(i * 4 + q) * 3 + 1] = c.g; C[(i * 4 + q) * 3 + 2] = c.b; Dd[i * 4 + q] = d; A[i * 4 + q] = a; } };
  mesh.done = count => { g.setDrawRange(0, count * 6); for (const k of ['position', 'color', 'aD', 'aA']) g.attributes[k].needsUpdate = true; mesh.count = count; };
  mesh.count = 0; return mesh;
}
