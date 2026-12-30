import {m78} from '../../scenery/bjorli/field-features.js';
import {plumeDensityWGSL,convectionDensityWGSL,convectionLightWGSL} from './plume-density.js';
import {nativeDensity,vanillaLayersWGSL} from './vanilla-clouds.js';
import {ridgeVolume,ridgeSteps,ridgeLight} from './ridge-clouds.js';
import {cloudVolumes,variedBanks,valleyDaylight,cloudLifecycle,ridgeClouds,thermalCrowns,cloudOptics,parcelClouds,soaringDaylight,cloudSilhouette,cloudDepthLight} from './soaring-daylight.js';
import {meSunResolveWGSL} from './as33-cloud.js';
import {cloudAirWGSL} from './atmosphere-wgsl.js';
import {atmosphereTier,regionalLight,regionalScattering,regionalCloudShape,cloudEdges,cloudGroups,cloudCrowns,mountainDaylight,mountainStructure} from './atmosphere-profile.js';
import {shadowLookupWGSL,noiseWGSL} from './cloud-shadow.js';
// Keep the earlier cumulus profile available for matched captures.
const sculptedBanks=cloudLifecycle&&new URLSearchParams(globalThis.location?.search).get('scenery57')!=='0';
// Adapted from Takram three-clouds clouds.glsl and clouds.frag, MIT.
// Copyright (c) 2024 Shota Matsuda. See public/assets/takram-notices.txt.
// The local chart is in metres east/south. At the +Y pole of the lookup
// sphere, the cube-sphere mapping has scale sqrt(2) / (2 * earthRadius).
export const cloudFieldWGSL=`
uniform datum:f32;
uniform frontGrid:vec4f;
var frontMapSampler:sampler;
var frontMap:texture_2d<f32>;

// Match nativeCumulusCoverage after interpolation of forecast percentages.
fn frontCoverage(c:f32)->f32{
 let light=pow(.12,1.2);
 if(c<.12){return light*c/.12;}
 if(c<.38){return mix(light,.28,(c-.12)/.26);}
 if(c<.48){return mix(.28,.32,(c-.38)/.10);}
 return mix(.32,1.,(c-.48)/.52);
}
${cloudVolumes?`var bankVolumeSampler:sampler;
var bankVolume:texture_3d<f32>;`:''}
var flightGuideSampler: sampler;
var flightGuide: texture_2d<f32>;
var flightVolumeSampler: sampler;
var flightVolume: texture_3d<f32>;
var localWeatherSampler: sampler;
var localWeather: texture_2d<f32>;

${parcelClouds?`fn parcelGuide(p:vec2f,region:vec4f,weight:f32)->vec4f {
 let uv=(p-region.xy)*region.zw;
 if(weight<=0. || any(uv<=vec2f(0.)) || any(uv>=vec2f(1.))){return vec4f(1.,0.,0.,0.);}
 let edge=smoothstep(vec2f(0.),vec2f(.16),min(uv,vec2f(1.)-uv));
 let fade=edge.x*edge.y*weight;
 let guide=textureSampleLevel(flightGuide,flightGuideSampler,uv,0.);
 return vec4f(1.+fade*(.2*guide.r-.1),guide.g*fade,guide.b*2040.,guide.a*fade);
}
fn thermalBias(p:vec2f,region:vec4f,weight:f32)->f32 {return parcelGuide(p,region,weight).x;}`:`fn thermalBias(p:vec2f,region:vec4f,weight:f32)->f32 {
 if(weight<=0.0){return 1.0;}
 let uv=(p-region.xy)*region.zw;
 if(any(uv<=vec2f(0.))||any(uv>=vec2f(1.))){return 1.;}
 let edge=smoothstep(vec2f(0.0),vec2f(0.16),min(uv,vec2f(1.0)-uv));
 let activity=textureSampleLevel(flightGuide,flightGuideSampler,uv,0.0).r;
 return 1.0+edge.x*edge.y*weight*(0.2*activity-0.1);
}
`}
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
fn weatherAt(uvWeather:vec2f)->vec4f {
 let p=uvWeather+uniforms.wind.xy*.000018;
 let displacement=vec2f(
   sin(dot(p,vec2f(8.3,5.7))+1.3)+.5*sin(dot(p,vec2f(-13.1,9.2))+4.1),
   sin(dot(p,vec2f(-6.4,10.7))+2.8)+.5*sin(dot(p,vec2f(11.8,7.3))+.6));
 return textureSampleLevel(localWeather,localWeatherSampler,p+.035*displacement,0.);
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
function billows(tier,crowns,ridge){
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
  return ${crowns?'vec3f':'vec2f'}(sigma*(.94+.12*uniforms.march.z),sigma*h.z/max(.00001,sigma)${crowns?',0.':''});
 }
 var amounts=uniforms.amounts;
 var core=shape;
 if(uniforms.rayStep.x<100. && uniforms.march.z>.28 && ${ridge?'(water>0. || any(body.xy>vec2f(0.)))':'any(body.xy>vec2f(0.))'}){
  let lobe=shapeAt(parcel.zxy*vec3f(2.7,2.7,1.65)+vec3f(721.,347.,119.));
  let growth=smoothstep(vec2f(.04),vec2f(.48),h.xy);
  let relief=clamp((lobe-.796)*3.2,-.75,.75);
  amounts*=vec4f(1.-relief*growth,1.,1.);
  core=mix(shape,lobe,.28);
 }
 // Saturated weather can fill both channels completely. Erode the
 // underside inside the existing shell, lifting sparse columns most.
 // The same moving fields drive the light, mirror and view samples.
 let sheet=smoothstep(.42,.94,deckCover);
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
`:''} let baseLift=mix(${mountainStructure?'.122':'.052'},.26,sheet)*(.65*pockets+.35*folds);
 let underside=smoothstep(baseLift,baseLift+mix(.045,.12,sheet),h.xy);
 var density=erode(body,shape,amounts)*vec4f(underside,1.,1.);
