// Two side-by-side square Beer shadow maps. Each texel contains
// (front distance, average extinction, integrated optical depth, tail).
// Adapted from @takram/three-clouds shadow.frag and structuredSampling.glsl.
// Copyright (c) 2024 Shota Matsuda, MIT. See public/assets/takram-notices.txt.
import {atmosphereTier,regionalLight,norwegianDaylight,dynamicSun} from './atmosphere-profile.js';

// This value is fixed for the lifetime of the flight. The light matrices,
// packed targets, temporal bounds and every receiver use the same grid.
export function cloudCascadeSize(tier=atmosphereTier){
 return [320,384,448,576][tier]??320;
}
export const noiseWGSL=`
var blueNoise:texture_3d<f32>;
uniform noiseFrame:f32;
fn stbn(pixel:vec2f)->f32 {
 return textureLoad(blueNoise,vec3i(vec2i(pixel)%vec2i(128),i32(uniforms.noiseFrame)%64),0).r;
}
`;

export function cloudShadowSources(tier=atmosphereTier){
 const side=cloudCascadeSize(tier);
 const shadowMarchWGSL=noiseWGSL+`
uniform invNear:mat4x4f;
uniform invFar:mat4x4f;
uniform prevNear:mat4x4f;
uniform prevFar:mat4x4f;
uniform shadowLayer:vec4f;
uniform shadowDrift:vec2f;
fn structureNormal(d:vec3f,j:f32)->vec3f{
 let a=0.8506508;
 let b=0.5257311;
 let k=vec3f(1.0,0.381966,-0.618034);
 let s=select(vec3f(-1.0),vec3f(1.0),d>=vec3f(0.0));
 var v1=s*select(vec3f(-b,0.0,a),vec3f(a,b,0.0),dot(abs(d),k)>0.0);
 var v2=s*select(vec3f(a,-b,0.0),vec3f(0.0,a,b),dot(abs(d),k.zxy)>0.0);
 var v3=s*select(vec3f(0.0,a,-b),vec3f(b,0.0,a),dot(abs(d),k.yzx)>0.0);
 let axis=vec3f(0.5,0.5,1.0);
 if(dot(v1-v2,axis)>0.0){let tmp=v1;v1=v2;v2=tmp;}
 if(dot(v2-v3,axis)>0.0){let tmp=v2;v2=v3;v3=tmp;}
 if(dot(v1-v2,axis)>0.0){let tmp=v1;v1=v2;v2=tmp;}
 let weight=exp(vec3f(dot(v1,d),dot(v2,d),dot(v3,d))*40.0);
 let t=j*dot(weight,vec3f(1.0));
 return select(select(v3,v2,t<weight.x+weight.y),v1,t<weight.x);
}
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let uv=fragmentInputs.position.xy/${side}.0;
 let farMap=uv.x>=1.0;
 let local=fract(uv);
 let clip=vec4f(local*2.0-1.0,-1.0,1.0);
 let sunPos=select(uniforms.invNear*clip,uniforms.invFar*clip,farMap);
 let d=-uniforms.sun;
 let layer=uniforms.shadowLayer;
 // Intersect the same two spherical shells as the view ray. Start
 // on the tangent plane to avoid subtracting million-metre distances.
 let radius=6360000.+uniforms.datum;
 let lightEye=sunPos.xyz/sunPos.w;
 let plane=lightEye+d*((lightEye.y-layer.y)/max(.025,-d.y));
 let b=dot(plane,uniforms.sun)+radius*uniforms.sun.y;
 let radial=dot(plane.xz,plane.xz);
 let topRoot=sqrt(max(0.,b*b-radial));
 let shell=(layer.y-layer.x)*(2.*radius+layer.y+layer.x);
 let bottomRoot=sqrt(max(0.,topRoot*topRoot-shell));
 let origin=plane+d*(radial/max(1.,b+topRoot));
 let span=min(63000.,shell/max(1.,topRoot+bottomRoot));
 let jitter=stbn(fragmentInputs.position.xy);
 let curlMip=curlLevel(max(length(dpdx(origin.xz)),length(dpdy(origin.xz))));
 let normal=structureNormal(d,jitter);
 let period=clamp(span/layer.z,180.0,1400.0);
 let stride=period/max(0.01,abs(dot(d,normal)));
 // Takram anchors the sampling planes at the centre of the Earth.
 let originPhase=dot(origin,normal)+radius*normal.y;
 var dist=(fract(-originPhase/period)-jitter)*stride;
 var tau=0.0;
 var tail=0.0;
 var count=0.0;
 var weight=0.0;
 var weighted=0.0;
 for(var i=0.0;i<layer.z;i+=1.0){
  if(dist>span || d.y>=-0.025){break;}
  let extinction=media(origin+d*dist,1.,curlMip,layer.w).x;
  if(extinction>layer.w){
   count+=1.0;
   tau+=extinction*stride;
   let trans=exp(-min(70.0,tau));
   weighted+=dist*trans;
   weight+=trans;
   if(trans<=0.18){
    tail=min(0.22*stride*exp(1.0-count),stride*0.5);
    break;
   }
  }
  dist+=stride;
 }
 let front=select(span,min(span,weighted/max(1e-35,weight)),count>0.0);
 let p=origin+front*d-vec3f(uniforms.shadowDrift.x,0.,uniforms.shadowDrift.y);
 let old=select(uniforms.prevNear*vec4f(p,1.0),uniforms.prevFar*vec4f(p,1.0),farMap);
 let velocity=(local-(old.xy/old.w*0.5+0.5))*vec2f(0.5,1.0);
 fragmentOutputs.fragData0=vec4f(front,tau/(stride*max(count,1.0)),tau,tail);
 fragmentOutputs.fragData1=vec4f(velocity,0.,0.);
}`;


 const shadowLookupWGSL=`
var cloudAtlasSampler:sampler;
var cloudAtlas:texture_2d<f32>;
fn opticalDepth(uv:vec2f,cascade:f32,span:f32)->f32{
 let local=clamp(uv,vec2f(0.5/${side}.0),vec2f(${side-.5}/${side}.0));
 let s=textureSampleLevel(cloudAtlas,cloudAtlasSampler,vec2f((local.x+cascade)*0.5,local.y),0.0);
 return min(s.b+s.a,s.g*max(0.0,span-s.r));
}
fn sampleBSM(p:vec3f,offset:f32,radius:f32,j:f32)->f32{
 let info=uniforms.shadowParams;
 let radiusM=6360000.+uniforms.datum;
 let b=dot(p,uniforms.sun)+radiusM*uniforms.sun.y;
 let c=dot(p.xz,p.xz)+(p.y-info.x)*(2.*radiusM+p.y+info.x);
 let span=-c/max(1.,b+sqrt(max(0.,b*b-c)))-offset;
 // Takram getFadedCascadeIndex for two practical splits. The overlap
 // scales quadratically in normalized eye depth. Keep the last cascade.
 let z=-dot(uniforms.shadowView,vec4f(p,1.0));
 if(span<=0.0 || z<0.0 || info.y<=0.0){return 0.0;}
 let depth=z/info.w;
 let split=info.z/info.w;
 let margin=0.5*split*split;
 let farMap=j<=saturate((depth-split)/margin+0.5) && depth>=split-margin*0.5;
 let clip=select(uniforms.shadowNear*vec4f(p,1.0),uniforms.shadowFar*vec4f(p,1.0),farMap);
 let uv=clip.xy/clip.w*0.5+0.5;
 if(any(abs(uv-0.5)>vec2f(0.5))){return 0.0;}
 let index=select(0.0,1.0,farMap);
 if(radius<0.1){return opticalDepth(uv,index,span);}
 var total=0.0;
 for(var i=0.0;i<8.0;i+=1.0){
  let angle=i*2.399963+j*6.283185;
  let delta=sqrt((i+0.5)/8.0)*radius/${side}.0*vec2f(cos(angle),sin(angle));
  total+=opticalDepth(uv+delta,index,span);
 }
 return total/8.0;
}`;

// Average Beer transmission over the same footprint on the ground and
// at the aircraft. Clamp inside each half of the packed atlas.
 const cascadeFilterWGSL=`fn beerTap(xy:vec2f,weight:vec2f,span:f32)->f32{
 let s=textureSampleLevel(cloudAtlas,cloudAtlasSampler,xy,0.);
 return weight.x*weight.y*exp(-max(0.,min(s.b,s.g*max(0.,span-s.r))));
}
fn cascadeTransmission(uv:vec2f,cascade:f32,span:f32)->f32{
 // Group the four cubic B-spline weights per axis into two bilinear
 // lookups. Evaluate transmission at each footprint before averaging.
 let texel=uv*${side}.-.5;
 let t=fract(texel);
 let a=1.-t;
 let first=a*a*a/6.;
 let last=t*t*t/6.;
 let left=first+(4.+t*t*(3.*t-6.))/6.;
 let right=1.-left;
 let base=floor(texel)+.5;
 let lo=(base-first/left)/${side}.;
 let hi=(base+1.+last/right)/${side}.;
 // Clamp and pack each axis once. The four independent loads preserve
 // the original row order and evaluate Beer extinction before blending.
 let bounds=clamp(vec4f(lo,hi),vec4f(.5/${side}.),vec4f(${side-.5}/${side}.));
 let u=(bounds.xz+cascade)*.5;
 let v=bounds.yw;
 return beerTap(vec2f(u.x,v.x),left,span)
       +beerTap(vec2f(u.y,v.x),vec2f(right.x,left.y),span)
       +beerTap(vec2f(u.x,v.y),vec2f(left.x,right.y),span)
       +beerTap(vec2f(u.y,v.y),right,span);
}`;
 const cascadeTransmissionWGSL=`
var cloudAtlasSampler:sampler;
var cloudAtlas:texture_2d<f32>;
`+cascadeFilterWGSL;
 return {shadowMarchWGSL,shadowLookupWGSL,cascadeTransmissionWGSL,cascadeFilterWGSL};
}

