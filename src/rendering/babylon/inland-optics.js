// Short gravity waves ride on the larger travelling field. Project each
// frequency onto the pixel separately so a grazing view loses only the
// unresolvable crests. Frequencies are radians per metre.
export const capillaryWGSL=`
fn inlandRipples(uv:vec2f,t:f32,warp:vec2f,span:f32)->vec2f{
 let a=vec2f(7.9,2.4);
 let b=vec2f(14.3,-6.8);
 let c=vec2f(26.8,11.9);
 let fade=1.-smoothstep(vec3f(.68),vec3f(2.65),span*vec3f(8.26,15.83,29.32));
 let phases=vec3f(dot(a,uv),dot(b,uv),dot(c,uv))-vec3f(9.,12.47,17.)*t
   +vec3f(warp.x,warp.y,warp.x+warp.y)*vec3f(3.7,4.8,5.3);
 let packet=cos(phases)*fade;
 return a*(.0019*packet.x)+b*(.00097*packet.y)+c*(.00036*packet.z);
}`;

// Approximate moving light caustics on refracted gravel. The caller
// gates this term by transmitted sunlight, depth and wave energy.
export const causticWGSL=`
fn inlandCaustic(bed:vec2f,t:f32,span:f32)->f32{
 let uv=mat2x2f(.8,.6,-.6,.8)*bed;
 let bend=sin(uv.yx*3.1+t*vec2f(1.24,-1.53));
 let f=cos(uv*vec2f(6.7,9.3)+1.46*bend+t*vec2f(-2.21,1.78));
 let arc=abs(f.x+.76*f.y+.46*sin(uv.x*2.4+t));
 let beam=1.-smoothstep(.035,.19+min(.6,span*3.),arc);
 return (beam-.14)*(1.-smoothstep(.038,.24,span));
}`;
