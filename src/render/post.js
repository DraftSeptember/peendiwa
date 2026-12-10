// Scene -> one RT (colour, depth buffer for the scene only) -> ONE composite pass: lens, grade.
// N14 photo mode (src/photo): the same pass also takes the photo's exposure, filter and a cheap depth-of-field blur. With DOF on, the scene goes to a second RT
// (no MSAA, with a depth texture), made the first time it is needed; with photo mode off nothing changes (the uniforms are off, the branches are skipped).
import * as THREE from 'three';
import { C } from '../config.js';
import { lens, lensGLSL, setLensSize } from './lens.js';

export function createPost(renderer) {
  let rt = null;
  // A1 (owner 2026-12-09, the goal picture): no black ink. The depth-edge and crease outline pass is gone; shapes read by light vs shade and colour.
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tC:{value:null}, uK:{value:lens.k}, uAspect:{value:1}, uEdge:{value:new THREE.Vector2(0,0)}, uEdgeCol:{value:new THREE.Color(C.n7.edge.col)},
      uPh:{value:new THREE.Vector4(0,0,0,0)}, uDof:{value:new THREE.Vector3(8,0,12)}, tD:{value:null}, uNF:{value:new THREE.Vector2(0.3,3000)}, uPx:{value:new THREE.Vector2(1,1)} },   // N14: uPh (on, exposure EV, filter 0-3, time), uDof (focus m, amount 0-1, max blur px)
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform sampler2D tC; uniform vec2 uEdge; uniform vec3 uEdgeCol;   // uEdge: step in uv (one texel x the width), strength
uniform vec4 uPh; uniform vec3 uDof; uniform sampler2D tD; uniform vec2 uNF; uniform vec2 uPx;
${lensGLSL}
float vz(vec2 q){ float d=texture2D(tD,q).x*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-d*(uNF.y-uNF.x)); }
float coc(float z){ return uDof.z*uDof.y*clamp(abs(1./uDof.x-1./z)*uDof.x*1.4,0.,1.); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 uv=lensMap(vUv);
  vec3 col=texture2D(tC,uv).rgb;
  if (uDof.y>0.){   // N14 depth of field: 16 taps on a disc as wide as the blur circle; a sharp sample nearer than this pixel does not bleed onto it
    float z0=vz(uv), c=coc(z0);
    if (c>0.6){ vec3 acc=col; float ws=1.;
      for(int i=0;i<16;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/16.)*c; vec2 s=uv+vec2(cos(a),sin(a))*r*uPx; float zs=vz(s), cs=coc(zs);
        float w=zs<z0 ? clamp(cs/max(r,1.),0.,1.) : 1.; acc+=texture2D(tC,s).rgb*w; ws+=w; }
      col=acc/ws; } }
  if (uPh.x>0.) col*=exp2(uPh.y);   // N14 exposure
  if (uEdge.y>0.){ float c0=sqrt(dot(col,vec3(.299,.587,.114))), m=0.; vec2 st=vec2(uEdge.x/uAspect,uEdge.x);
    m=max(m,abs(sqrt(dot(texture2D(tC,uv+vec2(st.x,0.)).rgb,vec3(.299,.587,.114)))-c0)); m=max(m,abs(sqrt(dot(texture2D(tC,uv-vec2(st.x,0.)).rgb,vec3(.299,.587,.114)))-c0));
    m=max(m,abs(sqrt(dot(texture2D(tC,uv+vec2(0.,st.y)).rgb,vec3(.299,.587,.114)))-c0)); m=max(m,abs(sqrt(dot(texture2D(tC,uv-vec2(0.,st.y)).rgb,vec3(.299,.587,.114)))-c0));
    col=mix(col,uEdgeCol,smoothstep(.16,.42,m)*uEdge.y); }
  // grade (A1): warmer and a little more saturated, lifted toe so shade stays soft, faint vignette
  float g=dot(col,vec3(.299,.587,.114)); col=mix(vec3(g),col,${C.grade.sat.toFixed(3)})*vec3(${C.grade.tint.map(v => v.toFixed(3)).join(',')});
  col=col*(1.-${C.grade.lift.toFixed(3)})+${C.grade.lift.toFixed(3)}*vec3(.6,.68,.82)*(1.-smoothstep(.05,.45,g));
  vec2 q=vUv*2.-1.; col*=1.-0.07*dot(q,q)*.5;
  if (uPh.z>0.5){ float gg=dot(col,vec3(.299,.587,.114));   // N14 filters: 1 warm, 2 cool, 3 film (lifted blacks, softer contrast, a little grain, a darker edge)
    if (uPh.z<1.5) col=mix(vec3(gg),col,1.12)*vec3(1.08,1.,.86);
    else if (uPh.z<2.5) col=mix(vec3(gg),col,.9)*vec3(.9,.98,1.1);
    else { col=mix(vec3(gg),col,.78); col=col*.86+vec3(.075,.06,.05); col*=1.-.16*dot(q,q)*.5; col+=(hash(vUv*vec2(913.,577.)+uPh.w)-.5)*.06; } }
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`,
  });
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0,0, 2,0, 0,2], 2)), mat);
  quad.frustumCulled = false;
  const scn = new THREE.Scene(); scn.add(quad);
  const cam = new THREE.Camera();
  let drt = null, pw = 1, ph = 1;   // N14: the photo's depth-of-field target
  const photo = { on: false, ev: 0, filter: 0, focus: 8, dof: 0, t: 0 };
  function resize(w, h, dpr) {
    pw = Math.floor(w * dpr); ph = Math.floor(h * dpr); drt?.dispose(); drt = null;
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
    rt?.dispose();
    rt = new THREE.WebGLRenderTarget(pw, ph, { samples: 4, depthBuffer: true, type: THREE.HalfFloatType });
    mat.uniforms.tC.value = rt.texture;
    setLensSize(w, h); mat.uniforms.uAspect.value = w / h;
    mat.uniforms.uEdge.value.set(C.n7.edge.px * ph / 820 / ph, C.n7.edge.k);   // uv step = px x (height / 820) physical pixels, as a share of the height
    mat.uniforms.uPx.value.set(1 / pw, 1 / ph); mat.uniforms.uDof.value.z = 14 * ph / 820;   // N14: the widest blur is 14 px at 820 px high
  }
  function render(scene, camera) {
    const U = mat.uniforms, dof = photo.on && photo.dof > 0.001;
    U.uK.value = lens.k; U.uPh.value.set(photo.on ? 1 : 0, photo.ev, photo.on ? photo.filter : 0, photo.t % 97); U.uDof.value.x = Math.max(0.3, photo.focus); U.uDof.value.y = dof ? photo.dof : 0;
    if (dof && !drt) { drt = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType }); drt.depthTexture = new THREE.DepthTexture(pw, ph); }
    const to = dof ? drt : rt; U.tC.value = to.texture; U.tD.value = dof ? drt.depthTexture : null; U.uNF.value.set(camera.near, camera.far);
    renderer.setRenderTarget(to); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(scn, cam);
  }
  return { resize, render, photo };   // N14: photo = { on, ev, filter, focus, dof, t }, set by photo mode
}
