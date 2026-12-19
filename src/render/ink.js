// V1 ink: the optional outline of the post pass (?ink=1, C.ink.on; off by default). Lazy: post.js fetches this chunk only when the line is asked for, so the start bundle does not carry it.
// ink(): the depth's second difference in 1/z (zero on a plane, whatever its slope), read as the tangent of the turn: a fold of more than uInk.y or a jump of depth is a line, gone with distance (uInk.z .. uInk.w).
const PARS = `
float ink(vec2 uv,float z0,vec2 st){   // the depth's second difference in 1/z (zero on a plane, whatever its slope): a fold of more than uInk.y (tan of the turn) or a jump is a line
  float c0=1./z0,a=1./vz(uv+vec2(st.x,0.)),b=1./vz(uv-vec2(st.x,0.)),c=1./vz(uv+vec2(0.,st.y)),d=1./vz(uv-vec2(0.,st.y));
  float e=max(abs(a+b-2.*c0)*uProj.x/st.x,abs(c+d-2.*c0)*uProj.y/st.y)*z0*.5;
  return smoothstep(uInk.y,uInk.y*1.8,e)*(1.-smoothstep(uInk.z,uInk.w,z0))*uInkC.a; }
`;
export const withInk = fs => fs.replace('//INKPARS', PARS).replace('//INKST', 'vec2 ist=max(floor(abs(vec2(dFdx(uv).x,dFdy(uv).y))*uInk.x/uPx+.5),1.)*uPx;   // one output pixel is some source texels over the lens: the line is uInk.x output pixels wide everywhere').replace('//INKUSE', 'col=mix(col,uInkC.rgb,ink(uv,z0,ist));');
