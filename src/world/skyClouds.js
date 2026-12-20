import * as THREE from 'three';
import { C } from '../config.js';
import { rng } from './noise.js';
// V1 clouds: big cumulus of my own design (no brush pattern, nothing from ArtRef): each is a flat-bottomed heap of round puffs, a wide base row, a middle row and a tower that leans to one side with a small crown, a few
// low wisps beside it. A puff is ONE camera-facing quad (4 vertices, 2 triangles) turning about the vertical only, so the base stays level: the fragment shader draws a sphere on it (ragged round edge, the flat base cut
// at the cloud's base height, a depth bulge so puffs overlap as round forms), lit by the sun in three soft tones: lit top and sun side warm white, middle pale blue, underside and base blue-violet grey, a silver edge on the sun side.
// Alpha to coverage rounds the edges on the 4x MSAA target. One mesh, one draw call; g.cull(camera) (P3) still leaves out the clouds wholly outside the view (a run of the index each).
export function cloudsV1(g, SUN) {
  const r = rng(11), P = [], runs = [], N = 14, box = new THREE.Box3(), col = h => new THREE.Color(h);
  for (let i = 0; i < N; i++) {
    const big = i < 11, a = (i / N + (r() - 0.5) * 0.04) * 6.2832, d = 560 + r() * 280, sc = big ? 150 + r() * 100 : 60 + r() * 40, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = d * Math.tan(((big ? 5 : 20) + r() * (big ? 11 : 16)) * Math.PI / 180);
    const tx = -Math.sin(a), tz = Math.cos(a), rx = Math.cos(a), rz = Math.sin(a), side = r() < 0.5 ? -1 : 1, first = P.length, H = sc * 1.7, add = (o, y, rr, dz) => P.push({ x: cx + tx * o + rx * dz, y: cy + y, z: cz + tz * o + rz * dz, s: rr, base: cy, h: Math.min(1, Math.max(0, y / H)), seed: r() * 6.283 });
    if (big) {   // a dome of round puffs: wide and low at the foot, small at the crown, leaning to one side; the lowest puffs are cut flat by the base plane
      const n = 13 + Math.floor(r() * 4), W = sc * 2.5, Hh = sc * 1.45;
      for (let j = 0; j < n; j++) {
        const u = r() + r() - 1, env = Math.pow(Math.max(0, 1 - u * u), 0.75), v = Math.pow(r(), 0.85), rr = sc * (0.5 - 0.26 * v + 0.1 * r()) * (0.6 + 0.4 * env);
        add(u * W * 0.5 + side * v * sc * 0.4, Math.max(v * env * Hh, rr * 0.42), rr, (r() - 0.5) * sc * 1.1);
      }
      add(side * sc * 0.45, sc * 1.5, sc * 0.3, 0);
    } else {
      for (let j = 0; j < 6; j++) { const u = r() + r() - 1, v = r(), rr = sc * (0.46 - 0.2 * v + 0.08 * r()); add(u * sc * 1.1, Math.max(v * (1 - u * u) * sc * 0.8, rr * 0.42), rr, (r() - 0.5) * sc * 0.6); }
    }
    box.makeEmpty(); for (let j = first; j < P.length; j++) { const q = P[j]; box.expandByPoint(new THREE.Vector3(q.x - q.s, q.base, q.z - q.s)); box.expandByPoint(new THREE.Vector3(q.x + q.s, q.y + q.s, q.z + q.s)); }
    runs.push({ start: first * 6, count: (P.length - first) * 6, sphere: box.getBoundingSphere(new THREE.Sphere()) });
  }
  const pos = new Float32Array(P.length * 12), cr = new Float32Array(P.length * 8), ap = new Float32Array(P.length * 16), idx = new Uint16Array(P.length * 6), K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  P.forEach((q, i) => { for (let k = 0; k < 4; k++) { pos.set([q.x, q.y, q.z], (i * 4 + k) * 3); cr.set(K[k], (i * 4 + k) * 2); ap.set([q.s * 1.2, q.base, q.seed, q.h], (i * 4 + k) * 4); } idx.set([0, 1, 2, 0, 2, 3].map(v => v + i * 4), i * 6); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aC', new THREE.BufferAttribute(cr, 2)); geo.setAttribute('aP', new THREE.BufferAttribute(ap, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    fog: false, side: THREE.DoubleSide, alphaToCoverage: true,
    uniforms: { sun: { value: SUN }, cLit: { value: col('#fffcf2') }, cMid: { value: col('#e6eef6') }, cSh: { value: col('#a9b9d2') }, cRim: { value: col('#fff4dc') }, cEdge: { value: col('#d9e8f2') }, cHaze: { value: col(C.pal.skyHor) } },
    vertexShader: `attribute vec2 aC; attribute vec4 aP; varying vec2 vC; varying vec4 vQ; varying vec3 vR, vF; varying float vWy, vZ, vA, vB, vHz;
void main(){ vec3 wc=(modelMatrix*vec4(position,1.)).xyz; vec3 f=cameraPosition-wc; f=normalize(vec3(f.x,0.,f.z)); vec3 r=vec3(f.z,0.,-f.x); vec3 w=wc+(r*aC.x+vec3(0.,1.,0.)*aC.y)*aP.x;
  vec4 v=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*v; vC=aC; vQ=aP; vR=r; vF=f; vWy=w.y; vZ=v.z; vA=projectionMatrix[2][2]; vB=projectionMatrix[3][2]; vHz=1.-smoothstep(0.,.32,normalize(wc-cameraPosition).y); }`,
    fragmentShader: `varying vec2 vC; varying vec4 vQ; varying vec3 vR, vF; varying float vWy, vZ, vA, vB, vHz; uniform vec3 sun, cLit, cMid, cSh, cRim, cEdge, cHaze;
void main(){ vec2 p=vC*1.2; float an=atan(p.y,p.x), rad=1.+.08*sin(an*4.+vQ.z*6.)+.05*sin(an*7.+vQ.z*11.+1.)+.025*sin(an*11.+vQ.z*3.), rr=length(p)/rad, below=vWy-vQ.y;
  // VG1: the body is drawn opaque with its own depth (a puff's front over its neighbour's, so nothing sorts or ghosts as the camera turns); alpha to coverage rounds the rim, and the rim itself fades to a pale sky tone,
  // so the outline is soft (gouache) but the lump stays clear: three flat-ish tones (cream in the sun, pale blue-grey between, grey-blue in the shade) with short blends between them
  float a=min(1.-smoothstep(.88,1.,rr),smoothstep(0.,vQ.x*.1,below)); if (a<.004) discard;
  float zz=sqrt(max(1.-rr*rr,0.)); vec2 q=p/rad; vec3 n=normalize(vR*q.x+vec3(0.,1.,0.)*q.y+vF*zz);
  float l=dot(n,sun), t=l*.55+n.y*.28+(vQ.w-.45)*.65+.3;
  vec3 c=mix(cSh,cMid,smoothstep(.16,.34,t)); c=mix(c,cLit,smoothstep(.44,.6,t));
  c=mix(c,cSh*vec3(.95,.97,1.),(1.-smoothstep(0.,vQ.x*.4,below))*.5);
  c+=cRim*smoothstep(.6,1.,rr)*smoothstep(.15,.75,l)*.3; c=mix(c,cEdge,smoothstep(.62,1.,rr)*.5*(.4+.6*smoothstep(.2,.7,t))); c=mix(c,cHaze,vHz*.4);
  gl_FragColor=vec4(c,a);
  float zv=vZ+zz*vQ.x*.55; gl_FragDepth=((vA*zv+vB)/(-zv))*.5+.5;
  #include <colorspace_fragment>
}` });
  const clouds = new THREE.Mesh(geo, mat); clouds.renderOrder = -1; clouds.frustumCulled = false; g.add(clouds);
  const ix = geo.index, full = ix.array.slice(), sp = new THREE.Sphere(), pv = new THREE.Matrix4(), fr = new THREE.Frustum(), vis = new Uint8Array(runs.length), was = new Uint8Array(runs.length).fill(2);
  ix.setUsage(THREE.DynamicDrawUsage);
  g.cull = camera => {
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pv); let same = true;
    for (let i = 0; i < runs.length; i++) { vis[i] = fr.intersectsSphere(sp.copy(runs[i].sphere).applyMatrix4(clouds.matrixWorld)) ? 1 : 0; if (vis[i] !== was[i]) same = false; }
    if (same) return; was.set(vis); let n = 0;
    for (let i = 0; i < runs.length; i++) if (vis[i]) { ix.array.set(full.subarray(runs[i].start, runs[i].start + runs[i].count), n); n += runs[i].count; }
    ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; geo.setDrawRange(0, n);
  };
}
