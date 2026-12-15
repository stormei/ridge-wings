// Acrylic (PMMA), not tinted architectural glass. Normal-incidence reflection
// is about 3.9%; it increases rapidly toward the curved canopy's sides.
export function acrylicFresnel(cosine,ior=1.49){
 const f0=((ior-1)/(ior+1))**2;
 return f0+(1-f0)*(1-Math.max(0,Math.min(1,cosine)))**5;
}

export const canopyWearGLSL=`
 float acrylicFresnel(float cosine){
  return .038725+(1.-.038725)*pow(1.-clamp(cosine,0.,1.),5.);
 }
 // Each mark has a different angle, length and gentle curvature. It is
 // attached to the glass UVs, not the camera, and fits inside its birth cell.
 float polishingMark(vec2 uv,float scale,float salt,float density){
  vec2 grid=uv*scale,cell=floor(grid),p=fract(grid)-.5;
  float seed=hash(cell+salt);
  float angle=hash(cell+salt+17.)*6.2831853;
  vec2 axis=vec2(cos(angle),sin(angle));
  float along=dot(p,axis),across=dot(p,vec2(-axis.y,axis.x));
  float halfLength=mix(.11,.34,hash(cell+salt+29.));
  across+=along*along*(hash(cell+salt+31.)-.5)*.65;
  float width=mix(.003,.009,hash(cell+salt+7.));
  float aa=max(fwidth(across),.001);
  float line=(1.-smoothstep(width,width+aa,abs(across)))*
   (1.-smoothstep(halfLength*.65,halfLength,abs(along)));
  // Subpixel scratches become a faint average, not bright flickering pixels.
  return line*step(1.-density,seed)*(1.-smoothstep(.12,.55,aa));
 }
`;
