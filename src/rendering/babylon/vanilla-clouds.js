// WGSL adaptation of @takram/three-clouds clouds.glsl, MIT.
// Copyright (c) 2024 Shota Matsuda. See public/assets/takram-notices.txt.
// The two low layers occupy the same proportions of the forecast column
// as the native 750–1400 m and 1000–2200 m decks. The weather model owns
// the actual local base and ceiling, including across imported fronts.
export const vanillaLayersWGSL=`
 let fullDepth=depth.y;
 base.y+=fullDepth*(250./1450.);
 depth.x=fullDepth*(650./1450.);
 depth.y=fullDepth*(1200./1450.);
`;

// Keep the Takram weather and erosion functions in their native ranges.
// Both upper bands use B because the regional weather map reserves A.
// Only perturb the two low weather channels. Keep the native altitude
// curves, curl, erosion, lighting and upper decks common to both modes.
const condensationWGSL=`
 if(lowDeck && uniforms.parcelWeight>0. && cover.x>0. && cover.x<.94){
  let uv=(p.xz-uniforms.bounds.xy)*uniforms.bounds.zw;
  if(all(uv>vec2f(0.)) && all(uv<vec2f(1.))){
   let moisture=textureSampleLevel(flightGuide,flightGuideSampler,uv,0.);
   let edge=smoothstep(vec2f(0.),vec2f(.16),min(uv,1.-uv));
   let weight=edge.x*edge.y*uniforms.parcelWeight*(1.-smoothstep(.42,.94,cover.x));
   let height=(altitude-base.x)/max(8.,moisture.b*2040.);
   // Resolve a replenished base separately from stored water aloft.
   // Ignore a one-code change in the guide during parcel advection.
   let trend=moisture.a-moisture.g;
   let supply=sign(trend)*max(0.,abs(trend)-.006);
   let rising=saturate(3.*supply);
   let drying=saturate(-3.*supply);
   let vapour=mix(moisture.g,moisture.r,smoothstep(.04,.89,height));
   let cap=1.-smoothstep(.62+.20*rising-.22*drying,1.,height);
   let growth=smoothstep(.015,.52,vapour)*cap*(1.+.25*rising-.52*drying);
   // Increase condensation probability. Keep regional clouds in dry air
   // and allow the native weather texture to leave holes above a thermal.
   let foot=1.-smoothstep(.08,.43,height);
   let feed=smoothstep(.035,.46,moisture.a);
   let fresh=feed*(1.-drying);
   // A compact, connected underside on rising air, a more transparent
   // and uneven lower edge when the moisture supply has moved away.
   let breakup=smoothstep(.16,.76,local.r);
   let lift=vec2f(.24+.14*foot*fresh,.31+.09*rising);
   let holes=foot*drying*(.35+.59*(1.-breakup));
   let support=growth*lift*(1.-holes);
   let gaps=cover.xy*vec2f(.32,.23)*(1.-fresh)*(.65+.35*drying);
   cover=vec4f(saturate(cover.xy+weight*(support-gaps)),cover.zw);
  }
 }
 `;

// M63. Incorporate liquid before Takram's height filter and erosion.
// The red channel already includes the confidence stored in green.
// Preserve native texture variation in the rising stem and the upper decks.
const moistWeatherWGSL=`
 var local=textureSampleLevel(localWeather,localWeatherSampler,uvWeather+offset,0.).rgb;
 var skyOpening=0.;
 let uv=(p.xz-uniforms.bounds.xy)*uniforms.bounds.zw;
 let edge=max(abs(uv.x-.5),abs(uv.y-.5));
 if(lowDeck & (uniforms.parcelWeight>0.) & (edge<.5)){
   let y=saturate((altitude-base.x)/max(1.,fullDepth));
   let water=textureSampleLevel(moistWater,moistWaterSampler,vec3f(uv,y*(2.-y)),0.).rg;
   let fade=1.-smoothstep(.38,.5,edge);
   let wet=water.x*fade;
   // In broken convection a native weather peak can form a second
   // shelf. Limit the lighting response to its lower portion, using
   // the same coverage and world-space fade as the measured stems.
   let foot=saturate(1.5-3.5*y);
   let background=uniforms.parcelWeight*foot*saturate((.76-cover.x)*3.);
   let share=water.y*fade;
   let strength=vec2f(.56,.35);
   // A detached bank admits diffuse light from below and around its
   // sides. A continuous newly condensing stem retains the deeper shade.
   skyOpening=fade*max(background,share*foot)*saturate(1.-1.35*water.x);
   let supplied=vec2f(wet)*(.80+.20*local.rg);
   local=vec3f(max(local.rg*(1.-strength*share)+strength*supplied,
    supplied*vec2f(.99,.91)),local.b);
 }
`;
export function nativeDensity(thermal=false,moisture=false,advected=false){
 return `
 let offset=${advected?'vec2f(0.)':'uniforms.wind.xy*.000018'};
 ${moisture?moistWeatherWGSL:'let local=textureSampleLevel(localWeather,localWeatherSampler,uvWeather+offset,0.).rgb;'}
 ${thermal?condensationWGSL:''}let body=cloudBody(local.rgbb,h,cover,uniforms.filterWidth);
 if(all(body<=vec4f(minDensity))){return vec2f(0.,-1.);}
 var warped=q;
 let curlWeight=dot(body,max(vec4f(0.),1.-h/.3));
 if(curlWeight>0. && uniforms.rayStep.z<=1.005 && uniforms.march.z>.58){
  let curl=textureSampleLevel(turbulence,turbulenceSampler,uvWeather*20.,curlMip).rgb;
  warped+=(curl*2.-1.)*350.*curlWeight;
 }
 ${advected?`warped-=vec3f(uniforms.wind.x,0.,uniforms.wind.y);
 var density=erode(body,shapeAt(warped),uniforms.amounts);`:`let evolution=-normalize(q+vec3f(0.,6360000.,0.))*length(offset)*20000.;
 let drift=vec3f(uniforms.wind.x,0.,uniforms.wind.y);
 var density=erode(body,shapeAt(warped+evolution+drift*.6),uniforms.amounts);`}
 if(detail>0. && uniforms.rayStep.x<100. && uniforms.march.z>.28 && any(density>vec4f(0.))){
  let fine=textureSampleLevel(detailVolume,detailVolumeSampler,warped*.006${advected?'':'+drift*.00062'},0.).r;
  let grain=mix(vec4f(pow(fine,6.)),vec4f(1.-fine),saturate((h-.2)*5.));
  density=mix(density,erode(density*2.,.5,grain*uniforms.detailAmounts),detail);
 }
 density=saturate(density*uniforms.scales*(uniforms.slope*h+uniforms.intercept));
 let sum=dot(density,vec4f(1.));
 ${moisture?`// The second component controls diffuse sky access in the march.
 // Only open the lower sides of the two cumulus layers. Extinction
 // and the high decks keep their true heights and optical depths.
 let access=vec4f(max(h.xy,vec2f(.34,.40)*skyOpening),h.zw);
 return vec2f(sum,dot(density,access)/max(.00001,sum));`:
 'return vec2f(sum,dot(density,h)/max(.00001,sum));'}
`;
}
export const vanillaDensityWGSL=nativeDensity();
