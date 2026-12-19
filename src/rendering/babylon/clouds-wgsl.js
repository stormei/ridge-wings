import {meSunResolveWGSL} from './as33-cloud.js';
import {cloudAirWGSL} from './atmosphere-wgsl.js';
import {atmosphereTier} from './atmosphere-profile.js';
import {shadowLookupWGSL,noiseWGSL} from './cloud-shadow.js';
// Adapted from Takram three-clouds clouds.glsl and clouds.frag, MIT.
// Copyright (c) 2024 Shota Matsuda. See public/assets/takram-notices.txt.
// The local chart is in metres east/south. At the +Y pole of the lookup
// sphere, the cube-sphere mapping has scale sqrt(2) / (2 * earthRadius).
export const cloudFieldWGSL=`
uniform datum:f32;
var flightGuideSampler: sampler;
var flightGuide: texture_2d<f32>;
var flightVolumeSampler: sampler;
var flightVolume: texture_3d<f32>;
var localWeatherSampler: sampler;
var localWeather: texture_2d<f32>;

fn thermalBias(p:vec2f,region:vec4f,weight:f32)->f32 {
 if(weight<=0.0){return 1.0;}
 let uv=(p-region.xy)*region.zw;
 if(any(uv<=vec2f(0.))||any(uv>=vec2f(1.))){return 1.;}
 let edge=smoothstep(vec2f(0.0),vec2f(0.16),min(uv,vec2f(1.0)-uv));
 let activity=textureSampleLevel(flightGuide,flightGuideSampler,uv,0.0).r;
 return 1.0+edge.x*edge.y*weight*(0.2*activity-0.1);
}
// Keep the unwrapped coordinate for the distribution and cluster phases.
// The weather repeats 100 times on the positive Y face of the cube sphere.
fn weatherUV(p:vec3f)->vec2f {
 // Positive-Y cube-sphere face. Rationalizing the first root prevents
 // catastrophic cancellation near the centre of the weather map.
 let n=normalize(p+vec3f(0.,6360000.,0.));
 let m=vec2f(-n.x,n.z);
 let sq=m*m;
 let k=1.5+sq.x-sq.y;
 let x=m.x*sqrt(6./(k+sqrt(max(0.,k*k-6.*sq.x))));
 let y=m.y*sqrt(6./(3.-x*x));
 return vec2f(x,y)*50.+50.;
}
fn regionHash(p:vec2f)->f32{
 var q=fract(p.xyx*.1031);
 q+=vec3f(dot(q,q.yzx+33.33));
 return fract((q.x+q.y)*q.z);
}
fn weatherAt(uvWeather:vec2f)->vec3f {
 let p=uvWeather+uniforms.wind.xy*.000018;
 let displacement=vec2f(
   sin(dot(p,vec2f(8.3,5.7))+1.3)+.5*sin(dot(p,vec2f(-13.1,9.2))+4.1),
   sin(dot(p,vec2f(-6.4,10.7))+2.8)+.5*sin(dot(p,vec2f(11.8,7.3))+.6));
 return textureSampleLevel(localWeather,localWeatherSampler,p+.035*displacement,0.).rgb;
}
fn regionalWeather(uvWeather:vec2f,local:vec3f,lowDeck:bool)->vec4f {
 let p=uvWeather+uniforms.wind.xy*.000018;
 // The regional envelope acts on the two low channels only.
 if(!lowDeck){return vec4f(0.,0.,local.bb);}
 let uv=p*3.+vec2f(17.3,41.7);
 let i=floor(uv);
 let f=smoothstep(vec2f(0.),vec2f(1.),fract(uv));
 let region=mix(mix(regionHash(i),regionHash(i+vec2f(1,0)),f.x),
                mix(regionHash(i+vec2f(0,1)),regionHash(i+1.),f.x),f.y);
 let envelope=mix(.55,1.15,smoothstep(.15,.85,region));
 return vec4f(saturate(local.rg*envelope),local.bb);
}
fn cloudHeight(h:vec4f)->vec4f {
 let arc=2.0*pow(clamp(h,vec4f(0.0),vec4f(1.0)),vec4f(0.35))-1.0;
 return 1.0-arc*arc;
}
fn shapeAt(q:vec3f)->f32 {
 return textureSampleLevel(flightVolume,flightVolumeSampler,q*0.0003,0.0).r;
}
fn cloudBody(weather:vec4f,h:vec4f,coverage:vec4f,filterWidth:vec4f)->vec4f {
 let threshold=1.0-coverage*cloudHeight(h);
 return clamp((mix(weather,vec4f(1.0),filterWidth)-threshold)/filterWidth,vec4f(0.0),vec4f(1.0));
}
fn erode(body:vec4f,shape:f32,amount:vec4f)->vec4f {
 let cutoff=(1.0-shape)*amount;
 return clamp((body-cutoff)/max(vec4f(0.001),1.0-cutoff),vec4f(0.0),vec4f(1.0));
}
`;