`;
}

// Lift the two cumulus populations independently within the local
// forecast shell. Keep the original condensation level and endpoints.
// Weather, including the existing thermal and street bias in cover,
// controls growth. A closed sheet keeps its original envelope.
const growthWeight='let cellGrowth=(1.-smoothstep(.42,.94,deckCover))*smoothstep(.28,.86,uniforms.march.z);';
const cumulusGroups=(crowns,ridge)=>`
 ${ridge?`// Above the local ceiling we already returned. Below it the
 // regional cloud has zero weight unless a separate deck overlaps.
 let owned=(cap>=.22 || localAir>=1.) && !any(inside.zw);
 var field=vec4f(0.);
 if(!owned){field=weatherAt(uvWeather);}`:'let field=weatherAt(uvWeather);'}
 ${growthWeight}
 // Open gaps in weak groups. The taller channel has a stronger response,
 // leaving smaller clouds beside the dominant billows. Limit growth as
 // the core fills to avoid clipping a whole crown at the layer ceiling.
 // Use the adjusted values for the empty-space bound as well as density.
 let vigour=field.a;
 ${crowns&&cloudSilhouette?`// Leave space between shallow banks. Favour isolated deep cells
 // where the existing weather field shows vigorous convection.
 let spread=min(vec2f(1.16,1.68)*vigour-vec2f(.61,.64),vec2f(.21,.49)*(1.-field.rg));`:
 crowns?`// Widen gaps in the weak patches while limiting how far the
 // stronger groups can expand. Keep every pass independent of the eye.
 let spread=min(vec2f(1.3,1.4)*vigour-vec2f(.525,.575),.30*(1.-field.rg));`:
 'let spread=min(vec2f(.85,.97)*vigour-vec2f(.37,.43),.32*(1.-field.rg));'}
 ${crowns&&cloudSilhouette?`// Let only the strongest shallow centres feed the deep channel.
 // Use the same footprint for both so a turret stays on its bank.
 // Compute this before the skip bound on all three ray paths.
 let banks=field.rg*(1.+cellGrowth*spread);
 ${sculptedBanks?`// Give vigorous cells broad shoulders but leave gaps between weaker banks.
 let tower=saturate((banks.x-.393)*2.24)*vigour*cellGrowth;`:
 'let tower=saturate((banks.x-.47)*2.55)*vigour*cellGrowth;'}
 let local=vec3f(banks.x,max(banks.y,tower),field.b);`:
 'let local=vec3f(field.rg*(1.+cellGrowth*spread),field.b);'}`;
function cumulusHeight(groups,physical){
 return `
 ${groups?'':growthWeight}
 let plumeStrength=saturate((weather.xy-.38)*1.8)*cellGrowth;
 let rise=smoothstep(vec2f(.10),vec2f(.56),h.xy);
 ${groups?`// Compress weak crowns and lift strong ones within the same shell.
 ${mountainStructure?`// Separate tall active turrets from their lower shoulders.
 // Keep the remap inside the condensation and inversion levels.
 let lift=.94*plumeStrength-.96*(1.-vigour)*cellGrowth;`:
 'let lift=.8*plumeStrength-.86*(1.-vigour)*cellGrowth;'}
 ${cloudSilhouette?`// Give vigorous plumes a taller middle and a tapering crown.
 // The two monotone remaps keep the base and inversion fixed. Apply
 // the extra stretch only to cells that are already growing.
 let column=h.xy-lift*rise*h.xy*(1.-h.xy);
 let cumulusH=column-vec2f(.30,.83)*plumeStrength*column*(1.-column);`:
 'let cumulusH=h.xy-lift*rise*h.xy*(1.-h.xy);'}`:
 'let cumulusH=h.xy-.67*plumeStrength*rise*h.xy*(1.-h.xy);'}
 ${physical?`var body=vec4f(0.);
 if(regionalPossible){body=cloudBody(weather,vec4f(cumulusH,h.zw),cover,uniforms.filterWidth);}`:
 'let body=cloudBody(weather,vec4f(cumulusH,h.zw),cover,uniforms.filterWidth);'}
 ${physical?`// Use the full-depth channel for the cloud fed by this parcel.
 // The regional base and inversion still bound the local column.
 var water=0.;
 var feed=0.;
 ${ridgeClouds?'var plumeH=0.;':''}
 ${cloudLifecycle?'var growing=0.; var fading=0.;':''}
 if(cap>0.){
  let height=(altitude-base.y)/max(1.,guide.z);
  ${ridgeClouds?'plumeH=height;':''}
  ${thermalCrowns?`// Incoming supply falls off across the base. Keep a dark,
  // coherent shelf under a fed core and diffuse the detached remnant.
  ${cloudLifecycle?`// A and G share a footprint. Compare before deck suppression so
  // an overcast transition cannot turn a remnant into a new updraft.
  // The small dead zone absorbs UNORM rounding and steady-state drift.
  let trend=guide.w-guide.y;
  growing=saturate(3.8*trend-.06);
  fading=saturate(-3.8*trend-.06);
  feed=smoothstep(.025,.40,guide.w)*(1.-.78*fading);
  let shelf=saturate(height*(5.+9.*feed)-1.35*fading);
  let crown=1.-smoothstep(.32+.39*feed+.12*growing,1.,height*(1.+.36*fading));
  water=saturate(cap*(1.10+1.05*feed)+.85*cap*growing)*shelf*crown;`:`feed=smoothstep(.025,.40,guide.w);
  let shelf=${ridgeClouds?'saturate(height*(5.+9.*feed))':'smoothstep(0.,.27-.23*feed,height)'};
  let crown=1.-smoothstep(${ridgeClouds?'.32+.39*feed':'.36+.41*feed'},1.,height);
  water=saturate(cap*(1.10+1.05*feed))*shelf*crown;`}`:`feed=smoothstep(.01,.36,guide.w);
  let shelf=smoothstep(0.,.19-.13*feed,height);
  let crown=1.-smoothstep(.45+.25*feed,1.,height);
  water=saturate(cap*1.85)*shelf*crown;`}
  ${cloudVolumes?`if(water>0.){
   let xy=(p.xz-uniforms.bounds.xy)*uniforms.bounds.zw;
   let lobes=textureSampleLevel(bankVolume,bankVolumeSampler,vec3f(xy,height),0.).r;
   // Thin the porous outskirts before integrating long grazing rays.
   water*=lobes*(.76+.24*lobes);
  }`:''}
  // Displace unrelated procedural turrets over this condensation footprint.
  body=vec4f(body.xy*(1.-smoothstep(.0,.22,cap)),body.zw);
  ${ridgeClouds?'':'body.y=max(body.y,.76*water);'}
 }`:''}`;
}

// The shape volume spans 3.33 km. Remap its ridges into connected
// shoulders and remove weak columns between the two weather channels.
// The lower edge stays flatter than the crown.
const cumulusShape=sculptBanks=>`
 let parcel=warped+evolution+vec3f(uniforms.wind.x,0.,uniforms.wind.y)*.6;
 ${sculptBanks?`// Offset the billows sideways with height. Only bend low cloud
 // contours. Leave the thermal source and elevated layers in place.
 let lean=select(0.,cellGrowth*h.y*(1.-h.y),all(body.zw<=vec2f(0.)));
 let shape=shapeAt(parcel+lean*vec3f(370.,0.,-285.)*(vigour-.45));
 let crest=smoothstep(.65,.91,shape);`:`let shape=shapeAt(parcel);
 let crest=saturate((shape-.65)*3.45);`}
 let lobes=mix(vec2f(.15),vec2f(${cloudSilhouette?'.94,1.08':'.76'}),rise);
 let cut=vec2f(.27)-.24*plumeStrength+lobes*(1.-1.86*crest);
 let amount=uniforms.amounts*vec4f(1.+cellGrowth*cut,1.,1.);
 var density=erode(body,shape,amount);
 ${mountainStructure?`// Scud lifts away from the shared base most in weak, exposed pockets.
 let bottom=.024+.072*(1.-weather.xy)+(.027+.105*(1.-plumeStrength))*(1.-crest);`:
 'let bottom=.024+.072*(1.-weather.xy)+.027*(1.-crest);'}
 density*=vec4f(mix(vec2f(1.),smoothstep(bottom,bottom+.05,h.xy),cellGrowth),1.,1.);`;

// Reuse one trilinear sample for border erosion. Move the detail with
// the rising parcel and bend it around the larger billows. Keep native
// texture coordinates when upper layers overlap this sample.
function cumulusDetail(tier,crowns){
 return `  let nativeUV=warped*${tier?'.006':'.0027'}+vec3f(uniforms.wind.x,0.,uniforms.wind.y)*${tier?'.00062':'.000279'};
  ${cloudDepthLight?`// Stretch the fine field vertically along the plume and bend the
  // small eddies around its coarse lobes. One lookup drives both
  // the eroded rim and the relief seen in light and shade.
  let puffUV=parcel.zxy*vec3f(${tier?'.00342,.00316,.00244':sculptedBanks?'.00174,.00156,.00132':'.00230,.00209,.00158'})+vec3f(.38,-.47,.26)*(shape-.796);`:
  `let puffUV=parcel.zxy*${tier?'.00285':'.00185'}+vec3f(.24,-.32,.20)*(shape-.796);`}
  let detailUV=select(nativeUV,puffUV,all(density.zw<=vec2f(0.)));
  let fine=textureSampleLevel(detailVolume,detailVolumeSampler,detailUV,0.).r;
  let modifier=mix(vec4f(pow(fine,6.)),vec4f(1.-fine),saturate((h-.2)*5.));
  let erosion=modifier*uniforms.detailAmounts;
  // Blend the cutoff before normalizing so each channel is eroded
  // just once. The native cutoff is (1 - shape) times erosion.
  ${crowns?`// Raise the minimum erosion in the gaps between crowns. Retain
  // bright knobs between deeper folds, tapering down to the flatter base.
  let folds=saturate((.855-fine)*3.55);
  let fray=mix(vec2f(.10),vec2f(.21),rise)*folds*uniforms.detailAmounts.xy;`:
  `let folds=saturate((.865-fine)*3.);
  let fray=mix(vec2f(.06),vec2f(.18),rise)*folds*uniforms.detailAmounts.xy;`}
  let cutoff=mix(erosion.xy*${tier?'.28':'.4'},fray,cellGrowth);
  let fineBody=erode(density*vec4f(vec2f(${tier?'1.':'1.45'}),2.,2.),.5,vec4f(2.*cutoff,erosion.zw));
  density=mix(density,fineBody,detail);${crowns?`
  // Resolve thinner fringes on nearby cumulus. Keep the texture fixed
  // to the parcel so changing distance never slides the folds.
  let closeCloud=1.-smoothstep(${sculptedBanks?'4400.,13400.':'1600.,5600.'},distance(p,uniforms.cameraPosition));
  // Distant samples and closed decks would mix with zero weight.
  if(closeCloud>0. && cellGrowth>0.){
   let fringe=closeCloud*detail*cellGrowth;
   // Most of the 32³ detail field lies between .57 and .82. Split
   // creases from bright protrusions around its median (.71).
   let billow=smoothstep(${cloudDepthLight?'.63,.785':'.60,.81'},fine);
   let foot=smoothstep(vec2f(.045),vec2f(.22),h.xy);
   let scallop=mix(${cloudDepthLight?'vec2f(.22),vec2f(.17)':'vec2f(.19),vec2f(.13)'},foot)*(1.-billow);
   let loose=max(vec2f(0.),density.xy-scallop);
   let edgeMix=1.-smoothstep(vec2f(.045),vec2f(.38),density.xy);
   let softness=mix(vec2f(.65+.71*billow),vec2f(.19+.97*billow),edgeMix);
   density=vec4f(mix(density.xy,loose*softness*.66,fringe),density.zw);
   // Use the same moving creases for erosion and sunward relief.
   // The signed value affects radiance only, never the extinction.
   let lowOnly=all(density.zw<=vec2f(0.));
   foldLight=select(0.,${sculptedBanks?'clamp(foldLight+fringe*(1.85*billow-1.),-1.,1.)':'fringe*(2.*billow-1.)'},lowOnly);
  }`:''}`;
}

function mediaShader(tier,regional,sculpt,groups,crowns,vanilla,thermal=false,plumes=false,convection=false,moisture=false,advected=false){
 const physical=parcelClouds&&groups;
 const empty=crowns||convection?'vec3f(0.,-1.,0.)':'vec2f(0.,-1.)';
 return `
