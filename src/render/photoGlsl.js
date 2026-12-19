// N14 photo mode's part of the post shader (depth of field and the filters), lazy: post.js fetches it the first time the photo is on (the start bundle does not carry it).
const FN = `
float coc(float z){ return uDof.z*uDof.y*clamp(abs(1./uDof.x-1./z)*uDof.x*1.4,0.,1.); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
`, DOF = `
  if (uDof.y>0.){   // N14 depth of field: 16 taps on a disc as wide as the blur circle; a sharp sample nearer than this pixel does not bleed onto it
    float z0=vz(uv), c=coc(z0);
    if (c>0.6){ vec3 acc=col; float ws=1.;
      for(int i=0;i<16;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/16.)*c; vec2 s=uv+vec2(cos(a),sin(a))*r*uPx; float zs=vz(s), cs=coc(zs);
        float w=zs<z0 ? clamp(cs/max(r,1.),0.,1.) : 1.; acc+=texture2D(tC,s).rgb*w; ws+=w; }
      col=acc/ws; } }
`, FILT = `
  if (uPh.z>0.5){ float gg=dot(col,vec3(.299,.587,.114));   // N14 filters: 1 warm, 2 cool, 3 film (lifted blacks, softer contrast, a little grain, a darker edge)
    if (uPh.z<1.5) col=mix(vec3(gg),col,1.12)*vec3(1.08,1.,.86);
    else if (uPh.z<2.5) col=mix(vec3(gg),col,.9)*vec3(.9,.98,1.1);
    else { col=mix(vec3(gg),col,.78); col=col*.86+vec3(.075,.06,.05); col*=1.-.16*dot(q,q)*.5; col+=(hash(vUv*vec2(913.,577.)+uPh.w)-.5)*.06; } }
`;
export const withPhoto = fs => fs.replace('//PHFN', FN).replace('//PHDOF', DOF).replace('//PHFILT', FILT);