// Reuse the repeatable shape field at an intermediate frequency between
// the 3.3 km shape field and the 167 m erosion field. Rotate its axes
// and stretch the vertical axis. The original 128³ field averages 0.796.
function billows(tier){
 return ` let parcel=warped+evolution+vec3f(uniforms.wind.x,0.,uniforms.wind.y)*.6;
 let shape=shapeAt(parcel);
 // Isolated cirrus has no fine erosion. Keep the elevated deck's
 // doubled density response and the height weight even near zero.
 if(body.z>0. && all(body.xyw==vec3f(0.)) && uniforms.detailAmounts.z==0.){
  var cirrus=erode(body,shape,uniforms.amounts).z;
  if(detail>0. && uniforms.rayStep.x<100. && uniforms.march.z>.28){
   cirrus=mix(cirrus,saturate(2.*cirrus),detail);
  }
  let sigma=cirrus*(uniforms.scales.z*(uniforms.slope.z*h.z+uniforms.intercept.z));
  return vec2f(sigma*(.94+.12*uniforms.march.z),sigma*h.z/max(.00001,sigma));
 }
 var amounts=uniforms.amounts;
 var core=shape;
 if(uniforms.rayStep.x<100. && uniforms.march.z>.28 && any(body.xy>vec2f(0.))){
  let lobe=shapeAt(parcel.zxy*vec3f(2.7,2.7,1.65)+vec3f(721.,347.,119.));
  let growth=smoothstep(vec2f(.04),vec2f(.48),h.xy);
  let relief=clamp((lobe-.796)*3.2,-.75,.75);
  amounts*=vec4f(1.-relief*growth,1.,1.);
  core=mix(shape,lobe,.28);
 }
 // Saturated weather can fill both channels completely. Erode the
 // underside inside the existing shell, lifting sparse columns most.
 // The same moving fields drive the light, mirror and view samples.
 let sheet=smoothstep(.42,.94,uniforms.coverage.x);
 let pockets=1.-smoothstep(vec2f(.06),vec2f(.85),weather.xy);
 let folds=1.-smoothstep(.68,.91,core);
${tier===3?` // Erode the gaps between cells and let the most coherent cores
 // rise further into the existing weather envelope. The two lower
 // decks have separate depths but share a condensation level.
 let convection=(1.-sheet)*smoothstep(.25,.68,uniforms.march.z);
 let crown=smoothstep(vec2f(.10),vec2f(.56),h.xy);
 let plume=(1.-pockets)*(1.-folds);
 let breakup=.27*folds-.06+crown*(.14-.71*plume);
 amounts*=vec4f(1.+convection*breakup,1.,1.);
`:''} let baseLift=mix(.052,.26,sheet)*(.65*pockets+.35*folds);
 let underside=smoothstep(baseLift,baseLift+mix(.045,.12,sheet),h.xy);
 var density=erode(body,shape,amounts)*vec4f(underside,1.,1.);`;
}