uniform layer: vec4f;
uniform march: vec4f;
uniform rayStep:vec4f;
uniform bounds: vec4f;
uniform parcelWeight: f32;
uniform street: vec4f;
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
${convection?'var convectiveWaterSampler:sampler; var convectiveWater:texture_3d<f32>;':''}
${moisture?'var moistWaterSampler:sampler; var moistWater:texture_3d<f32>;':''}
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
fn media(p:vec3f,detail:f32,curlMip:f32,minDensity:f32)->${crowns||convection?'vec3f':'vec2f'} {
 ${crowns?'var foldLight=0.;':''}
 let q=p+vec3f(0.,uniforms.datum,0.);
 let radius=6360000.+q.y;
 let altitude=p.y+dot(p.xz,p.xz)/(radius+sqrt(radius*radius+dot(p.xz,p.xz)));
 var base=uniforms.baseM;
 var depth=uniforms.depthM;
 var cover=uniforms.coverage;
 let grid=uniforms.frontGrid;
 if(grid.w>0.){
  // Chart coordinates are metres east/south. Advect cloud detail only.
  let cell=clamp((p.xz-grid.xy)*grid.z,vec2f(0.),vec2f(grid.w-1.));
  let uv=(cell+.5)/vec2f(grid.w,2.*grid.w);
  let clouds=textureSampleLevel(frontMap,frontMapSampler,uv,0.).rgb;
  let low=frontCoverage(clouds.r);
  cover=vec4f(low,low,clouds.b,clouds.g);
  let heights=textureSampleLevel(frontMap,frontMapSampler,uv+vec2f(0.,.5),0.);
  let metres=vec2f(65280.,255.);
  base=vec4f(vec2f(dot(heights.xy,metres)-1024.),base.zw);
  depth=vec4f(vec2f(.55,1.)*max(.001,dot(heights.zw,metres)),depth.zw);
 }
 ${vanilla&&!plumes?vanillaLayersWGSL:''}
 let h=clamp((vec4f(altitude)-base)/depth,vec4f(0.0),vec4f(1.0));
 // At either clamped endpoint the height envelope is exactly zero.
 // Light and shadow rays also sample gaps outside the primary shells.
 let inside=(h>vec4f(0.)) & (h<vec4f(1.));
 if(!any(inside)){return ${empty};}
 let lowDeck=any(inside.xy);
 ${moisture||physical&&ridgeClouds?`// Third-order expansion of the positive-Y cube face over the
 // regional chart. Reuse the radius and avoid four nested roots.
 ${advected&&moisture?`let chart=q.xz-uniforms.wind.xy;
 let chartN=vec2f(-chart.x,chart.y)*inverseSqrt(radius*radius+dot(chart,chart));`:
 'let chartN=vec2f(-q.x,q.z)*inverseSqrt(radius*radius+dot(q.xz,q.xz));'}
 let uvWeather=50.+70.710678*chartN*(1.+chartN.yx*chartN.yx/3.);`:'let uvWeather=weatherUV(q);'}
 ${convection?convectionDensityWGSL:plumes?plumeDensityWGSL:vanilla?nativeDensity(thermal,moisture,advected&&moisture):`let deckCover=cover.x;
 ${physical?`// A rising parcel can condense even in a hole in Takram weather.
 var guide=vec4f(1.,0.,0.,0.);
 if(lowDeck){guide=parcelGuide(p.xz,uniforms.bounds,uniforms.march.w);}
 let cap=guide.y*(1.-smoothstep(.42,.94,deckCover));
 ${thermalCrowns?`// In scattered conditions let the local guide own more of the
 // lower deck. Fade with the same footprint as the parcel texture.
 // Keep the regional field outside the guide and under solid decks.
 let localWeight=1.-smoothstep(.48,.82,deckCover);
 guide.x-=localWeight*max(0.,1.-guide.x)*2.4;`:''}
 ${ridgeClouds?`// Nearby scattered cumulus should follow active condensation. Blend
 // back to regional layers before the guide starts fading. Keep weak
 // remnants and any overlapping middle or high layer.
 let chart=abs((p.xz-uniforms.bounds.xy)*uniforms.bounds.zw-.5);
 let localAir=(1.-smoothstep(.23,.34,max(chart.x,chart.y)))
              *(1.-smoothstep(.34,.58,deckCover))*uniforms.parcelWeight;
 if(localAir>=1. && !any(inside.zw) && (cap<=0. || altitude-base.y>=guide.z)){return ${empty};}
 guide.x*=1.-localAir;`:''}
 // Once the parcel owns the column, no procedural turret can survive
 // above it. Avoid marching the empty portion up to the inversion.
 if(cap>=.22 && altitude-base.y>=guide.z && !any(inside.zw)){return ${empty};}`:''}
 ${groups?cumulusGroups(crowns,physical&&ridgeClouds):'let local=weatherAt(uvWeather).rgb;'}
 // Normalized guide activity and region noise bound the multipliers
 // by 1.1 and 1.15. The height envelope cannot exceed one. Reject only
 // if even those maxima miss the weather threshold on every active deck.
 // Keep the same negative marker and step sequence on all ray types.
 let maxWeather=vec4f(saturate(local.rg*1.15),local.bb);
 // Use the actual guide bound when already available. Street gaps
 // can only reduce the regional contribution from here.
 let maxCover=saturate(cover*vec4f(${physical?'guide.xx':'1.1,1.1'},1.,1.));
 let possible=mix(maxWeather,vec4f(1.),uniforms.filterWidth)+maxCover;
 ${physical?`let regionalPossible=any(inside & (possible>=vec4f(.99999)))${ridgeClouds?' && !owned':''};
 if(!regionalPossible && (cap<=0. || altitude-base.y>=guide.z)){return ${empty};}`:
 `if(!any(inside & (possible>=vec4f(.99999)))){return ${empty};}`}
 if(lowDeck${ridgeClouds&&physical?' && regionalPossible':''}){
  var bias=${physical?'guide.x':'thermalBias(p.xz,uniforms.bounds,uniforms.march.w)'};
  // Match streetFlow in east/south metres, also for shadows and reflections.
  // Open gaps in sinking lanes. Leave the maxCover bound unchanged.
  let roll=uniforms.street;
  if(roll.w>0. && uniforms.march.w>0.){
   let phase=dot(p.xz,vec2f(roll.y,-roll.x))*roll.z+.65*sin(dot(p.xz,roll.xy)/3500.);
   let gap=1.-smoothstep(-.85,.55,cos(phase));
   bias*=1.-.62*roll.w*roll.w*uniforms.march.w*gap;
  }
  cover*=vec4f(bias,bias,1.,1.);
 }
 cover=saturate(cover);
 ${physical?`// A stand-alone cap needs neither regional noise nor the
 // procedural height remap. Keep the same erosion and light path.
 var weather=vec4f(0.);
 if(regionalPossible){weather=regionalWeather(uvWeather,local,lowDeck);}`:
 'let weather=regionalWeather(uvWeather,local,lowDeck);'}
${sculpt?cumulusHeight(groups,physical):' let body=cloudBody(weather,h,cover,uniforms.filterWidth);'}
 // Negative height marks empty weather. A shape eroded to zero still
 // needs fine marching because the next occupied step can be close.
 if(${physical&&ridgeClouds?'water<=minDensity && ':''}all(body<=vec4f(minDensity))){return ${empty};}
 var warped=q;
 let curlWeight=dot(body,max(vec4f(0.0),1.0-h/0.3));
 if(curlWeight>0. && uniforms.rayStep.z<=1.005 && uniforms.march.z>.58){
  let curl=textureSampleLevel(turbulence,turbulenceSampler,uvWeather*select(vec2f(17.,23.),vec2f(20.),uniforms.rayStep.x<50.),curlMip).rgb;
  warped+=(curl*2.0-1.0)*100.0*curlWeight;
 }
 let evolution=-normalize(q+vec3f(0.,6360000.,0.))*length(uniforms.wind.xy)*.36;
${tier?billows(tier,crowns,physical&&ridgeClouds):sculpt?cumulusShape(sculptedBanks&&physical&&crowns):regional?` // Use the same 3D noise once for the envelope and the eroded edge.
 let shape=shapeAt(warped+evolution+vec3f(uniforms.wind.x,0.,uniforms.wind.y)*.6);
 let cell=(1.-smoothstep(.42,.94,deckCover))*uniforms.march.z;
 let lobes=clamp((shape-.796)*3.4,-.60,.65);
 let crown=smoothstep(vec2f(.08),vec2f(.55),h.xy);
 let amount=uniforms.amounts*vec4f(1.+cell*(.11-crown*lobes),1.,1.);
 var density=erode(body,shape,amount);
 // Form a common condensation shelf in broken cloud. Retain a ragged
 // lower margin where the thermal core thins into the surrounding air.
 let bottom=.026+.038*(1.-weather.xy);
 density*=vec4f(mix(vec2f(1.),smoothstep(bottom,bottom+.045,h.xy),cell),1.,1.);`:` var density=erode(body,shapeAt(warped+evolution+vec3f(uniforms.wind.x,0.,uniforms.wind.y)*.6),uniforms.amounts);`}
 ${physical&&ridgeClouds?ridgeVolume(tier,cloudLifecycle,variedBanks,cloudVolumes):physical?`// Thin caps need a shelf scaled to their own depth, independent
 // of the regional underside. Carve the crown with the existing volume.
 if(water>0.){
  let fray=(1.-${tier?'core':'shape'})*mix(1.55,1.04,feed);
  density.y=max(density.y,saturate((water-fray)*1.15));
 }`:''}
 ${sculptedBanks&&physical&&crowns?`// Carve broad recesses even where saturated weather makes erode(1)
 // constant. Keep the lower fed core and the two upper decks intact.
 let recess=1.-smoothstep(.635,.862,${tier?'core':'shape'});
 ${variedBanks?`// Break up the smooth regional envelope with notches where
 // the advected coarse field is weak. Preserve the base of a fed cap.
 let notch=smoothstep(.50,.96,recess)*cellGrowth;
 let cutHeight=mix(vec2f(.10),vec2f(.57,.49),rise);
 density=vec4f(max(vec2f(0.),density.xy-notch*cutHeight*(1.-water)),density.zw);`:''}
 let shoulders=cellGrowth*recess*(.49+.51*rise);
 density=vec4f(density.xy*(1.-.71*shoulders),density.zw);
 foldLight=select(0.,-.61*max(shoulders.x,shoulders.y),lowDeck&&all(density.zw<=vec2f(0.)));`:''}
 if(detail>0.0 && uniforms.rayStep.x<100. && uniforms.march.z>.28 && any(density>vec4f(0.0))){
${sculpt?cumulusDetail(tier,crowns):`  let fine=textureSampleLevel(detailVolume,detailVolumeSampler,warped*${regional&&!tier?'0.0027':'0.006'}+vec3f(uniforms.wind.x,0.,uniforms.wind.y)*${regional&&!tier?'.000279':'.00062'},0.0).r;
  let modifier=mix(vec4f(pow(fine,6.0)),vec4f(1.0-fine),clamp((h-0.2)*5.0,vec4f(0.0),vec4f(1.0)));
${tier?`  // Fine erosion should remove material, never brighten the low
  // cloud interior as the camera resolves smaller details. Keep both
  // elevated decks on their authored density response.
  let erosion=modifier*uniforms.detailAmounts;
  let edge=erode(density,.72,erosion);
  let decks=erode(density*2.,.5,erosion);
  density=mix(density,vec4f(edge.xy,decks.zw),detail);`:regional?`  // Reduce high-frequency breakup inside coherent low cloud.
  let erosion=modifier*uniforms.detailAmounts;
  let fineBody=erode(density*vec4f(1.45,1.45,2.,2.),.5,erosion*vec4f(.80,.80,1.,1.));
  density=mix(density,fineBody,detail);`:`  density=mix(density,erode(density*2.0,0.5,modifier*uniforms.detailAmounts),detail);`}`}
 }
 ${regional?`// Use the resolved density as a continuous edge mask. Suppress wisps
 // of numerical extinction without clipping the thin elevated layers.
 let edgeWeight=smoothstep(vec2f(0.),vec2f(.11),density.xy);
 density*=vec4f(.28+.84*edgeWeight,1.,1.);`:''}
 density*=uniforms.scales*(uniforms.slope*h+uniforms.intercept);
 let sum=dot(density,vec4f(1.0));
 return ${crowns?'vec3f':'vec2f'}(sum*(0.94+0.12*uniforms.march.z),dot(density,h)/max(0.00001,sum)${crowns?',foldLight':''});`}
}
`;
}

// Integrate disjoint sunward intervals, denser at the shaded point.
// The shadow atlas starts at the interval boundary, not the jittered
// sample inside it. Keep reflected cubemap faces at two taps.
function localSunlight(tier,reflected,regional,reuse,convection){
 const taps=reflected?2:2+tier;
 return ` let budget=select(${taps}.,1.,uniforms.march.x<300.);
 let count=clamp(floor(mix(budget+1.,1.,${tier?'saturate(mip)':'mip'})-j),${tier?'1.':'0.'},budget);
 let reach=uniforms.rayStep.w*select(1.5,1.,budget==1.);
 ${reuse?`// On short intervals use the extinction at the camera-ray sample
 // and interpolate to the next solar tap. The next centre is (1+3j)
 // first strides away. This integrates a linear gradient exactly at
 // the first midpoint. Retain independent taps across longer gaps.
 let first=reach/max(1.,count*count);
 let reuseFirst=count>=2. && first<=25.;
 var dist=select(0.,first,reuseFirst);
 var carry=dist*.5/(1.+3.*j);
 var tau=originSigma*(dist-carry);
 for(var i=select(0.,1.,reuseFirst);i<count;i+=1.){`:`var dist=0.;
 var tau=0.;
 for(var i=0.;i<count;i+=1.){`}
  let u=(i+1.)/count;
  let boundary=reach*u*u;
  let stride=boundary-dist;
  let sampleM=dist+stride*j;
  // A solar interval spans several erosion texels. Integrate the
  // body at that scale. Primary rays still resolve individual folds.
  tau+=media(p+uniforms.sun*sampleM,${reuse?'0.':'detail'},curlMip,0.).x*${reuse?'(stride+carry);\n  carry=0.;':'stride;'}
  dist=boundary;
 }
 ${convection?'let localTransmission=1./(1.+tau*.42);':''}
 tau+=sampleBSM(p,dist,14.0*(1.0-smoothstep(0.0,0.1,uniforms.sun.y)),j);
 let through=exp(-tau*vec4f(1.,.5,.25,.125));
 // Approximate a fifth, nearly isotropic scattering order. Continue
 // the half-weight series and suppress the tail in optically thin air.
 let indirect=.0625*.07957747*(1.-through.x)*exp(-tau*.0625);
 return ${convection?'vec3f(dot(phases,through)+indirect,through.z,localTransmission)':tier===3||regional?'vec2f(dot(phases,through)+indirect,through.z)':'dot(phases,through)+indirect'};`;
}

// Integrate shaded air along the eye ray using the same Beer atlas as
// the cloud and ground lighting. A bounded stratified interval also
// resolves shadows in gaps near the sun. Keep the original receiver
// depth (sky limit in a gap) so a shadow cannot pull a neighbouring
// bright cloud in front of a nearer mountain during reconstruction.
const shadowedAirWGSL=`
 if(uniforms.shafts>0. && (opacity>0. || cone>0.)){
  let ceiling=uniforms.shadowParams.x-eye.y;
  let topM=select(meanDepth,max(0.,ceiling)/max(.0001,dir.y),dir.y>0.);
  let seaM=select(meanDepth,max(0.,eye.y+uniforms.datum)/max(.0001,-dir.y),dir.y<0.);
  let reach=min(min(seaM,topM),min(meanDepth,uniforms.shadowParams.w));
  let taps=min(select(18.,48.,opacity>0.),ceil(reach/uniforms.shaftSteps.x));
  let stepM=reach/max(1.,taps);
  for(var k=0.;k<taps;k+=1.){
   let rayM=(k+jitter)*stepM;
   let tau=sampleBSM(eye+dir*rayM,0.,0.,jitter);
   let shaded=stepM*(1.-exp(-tau));
   lengthM+=shaded;
  }
 }
 // Partially shaded air still receives diffuse skylight. Only remove
 // directional airlight in holes between cloud bodies.
 let gap=cone*(1.-smoothstep(0.,.4,opacity));
 ${m78?`let beam78=1.-smoothstep(.14,.63,uniforms.sun.y);
 let shade=gap*min(.22,(1.-exp(-lengthM*uniforms.layer.w))*(1.39+.82*beam78));`:
 'let shade=gap*min(.22,lengthM*uniforms.layer.w*1.15);'}
 let alpha=opacity+(1.-opacity)*shade;
