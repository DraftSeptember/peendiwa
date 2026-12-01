// Scene -> one RT (colour+depth) -> ONE composite pass: ink (depth), lens, grade.
import * as THREE from 'three';
import { C } from '../config.js';
import { lens, lensGLSL, setLensSize } from './lens.js';

export function createPost(renderer) {
  let rt = null;
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tC:{value:null}, tD:{value:null}, res:{value:new THREE.Vector2(1,1)}, near:{value:C.cam.near}, far:{value:C.cam.far},
      uK:{value:lens.k}, uAspect:{value:1}, ink:{value:new THREE.Color(C.pal.ink)}, inkW:{value:C.ink.width}, tp:{value:C.ink.pos}, tn:{value:C.ink.neg},
      uTan:{value:new THREE.Vector2(1,1)}, tc:{value:C.ink.crease}, fa:{value:C.ink.fadeA}, fb:{value:C.ink.fadeB} },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `#include <packing>
varying vec2 vUv; uniform sampler2D tC,tD; uniform vec2 res; uniform float near,far,inkW,tp,tn,fa,fb,tc; uniform vec2 uTan; uniform vec3 ink;
${lensGLSL}
float zl(vec2 uv){ float d=texture2D(tD,uv).x; return d>=0.99999 ? far : -perspectiveDepthToViewZ(d,near,far); }
vec3 P(vec2 u,float z){ return vec3((u*2.-1.)*uTan*z, z); }
void main(){
  vec2 uv=lensMap(vUv);
  vec3 col=texture2D(tC,uv).rgb;
  vec2 ox=vec2(inkW/res.x,0.), oy=vec2(0.,inkW/res.y);
  float zc=zl(uv), zL=zl(uv-ox), zR=zl(uv+ox), zU=zl(uv+oy), zD=zl(uv-oy);
  float wc=1./zc, wL=1./zL, wR=1./zR, wU=1./zU, wD=1./zD;
  float dx=wL+wR-2.*wc, dy=wU+wD-2.*wc;
  float ep=max(abs(dx),abs(dy))/max(wc,1e-6);
  float pos=max(dx,dy)/max(max(wc,wL),max(wR,max(wU,wD)));
  float neg=max(-dx,-dy)/max(wc,1e-6);
  float e=max(smoothstep(tp,tp*2.,pos), smoothstep(tn,tn*2.,neg));
  float zm=min(min(zc,zL),min(min(zR,zU),zD));
  // inner creases: normals of the four quadrant triangles reconstructed from depth
  vec3 pc=P(uv,zc), pL=P(uv-ox,zL), pR=P(uv+ox,zR), pU=P(uv+oy,zU), pD=P(uv-oy,zD);
  vec3 n1=normalize(cross(pR-pc,pU-pc)), n2=normalize(cross(pU-pc,pL-pc)), n3=normalize(cross(pL-pc,pD-pc)), n4=normalize(cross(pD-pc,pR-pc));
  float dm=min(min(dot(n1,n3),dot(n2,n4)),min(min(dot(n1,n2),dot(n2,n3)),min(dot(n3,n4),dot(n4,n1))));
  float zmx=max(max(zc,zL),max(max(zR,zU),zD));
  float cr=smoothstep(tc,tc*2.5,1.-dm)*(1.-smoothstep(1.06,1.14,zmx/zm));
  e=max(e,cr);
  e*=1.-smoothstep(fa,fb,zm);
  col=mix(col,ink,e*0.92);
  // light grade: warm, slightly saturated, faint vignette
  float g=dot(col,vec3(.299,.587,.114)); col=mix(vec3(g),col,1.08)*vec3(1.01,1.0,.98);
  vec2 q=vUv*2.-1.; col*=1.-0.07*dot(q,q)*.5;
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`,
  });
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0,0, 2,0, 0,2], 2)), mat);
  quad.frustumCulled = false;
  const scn = new THREE.Scene(); scn.add(quad);
  const cam = new THREE.Camera();
  function resize(w, h, dpr) {
    const pw = Math.floor(w * dpr), ph = Math.floor(h * dpr);
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    rt?.dispose();
    rt = new THREE.WebGLRenderTarget(pw, ph, { samples: 4, depthBuffer: true, type: THREE.HalfFloatType });
    rt.depthTexture = new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType);
    mat.uniforms.tC.value = rt.texture; mat.uniforms.tD.value = rt.depthTexture;
    mat.uniforms.res.value.set(pw, ph); mat.uniforms.inkW.value = C.ink.width * dpr;
    setLensSize(w, h); mat.uniforms.uAspect.value = w / h;
  }
  function render(scene, camera) {
    mat.uniforms.uK.value = lens.k; const th = Math.tan(camera.fov * Math.PI / 360); mat.uniforms.uTan.value.set(th * camera.aspect, th); mat.uniforms.near.value = camera.near; mat.uniforms.far.value = camera.far;
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(scn, cam);
  }
  return { resize, render };
}