function mediaShader(tier){
 return `
uniform layer: vec4f;
uniform march: vec4f;
uniform rayStep:vec4f;
uniform bounds: vec4f;
uniform baseM: vec4f;
uniform depthM: vec4f;
uniform coverage: vec4f;
uniform amounts: vec4f;
uniform detailAmounts: vec4f;
uniform filterWidth: vec4f;
uniform scales: vec4f;
uniform slope: vec4f;
uniform intercept: vec4f;
uniform skyScale: f32;
var detailVolumeSampler:sampler;
var detailVolume:texture_3d<f32>;
var turbulenceSampler:sampler;
var turbulence:texture_2d<f32>;

// Takram's 128-square curl texture is mipmapped. Derive its footprint
// outside divergent marching loops, where implicit gradients are undefined.
fn curlLevel(span:f32)->f32{
 let repeat=select(23.,20.,uniforms.rayStep.x<50.);
 return log2(max(1.,span*.000011118*repeat*128.));
}
fn media(p:vec3f,detail:f32,curlMip:f32,minDensity:f32)->vec2f {
 let q=p+vec3f(0.,uniforms.datum,0.);
 let radius=6360000.+q.y;
 let altitude=p.y+dot(p.xz,p.xz)/(radius+sqrt(radius*radius+dot(p.xz,p.xz)));
 let h=clamp((vec4f(altitude)-uniforms.baseM)/uniforms.depthM,vec4f(0.0),vec4f(1.0));
 // At either clamped endpoint the height envelope is exactly zero.
 // Light and shadow rays also sample gaps outside the primary shells.
 let inside=(h>vec4f(0.)) & (h<vec4f(1.));
 if(!any(inside)){return vec2f(0.,-1.);}
 let lowDeck=any(inside.xy);
 let uvWeather=weatherUV(q);
 let local=weatherAt(uvWeather);
 // Normalized guide activity and region noise bound the multipliers
 // by 1.1 and 1.15. The height envelope cannot exceed one. Reject only
 // if even those maxima miss the weather threshold on every active deck.
 // Keep the same negative marker and step sequence on all ray types.
 let maxWeather=vec4f(saturate(local.rg*1.15),local.bb);
 let maxCover=saturate(uniforms.coverage*vec4f(1.1,1.1,1.,1.));
 let possible=mix(maxWeather,vec4f(1.),uniforms.filterWidth)+maxCover;
 if(!any(inside & (possible>=vec4f(.99999)))){return vec2f(0.,-1.);}
 var cover=uniforms.coverage;
 if(lowDeck){
  let bias=thermalBias(p.xz,uniforms.bounds,uniforms.march.w);
  cover*=vec4f(bias,bias,1.,1.);
 }
 cover=saturate(cover);
 let weather=regionalWeather(uvWeather,local,lowDeck);
 let body=cloudBody(weather,h,cover,uniforms.filterWidth);
 // Negative height marks empty weather. A shape eroded to zero still
 // needs fine marching because the next occupied step can be close.
 if(all(body<=vec4f(minDensity))){return vec2f(0.,-1.);}
 var warped=q;
 let curlWeight=dot(body,max(vec4f(0.0),1.0-h/0.3));
 if(curlWeight>0. && uniforms.rayStep.z<=1.005 && uniforms.march.z>.58){
  let curl=textureSampleLevel(turbulence,turbulenceSampler,uvWeather*select(vec2f(17.,23.),vec2f(20.),uniforms.rayStep.x<50.),curlMip).rgb;
  warped+=(curl*2.0-1.0)*100.0*curlWeight;
 }
 let evolution=-normalize(q+vec3f(0.,6360000.,0.))*length(uniforms.wind.xy)*.36;
${tier?billows(tier):` var density=erode(body,shapeAt(warped+evolution+vec3f(uniforms.wind.x,0.,uniforms.wind.y)*.6),uniforms.amounts);`}
 if(detail>0.0 && uniforms.rayStep.x<100. && uniforms.march.z>.28 && any(density>vec4f(0.0))){
  let fine=textureSampleLevel(detailVolume,detailVolumeSampler,warped*0.006+vec3f(uniforms.wind.x,0.,uniforms.wind.y)*.00062,0.0).r;
  let modifier=mix(vec4f(pow(fine,6.0)),vec4f(1.0-fine),clamp((h-0.2)*5.0,vec4f(0.0),vec4f(1.0)));
${tier?`  // Fine erosion should remove material, never brighten the low
  // cloud interior as the camera resolves smaller details. Keep both
  // elevated decks on their authored density response.
  let erosion=modifier*uniforms.detailAmounts;
  let edge=erode(density,.72,erosion);
  let decks=erode(density*2.,.5,erosion);
  density=mix(density,vec4f(edge.xy,decks.zw),detail);`:`  density=mix(density,erode(density*2.0,0.5,modifier*uniforms.detailAmounts),detail);`}
 }
 density*=uniforms.scales*(uniforms.slope*h+uniforms.intercept);
 let sum=dot(density,vec4f(1.0));
 return vec2f(sum*(0.94+0.12*uniforms.march.z),dot(density,h)/max(0.00001,sum));
}
`;
}

