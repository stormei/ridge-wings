// Takram CloudsResolveMaterial and ShadowResolveMaterial, ported to WGSL.
// Copyright (c) 2024 Shota Matsuda (MIT), public/assets/takram-notices.txt.
export const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
export function frameOffset(frame){
 const index=bayer.indexOf(frame%16);
 return [index%4,Math.floor(index/4)];
}

export function temporalShader(shadow=false){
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
var currentMotionSampler: sampler;
`}
uniform temporal: vec4f; // history valid, upscale factor, Bayer index, temporal alpha
const pattern=array<i32,16>(${bayer.join(',')});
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
 let motion=textureLoad(currentMotion,coord,0);
 let bounds=vec2i(${shadow?'(coord.x/256)*256':'0'},0);
 let corner=bounds+vec2i(${shadow?'256,256':'dims'})-1;
 let fresh=scale==4 && pattern[(pixel.x%4)+4*(pixel.y%4)]==i32(uniforms.temporal.z);
 var color=current;
 var range=vec2f(motion.x*current.a,motion.w);
 if(uniforms.temporal.x>0.5 && !fresh){
  var nearest=motion;
  var sum=current;
  var squares=current*current;
  var shaftSum=motion.w;
  var shaftSquares=motion.w*motion.w;
  for(var y=-1;y<=1;y++){
   for(var x=-1;x<=1;x++){
    if(x==0 && y==0){continue;}
    let delta=vec2i(x,y);
    let neighbor=clamp(coord+delta,bounds,corner);
    let dv=textureLoad(currentMotion,neighbor,0);
    if(dv.r<nearest.r){nearest=dv;}
    ${shadow?'':'if(x!=0 && y!=0){continue;}'}
    var sampleColor=textureLoad(currentColor,neighbor,0);
    var shaft=dv.w;
    ${shadow?'':`if(scale==4){
     let q=uv+vec2f(delta)/vec2f(dims);
     sampleColor=textureSampleLevel(currentColor,currentColorSampler,q,0.0);
     shaft=textureSampleLevel(currentMotion,currentMotionSampler,q,0.0).w;
    }`}
    sum+=sampleColor;
    squares+=sampleColor*sampleColor;
    shaftSum+=shaft;
    shaftSquares+=shaft*shaft;
   }
  }
  let prev=uv-nearest.yz;
  let lo=vec2f(bounds)/vec2f(dims);
  let hi=vec2f(corner+1)/vec2f(dims);
  if(all(prev>=lo) && all(prev<=hi)){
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
   let past=textureSampleLevel(previousRange,previousRangeSampler,q,0.0).rg;
   let center=shaftSum/n;
   let extent=gamma*sqrt(max(0.0,shaftSquares/n-center*center));
   range.y=mix(clamp(past.y,center-extent,center+extent),motion.w,alpha);
   // History stores premultiplied metres. Reject a disoccluded range
   // without losing coverage from a different interleaved subpixel.
   let oldDepth=past.x/max(history.a,0.0001);
   let z=select(nearest.x,motion.x,current.a>0.001);
   let reuse=history.a>0.001 && abs(oldDepth-z)<max(250.0,z*0.25);
   range.x=clamp(mix(z,select(z,oldDepth,reuse),0.75),0.0,64000.0)*color.a;
   `}
  }
 }
 ${shadow?'fragmentOutputs.color=color;':`fragmentOutputs.fragData0=color;
 fragmentOutputs.fragData1=vec4f(range,0.0,0.0);`}
}`;
}