`;

function marchShader(reflected,tier,mediaWGSL,regional,scatter,edges=false,crowns=false,optics=false,thermal=false,plumes=false,convection=false){
 const volumeLight=convection&&regional&&scatter;
 const reuse=volumeLight||ridgeClouds&&crowns&&scatter;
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
// First moment of Beer extinction over a constant-density march step.
// Use the thin-limit series to avoid subtracting two large reciprocals.
fn extinctionCentre(tau:f32,through:f32)->f32{
 if(tau<.25){return .5-tau*(1./12.-tau*tau/720.);}
 return 1./tau-through/(1.-through);
}
fn phase(cosine:f32,attenuation:f32)->f32 {
 let g=vec2f(.7,-.2)*attenuation;
 let weight=.5;
 let divisor=1.0+g*g-2.0*g*cosine;
 return dot((1.0-g*g)/(divisor*sqrt(divisor)),vec2f(1.-weight,weight)*.07957747);
}
fn sunlight(p:vec3f,phases:vec4f,j:f32,mip:f32,detail:f32,curlMip:f32${reuse?',originSigma:f32':''})->${volumeLight?'vec3f':tier===3||regional?'vec2f':'f32'} {
${tier||scatter?localSunlight(tier,reflected,regional,reuse,volumeLight):` let budget=select(2.,1.,uniforms.march.x<300.);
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
 let through=exp(-tau*vec4f(1.0,0.5,0.25,0.125));
 return ${regional?'vec2f(dot(phases,through),through.z)':'dot(phases,through)'};`}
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
 let cosine=clamp(dot(dir,uniforms.sun),-1.0,1.0);
 ${scatter&&!reflected?`let cone=smoothstep(${m78?'.60,.966':'.74,.985'},cosine)*smoothstep(-.24,.025,dir.y);`:''}
 // All ray derivatives and the aircraft sunlight write precede this
 // branch. Clear sky still carries camera velocity and the far range.
 // A visible shaft can cross a gap even when there is no cloud ahead.
 if(first>=limit${scatter&&!reflected?' && (uniforms.shafts<=0. || cone<=0.)':''}){
  ${reflected?'fragmentOutputs.color=vec4f(0.);':`let prev=uniforms.previousVP*vec4f(eye+dir*limit,1.0);
  let velocity=select(vec2f(2.0),uv-(prev.xy/max(0.001,prev.w)*0.5+0.5),prev.w>0.0);
  fragmentOutputs.fragData0=vec4f(0.);
  fragmentOutputs.fragData1=vec4f(limit,velocity,0.);`}
  return fragmentOutputs;
 }
 var stepSize=min(spec.y,spec.x+(spec.z-1.)*first);
 ${scatter?`// Narrow first-order droplet lobe. The higher orders retain their
 // broader phase functions. Evaluate once per ray, outside the march.
 let forward=1./(1.+28.*(1.-cosine));
 let beamWeight=1.+1.8*forward*forward;
 let daylight=smoothstep(-.015,.2,uniforms.sun.y);${thermal?" let backlit=smoothstep(.44,.99,cosine);":""}`:''}
 let phases=vec4f(${scatter?'beamWeight*':''}phase(cosine,1.0),0.5*phase(cosine,0.5),0.25*phase(cosine,0.25),0.125*phase(cosine,0.125));
 ${plumes?`// M60 stratifies depth in the central 60% of each ray interval.
 // Keep sunlight and shaft jitter independent of the depth phase.
 let phaseNoise=stbn(fragmentInputs.position.xy);
 let jitter=${convection?'.44+.12':'.37+.26'}*phaseNoise;`:edges?`// The interleaved camera already stratifies in screen space.
 // Keep depth and local lighting jitter symmetric about the midpoint.
 let jitter=${crowns?'.435+.13':'.37+.26'}*stbn(fragmentInputs.position.xy);`:regional?`// Keep blue-noise stratification inside the entry step, avoiding
 // overshoot through the thin condensation shelf at grazing angles.
 let jitter=.25+.5*stbn(fragmentInputs.position.xy);`:'let jitter=stbn(fragmentInputs.position.xy);'}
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
${tier===3||regional?` // Limit the extra directional contrast to broken low cloud in daylight.
 let cellLight=(1.-smoothstep(.42,.94,uniforms.coverage.x))*smoothstep(.03,.22,uniforms.sun.y)
              *smoothstep(.25,.68,uniforms.march.z);