// Integrate disjoint sunward intervals, denser at the shaded point.
// The shadow atlas starts at the interval boundary, not the jittered
// sample inside it. Keep reflected cubemap faces at two taps.
function localSunlight(tier,reflected){
 const taps=reflected?2:2+tier;
 return ` let budget=select(${taps}.,1.,uniforms.march.x<300.);
 let count=clamp(floor(mix(budget+1.,1.,saturate(mip))-j),1.,budget);
 let reach=uniforms.rayStep.w*select(1.5,1.,budget==1.);
 var dist=0.;
 var tau=0.;
 for(var i=0.;i<count;i+=1.){
  let u=(i+1.)/count;
  let boundary=reach*u*u;
  let stride=boundary-dist;
  let sampleM=dist+stride*j;
  tau+=media(p+uniforms.sun*sampleM,detail,curlMip,0.).x*stride;
  dist=boundary;
 }
 tau+=sampleBSM(p,dist,14.0*(1.0-smoothstep(0.0,0.1,uniforms.sun.y)),j);
 let through=exp(-tau*vec4f(1.,.5,.25,.125));
 // Approximate a fifth, nearly isotropic scattering order. Continue
 // the half-weight series and suppress the tail in optically thin air.
 let indirect=.0625*.07957747*(1.-through.x)*exp(-tau*.0625);
 return ${tier===3?'vec2f(dot(phases,through)+indirect,through.z)':'dot(phases,through)+indirect'};`;
}

