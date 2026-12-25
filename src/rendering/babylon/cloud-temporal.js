import {cloudRelief,cloudFine,summerSky} from './soaring-daylight.js';
// Takram CloudsResolveMaterial and ShadowResolveMaterial, ported to WGSL.
// Copyright (c) 2024 Shota Matsuda (MIT), public/assets/takram-notices.txt.
import {atmosphereTier,regionalLight,cloudEdges,cloudBands,cloudCrowns} from './atmosphere-profile.js';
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

// Reconstruct the interleaved colour pass on its shifted ray grid.
// Four colour/motion pairs replace the old centre + 3x3 search. Gather
// opacity-weighted metres with precisely the same spatial weights.
const resolveEdges=(bands,crowns)=>`
 if(scale==4){
  let grid=sampleGrid-vec2f(.5);
  let origin=vec2i(floor(grid));
  let f=fract(grid);
  ${cloudFine&&crowns?`// Narrow the reconstruction footprint around each measured ray.
  // The weights stay positive and sum to one. Use the original phase
  // for history confidence, and identical weights for depth and colour.
  let kernel=f*f*(3.-2.*f);`:''}
  var sampleSum=vec4f(0.);
  ${crowns?'var rimSum=vec4f(0.);':'var surround=0.;'}
  ${bands?'var vertical=0.;':''}
  var low=vec4f(65504.);
  var high=vec4f(0.);
  var front=vec4f(1e8,0.,0.,0.);
  var weightedM=0.;
  for(var k=0;k<4;k++){
   let offset=vec2i(k%2,k/2);
   let p=clamp(origin+offset,bounds,corner);
   let w=select(${cloudFine&&crowns?'vec2f(1.)-kernel,kernel':'vec2f(1.)-f,f'},offset==vec2i(1));
   let weight=w.x*w.y;
   let rgba=textureLoad(currentColor,p,0);
   let metrics=textureLoad(currentMotion,p,0);
   sampleSum+=weight*rgba;
   weightedM+=weight*rgba.a*metrics.x;
   // Centre the bounds on the output pixel. Using only the four
   // enclosing rays makes the clip box jump at each coarse grid line.
   let side=vec2f(offset)*2.-1.;
   ${bands?'vertical+=side.y*rgba.a;':''}
   let margin=textureSampleLevel(currentColor,currentColorSampler,
      (sampleGrid+.94*side)/vec2f(dims),0.);
   ${crowns?'rimSum+=margin;':'surround+=margin.a;'}
   low=min(low,min(rgba,margin));
   high=max(high,max(rgba,margin));
   if(weight>0. && metrics.x<front.x){front=metrics;}
  }
  var resolved=sampleSum;
  let z=weightedM/max(.0001,sampleSum.a);
  var depth=z;
  let prev=uv-front.yz;
  if(high.a>0. && uniforms.temporal.x>.5 && all(prev>=vec2f(0.)) && all(prev<=vec2f(1.))){
   let halfTexel=.5/historySize;
   let q=clamp(prev,halfTexel,1.-halfTexel);
   let history=textureSampleLevel(previousColor,previousColorSampler,q,0.);
   let past=textureSampleLevel(previousRange,previousRangeSampler,q,0.).r;
   let oldDepth=past/max(.0001,history.a);
   // A centred ray carries more information, but still contains
   // stochastic lighting noise. Avoid a full reset every 16th frame.
   let d=min(f,1.-f);
   ${bands?`// Let adjacent rows contribute to thin wisps. Return to the
   // compact footprint across a strong vertical opacity gradient.
   let rim=smoothstep(.26,.91,abs(vertical));
   let confidence=max(0.,1.-8.*d.x*d.x-mix(3.,8.,rim)*d.y*d.y);
   // More rows now carry useful weight. Reduce the gain on each
   // update so a single noisy march cannot dominate the history.
   let response=${crowns?'.0025+mix(.20,.35,rim)':'.003+mix(.26,.43,rim)'}*confidence*confidence;`:`let confidence=max(0.,1.-8.*dot(d,d));
   let response=.007+.43*confidence*confidence;`}
   let span=high-low;
   let centre=(low+high)*.5;
   let bounded=clipHistory(centre,.59*span+vec4f(.002),history);
   // Recover contrast only where the footprint spans a cloud rim.
   // Keep the observed colour per unit opacity and the physical depth.
   // Opaque interiors and airlight alone stay outside the edge mask.
   ${crowns?`let surround=rimSum.a;
   // The shifted grid spreads bright colour across several nearly
   // transparent pixels. Recover the edge before blending into history.
   // Shaft-only neighbourhoods never exceed .22 opacity.
   let edge=smoothstep(.22,.50,span.a);
   // Nearby wisps need a gentler filter than a subpixel distant cloud.
   let distant=smoothstep(1600.,5600.,z);
   let centreA=mix(sampleSum.a,smoothstep(.09,.91,sampleSum.a),edge*${summerSky?'(.70+.16*distant)':cloudFine?'(.58+.42*distant)':'distant'});
   // Prefer dense scallops over faint wisps. Limit any sharpening
   // to this footprint's actual opacity range.
   let gain=edge*mix(${summerSky?'.58*sampleSum.a+.44*sampleSum.a*sampleSum.a':cloudRelief?'.42*sampleSum.a+.55*sampleSum.a*sampleSum.a':'.32*sampleSum.a+.32*sampleSum.a*sampleSum.a'},${summerSky?'.81':'1.'},distant);
   let coverage=clamp(centreA+gain*(sampleSum.a-.25*surround),low.a,high.a);`:
   `let gain=1.12*smoothstep(.22,.65,span.a);
   let coverage=clamp(sampleSum.a+gain*(sampleSum.a-.25*surround),low.a,high.a);`}
   ${crowns?`// Where the whole footprint is cloud, restore local lighting
   // contrast using the same neighbours. Subtract in premultiplied
   // space at equal opacity and bound the result to the sampled range.
   let residual=sampleSum.rgb*(.25*surround)-rimSum.rgb*(.25*sampleSum.a);
   // Recover lighting in dense lobes while leaving wispy edges alone.
   let contrast=mix(${cloudRelief?'2.65':'1.85'},${summerSky?'1.12':'.55'},distant);
   let relief=clamp(sampleSum.rgb+contrast*residual,low.rgb,high.rgb);
   let interior=smoothstep(${summerSky?'.64,.96':'.76,.98'},low.a);
   let fresh=mix(sampleSum.rgb,relief,interior);
   // Average stochastic lighting over more Bayer phases only while
   // tracking the same nearby cloud. Keep the current coverage and
   // match opacity before reusing colour from the clipped history.
   var lit=fresh;
   if(distant<1. && interior>0. && history.a>.76){
    let drift=length(front.yz*historySize);
    let depthError=abs(oldDepth-z)/max(250.,z);
    let stable=(1.-smoothstep(.6,2.5,drift))*(1.-smoothstep(.05,.22,depthError));
    let hold=.52*(1.-distant)*interior*stable*smoothstep(.76,.98,history.a);
    lit=mix(fresh,bounded.rgb*(sampleSum.a/max(.001,bounded.a)),hold);
   }
   let sharpened=vec4f(lit,sampleSum.a)*(coverage/max(.0001,sampleSum.a));`:
   'let sharpened=sampleSum*(coverage/max(.0001,sampleSum.a));'}
   resolved=mix(bounded,sharpened,response);
   // Keep disoccluded depths out of the terrain test. A transparent
   // centre has no usable depth and may still have residual history.
   let close=abs(oldDepth-z)<max(250.,z*.25);
   if(history.a>.001 && (sampleSum.a<.001 || close)){
    depth=select(oldDepth,mix(oldDepth,z,.25),sampleSum.a>=.001);
   }
  }
  fragmentOutputs.fragData0=resolved;
  fragmentOutputs.fragData1=vec4f(clamp(depth,0.,64000.)*resolved.a,0.,0.,0.);
 }else{`;

