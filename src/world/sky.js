import * as THREE from 'three';
import { C, V1 } from '../config.js';
import { rng } from './noise.js';

// sunDir (optional, world direction towards the sun): the sun glow in the dome and the lit side of the clouds follow it (A1)
export function makeSky(sunDir = new THREE.Vector3(-0.5, 0.28, 0.6)) {
  const g = new THREE.Group(), SUN = sunDir.clone().normalize();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(C.pal.skyTop) }, hor: { value: new THREE.Color(C.pal.skyHor) }, sun: { value: SUN } },
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top,hor,sun;
void main(){ vec3 d=normalize(vP); float e=clamp(d.y,0.,1.), s=dot(d,sun), tw=smoothstep(-.3,1.,s);
  ${V1 ? 'vec3 c=mix(hor,top,smoothstep(0.,.9,pow(e,.6))); c*=1.-.15*smoothstep(.45,1.,e);   // V1: a deep blue overhead, paler and warmer towards the horizon' : 'vec3 c=mix(hor,top,smoothstep(0.,1.,pow(e,.5)));'}
  c=mix(c,c*vec3(1.06,.97,.86)+vec3(.07,.035,0.),tw*(1.-e)*.75); c=mix(c,c*vec3(.9,.95,1.04),(1.-tw)*e*.55);
  float sp=max(s,0.); c+=vec3(1.,.8,.48)*(pow(sp,10.)*${C.n7.sun.halo.toFixed(3)}+pow(sp,90.)*${C.n7.sun.glow.toFixed(3)}*.7+pow(sp,900.)*.5);
  c=mix(c,vec3(1.,.95,.78),smoothstep(${C.n7.sun.disc[0].toFixed(4)},${C.n7.sun.disc[1].toFixed(4)},s));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}` }));
  dome.renderOrder = -2; g.add(dome);
  // V1 off (?v1=0, for the before shots): the A1 clouds, from their own lazy chunk (skyOld.js), so they cost the start bundle nothing
  g.cull = () => {};
  if (V1) cloudsV1(g, SUN); else import('./skyOld.js').then(m => m.oldClouds(g, SUN));
  g.drift = t => { if (g.children[1]) g.children[1].rotation.y = t * C.n7.clouds; };   // N7: the cloud ring turns slowly, so the clouds drift past (life.js calls it)
  return g;
}
// N7: the sea knows the shore. setShore(heightFn, [x0, z0, x1, z1]) bakes the island's height (m over the sea, 1 m cells, one byte) into a texture; the sea shader reads the water depth
// from it: shallows turn light turquoise, a thin line of foam sits on the waterline and small wave lines run in towards the beach, and the sun glints on the swell. Still ONE mesh, one draw call.
export function makeSea() {
  const SUN = new THREE.Vector3(...C.light.dir).normalize(), shore = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat);
  shore.needsUpdate = true; shore.magFilter = shore.minFilter = THREE.LinearFilter; shore.wrapS = shore.wrapT = THREE.ClampToEdgeWrapping;
  const mat = new THREE.ShaderMaterial({
    uniforms: { cam: { value: new THREE.Vector3() }, t: { value: 0 }, a: { value: new THREE.Color(C.pal.sea) }, b: { value: new THREE.Color(C.pal.seaFar) }, h: { value: new THREE.Color(C.pal.skyHor) },
      tS: { value: shore }, uS: { value: new THREE.Vector4(0, 0, 0, 0) }, sun: { value: SUN } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vW; uniform vec3 cam,a,b,h,sun; uniform float t; uniform sampler2D tS; uniform vec4 uS;
void main(){ float d=length(vW-cam); vec3 c=mix(a,b,smoothstep(20.,500.,d));
  float w=vW.z*.32+sin(vW.x*.13+t*.25)*1.6+sin(vW.x*.31-t*.4)*.5+sin(vW.z*.09)*2.;
  float band=smoothstep(.78,.8,fract(w)); band*=1.-smoothstep(25.,140.,d);
  c=mix(c,vec3(.62,.86,.8),band*.28);
  if (uS.z > 0.) {
    float hs=texture2D(tS,(vW.xz-uS.xy)*uS.zw).r*16.-8., near=1.-smoothstep(120.,420.,d);
    float dep=max(-hs+sin(vW.x*.45+t*.8)*.1+sin(vW.z*.33-t*1.1)*.09,0.);
    c=mix(c,vec3(.5,.9,.8),(1.-smoothstep(0.,3.5,dep))*.55*(1.-smoothstep(200.,600.,d)));
    float run=sin(dep*2.4-t*.7+sin(vW.x*.2)*1.2)*.5+.5, wave=smoothstep(.82,.97,run)*(1.-smoothstep(.4,4.2,dep))*smoothstep(.05,.5,dep);
    float foam=1.-smoothstep(.0,.42+.2*sin(t*.9+vW.x*.3),dep);
    c=mix(c,vec3(.97,1.,.97),clamp(max(foam*.95,wave*.6),0.,1.)*near);
  }
  vec3 v=normalize(vW-cam), n=normalize(vec3(sin(vW.x*.7+t*.9)*.05+sin(vW.z*.31+t*.5)*.04,1.,sin(vW.z*.8-t*1.1)*.05+sin(vW.x*.27-t*.6)*.04));
  c+=vec3(1.,.9,.7)*pow(max(dot(reflect(v,n),sun),0.),160.)*.9*(1.-smoothstep(300.,1100.,d));
  c=mix(c,h,smoothstep(500.,1500.,d)*.8);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(new THREE.CircleGeometry(1600, 48).rotateX(-Math.PI / 2), mat); m.position.y = C.world.seaLevel;
  m.update = (camPos, t) => { mat.uniforms.cam.value.copy(camPos); mat.uniforms.t.value = t; };
  m.setShore = (hf, [x0, z0, x1, z1], cell = 1) => {
    const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell), d = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) d[j * nx + i] = Math.round(Math.min(1, Math.max(0, (hf(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell) + 8) / 16)) * 255);
    shore.dispose(); const t = new THREE.DataTexture(d, nx, nz, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
    mat.uniforms.tS.value = t; mat.uniforms.uS.value.set(x0, z0, 1 / (nx * cell), 1 / (nz * cell));
  };
  return m;
}

// V1 clouds: big cumulus of my own design (no brush pattern, nothing from ArtRef): each is a flat-bottomed heap of round puffs, a wide base row, a middle row and a tower that leans to one side with a small crown, a few
// low wisps beside it. A puff is ONE camera-facing quad (4 vertices, 2 triangles) turning about the vertical only, so the base stays level: the fragment shader draws a sphere on it (ragged round edge, the flat base cut
// at the cloud's base height, a depth bulge so puffs overlap as round forms), lit by the sun in three soft tones: lit top and sun side warm white, middle pale blue, underside and base blue-violet grey, a silver edge on the sun side.
// Alpha to coverage rounds the edges on the 4x MSAA target. One mesh, one draw call; g.cull(camera) (P3) still leaves out the clouds wholly outside the view (a run of the index each).
function cloudsV1(g, SUN) {
  const r = rng(11), P = [], runs = [], N = 17, box = new THREE.Box3(), col = h => new THREE.Color(h);
  for (let i = 0; i < N; i++) {
    const big = i < 13, a = (i / N + (r() - 0.5) * 0.04) * 6.2832, d = 560 + r() * 280, sc = big ? 85 + r() * 70 : 40 + r() * 30, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = d * Math.tan(((big ? 10 : 24) + r() * (big ? 20 : 20)) * Math.PI / 180);
    const tx = -Math.sin(a), tz = Math.cos(a), rx = Math.cos(a), rz = Math.sin(a), side = r() < 0.5 ? -1 : 1, first = P.length, H = sc * 1.7, add = (o, y, rr, dz) => P.push({ x: cx + tx * o + rx * dz, y: cy + y, z: cz + tz * o + rz * dz, s: rr, base: cy, h: Math.min(1, Math.max(0, y / H)), seed: r() * 6.283 });
    if (big) {
      const nb = 4 + Math.floor(r() * 3); for (let j = 0; j < nb; j++) { const u = nb > 1 ? j / (nb - 1) - 0.5 : 0, rr = sc * (0.36 + 0.2 * r()) * (1 - Math.abs(u) * 0.5); add(u * sc * 2.3 + (r() - 0.5) * sc * 0.2, rr * 0.55, rr, (r() - 0.5) * sc * 0.4); }
      const nm = 3 + Math.floor(r() * 2); for (let j = 0; j < nm; j++) { const rr = sc * (0.4 + 0.2 * r()); add((r() - 0.5) * sc * 1.5, sc * (0.34 + 0.2 * r()), rr, (r() - 0.5) * sc * 0.4); }
      const nt = 2 + Math.floor(r() * 2); for (let j = 0; j < nt; j++) { const rr = sc * (0.34 - j * 0.05 + 0.1 * r()); add(side * sc * (0.1 + 0.5 * r()), sc * (0.82 + j * 0.28 + 0.12 * r()), rr, (r() - 0.5) * sc * 0.3); }
      add(side * sc * 0.4, sc * 1.55, sc * 0.26, 0);
      for (const w of [-1, 1]) { const rr = sc * (0.16 + 0.1 * r()); add(w * sc * (1.45 + 0.3 * r()), rr * 0.55, rr, (r() - 0.5) * sc * 0.4); }
    } else {
      for (let j = 0; j < 4; j++) { const rr = sc * (0.4 + 0.25 * r()); add((j - 1.5) * sc * 0.55, rr * 0.55 + (j % 2) * sc * 0.18, rr, (r() - 0.5) * sc * 0.3); }
    }
    box.makeEmpty(); for (let j = first; j < P.length; j++) { const q = P[j]; box.expandByPoint(new THREE.Vector3(q.x - q.s, q.base, q.z - q.s)); box.expandByPoint(new THREE.Vector3(q.x + q.s, q.y + q.s, q.z + q.s)); }
    runs.push({ start: first * 6, count: (P.length - first) * 6, sphere: box.getBoundingSphere(new THREE.Sphere()) });
  }
  const pos = new Float32Array(P.length * 12), cr = new Float32Array(P.length * 8), ap = new Float32Array(P.length * 16), idx = new Uint16Array(P.length * 6), K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  P.forEach((q, i) => { for (let k = 0; k < 4; k++) { pos.set([q.x, q.y, q.z], (i * 4 + k) * 3); cr.set(K[k], (i * 4 + k) * 2); ap.set([q.s * 1.2, q.base, q.seed, q.h], (i * 4 + k) * 4); } idx.set([0, 1, 2, 0, 2, 3].map(v => v + i * 4), i * 6); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aC', new THREE.BufferAttribute(cr, 2)); geo.setAttribute('aP', new THREE.BufferAttribute(ap, 4)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    fog: false, side: THREE.DoubleSide, alphaToCoverage: true,
    uniforms: { sun: { value: SUN }, cLit: { value: col('#fffaf0') }, cMid: { value: col('#dce8f8') }, cSh: { value: col('#8396c4') }, cRim: { value: col('#fff1d2') }, cHaze: { value: col(C.pal.skyHor) } },
    vertexShader: `attribute vec2 aC; attribute vec4 aP; varying vec2 vC; varying vec4 vQ; varying vec3 vR, vF; varying float vWy, vZ, vA, vB, vHz;
