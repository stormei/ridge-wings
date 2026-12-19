// Takram CloudsResolveMaterial and ShadowResolveMaterial, ported to WGSL.
// Copyright (c) 2024 Shota Matsuda (MIT), public/assets/takram-notices.txt.
import {atmosphereTier} from './atmosphere-profile.js';
import {cloudCascadeSize} from './cloud-shadow.js';

export const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
export function frameOffset(frame){
 const index=bayer.indexOf(frame%16);
 return [index%4,Math.floor(index/4)];
}

// At a cut or in a newly exposed strip there is no previous sample.
// Interpolate from the current, jittered rays in that case only. Weight
// range by opacity before filtering so clear sky cannot push a cloud back.
const reconstructCurrent=`
 if(scale==4 && !fresh && !reprojected){
  let grid=sampleGrid-vec2f(.5);
  let origin=vec2i(floor(grid));
  let f=fract(grid);
  color=vec4f(0.);
  range=0.;
  for(var tap=0;tap<4;tap++){
   let offset=vec2i(tap%2,tap/2);
   let p=clamp(origin+offset,bounds,corner);
   let w=select(vec2f(1.)-f,f,offset==vec2i(1));
   let rgb=textureLoad(currentColor,p,0);
   let metrics=textureLoad(currentMotion,p,0);
   color+=w.x*w.y*rgb;
   range+=w.x*w.y*(metrics.x*rgb.a);
  }
 }`;

export function temporalShader(shadow=false,tier=atmosphereTier){
 const side=cloudCascadeSize(tier),recover=!shadow&&tier>0;
 // Bayer reconstruction samples the shifted grid. Only the unscaled
 // paths need an unfiltered colour from the integer neighbour.
 const direct='textureLoad(currentColor,neighbor,0)';
 const shifts=recover?bayer.map((_,i)=>'vec2f('+frameOffset(i).map(x=>x-1.5).join(',')+')').join(','):'';
 return `
varying ray: vec3f;
var currentColor: texture_2d<f32>;
var currentColorSampler: sampler;
var currentMotion: texture_2d<f32>;
var previousColor: texture_2d<f32>;
var previousColorSampler: sampler;
${shadow?'':`
var previousRange: texture_2d<f32>;
var previousRangeSampler: sampler;
`}
uniform temporal: vec4f; // history valid, upscale factor, Bayer index, temporal alpha
const pattern=array<i32,16>(${bayer.join(',')});
${recover?'const phaseShift=array<vec2f,16>('+shifts+');':''}
fn clipHistory(mean:vec4f,sigma:vec4f,history:vec4f)->vec4f{
 let delta=history-mean;
 let units=abs(delta.xyz)/(sigma.xyz+vec3f(1e-7));
 return mean+delta/max(1.0,max(units.x,max(units.y,units.z)));
}
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let dims=vec2i(textureDimensions(currentColor));
 let scale=i32(uniforms.temporal.y);
 let pixel=vec2i(fragmentInputs.position.xy);
 let coord=pixel/scale;
 let historySize=vec2f(textureDimensions(previousColor));
 let uv=fragmentInputs.position.xy/historySize;
 let current=textureLoad(currentColor,coord,0);
 ${shadow?'':'let motion=textureLoad(currentMotion,coord,0);'}
 let bounds=vec2i(${shadow?'(coord.x/'+side+')*'+side:'0'},0);
 let corner=bounds+vec2i(${shadow?side+','+side:'dims'})-1;
 let fresh=scale==4 && pattern[(pixel.x%4)+4*(pixel.y%4)]==i32(uniforms.temporal.z);
 var color=current;
 // The march already integrated shaft scattering into currentColor.
 // Only opacity-weighted distance is used by history and the composite.
 ${shadow?'':'var range=motion.x*current.a;'}
 ${recover?`var reprojected=false;
 let sampleGrid=(fragmentInputs.position.xy-phaseShift[i32(uniforms.temporal.z)])*.25;`:''}
 if(uniforms.temporal.x>0.5 && !fresh){
  ${shadow?`// The two original front distances were identical R16F values.
  // Keep strict comparisons in scan order so ties favour the centre.
  var front=current.r;
  var closest=coord;`:'var nearest=motion;'}
  var sum=current;
  var squares=current*current;
  for(var y=-1;y<=1;y++){
   for(var x=-1;x<=1;x++){
    if(x==0 && y==0){continue;}
    let delta=vec2i(x,y);
    let neighbor=clamp(coord+delta,bounds,corner);
    ${shadow?`let sampleColor=${direct};
    if(sampleColor.r<front){front=sampleColor.r;closest=neighbor;}`:`let dv=textureLoad(currentMotion,neighbor,0);
    if(dv.r<nearest.r){nearest=dv;}
    if(x!=0 && y!=0){continue;}
    var sampleColor:vec4f;
    if(scale==4){
     let q=${recover?'(sampleGrid+vec2f(delta))/vec2f(dims)':'uv+vec2f(delta)/vec2f(dims)'};
     sampleColor=textureSampleLevel(currentColor,currentColorSampler,q,0.0);
    }else{
     sampleColor=${direct};
    }`}
    sum+=sampleColor;
    squares+=sampleColor*sampleColor;
   }
  }
  let prev=uv-${shadow?'textureLoad(currentMotion,closest,0).xy':'nearest.yz'};
  let lo=vec2f(bounds)/vec2f(dims);
  let hi=vec2f(corner+1)/vec2f(dims);
  if(all(prev>=lo) && all(prev<=hi)){
   ${recover?'reprojected=true;':''}
   let halfTexel=0.5/historySize;
   let q=clamp(prev,lo+halfTexel,hi-halfTexel);
   let history=textureSampleLevel(previousColor,previousColorSampler,q,0.0);
   let n=${shadow?'9.0':'5.0'};
   let mean=sum/n;
   let gamma=select(1.0,2.0,scale==4);
   let sigma=sqrt(max(vec4f(0.0),squares/n-mean*mean))*gamma;
   let alpha=select(uniforms.temporal.w,0.0,scale==4);
   color=mix(clipHistory(mean,sigma,history),current,alpha);
   ${shadow?'':`
   let past=textureSampleLevel(previousRange,previousRangeSampler,q,0.0).r;
   // History stores premultiplied metres. Reject a disoccluded range
   // without losing coverage from a different interleaved subpixel.
   let oldDepth=past/max(history.a,0.0001);
   let z=select(nearest.x,motion.x,current.a>0.001);
   let reuse=history.a>0.001 && abs(oldDepth-z)<max(250.0,z*0.25);
   range=clamp(mix(z,select(z,oldDepth,reuse),0.75),0.0,64000.0)*color.a;
   `}
  }
 }
 ${recover?reconstructCurrent:''}
 ${shadow?'fragmentOutputs.color=color;':`fragmentOutputs.fragData0=color;
 fragmentOutputs.fragData1=vec4f(range,0.,0.,0.);`}
}`;
}
