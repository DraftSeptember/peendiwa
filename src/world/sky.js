import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from '../config.js';
import { rng } from './noise.js';

export function makeSky() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(C.pal.skyTop) }, hor: { value: new THREE.Color(C.pal.skyHor) }, sun: { value: new THREE.Vector3(-0.5, 0.28, 0.6).normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 top,hor,sun;
void main(){ float e=clamp(vP.y,0.,1.); vec3 c=mix(hor,top,pow(e,.55)); float s=dot(normalize(vP),sun);
  c=mix(c,vec3(1.,.93,.72),smoothstep(.9985,.9992,s)); c=mix(c,vec3(1.,.9,.7),smoothstep(.93,1.,s)*.22);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}` }));
  dome.renderOrder = -2; g.add(dome);
  // flat stacked cumulus: flattened puffs with flat bottoms
  const r = rng(11), geos = [], W = new THREE.Color('#fffaf0'), B = new THREE.Color('#b9e0d6');
  for (let i = 0; i < 14; i++) {
    const a = (i < 9 ? (-165 + i * 16 + r() * 8) * Math.PI / 180 : (i - 9) / 5 * 6.283 + 0.5), d = 520 + r() * 260, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = d * Math.tan((16 + r() * 26) * Math.PI / 180), sc = 60 + r() * 50;
    for (let j = 0; j < 5; j++) {
      const s = new THREE.SphereGeometry(1, 10, 6); s.deleteAttribute('uv'); s.deleteAttribute('normal'); const p = s.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
      const ox = (j - 2) * sc * 0.55, oy = Math.sin(j * 1.3) * sc * 0.12 + (j % 2) * sc * 0.15, rr = sc * (0.5 + 0.35 * Math.cos((j - 2) * 0.6));
      for (let k = 0; k < p.count; k++) { const y = Math.max(p.getY(k), -0.15); c.copy(B).lerp(W, Math.min(1, (y + 0.15) / 0.6 + 0.1)); col.set([c.r, c.g, c.b], k * 3); p.setXYZ(k, cx + Math.cos(a + 1.57) * ox + p.getX(k) * rr, cy + oy + y * rr * 0.5, cz + Math.sin(a + 1.57) * ox + p.getZ(k) * rr * 0.9); }
      s.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(s);
    }
  }
  const clouds = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); clouds.renderOrder = -1; g.add(clouds);
  return g;
}
export function makeSea() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { cam: { value: new THREE.Vector3() }, t: { value: 0 }, a: { value: new THREE.Color(C.pal.sea) }, b: { value: new THREE.Color(C.pal.seaFar) }, h: { value: new THREE.Color(C.pal.skyHor) } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vW; uniform vec3 cam,a,b,h; uniform float t;
void main(){ float d=length(vW-cam); vec3 c=mix(a,b,smoothstep(20.,500.,d));
  float w=vW.z*.32+sin(vW.x*.13+t*.25)*1.6+sin(vW.x*.31-t*.4)*.5+sin(vW.z*.09)*2.;
  float band=smoothstep(.78,.8,fract(w)); band*=1.-smoothstep(25.,140.,d);
  c=mix(c,vec3(.62,.86,.8),band*.28);
  c=mix(c,h,smoothstep(500.,1500.,d)*.8);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}` });
  const m = new THREE.Mesh(new THREE.CircleGeometry(1600, 48).rotateX(-Math.PI / 2), mat); m.position.y = C.world.seaLevel;
  m.update = (camPos, t) => { mat.uniforms.cam.value.copy(camPos); mat.uniforms.t.value = t; };
  return m;
}