export function temporalShader(shadow=false,tier=atmosphereTier,regional=regionalLight,edges=cloudEdges,bands=cloudBands,crowns=cloudCrowns){
 const filtered=edges&&regional&&!shadow;
 const side=cloudCascadeSize(tier),recover=!filtered&&!shadow&&tier>0;
 const align=recover||(!shadow&&regional);
 // Bayer reconstruction samples the shifted grid. Only the unscaled
 // paths need an unfiltered colour from the integer neighbour.
 const direct='textureLoad(currentColor,neighbor,0)';
 const shifts=align?bayer.map((_,i)=>'vec2f('+frameOffset(i).map(x=>x-1.5).join(',')+')').join(','):'';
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
${align?'const phaseShift=array<vec2f,16>('+shifts+');':''}
fn clipHistory(mean:vec4f,sigma:vec4f,history:vec4f)->vec4f{
 let delta=history-mean;
 ${regional&&!shadow?`// Bound coverage as well as radiance. A dark cloud can have nearly
 // constant RGB across an edge while its opacity changes sharply.
 let units=abs(delta)/(sigma+vec4f(1e-7));
 return mean+delta/max(1.,max(max(units.x,units.y),max(units.z,units.w)));`:`let units=abs(delta.xyz)/(sigma.xyz+vec3f(1e-7));
 return mean+delta/max(1.0,max(units.x,max(units.y,units.z)));`}
}
@fragment fn main(input:FragmentInputs)->FragmentOutputs{
 let dims=vec2i(textureDimensions(currentColor));
 let scale=i32(uniforms.temporal.y);
 let pixel=vec2i(fragmentInputs.position.xy);
 let coord=pixel/scale;
 let historySize=vec2f(textureDimensions(previousColor));
 let uv=fragmentInputs.position.xy/historySize;
 let bounds=vec2i(${shadow?'(coord.x/'+side+')*'+side:'0'},0);
 let corner=bounds+vec2i(${shadow?side+','+side:'dims'})-1;
 ${align?`let sampleGrid=(fragmentInputs.position.xy-phaseShift[i32(uniforms.temporal.z)])*.25;`:''}
 ${filtered?resolveEdges(bands,bands&&crowns):''}
 let current=textureLoad(currentColor,coord,0);
 ${shadow?'':'let motion=textureLoad(currentMotion,coord,0);'}
 let fresh=scale==4 && pattern[(pixel.x%4)+4*(pixel.y%4)]==i32(uniforms.temporal.z);
 var color=current;
 // The march already integrated shaft scattering into currentColor.
 // Only opacity-weighted distance is used by history and the composite.
 ${shadow?'':'var range=motion.x*current.a;'}
 ${recover?'var reprojected=false;':''}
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
     let q=${align?'(sampleGrid+vec2f(delta))/vec2f(dims)':'uv+vec2f(delta)/vec2f(dims)'};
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
   // Constrain interleaved outliers to the current cloud neighbourhood.
   // Keep fresh rays, shadow history and original sample count intact.
   let gamma=select(1.0,${regional&&!shadow?'1.25':'2.0'},scale==4);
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
 ${filtered?'}':''}
}`;
}
