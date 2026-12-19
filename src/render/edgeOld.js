// The N7 soft luminance edge of the post pass (what main drew before V1), for ?v1=0 only: post.js fetches it only then.
export const EDGE = `
  if (uEdge.y>0.){ float c0=sqrt(dot(col,vec3(.299,.587,.114))), m=0.; vec2 st=vec2(uEdge.x/uAspect,uEdge.x);
    m=max(m,abs(sqrt(dot(texture2D(tC,uv+vec2(st.x,0.)).rgb,vec3(.299,.587,.114)))-c0)); m=max(m,abs(sqrt(dot(texture2D(tC,uv-vec2(st.x,0.)).rgb,vec3(.299,.587,.114)))-c0));
    m=max(m,abs(sqrt(dot(texture2D(tC,uv+vec2(0.,st.y)).rgb,vec3(.299,.587,.114)))-c0)); m=max(m,abs(sqrt(dot(texture2D(tC,uv-vec2(0.,st.y)).rgb,vec3(.299,.587,.114)))-c0));
    col=mix(col,uEdgeCol,smoothstep(.16,.42,m)*uEdge.y); }
`;