export const {shadowMarchWGSL,shadowLookupWGSL,cascadeTransmissionWGSL,cascadeFilterWGSL}=cloudShadowSources();

// Blend across each cascade's outer six percent.
export const groundTransmissionWGSL=cascadeTransmissionWGSL+`
fn groundCloudTransmission(p:vec3f,eye:vec3f)->f32{
 let sun=uniforms.cloudSolar;
 if(sun.w<=0. || sun.y<.02 || distance(eye,uniforms.groundEye.xyz)>.1){return 1.;}
 let radius=6360000.+uniforms.groundEye.w;
 let top=uniforms.shadowParams.x;
 let b=dot(p,sun.xyz)+radius*sun.y;
 let c=dot(p.xz,p.xz)+(p.y-top)*(2.*radius+p.y+top);
 let span=-c/max(1.,b+sqrt(max(0.,b*b-c)));
 if(span<=0.){return 1.;}
 // Inside the inner 88% of the near cascade its blend weight is one.
 // Avoid four far samples there. Preserve far-then-near order at seams.
 let nearClip=uniforms.shadowNear*vec4f(p,1.);
 let nearUV=nearClip.xy/nearClip.w*.5+.5;
 let nearEdge=.5-max(abs(nearUV.x-.5),abs(nearUV.y-.5));
 var transmission=1.;
 if(nearEdge<.06){
  let farClip=uniforms.shadowFar*vec4f(p,1.);
  let uv=farClip.xy/farClip.w*.5+.5;
  let edge=.5-max(abs(uv.x-.5),abs(uv.y-.5));
  if(edge>0.){
   transmission=mix(1.,cascadeTransmission(uv,1.,span),smoothstep(0.,.06,edge));
  }
 }
 if(nearEdge>0.){
  transmission=mix(transmission,cascadeTransmission(nearUV,0.,span),smoothstep(0.,.06,nearEdge));
 }
 ${dynamicSun?`// Recover partial shade after cascade filtering without changing
 // clear transmission or adding a second shadow lookup.
 transmission*=.82+.18*transmission;`:''}
 return mix(1.,transmission,${dynamicSun?'.985':norwegianDaylight?'.92':atmosphereTier===3||regionalLight?'.86':'.70'}*sun.w);
}${dynamicSun?`
// A fully screened receiver has no direct beam for a cloud to attenuate.
// Only the direct term takes this shortcut. Skylight remains independent.
fn mountainBeam(p:vec3f,eye:vec3f,ridge:f32)->f32{
 if(ridge<=0.){return 0.;}
 return ridge*groundCloudTransmission(p,eye);
}`:''}`;

// Local tone compression for opaque scenery. The input is the part of
// the beam blocked by clouds alone, before tree and building occlusion.
// Keep more of the lower midtones readable under dense cloud. The
// extra gain falls from 80% near black to 40% at linear Y = 0.08.
// Scale RGB together so detail, black and the sky tint survive the lift.
export const cloudShadeWGSL=`
fn cloudShadeColour(rgb:vec3f,blocked:f32)->vec3f{
 let y=max(0.,dot(rgb,vec3f(.2126,.7152,.0722)));
 let weight=saturate(blocked)*smoothstep(.05,.36,uniforms.cloudSolar.y);
 return rgb*(1.+weight*(.8*.08)/(.08+y));
}`;
