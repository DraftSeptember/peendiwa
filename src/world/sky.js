import * as THREE from 'three';
import { C, V1 } from '../config.js';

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
  // the clouds come from their own lazy chunk a moment after the first frame (skyClouds.js: V1's cumulus; skyOld.js: the A1 clouds, for ?v1=0 the before shots), so they cost the start bundle nothing
  g.cull = () => {};
  if (V1) import('./skyClouds.js').then(m => m.cloudsV1(g, SUN)); else import('./skyOld.js').then(m => m.oldClouds(g, SUN));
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
