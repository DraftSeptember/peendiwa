// Scene -> one RT (colour, depth buffer for the scene only) -> ONE composite pass: lens, grade.
import * as THREE from 'three';
import { C } from '../config.js';
import { lens, lensGLSL, setLensSize } from './lens.js';

export function createPost(renderer) {
  let rt = null;
  // A1 (owner 2026-12-09, the goal picture): no black ink. The depth-edge and crease outline pass is gone; shapes read by light vs shade and colour.
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tC:{value:null}, uK:{value:lens.k}, uAspect:{value:1}, uEdge:{value:new THREE.Vector2(0,0)}, uEdgeCol:{value:new THREE.Color(C.n7.edge.col)} },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform sampler2D tC; uniform vec2 uEdge; uniform vec3 uEdgeCol;   // uEdge: step in uv (one texel x the width), strength
${lensGLSL}
void main(){
  vec2 uv=lensMap(vUv);
  vec3 col=texture2D(tC,uv).rgb;
  if (uEdge.y>0.){ float c0=sqrt(dot(col,vec3(.299,.587,.114))), m=0.; vec2 st=vec2(uEdge.x/uAspect,uEdge.x);
    m=max(m,abs(sqrt(dot(texture2D(tC,uv+vec2(st.x,0.)).rgb,vec3(.299,.587,.114)))-c0)); m=max(m,abs(sqrt(dot(texture2D(tC,uv-vec2(st.x,0.)).rgb,vec3(.299,.587,.114)))-c0));
    m=max(m,abs(sqrt(dot(texture2D(tC,uv+vec2(0.,st.y)).rgb,vec3(.299,.587,.114)))-c0)); m=max(m,abs(sqrt(dot(texture2D(tC,uv-vec2(0.,st.y)).rgb,vec3(.299,.587,.114)))-c0));
    col=mix(col,uEdgeCol,smoothstep(.16,.42,m)*uEdge.y); }
  // grade (A1): warmer and a little more saturated, lifted toe so shade stays soft, faint vignette
  float g=dot(col,vec3(.299,.587,.114)); col=mix(vec3(g),col,${C.grade.sat.toFixed(3)})*vec3(${C.grade.tint.map(v => v.toFixed(3)).join(',')});
  col=col*(1.-${C.grade.lift.toFixed(3)})+${C.grade.lift.toFixed(3)}*vec3(.6,.68,.82)*(1.-smoothstep(.05,.45,g));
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
    mat.uniforms.tC.value = rt.texture;
    setLensSize(w, h); mat.uniforms.uAspect.value = w / h;
    mat.uniforms.uEdge.value.set(C.n7.edge.px * ph / 820 / ph, C.n7.edge.k);   // uv step = px x (height / 820) physical pixels, as a share of the height
  }
  function render(scene, camera) {
    mat.uniforms.uK.value = lens.k;
    renderer.setRenderTarget(rt); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(scn, cam);
  }
  return { resize, render };
}