function marchShader(reflected,tier,mediaWGSL){
 return mediaWGSL+noiseWGSL+shadowLookupWGSL+cloudAirWGSL+`
uniform shadowNear: mat4x4f;
uniform shadowFar: mat4x4f;
uniform shadowView: vec4f;
uniform shadowParams: vec4f;
uniform rayBasis:mat4x4f;
uniform previousVP:mat4x4f;
uniform raster:vec4f;
uniform blockSize:f32;
uniform shafts:f32;
uniform shaftSteps:vec2f;
fn phase(cosine:f32,attenuation:f32)->f32 {
 let g=vec2f(.7,-.2)*attenuation;
 let weight=.5;
 let divisor=1.0+g*g-2.0*g*cosine;
 return dot((1.0-g*g)/(divisor*sqrt(divisor)),vec2f(1.-weight,weight)*.07957747);
}
fn sunlight(p:vec3f,phases:vec4f,j:f32,mip:f32,detail:f32,curlMip:f32)->${tier===3?'vec2f':'f32'} {
${tier?localSunlight(tier,reflected):` let budget=select(2.,1.,uniforms.march.x<300.);
 let count=clamp(floor(mix(budget+1.,1.,mip)-j),0.,budget);
 var tau=select(.5,0.,count>0.);
 var stride=uniforms.rayStep.w/max(1.,count);
 var dist=0.;
 var nextM=stride*j;
 for(var i=0.;i<count;i+=1.){
  dist=nextM;
  tau+=media(p+uniforms.sun*dist,detail,curlMip,0.).x*stride;
  nextM+=stride;
  stride*=2.;
 }
 tau+=sampleBSM(p,dist,14.0*(1.0-smoothstep(0.0,0.1,uniforms.sun.y)),j);
 return dot(phases,exp(-tau*vec4f(1.0,0.5,0.25,0.125)));`}
}
// Both sides of a spherical shell can be visible at grazing incidence.
// Factor the radius difference, then use the conjugate of the small root.
struct Crossings { near:vec4f, far:vec4f }
fn deckRoots(level:vec4f,eye:vec3f,b:f32)->Crossings {
 let c=(eye.y-level)*(12720000.+2.*uniforms.datum+eye.y+level)+dot(eye.xz,eye.xz);
 let disc=b*b-c;
 let q=-b-select(-1.,1.,b>=0.)*sqrt(max(vec4f(0.),disc));
 let other=c/select(q,vec4f(1.),abs(q)<vec4f(1e-6));
 // Missed spheres have a zero-width interval at closest approach.
 return Crossings(select(vec4f(-b),min(q,other),disc>vec4f(0.)),
                  select(vec4f(-b),max(q,other),disc>vec4f(0.)));
}
${reflected?'':meSunResolveWGSL}
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 ${reflected?'':`// Use the first invocation before any empty-ray exit.
 if(all(vec2i(fragmentInputs.position.xy)==vec2i(0))){
  textureStore(aircraftSun,vec2i(0),vec4f(meCloudGain(),0.,0.,1.));
 }`}
 ${reflected?'let dir=normalize(input.ray);':`let uv=(fragmentInputs.position.xy+uniforms.raster.zw)/uniforms.raster.xy;
 let ray=uniforms.rayBasis*vec4f(2.0*uv-1.0,0.0,1.0);
 let dir=normalize(ray.xyz);`}
 let eye=uniforms.cameraPosition;
 let b=dot(eye,dir)+(6360000.+uniforms.datum)*dir.y;
 let bottom=deckRoots(uniforms.baseM,eye,b);
 let top=deckRoots(uniforms.baseM+uniforms.depthM,eye,b);
 let limit=uniforms.march.y;
 let activeLayer=uniforms.scales>vec4f(0.);
 let descending=activeLayer & (bottom.near>max(vec4f(0.),top.near));
 let ascending=activeLayer & (top.far>max(vec4f(0.),bottom.far));
 let upEntry=select(vec4f(limit),max(vec4f(0.),bottom.far),ascending);
 let upExit=min(vec4f(limit),top.far);
 var entries=select(upEntry,max(vec4f(0.),top.near),descending);
 var exits=select(upExit,min(vec4f(limit),bottom.near),descending);
 var dist=0.0;
 let spec=${reflected?'vec4f(60.,240.,uniforms.rayStep.z,uniforms.rayStep.w)':'uniforms.rayStep'};
 let first=min(min(entries.x,entries.y),min(entries.z,entries.w));
 // Takram getMipLevel at the ray origin. The weather lookup itself
 // stays at LOD zero so overlapping view and shadow rays agree.
 ${reflected?'let startTexels=1.;':`
 let startPosition=eye+dir*first+vec3f(0.,uniforms.datum,0.);
 let scale=uniforms.blockSize;
 let texels=weatherUV(startPosition)*uniforms.raster.xy*scale;
 let dx=dpdx(texels);
 let dy=dpdy(texels);
 let footprint=max(dot(dx,dx),dot(dy,dy))*.1;
 let tops=uniforms.baseM+uniforms.depthM;
 let maxHeight=max(max(tops.x,tops.y),max(tops.z,tops.w))+uniforms.datum;
 let fade=saturate(.2*(eye.y+uniforms.datum)/max(1.,maxHeight));
 let startTexels=pow(max(1.,footprint),.5*fade/scale);`}
 let entryPos=dir.xz*first;
 let entrySpan=max(length(dpdx(entryPos)),length(dpdy(entryPos)));
 let slopeSpan=max(length(dpdx(dir.xz)),length(dpdy(dir.xz)));
 var stepSize=min(spec.y,spec.x+(spec.z-1.)*first);
 let cosine=clamp(dot(dir,uniforms.sun),-1.0,1.0);
 let phases=vec4f(phase(cosine,1.0),0.5*phase(cosine,0.5),0.25*phase(cosine,0.25),0.125*phase(cosine,0.125));
 let jitter=stbn(fragmentInputs.position.xy);
 var total=vec3f(0.0);
 var transmittance=1.;
 var depthM=0.0;
 var weight=0.;
 let count=${reflected?'min(160.,uniforms.march.x)':'uniforms.march.x'};
 let cinematic=uniforms.rayStep.x<50.;
 let threshold=select(select(.0002,.0004,spec.x>=100.),select(.00007,.00004,cinematic),spec.z<1.01);
 let stop=select(select(.975,.9,spec.x>=100.),.99,cinematic);
 // Gameplay overrides the quality preset after setting march budgets.
 let powderScale=.8;
 let exponent=150.;
${tier===3?` // Limit the extra directional contrast to broken low cloud in daylight.
 let cellLight=(1.-smoothstep(.42,.94,uniforms.coverage.x))*smoothstep(.03,.22,uniforms.sun.y)
              *smoothstep(.25,.68,uniforms.march.z);
`:''} for(var i=0.0;i<count;i+=1.0){
  let passed=exits<=vec4f(dist);
  entries=select(entries,upEntry,passed);
  exits=select(exits,upExit,passed);
  let next=select(vec4f(limit),entries,exits>vec4f(dist));
  let entry=min(min(next.x,next.y),min(next.z,next.w));
  if(entry>=limit){break;}
  if(i==0. || dist<entry){dist=entry+2.*jitter*stepSize;}
  if(dist>=limit){break;}
  let ends=select(vec4f(limit),exits,next<=vec4f(dist));
  let end=min(min(ends.x,ends.y),min(ends.z,ends.w));
  let stride=min(end-dist,stepSize);
  let distanceM=dist;
  stepSize=min(spec.y,stepSize*spec.z);

  // A jittered first sample can overshoot a thin layer. Its clamped
  // step lands on the exit without adding radiance or extinction.
  if(stride<=0.){dist=end;continue;}
  let p=eye+dir*distanceM;
  let mip=log2(startTexels+max(0.,distanceM-first)*1e-5);
  let detail=1.-smoothstep(.65,1.25,mip);
  let curlMip=curlLevel(entrySpan+slopeSpan*max(0.,distanceM-first));
  let volume=media(p,detail,curlMip,threshold);
  let skip=select(stepSize,mix(stepSize,spec.y,min(1.,mip)),volume.y<0.);
  dist=min(end,dist+skip);
  let sigma=volume.x;
  if(sigma<threshold){continue;}
  let h=clamp((p.y+uniforms.datum+dot(p.xz,p.xz)/12720000.)*.001,0.,airKm);
  let muS=uniforms.sun.y+dot(uniforms.sun.xz,p.xz)/6360000.;
  let direct=solarFlux(h,muS);
  let diffuse=diffuseFlux(h,muS);
  let powder=1.-powderScale*(1.-.8*smoothstep(.35,.95,cosine))*exp(-sigma*exponent);
${tier===3?`  // Reuse the third scattering order's sunward transmission as a
  // broad proxy for sky access. Distinguish a lit flank from the
  // obscured core without another secondary ray or a depth texture.
  let incoming=sunlight(p,phases,jitter,mip,detail,curlMip);
  let aboveBase=h*1000.-uniforms.datum-uniforms.baseM.y;
  let flank=select(0.,cellLight*(incoming.y-.37),aboveBase>=0. && aboveBase<uniforms.depthM.y);
  let sunScatter=direct*incoming.x*powder*(1.+.66*flank);`:`  let sunScatter=direct*sunlight(p,phases,jitter,mip,detail,curlMip)*powder;`}
${tier?`  // Approximate reduced sky access deep under a cloud. Multiple
  // scattering softens the blue of the clear-air irradiance table.
  let height=volume.y;
  let skyAccess=${tier===3?'(.32+.22*smoothstep(.02,.4,height)+.46*height)*(1.+.37*flank)':'.32+.22*smoothstep(.02,.4,height)+.46*height'};
  let neutral=vec3f(dot(diffuse,vec3f(.2126,.7152,.0722)));
  let ambient=mix(diffuse,neutral,.56-.27*height)*uniforms.skyScale*skyAccess;
  let radiance=sunScatter*vec3f(.86,.88,.915)+ambient*.07957747;`:`  let ambient=diffuse*uniforms.skyScale*(0.5+0.5*volume.y);
  // Match direct light between the baked half-float LUT and the
  // reference's runtime atmosphere. Leave blue sky fill independent.
  let radiance=sunScatter*vec3f(.795,.847,.935)+ambient*0.07957747;`}
  // Preserve the residual light directly. In a dense underside
  // 1 - (1 - exp(-tau)) rounds to zero long before exp(-tau) does.
  let through=exp(-sigma*stride);
${tier?`  // Taper each visible contribution at the ray limit. Attenuating
  // density alone would leave a thick deck opaque up to the last ray.
  // Keep physical transmittance for self-occlusion and early exit.
  let fadeOut=smoothstep(.40*limit,limit,distanceM);
  let contribution=transmittance*(1.-through)*(1.-fadeOut);
  total+=contribution*radiance;
  transmittance*=through;
  weight+=contribution;
  depthM+=contribution*distanceM;`:`  total+=transmittance*(1.-through)*radiance;
  transmittance*=through;
  weight+=transmittance;
  depthM+=transmittance*distanceM;`}
  if(transmittance<=1.-stop){break;}
 }
 let meanDepth=select(limit,depthM/max(1e-35,weight),weight>0.);
 let opacity=min(1.,${tier?'weight':'(1.-transmittance)'}/stop);
 var lengthM=0.;
 ${reflected?'':`let prev=uniforms.previousVP*vec4f(eye+dir*meanDepth,1.0);
 let velocity=select(vec2f(2.0),uv-(prev.xy/max(0.001,prev.w)*0.5+0.5),prev.w>0.0);

 if(opacity>0. && uniforms.shafts>0.0){
  var stepM=uniforms.shaftSteps.x;
  var rayM=stepM*jitter;
  for(var k=0;k<500;k++){
   if(rayM>meanDepth){break;}
   let samplePos=eye+dir*rayM;
   if(dir.y>0. && samplePos.y>=uniforms.shadowParams.x){break;}
   let tau=sampleBSM(samplePos,0.0,0.0,jitter);
   lengthM+=stepM*(1.0-exp(-tau));
   stepM*=uniforms.shaftSteps.y;
   rayM+=stepM;
  }
 }`}

 let optical=meanDepth*uniforms.layer.w;
 let aerial=smoothstep(2000.,8000.,meanDepth)*(1.-exp(-optical*optical));
 var color=vec3f(0.);
 if(opacity>0.){
  let spectral=aerialCloud(total/max(opacity,0.0001),dir,cosine,meanDepth*.001,lengthM*.001);
  color=mix(10.*max(vec3f(0.),spectral),horizonColor(dir),aerial);
 }
 ${reflected?'fragmentOutputs.color=vec4f(color,opacity);':`fragmentOutputs.fragData0=vec4f(color,1.0)*opacity;
 fragmentOutputs.fragData1=vec4f(meanDepth,velocity,lengthM);`}
}
`;
}
export function cloudMarchSources(tier){
 const mediaWGSL=mediaShader(tier);
 return {mediaWGSL,cloudMarchWGSL:marchShader(false,tier,mediaWGSL),
  reflectedMarchWGSL:marchShader(true,tier,mediaWGSL)};
}
export const {mediaWGSL,cloudMarchWGSL,reflectedMarchWGSL}=cloudMarchSources(atmosphereTier);
