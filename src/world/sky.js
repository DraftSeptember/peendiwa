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
void main(){ float e=clamp(vP.y,0.,1.); vec3 c=mix(hor,top,smoothstep(0.,1.,pow(e,.5))); float s=dot(normalize(vP),sun);
  c=mix(c,vec3(1.,.93,.72),smoothstep(.9985,.9992,s)); c=mix(c,vec3(1.,.9,.7),smoothstep(.9,1.,s)*.25+smoothstep(.3,1.,s)*(1.-e)*.12);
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
  for (let i = 0; i < 14; i++) {
    const a = (i < 9 ? (-165 + i * 16 + r() * 8) * Math.PI / 180 : (i - 9) / 5 * 6.283 + 0.5), d = 560 + r() * 260, cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = d * Math.tan((14 + r() * 22) * Math.PI / 180), sc = 70 + r() * 60;
    const tx = Math.cos(a + 1.57), tz = Math.sin(a + 1.57), heap = 2 + Math.floor(r() * 3);
    for (let j = 0; j < 4; j++) { const o = (j - 1.5) * sc * 0.6; puff(cx + tx * o, cy, cz + tz * o, sc * (0.55 + 0.2 * r()), sc * 0.32, sc * 0.5, -0.2); }   // base
    for (let j = 0; j < heap; j++) { const o = (j - (heap - 1) / 2) * sc * 0.55 + (r() - 0.5) * sc * 0.3, rr = sc * (0.42 + 0.22 * r()); puff(cx + tx * o, cy + sc * (0.25 + 0.2 * r()), cz + tz * o, rr, rr * 0.85, rr * 0.8, -0.35); }   // heap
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