void main(){ vec3 wc=(modelMatrix*vec4(position,1.)).xyz; vec3 f=cameraPosition-wc; f=normalize(vec3(f.x,0.,f.z)); vec3 r=vec3(f.z,0.,-f.x); vec3 w=wc+(r*aC.x+vec3(0.,1.,0.)*aC.y)*aP.x;
  vec4 v=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*v; vC=aC; vQ=aP; vR=r; vF=f; vWy=w.y; vZ=v.z; vA=projectionMatrix[2][2]; vB=projectionMatrix[3][2]; vHz=1.-smoothstep(0.,.32,normalize(wc-cameraPosition).y); }`,
    fragmentShader: `varying vec2 vC; varying vec4 vQ; varying vec3 vR, vF; varying float vWy, vZ, vA, vB, vHz; uniform vec3 sun, cLit, cMid, cSh, cRim, cHaze;
void main(){ vec2 p=vC*1.2; float an=atan(p.y,p.x), rad=1.+.09*sin(an*5.+vQ.z*6.)+.06*sin(an*9.+vQ.z*11.+1.)+.035*sin(an*17.+vQ.z*3.), rr=length(p)/rad, below=vWy-vQ.y;
  float a=min(1.-smoothstep(.93,1.,rr),smoothstep(0.,vQ.x*.03,below)); if (a<.004) discard;
  float zz=sqrt(max(1.-rr*rr,0.)); vec2 q=p/rad; vec3 n=normalize(vR*q.x+vec3(0.,1.,0.)*q.y+vF*zz);
  float l=dot(n,sun), t=l*.55+n.y*.3+(vQ.w-.5)*.35+.27;
  vec3 c=mix(cSh,cMid,smoothstep(.12,.32,t)); c=mix(c,cLit,smoothstep(.44,.64,t));
  c=mix(c,cSh*vec3(.9,.93,1.),(1.-smoothstep(0.,vQ.x*.4,below))*.65);
  c+=cRim*smoothstep(.6,1.,rr)*smoothstep(.15,.75,l)*.45; c=mix(c,cHaze,vHz*.4);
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
