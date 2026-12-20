import { C } from '../config.js';
const G = C.grade;
// V1 contact darkening (AO from the depth in the post pass) and the V1 grade (soft S curve, split tone, near saturation): lazy, post.js fetches this chunk right after the first frame is set up, so the start bundle does not carry the GLSL.
const FN = `float ao(vec2 uv,float z0){   // contact darkening: the surface normal from the depth round this pixel, 8 taps on a spiral of uAO.x metres, a sample above the surface and near counts
  vec2 e=uPx; float R=uAO.x; vec2 rs=min(R*uProj/z0*.5,vec2(.12)); if(z0>=130.||rs.y<=1.2*e.y) return 0.;   // (VL2: the two factors at the end are 0 there, so skip the 13 depth reads)
  vec3 P=vp(uv,z0); float zl=vz(uv-vec2(e.x,0.)),zr=vz(uv+vec2(e.x,0.)),zd=vz(uv-vec2(0.,e.y)),zu=vz(uv+vec2(0.,e.y));
  vec3 dx=abs(zr-z0)<abs(z0-zl)?vp(uv+vec2(e.x,0.),zr)-P:P-vp(uv-vec2(e.x,0.),zl), dy=abs(zu-z0)<abs(z0-zd)?vp(uv+vec2(0.,e.y),zu)-P:P-vp(uv-vec2(0.,e.y),zd);
  vec3 N=normalize(cross(dx,dy)); float o=0.;
  for(int i=0;i<8;i++){ float a=float(i)*2.39996,d=sqrt((float(i)+.5)/8.); vec2 q=uv+vec2(cos(a),sin(a))*d*rs; vec3 V=vp(q,vz(q))-P; float l=length(V);
    o+=max(dot(N,V)/(l+1e-3)-.12,0.)*(1.-smoothstep(R,R*2.2,l)); }
  return clamp(o/8.*uAO.y*1.8,0.,1.)*smoothstep(1.2,3.,rs.y/e.y)*(1.-smoothstep(40.,130.,z0)); }
`;
const GRADE = `  { vec3 g=sqrt(clamp(col,0.,1.)); g=mix(g,g*g*(3.-2.*g),${G.contrast.toFixed(3)}); col=mix(g*g,col,step(1.,col));   // soft S curve (in the sqrt of the light, so the shade is not pushed down)
    float lm=dot(col,vec3(.299,.587,.114)); col*=mix(vec3(1.),vec3(.93,.99,1.1),(1.-smoothstep(.12,.55,lm))*${G.split.toFixed(3)}); col*=mix(vec3(1.),vec3(1.05,1.,.92),smoothstep(.5,1.,lm)*${G.split.toFixed(3)});
    float zn=vz(uv); col=mix(vec3(lm),col,1.+(1.-smoothstep(14.,90.,zn))*step(zn,uNF.y*.5)*${G.near.toFixed(3)}); }   // what is near the lens is a little more saturated`;
export const withAO = fs => fs.replace('//AOFN', FN).replace('//GRADE1', GRADE).replace('//AOUSE', 'col*=mix(vec3(1.),uAOc,ao(uv,z0));');
