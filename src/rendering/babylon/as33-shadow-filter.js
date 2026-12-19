// Each bilinear tap spans four different points on a sloped receiver.
// Evaluate its plane at the four texel centres before interpolating the
// visibility. One centre comparison per tap still loses light on the board.
// Project a source's angular radius into shadow texels per unit of
// normalized reverse depth. The sky aperture is broader than the sun.
export function penumbraScale(shadow,angularRadius){
 if(!shadow)return 0;
 const {near,far,right,left}=shadow.camera;
 return angularRadius*shadow.mapSize.x*(far-near)/(right-left);
}

export const meShadowKernel=`
fn meSlope(dx:vec3f,dy:vec3f)->vec2f{
 let normal=cross(dx,dy);
 // Bound the correction where the plane is almost parallel to the light.
 let limit=max(1.e-18,.25*max(abs(normal.x),abs(normal.y)));
 let z=select(-1.,1.,normal.z>=0.)*max(limit,abs(normal.z));
 return -normal.xy/z;
}
fn mePlaneTap(map:texture_depth_2d,p:vec2f,z:f32,slope:vec2f,offset:vec2f,microBias:f32,search:bool)->vec2f{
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
 // Test all four texels against their own corrected plane. A uniform
 // result needs no interpolation. The blocker pair still needs its
 // separation in fully shadowed regions to size the penumbra.
 let threshold=plane+microBias;
 if(all(sampled<=threshold)){return vec2f(1.,0.);}
 if(!search && all(sampled>threshold)){return vec2f(0.);}
 let lit=step(sampled,threshold);
 let visibility=mix(mix(lit.w,lit.z,f.x),mix(lit.x,lit.y,f.x),f.y);
 if(!search){return vec2f(visibility,0.);}
 // The first two taps double as a blocker search. A sloping receiver
 // has zero separation after subtracting its local plane.
 let gap=max(sampled-plane-microBias,vec4f(0.));
 // Reject outliers from the background behind a silhouette.
 let separation=dot(gap,vec4f(1.))/max(1.,4.-dot(lit,vec4f(1.)));
 return vec2f(visibility,separation);
}
fn meFilteredShadow(turn:mat2x2f,radius:f32,uvz:vec3f,slope:vec2f,
 map:texture_depth_2d,cmp:sampler_comparison,size:vec2f,darkness:f32,correct:bool,scale:f32)->f32{
 let p=uvz.xy*size.x;
 let microBias=min(.000039,.000006+.065*(abs(slope.x)+abs(slope.y)));
 var sum=0.;
 var blocker=0.;
 var width=radius;
 ${Array.from({length:5},(_,i)=>{
  const radius=Math.sqrt((i+.5)*.2),angle=i*2.39996323;
  const tap='vec2f('+(radius*Math.cos(angle)).toFixed(10)+','+(radius*Math.sin(angle)).toFixed(10)+')';
  return `let offset${i}=turn*${tap}*width;
 if(correct){
  let sampleMe=mePlaneTap(map,p,uvz.z,slope,offset${i},microBias,${i<2});
  sum+=sampleMe.x;
  ${i<2?'blocker=max(blocker,sampleMe.y);':''}
  ${i===1?`// Preserve close contacts and cap undersampled distant penumbras.
  // Let penumbra diameter grow continuously from a near-contact
  // footprint. Blend smoothly into the existing sampling limit.
  let separation=blocker*scale;
  let contact=max(.66,.31*radius);
  let span=max(3.8,1.92*radius)-contact;
  width=contact+span*separation/(span+separation);`:''}
 }else{sum+=textureSampleCompareLevel(map,cmp,(p+offset${i})*size.y,uvz.z);}`;
 }).join('\n ')}
 // Spend extra comparisons only inside a partially lit penumbra.
 // A second rotated ring fills the sparse outer Vogel samples.
 var visibility=mix(darkness,1.,sum*.2);
 if(correct&&sum>.01&&sum<4.99&&width>1.05){
  let u=turn*vec2f(.70,.33)*width;
  let v=vec2f(-u.y,u.x);
  let soft=mePlaneTap(map,p,uvz.z,slope,u,microBias,false).x+mePlaneTap(map,p,uvz.z,slope,-u,microBias,false).x+
           mePlaneTap(map,p,uvz.z,slope,v,microBias,false).x+mePlaneTap(map,p,uvz.z,slope,-v,microBias,false).x;
  visibility=mix(darkness,1.,(sum+soft)/9.);
 }
 let border=min(p,vec2f(size.x)-p);
 let margin=max(radius,width);
 let blend=smoothstep(margin+1.,margin+12.,min(border.x,border.y));
 return select(visibility,mix(1.,visibility,blend),correct);
}`;

// Both directional maps are orthographic. Differentiate before discarding
// outside the map so neighbours always participate in the same derivative.
export const shadowFilter=meShadowKernel+`
fn meShadow(receive:bool,turn:mat2x2f,radius:f32,scale:f32,position:vec4f,depth:f32,
 map:texture_depth_2d,cmp:sampler_comparison,size:vec2f,darkness:f32,falloff:f32)->f32{
 let clip=position.xyz/position.w;
 let uv=clip.xy*.5+.5;
 let uvz=vec3f(uv,clip.z);
 let slope=meSlope(dpdx(uvz),dpdy(uvz))*size.y;
 if(!receive||depth<0.||depth>1.||any(uv<vec2f(0.))||any(uv>vec2f(1.))||darkness>=1.){return 1.;}
 return meFilteredShadow(turn,radius,uvz,slope,map,cmp,size,darkness,uniforms.meAperture.z>.5,scale);
}`;
