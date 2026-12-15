// Each bilinear tap spans four different points on a sloped receiver.
// Evaluate its plane at the four texel centres before interpolating the
// visibility. One centre comparison per tap still loses light on the board.
export const meShadowKernel=`
fn meSlope(dx:vec3f,dy:vec3f)->vec2f{
 let normal=cross(dx,dy);
 // Bound the correction where the plane is almost parallel to the light.
 let limit=max(1.e-18,.25*max(abs(normal.x),abs(normal.y)));
 let z=select(-1.,1.,normal.z>=0.)*max(limit,abs(normal.z));
 return -normal.xy/z;
}
fn mePlaneTap(map:texture_depth_2d,p:vec2f,z:f32,slope:vec2f,offset:vec2f)->f32{
 let tap=p+offset;
 let f=fract(tap-.5);
 let delta=offset-f;
 let base=z+dot(slope,delta);
 // Load each neighbour explicitly. WebGPU depth gathers require a
 // non-filtering sampler, separate from the comparison sampler.
 // Reverse Z places the nearest occluder at the largest depth.
 let t=vec2i(floor(tap-.5));
 let sampled=vec4f(textureLoad(map,t+vec2i(0,1),0),textureLoad(map,t+vec2i(1,1),0),
                   textureLoad(map,t+vec2i(1,0),0),textureLoad(map,t,0));
 let plane=base+vec4f(slope.y,slope.x+slope.y,slope.x,0.);
 let lit=step(sampled,plane);
 return mix(mix(lit.w,lit.z,f.x),mix(lit.x,lit.y,f.x),f.y);
}
fn meFilteredShadow(turn:mat2x2f,radius:f32,uvz:vec3f,slope:vec2f,
 map:texture_depth_2d,cmp:sampler_comparison,size:vec2f,darkness:f32,correct:bool)->f32{
 let p=uvz.xy*size.x;
 var sum=0.;
 ${Array.from({length:5},(_,i)=>{
  const radius=Math.sqrt((i+.5)*.2),angle=i*2.39996323;
  const tap='vec2f('+(radius*Math.cos(angle)).toFixed(10)+','+(radius*Math.sin(angle)).toFixed(10)+')';
  return `let offset${i}=turn*${tap}*radius;
 if(correct){sum+=mePlaneTap(map,p,uvz.z,slope,offset${i});}
 else{sum+=textureSampleCompareLevel(map,cmp,(p+offset${i})*size.y,uvz.z);}`;
 }).join('\n ')}
 let visibility=mix(darkness,1.,sum*.2);
 let border=min(p,vec2f(size.x)-p);
 let blend=smoothstep(radius+1.,radius+12.,min(border.x,border.y));
 return select(visibility,mix(1.,visibility,blend),correct);
}`;

// Both directional maps are orthographic. Differentiate before discarding
// outside the map so neighbours always participate in the same derivative.
export const shadowFilter=meShadowKernel+`
fn meShadow(turn:mat2x2f,radius:f32,position:vec4f,depth:f32,
 map:texture_depth_2d,cmp:sampler_comparison,size:vec2f,darkness:f32,falloff:f32)->f32{
 let clip=position.xyz/position.w;
 let uv=clip.xy*.5+.5;
 let uvz=vec3f(uv,clip.z);
 let slope=meSlope(dpdx(uvz),dpdy(uvz))*size.y;
 if(depth<0.||depth>1.||any(uv<vec2f(0.))||any(uv>vec2f(1.))||darkness>=1.){return 1.;}
 return meFilteredShadow(turn,radius,uvz,slope,map,cmp,size,darkness,uniforms.mePlanePCF>.5);
}`;
