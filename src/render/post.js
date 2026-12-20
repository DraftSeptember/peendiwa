// Scene -> one RT (colour, depth buffer for the scene only) -> ONE composite pass: lens, grade.
// V1: the RT also keeps its depth as a texture; the same pass reads it for contact darkening (ao: a 12-tap obscurance in the metres of the world, in the cool dark of light.ao.tint) and, only with ?ink=1 (ink.on), for the optional ink line
// (where the depth buffer jumps or folds: silhouettes and creases, ink.px wide on the screen); and the grade gets a soft S curve and a split tone (blue shadows, warm lights).
// N14 photo mode (src/photo): the same pass also takes the photo's exposure, filter and a cheap depth-of-field blur. With DOF on, the scene goes to a second RT
// (no MSAA, with a depth texture), made the first time it is needed; with photo mode off nothing changes (the uniforms are off, the branches are skipped).
import * as THREE from 'three';
import { C, V1 } from '../config.js';
import { lens, lensGLSL, setLensSize } from './lens.js';

export function createPost(renderer) {
  let rt = null;
  // VL2: three draws the opaque list by renderOrder, then by material, and only then by depth, so the sky dome (-2) and a zone's ground (a heavy shader over a wide area) were drawn BEFORE the cliffs and then painted over:
  // at 1920x1080 that was ~2.5 ms of ground and 0.8 ms of sky wasted a frame, which put the Crags climbs at the edge of 16.7 ms. The ground now goes after the rock and the dome last, so the depth test throws out what is hidden. Same picture.
  const rk = i => { const u = i.object.userData; return u.vlR ?? (u.vlR = i.object.name.startsWith('ground-') ? 1 : i.renderOrder === -2 ? 100 : 0); };
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder + rk(a) - b.renderOrder - rk(b) || a.material.id - b.material.id || a.z - b.z || a.id - b.id);
  // A1 (owner 2026-12-09, the goal picture): no black ink. The depth-edge and crease outline pass is gone; shapes read by light vs shade and colour.
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, defines: V1 ? { V1: 1 } : {},
    uniforms: { tC:{value:null}, uK:{value:lens.k}, uAspect:{value:1}, uEdge:{value:new THREE.Vector2(0,0)}, uEdgeCol:{value:new THREE.Color(C.n7.edge.col)},
      uPh:{value:new THREE.Vector4(0,0,0,0)}, uDof:{value:new THREE.Vector3(8,0,12)}, tD:{value:null}, uNF:{value:new THREE.Vector2(0.3,3000)}, uPx:{value:new THREE.Vector2(1,1)},
      uProj:{value:new THREE.Vector2(1,1)}, uAO:{value:new THREE.Vector3(0,0,0)}, uAOc:{value:new THREE.Color(V1 ? C.light.ao.tint : '#ffffff')}, uInk:{value:new THREE.Vector4(C.ink.px,C.ink.crease,C.ink.fadeA,C.ink.fadeB)}, uInkC:{value:new THREE.Vector4(...new THREE.Color(C.ink.col).toArray(),C.ink.amt)} },   // N14: uPh (on, exposure EV, filter 0-3, time), uDof (focus m, amount 0-1, max blur px)
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform sampler2D tC; uniform vec2 uEdge; uniform vec3 uEdgeCol;   // uEdge: step in uv (one texel x the width), strength
uniform vec4 uPh; uniform vec3 uDof; uniform sampler2D tD; uniform vec2 uNF; uniform vec2 uPx;
${lensGLSL}
float vz(vec2 q){ float d=texture2D(tD,q).x*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-d*(uNF.y-uNF.x)); }
#ifdef V1
uniform vec2 uProj; uniform vec3 uAO; uniform vec3 uAOc; uniform vec4 uInk; uniform vec4 uInkC;
vec3 vp(vec2 q,float z){ vec2 n=q*2.-1.; return vec3(n.x*z/uProj.x,n.y*z/uProj.y,-z); }
//AOFN
//INKPARS
#endif
//PHFN
void main(){
  vec2 uv=lensMap(vUv);
  vec3 col=texture2D(tC,uv).rgb;
  //INKST
//PHDOF
  #ifdef V1
  if (uAO.z>0.){ float z0=vz(uv); if (z0<uNF.y*.5){ //AOUSE
    //INKUSE
  } }
  #endif
  if (uPh.x>0.) col*=exp2(uPh.y);   // N14 exposure
  //EDGE
  // grade (A1): warmer and a little more saturated, lifted toe so shade stays soft, faint vignette
  float g=dot(col,vec3(.299,.587,.114)); col=mix(vec3(g),col,${C.grade.sat.toFixed(3)})*vec3(${C.grade.tint.map(v => v.toFixed(3)).join(',')});
  col=col*(1.-${C.grade.lift.toFixed(3)})+${C.grade.lift.toFixed(3)}*vec3(.6,.68,.82)*(1.-smoothstep(.05,.45,g));
  //GRADE1
  vec2 q=vUv*2.-1.; col*=1.-0.07*dot(q,q)*.5;
//PHFILT
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`,
  });
  let photoLoaded = false;   // N14 photo mode (depth of field, filters): its shader code comes from its own chunk (photoGlsl.js) the first time the photo is on, so the start bundle does not carry it
  if (!V1) import('./edgeOld.js').then(m => { mat.fragmentShader = mat.fragmentShader.replace('//EDGE', m.EDGE); mat.needsUpdate = true; });   // V1 off (?v1=0): the N7 soft luminance edge, from its own chunk (V1 draws no outline unless ?ink=1)
  if (V1) import('./aoGlsl.js').then(m => { mat.fragmentShader = m.withAO(mat.fragmentShader); mat.needsUpdate = true; });   // V1 contact darkening: the GLSL comes from its own chunk (the first frames draw without it)
  if (V1 && C.ink.on) import('./ink.js').then(m => { mat.fragmentShader = m.withInk(mat.fragmentShader); mat.needsUpdate = true; });   // V1 ink (?ink=1): the line code comes from its own chunk, only when asked for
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
    if (V1) rt.depthTexture = new THREE.DepthTexture(pw, ph);   // V1: the pass reads the depth (contact darkening, ink)
    mat.uniforms.tC.value = rt.texture;
    setLensSize(w, h); mat.uniforms.uAspect.value = w / h;
    mat.uniforms.uEdge.value.set(C.n7.edge.px * ph / 820 / ph, C.n7.edge.k);   // uv step = px x (height / 820) physical pixels, as a share of the height
    mat.uniforms.uInk.value.x = Math.min(1.5, Math.max(1, C.ink.px * ph / 820));   // V1 ink: 1 to 1.5 physical pixels wide
    mat.uniforms.uPx.value.set(1 / pw, 1 / ph); mat.uniforms.uDof.value.z = 14 * ph / 820;   // N14: the widest blur is 14 px at 820 px high
  }
  function render(scene, camera) {
    if (photo.on && !photoLoaded) { photoLoaded = true; import('./photoGlsl.js').then(m => { mat.fragmentShader = m.withPhoto(mat.fragmentShader); mat.needsUpdate = true; }); }
    const U = mat.uniforms, dof = photo.on && photo.dof > 0.001;
    U.uK.value = lens.k; U.uPh.value.set(photo.on ? 1 : 0, photo.ev, photo.on ? photo.filter : 0, photo.t % 97); U.uDof.value.x = Math.max(0.3, photo.focus); U.uDof.value.y = dof ? photo.dof : 0;
    if (dof && !drt) { drt = new THREE.WebGLRenderTarget(pw, ph, { type: THREE.HalfFloatType }); drt.depthTexture = new THREE.DepthTexture(pw, ph); }
    const to = dof ? drt : rt; U.tC.value = to.texture; U.tD.value = dof ? drt.depthTexture : rt.depthTexture || null;
    if (V1) { const P = camera.projectionMatrix.elements; U.uProj.value.set(P[0], P[5]); U.uAO.value.set(C.light.ao.r, C.light.ao.k, C.light.ao.k > 0 ? 1 : 0); } U.uNF.value.set(camera.near, camera.far);
    renderer.setRenderTarget(to); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(scn, cam);
  }
  return { resize, render, photo };   // N14: photo = { on, ev, filter, focus, dof, t }, set by photo mode
}
