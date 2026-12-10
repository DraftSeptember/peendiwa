import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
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
  vec3 c=mix(hor,top,smoothstep(0.,1.,pow(e,.5)));
  c=mix(c,c*vec3(1.06,.97,.86)+vec3(.07,.035,0.),tw*(1.-e)*.75); c=mix(c,c*vec3(.9,.95,1.04),(1.-tw)*e*.55);
  float sp=max(s,0.); c+=vec3(1.,.8,.48)*(pow(sp,10.)*${C.n7.sun.halo.toFixed(3)}+pow(sp,90.)*${C.n7.sun.glow.toFixed(3)}*.7+pow(sp,900.)*.5);
  c=mix(c,vec3(1.,.95,.78),smoothstep(${C.n7.sun.disc[0].toFixed(4)},${C.n7.sun.disc[1].toFixed(4)},s));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}` }));
  dome.renderOrder = -2; g.add(dome);
  // A1 cumulus: a wide flat-bottomed base of puffs with a taller heap on top; vertex colour = soft light from the sun side and from above
  // (lit tops warm white, undersides blue-grey). One merged mesh, unlit, one draw call as before.
  const r = rng(11), geos = [], LIT = new THREE.Color('#fffbf2'), RIM = new THREE.Color('#fff0d6'), SH = new THREE.Color('#a7b5c9'), c = new THREE.Color(), n = new THREE.Vector3();
  const puff = (x, y, z, rx, ry, rz, flat) => {
    const s = new THREE.SphereGeometry(1, 9, 6); s.deleteAttribute('uv'); const p = s.attributes.position, nn = s.attributes.normal, col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const yy = Math.max(p.getY(k), flat); n.set(nn.getX(k), nn.getY(k), nn.getZ(k));
      const li = Math.min(1, Math.max(0, 0.45 + 0.55 * n.y + 0.35 * n.dot(SUN)));
      c.copy(SH).lerp(LIT, li * li * (3 - 2 * li)); if (n.dot(SUN) > 0.5) c.lerp(RIM, (n.dot(SUN) - 0.5) * 0.5); c.toArray(col, k * 3);
      p.setXYZ(k, x + p.getX(k) * rx, y + yy * ry, z + p.getZ(k) * rz);
    }
    s.deleteAttribute('normal'); s.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(s);
  };
  const cl = [];   // P3: where each cloud's puffs start in geos
  for (let i = 0; i < 14; i++) {
    cl.push(geos.length); const a = (i < 9 ? (-165 + i * 16 + r() * 8) * Math.PI / 180 : (i - 9) / 5 * 6.283 + 0.5), d = 560 + r() * 260, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = d * Math.tan((14 + r() * 22) * Math.PI / 180), sc = 70 + r() * 60;
    const tx = Math.cos(a + 1.57), tz = Math.sin(a + 1.57), heap = 2 + Math.floor(r() * 3);
    for (let j = 0; j < 4; j++) { const o = (j - 1.5) * sc * 0.6; puff(cx + tx * o, cy, cz + tz * o, sc * (0.55 + 0.2 * r()), sc * 0.32, sc * 0.5, -0.2); }   // base
    for (let j = 0; j < heap; j++) { const o = (j - (heap - 1) / 2) * sc * 0.55 + (r() - 0.5) * sc * 0.3, rr = sc * (0.42 + 0.22 * r()); puff(cx + tx * o, cy + sc * (0.25 + 0.2 * r()), cz + tz * o, rr, rr * 0.85, rr * 0.8, -0.35); }   // heap
  }
  const clouds = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); clouds.renderOrder = -1; g.add(clouds);
  // P3: only the clouds in view are drawn (a cloud is a run of the merged index; the run of each cloud in view goes to the GPU when that set changes). A cloud is
  // left out only when its bounding sphere is wholly outside the view: no pixel changes (most views see 4..6 of the 14). islandMain calls g.cull(camera) before each render.
  {
    const ix = clouds.geometry.index, full = ix.array.slice(), runs = [], sp = new THREE.Sphere(), box = new THREE.Box3(), pv = new THREE.Matrix4(), fr = new THREE.Frustum(); cl.push(geos.length);
    let at = 0; for (let i = 0; i + 1 < cl.length; i++) { box.makeEmpty(); let n = 0; for (let j = cl[i]; j < cl[i + 1]; j++) { geos[j].computeBoundingBox(); box.union(geos[j].boundingBox); n += geos[j].index.count; } runs.push({ start: at, count: n, sphere: box.getBoundingSphere(new THREE.Sphere()) }); at += n; }
    ix.setUsage(THREE.DynamicDrawUsage); const vis = new Uint8Array(runs.length), was = new Uint8Array(runs.length).fill(2);
    g.cull = camera => {
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pv); let same = true;
      for (let i = 0; i < runs.length; i++) { vis[i] = fr.intersectsSphere(sp.copy(runs[i].sphere).applyMatrix4(clouds.matrixWorld)) ? 1 : 0; if (vis[i] !== was[i]) same = false; }
      if (same) return; was.set(vis); let n = 0;
      for (let i = 0; i < runs.length; i++) if (vis[i]) { ix.array.set(full.subarray(runs[i].start, runs[i].start + runs[i].count), n); n += runs[i].count; }
      ix.clearUpdateRanges(); ix.addUpdateRange(0, n); ix.needsUpdate = true; clouds.geometry.setDrawRange(0, n);
    };
  }
  g.drift = t => { clouds.rotation.y = t * C.n7.clouds; };   // N7: the cloud ring turns slowly, so the clouds drift past (life.js calls it)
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