`:''} for(var i=0.0;i<count;i+=1.0){
  let passed=exits<=vec4f(dist);
  entries=select(entries,upEntry,passed);
  exits=select(exits,upExit,passed);
  let next=select(vec4f(limit),entries,exits>vec4f(dist));
  let entry=min(min(next.x,next.y),min(next.z,next.w));
  if(entry>=limit){break;}
  if(i==0. || dist<entry){dist=entry${plumes?'':regional?'+jitter*stepSize':'+2.*jitter*stepSize'};}
  if(dist>=limit){break;}
  let ends=select(vec4f(limit),exits,next<=vec4f(dist));
  let end=min(min(ends.x,ends.y),min(ends.z,ends.w));
  let segmentStart=dist;
  let stride=min(end-dist,stepSize);
  ${plumes?`// Rotate the existing blue-noise phase at each step to break
  // horizontal contours without adding rays or sampling outside the shell.
  let distanceM=dist+stride*(${convection?'.33+.34':'.20+.60'}*fract(phaseNoise+i*.61803399));`:ridgeClouds&&crowns&&edges?ridgeSteps:crowns?`// Spread the same blue-noise sample through the near interval.
  // Do not change the traversal, sun jitter or distant sample locations.
  let nearStep=1.-smoothstep(1600.,5600.,dist);
  let offset=(jitter-.5)*5.8*nearStep*stride;
  let distanceM=dist+offset;`:'let distanceM=dist;'}
  stepSize=min(spec.y,stepSize*spec.z);

  // A jittered first sample can overshoot a thin layer. Its clamped
  // step lands on the exit without adding radiance or extinction.
  if(stride<=0.){dist=end;continue;}
  let p=eye+dir*distanceM;
  let mip=log2(startTexels+max(0.,distanceM-first)*1e-5);
  let detail=1.-smoothstep(.65,1.25,mip);
  let curlMip=curlLevel(entrySpan+slopeSpan*max(0.,distanceM-first));
  let volume=media(p,detail,curlMip,threshold);
  // Only a negative height denotes an empty weather envelope. Keep
  // the full sampling rate for wisps, eroded holes and occupied cells.
  ${reuse?`let emptyStride=mix(stepSize,spec.y,min(1.,mip));
  let skip=select(stepSize,max(emptyStride,min(90.,2.5*stepSize)),volume.y<0.);`:
  'let skip=select(stepSize,mix(stepSize,spec.y,min(1.,mip)),volume.y<0.);'}
  dist=min(end,dist+skip);
  let sigma=volume.x;
  if(sigma<threshold){continue;}
  let h=clamp((p.y+uniforms.datum+dot(p.xz,p.xz)/12720000.)*.001,0.,airKm);
  let muS=uniforms.sun.y+dot(uniforms.sun.xz,p.xz)/6360000.;
  let direct=solarFlux(h,muS);
  let diffuse=diffuseFlux(h,muS);
  let powder=1.-powderScale*(1.-.8*smoothstep(.35,.95,cosine))*exp(-sigma*exponent);
${regional?`  // Reuse the broad scattering order as a measure of sky exposure.
  // Taper contrast in thin air and at sunset, where the solar path is long.
  let incoming=sunlight(p,phases,jitter,mip,detail,curlMip${reuse?',sigma':''});
  // Give opaque cores more relief than the optically thin rim.
  let flank=cellLight*(incoming.y-.57);
  ${scatter?`// incoming.y is exp(-tau/4) along the sunward path. Scattered
  // fill peaks between a transparent rim and a deeply shaded core.
  let escape=incoming.y;
  ${optics&&ridgeClouds?ridgeLight:optics?`// Use the existing broad-order solar transmission. Diffuse light
  // penetrates farther than the directional lobe. Let warm light wrap
  // around a thin sunward edge and cool the deeper, skylit core.
  let trapped=escape*(1.-escape);
  let bounce=trapped*daylight*(.034+cellLight*(.079-.115*escape));`:
  'let bounce=.034*escape*(1.-escape)*daylight;'}
  let exposed=smoothstep(.34,.94,escape)*(.65+.35*smoothstep(.06,.48,volume.y));
  let sunScatter=direct*(incoming.x*powder*(1.+1.04*flank)+bounce);`:
  'let sunScatter=direct*incoming.x*powder*(1.+1.04*flank);'}`:tier===3?`  // Reuse the third scattering order's sunward transmission as a
  // broad proxy for sky access. Distinguish a lit flank from the
  // obscured core without another secondary ray or a depth texture.
  let incoming=sunlight(p,phases,jitter,mip,detail,curlMip);
  let aboveBase=h*1000.-uniforms.datum-uniforms.baseM.y;
  let flank=select(0.,cellLight*(incoming.y-.37),aboveBase>=0. && aboveBase<uniforms.depthM.y);
  let sunScatter=direct*incoming.x*powder*(1.+.66*flank);`:`  let sunScatter=direct*sunlight(p,phases,jitter,mip,detail,curlMip)*powder;`}
${volumeLight?convectionLightWGSL:tier?`  // Approximate reduced sky access deep under a cloud. Multiple
  // scattering softens the blue of the clear-air irradiance table.
  let height=volume.y;
  let skyAccess=${tier===3||regional?'(.32+.22*smoothstep(.02,.4,height)+.46*height)*(1.+.37*flank)':'.32+.22*smoothstep(.02,.4,height)+.46*height'};
  let neutral=vec3f(dot(diffuse,vec3f(.2126,.7152,.0722)));
  let ambient=mix(diffuse,neutral,.56-.27*height)*uniforms.skyScale*skyAccess;
  let radiance=sunScatter*${regional?'vec3f(.92,.92,.91)*(.77+.42*height)':'vec3f(.86,.88,.915)'}+ambient*.07957747;`:`  ${regional?`// The low deck receives less diffuse skylight below its opaque core.
  // Use the local column's normalized height even across weather fronts.
  let access=smoothstep(.08,.61,volume.y);
  let skyFill=mix(diffuse,vec3f(dot(diffuse,vec3f(.2126,.7152,.0722))),.46);
  let ambient=skyFill*uniforms.skyScale*(.20+.82*access)*(1.+.73*flank);`:'let ambient=diffuse*uniforms.skyScale*(0.5+0.5*volume.y);'}
  // Match direct light between the baked half-float LUT and the
  // reference's runtime atmosphere. Leave blue sky fill independent.
  let radiance=sunScatter*${regional?'vec3f(.87,.92,.99)*(.27+.94*access)':'vec3f(.795,.847,.935)'}+ambient*0.07957747;`}
  ${scatter&&thermal&&!volumeLight?`// Diffuse return below low cumulus. The existing solar transmittance
  // and extinction distinguish translucent folds from the dense shelf.
  let underside=select(0.,1.-smoothstep(.04,.39,volume.y),p.y<uniforms.baseM.y+uniforms.depthM.y)*(1.-smoothstep(.38,.88,escape));
  let porous=1.-smoothstep(.003,.033,sigma);
  // Backlit cloud scatters diffuse light across a broader angle than
  // the solar disk. Balance the blue shade with neutral multiple scatter.
  let returnLight=daylight*underside*(.13+.21*porous+.19*escape+.48*backlit);
  let baseRadiance=radiance+diffuse.g*vec3f(1.31,1.08,.83)*uniforms.skyScale*(.07957747*returnLight);
  `:''}${scatter?`// Open upper faces return more light. Cooler occluded regions
  // receive diffused blue sky, with less red from the direct beam.
  ${mountainDaylight?`// Steepen the light transition on broken cumulus. Keep diffuse
  // fill on the underside and roll off bright exposed crowns.
  ${soaringDaylight?`// Require an open solar path for the brightest whites. Let
  // partially obscured folds keep more of the cool sky component.
  ${optics?`// A small neutral fill at intermediate optical depths avoids a
  // hard transition from slate-blue pockets to sunlit white.
  let shoulder=exposed*exposed*exposed*exposed;
  let fillLight=cellLight*trapped*vec3f(${valleyDaylight?'.23,.24,.28':'.34,.30,.25'});`:
  'let shoulder=exposed*exposed*exposed;'}
  let face=mix(exposed,shoulder,${cloudDepthLight?'.64':'.82'}*cellLight);
  let relief=mix(vec3f(.62,.72,.91),vec3f(${valleyDaylight&&optics?'1.56,1.42,1.23':'1.42,1.39,1.32'}),face)
             ${optics?'+fillLight':''}+cellLight*mix(${optics?'vec3f(.045,.052,.081),vec3f(.045,.028,.006)':cloudDepthLight?'vec3f(-.045,-.012,.07),vec3f(.17,.15,.13)':cloudSilhouette?'vec3f(-.12,-.10,-.045),vec3f(.09,.09,.095)':'vec3f(-.26,-.26,-.19),vec3f(.04,.025,.01)'},face);`:
  `let shoulder=exposed*exposed*(3.-2.*exposed);
  let face=mix(exposed,shoulder,.68*cellLight);
  let relief=mix(vec3f(.62,.72,.91),vec3f(1.42,1.39,1.32),face)
             +cellLight*mix(vec3f(-.09,-.065,-.012),vec3f(.07,.04,.01),face);`}`:
  'let relief=mix(vec3f(.62,.72,.91),vec3f(1.42,1.39,1.32),exposed);'}
  ${crowns?`// Shade the fine folds only where light penetrates the cloud.
  // Sunward transmission gives relief to exposed faces, not dark cores.
  ${optics?`// Signed fine relief is already attenuated by footprint and distance.
  // A smooth S curve separates the bright lobes from their creases.
  // Reduce contrast where multiply scattered light dominates.
  let ridge=volume.z*(1.45-.45*volume.z*volume.z);
  // Light returning from the interior still resolves some structure
  // at the base even where the direct solar beam is fully occluded.
  let facet=ridge*daylight*(.25+.75*escape);
  let foldGain=1.+.89*facet-.055*abs(facet);`:`let facet=volume.z*daylight*sqrt(exposed);
  let foldGain=${soaringDaylight?'1.+.72*facet-.24*abs(facet)':'1.+.68*facet-.25*abs(facet)'};`}
  `:''}let litVolume=${thermal?'baseRadiance':'radiance'}*mix(vec3f(1.),relief,daylight*uniforms.march.z)${crowns?'*foldGain':''}${sculptedBanks&&crowns&&optics?'*mix(vec3f(1.),vec3f(.62,.644,.667)+vec3f(.61,.517,.412)*smoothstep(.41,.93,escape),cellLight)':''};`:''}
  // Preserve the residual light directly. In a dense underside
  // 1 - (1 - exp(-tau)) rounds to zero long before exp(-tau) does.
  let through=exp(-sigma*stride);
${tier||regional?`  // Taper each visible contribution at the ray limit. Attenuating
  // density alone would leave a thick deck opaque up to the last ray.
  // Keep physical transmittance for self-occlusion and early exit.
  let fadeOut=smoothstep(.40*limit,limit,distanceM);
  let contribution=transmittance*(1.-through)*(1.-fadeOut);
  total+=contribution*${scatter?'litVolume':'radiance'};
  transmittance*=through;
  weight+=contribution;
  // Keep stochastic lighting, but place the depth used for atmospheric
  // attenuation and reprojection inside the integrated interval.
  let meanStep=segmentStart+stride*extinctionCentre(sigma*stride,through);
  depthM+=contribution*meanStep;`:`  total+=transmittance*(1.-through)*radiance;
  transmittance*=through;
  weight+=transmittance;
  depthM+=transmittance*distanceM;`}
  if(transmittance<=1.-stop){break;}
 }
 let meanDepth=select(limit,depthM/max(1e-35,weight),weight>0.);
 let opacity=min(1.,${tier||regional?'weight':'(1.-transmittance)'}/stop);
 var lengthM=0.;
 ${reflected?'':scatter?shadowedAirWGSL:` if(opacity>0. && uniforms.shafts>0.0){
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
 ${reflected?'':`let prev=uniforms.previousVP*vec4f(eye+dir*meanDepth,1.0);
 let velocity=select(vec2f(2.0),uv-(prev.xy/max(0.001,prev.w)*0.5+0.5),prev.w>0.0);`}

 let optical=meanDepth*uniforms.layer.w;
 let aerial=smoothstep(2000.,8000.,meanDepth)*(1.-exp(-optical*optical));
 var color=vec3f(0.);
 if(opacity>0.){
  let spectral=aerialCloud(total/max(opacity,0.0001),dir,cosine,meanDepth*.001,lengthM*${scatter?'.00078':'.001'});
  ${optics?`// Distant, shaded cloud picks up the blue airlight seen over the
  // fjord. Preserve white summits and meet the common horizon at range.
  let cloudRGB=10.*max(vec3f(0.),spectral);
  let veil=daylight*smoothstep(3600.,16000.,meanDepth)*(1.-smoothstep(.08,.36,dir.y));
  let pocket=1.-smoothstep(.27,.92,cloudRGB.g);
  let haze=horizonColor(dir);
  let summer=mix(cloudRGB,haze*vec3f(.56,.79,1.04),veil*(.07+.34*pocket));
  color=mix(summer,haze,aerial);`:
  'color=mix(10.*max(vec3f(0.),spectral),horizonColor(dir),aerial);'}
 }
 ${reflected?'fragmentOutputs.color=vec4f(color,opacity);':scatter?`let premul=color*opacity*(1.-shade)+.23*horizonColor(dir)*shade;
 fragmentOutputs.fragData0=vec4f(premul,alpha);
 fragmentOutputs.fragData1=vec4f(meanDepth,velocity,lengthM);`:`fragmentOutputs.fragData0=vec4f(color,1.0)*opacity;
 fragmentOutputs.fragData1=vec4f(meanDepth,velocity,lengthM);`}
}
`;
}
export function cloudMarchSources(tier,{regional=regionalLight,scatter=regionalScattering,sculpt=regionalCloudShape,edges=cloudEdges,groups=cloudGroups,crowns=cloudCrowns,vanilla=false,thermal=false,plumes=false,convection=false,moisture=false,advected=false}={}){
 vanilla=vanilla||moisture;
 convection=convection&&!vanilla&&parcelClouds;
 plumes=plumes||convection;
 thermal=(thermal||plumes)&&!vanilla&&parcelClouds;
 vanilla=vanilla||thermal;
 const low=regional&&sculpt,grouped=low&&groups&&!vanilla;
 const optics=cloudOptics&&grouped&&crowns;
 const mediaWGSL=mediaShader(tier,regional,low,grouped,grouped&&crowns,vanilla,thermal,plumes&&thermal,convection,moisture,advected);
 return {mediaWGSL,cloudMarchWGSL:marchShader(false,tier,mediaWGSL,regional,regional&&scatter,low&&edges,grouped&&crowns,optics,thermal,plumes&&thermal,convection),
  reflectedMarchWGSL:marchShader(true,tier,mediaWGSL,regional,regional&&scatter,false,false,optics,thermal,false,convection)};
}
export const {mediaWGSL,cloudMarchWGSL,reflectedMarchWGSL}=cloudMarchSources(atmosphereTier);
