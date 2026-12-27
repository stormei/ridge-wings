// M60. One condensation level for both shallow and towering cumulus.
// The forecast layers above convection keep their native erosion profile.
const weather=(volume=false)=>`
 let drift=vec3f(uniforms.wind.x,0.,uniforms.wind.y);
 let offset=uniforms.wind.xy*.000018;
 let field=textureSampleLevel(localWeather,localWeatherSampler,uvWeather+offset,0.);
 if(!lowDeck){
  let upper=cloudBody(field.rgbb,h,cover,uniforms.filterWidth);
  if(all(upper.zw<=vec2f(minDensity))){return ${volume?'vec3f(0.,-1.,0.)':'vec2f(0.,-1.)'};}
  let cloud=erode(upper,shapeAt(q+drift*.6),uniforms.amounts);
  let layerDensity=saturate(cloud*uniforms.scales*(uniforms.slope*h+uniforms.intercept));
  let total=dot(layerDensity.zw,vec2f(1.));
  return ${volume?'vec3f':'vec2f'}(total,dot(layerDensity.zw,h.zw)/max(.00001,total)${volume?',0.':''});
 }
 let level=h.y;
 let rise=smoothstep(.06,.76,level);
 let cell=max(field.r,field.g);
 // The spare weather channel carries coherent regional growth. Separate
 // banks in quiet air while preserving connected overcast. This follows
 // the advected column, including in reflection and sunlight queries.
 let broken=1.-smoothstep(.42,.91,cover.x);
 let cluster=smoothstep(.19,.78,field.a);
 // A moist bank need not reach the same height as every neighbour.
 // The advected weather channels vary top height across and along a row.
 let depthBias=smoothstep(.31,.68,field.b);
 let tower=saturate(.095+.31*field.g+.30*cluster+.08*field.r+.40*depthBias);
 // Break up the distant background independently of the guide. A
 // single cover threshold otherwise fills the entire horizon at once.
 let drying=broken*(1.-smoothstep(.34,.85,.64*field.a+.36*depthBias));
 let background=cover.x-.54*(1.-cell)-.045*(1.-cover.x)
                -broken*(.085-.115*cluster)-.173*drying
                -broken*(.038+.096*smoothstep(.24,.72,field.r-field.g));
`;
export const plumeDensityWGSL=weather()+` var cloudWater=background;
 var roof=tower;
 if(uniforms.parcelWeight>0. && cover.x>0. && cover.x<.94){
  let uv=(p.xz-uniforms.bounds.xy)*uniforms.bounds.zw;
  if(all(uv>vec2f(0.)) && all(uv<vec2f(1.))){
   let m=textureSampleLevel(flightGuide,flightGuideSampler,uv,0.);
   let fade=smoothstep(vec2f(0.),vec2f(.16),min(uv,1.-uv));
   let influence=fade.x*fade.y*uniforms.parcelWeight*(1.-smoothstep(.42,.94,cover.x));
   let trend=m.a-m.g;
   // A tilted turret can have a wet root and a displaced wet top.
   // Preserve the fuller side of that column midway up, leaving the
   // measured moisture at both endpoints unchanged.
   let vapour=mix(m.g,m.r,rise)+.68*rise*(1.-rise)*abs(m.r-m.g);
   let thermal=vapour*.51+trend*(.17-.14*rise)-.136+.065*cell;
   let ambient=background-.22*cover.x;
   cloudWater=mix(background,max(ambient,thermal),influence);
   roof=mix(tower,m.b,influence*smoothstep(.01,.18,thermal-ambient));
  }
 }
 // Reject empty columns before fetching either 3D texture.
 let ceiling=mix(roof,1.,smoothstep(.49,.96,cover.x));
 let potential=cloudWater-.57*max(0.,level-ceiling);
 // Maximum cap extension is .055 + .72 * (.20 + .14 * .27).
 if(potential<=0. || level<=0. || level>=ceiling+.227 || level>=1.){return vec2f(0.,-1.);}
 // Oblique eddies move with the field. Shear of the source itself is
 // already encoded in the displaced crown, so only tilt the internal folds.
 let moving=q+drift*.6;
 // Shift the repeating 3D tile with the continuous weather map so
 // neighbouring towers do not expose the same cross-section.
 let folds=moving.xz+vec2f(field.b-.5,field.a-.5)*265.
           +uniforms.wind.zw*(level*(field.g-.5)*310.);
 let parcel=vec3f(.8*folds.x-.6*folds.y,moving.y+.19*folds.x,.6*folds.x+.8*folds.y);
 let billow=shapeAt(parcel*vec3f(1.46,1.18,1.46))-.80;
 let bottom=.018-.12*billow+.046*(1.-cell);
 let foot=smoothstep(bottom-.048,bottom+.047,level);
 // Vary the optical edge and crown together with the same filtered
 // detail sample. Fade small eddies with the existing footprint estimate.
 var fold=billow;
 // Erode a continuous bank. A peak of shape noise alone must not
 // manufacture bright detached wisps in otherwise dry air.
 let support=smoothstep(0.,.10,potential);
 let erosion=.89+.11*rise;
 var water=potential+(1.05*billow-.103)*erosion-.035;
 if(water>-.07 && detail>0. && uniforms.rayStep.x<100. && uniforms.march.z>.28){
  let eddy=parcel*.0049+vec3f(.46,-.32,.27)*billow;
  let grain=textureSampleLevel(detailVolume,detailVolumeSampler,eddy,0.).r;
  let fine=detail*(grain-.73);
  water+=fine*(.39+.19*rise)*smoothstep(-.07,.02,water);
  fold+=.14*fine;
 }
 let cap=1.-smoothstep(ceiling-.18,ceiling+.055,level-.72*fold);
 // Keep a little optical depth in the common lower shelf even where
 // a deep fold intersects two neighbouring plumes.
 let shelf=.18*(1.-rise)*max(0.,potential-.15);
 let density=saturate(max(water+.035,shelf)*3.4)*support*foot*cap;
 return vec2f(density*(.19+.46*level)*uniforms.scales.y,level);
`;

// A full vertical section of the local atmosphere replaces the two
// horizontal moisture maps. Keep regional and upper weather continuous.
export const convectionDensityWGSL=weather(true)+`
 let uv=(p.xz-uniforms.bounds.xy)*uniforms.bounds.zw;
 var local=0.;
 var condensate=0.;
 if(uniforms.parcelWeight>0. && cover.x>0. && cover.x<.94 && all(uv>vec2f(0.)) && all(uv<vec2f(1.))){
  let fringe=smoothstep(vec2f(0.),vec2f(.16),min(uv,1.-uv));
  local=fringe.x*fringe.y*uniforms.parcelWeight*(1.-smoothstep(.42,.94,cover.x));
  condensate=textureSampleLevel(convectiveWater,convectiveWaterSampler,vec3f(uv,level*(2.-level)),0.).r;
 }
 let ceiling=mix(tower,1.,smoothstep(.49,.96,cover.x));
 // Keep clear gaps between banks when the local source field fades.
 // Weak regional banks taper into a shallow sheet instead of carrying
 // the same marginal water content all the way to the inversion.
 let relative=level/max(.12,ceiling);
 let bank=background-.22*cover.x*local+.023*broken-.108*relative*relative;
 let water=max(bank,local*(.63*condensate+.045*cell)-.131);
 if(level<=0. || level>=1. || water<=0.){return vec3f(0.,-1.,0.);}
 // Rotate across the weather grid, using the same world-space folds
 // for camera, sun, shadow atlas and reflection. Distort the smaller
 // billows with the larger ones to avoid stacking horizontal strata.
 let moving=q+drift*.6;
 let xz=moving.xz+vec2f(field.b-.5,field.a-.5)*265.;
 let parcel=vec3f(.8*xz.x-.6*xz.y,moving.y+.23*xz.x,.6*xz.x+.8*xz.y);
 // Stretch the large folds along the bank. Keep the grain at a
 // smaller scale so it erodes margins without perforating the core.
 let billow=shapeAt(parcel*vec3f(1.68,1.56,1.93))-.80;
 // Undulations in the condensation shelf follow the same parcels as
 // the erosion. Restrict the larger openings to weakly supplied edges.
 let shelf=1.-smoothstep(.045,.32,level);
 let fringeLoss=shelf*(1.-smoothstep(.16,.65,condensate));
 let support=smoothstep(0.,.105,water);
 // A shared shelf is less exposed than the rising sides. Let
 // dry gaps open higher up rather than drilling through the base.
 let erosion=support*(1.-.37*shelf);
 // Deep local towers carry stronger eddies than thin regional decks.
 let towerFold=local*saturate(2.5*condensate);
 var cloud=water+((.77+1.08*towerFold)*billow-.067-.135*towerFold)*erosion-.021*fringeLoss;
 var fold=billow;
 if(water<=.078 && cloud<=-.05){return vec3f(0.,level,0.);}
 if(detail>0. && uniforms.rayStep.x<100. && uniforms.march.z>.28){
  // Shear the detail tile off the large eddy axes. Avoid projecting
  // the same grain vertically through every level.
  let eddy=parcel.zxy*vec3f(.0037,.0044,.0033)+vec3f(.54,-.36,.43)*billow;
  let grain=textureSampleLevel(detailVolume,detailVolumeSampler,eddy,0.).r;
  let fine=detail*(grain-.73);
  fold+=fine*.32;
  cloud+=fine*(.32+.18*rise)*erosion;
 }
 let foot=smoothstep(-.018,.091,level+.24*fold-.028*(1.-cell)-.019*fringeLoss);
 let roof=1.-smoothstep(ceiling-.14,ceiling+.04,level-.65*billow);
 let cap=mix(roof,1.,local*smoothstep(.04,.24,condensate));
 // Keep a continuous moist interior beneath the small scale folds.
 let core=(.48-.46*towerFold)*max(0.,water-.078);
 let density=saturate(max(core,cloud)*3.6)*support*foot*cap;
 // The third channel carries signed relief for lighting only.
 // A thin shoulder sees more skylight than a water-rich core even
 // when both are fully shaded. Condition on local water to avoid seams.
 let openness=local*(.50-smoothstep(.23,.89,condensate));
 let relief=clamp((4.5+1.7*towerFold)*fold+.8*openness,-1.,1.);
 return vec3f(density*(.22+.47*level)*uniforms.scales.y,level,relief);
`;

// Estimate diffuse sky access from local extinction and the integrated
// sun path. Thin edges transmit direct light, deeper folds receive a
// cooler sky return. Use the existing broad scattering order for fill.
export const convectionLightWGSL=`
  let veilDepth=1.-escape;
  let thin=1./(1.+sigma*70.);
  let pocket=escape*veilDepth;
  let albedo=vec3f(.98,.98,.97)+daylight*vec3f(.04,.01,-.06)*escape;
  let skyView=.19+.46*thin+.31*escape+.13*smoothstep(.04,.54,volume.y);
  let indirect=skyView+.37*pocket+backlit*.24*veilDepth;
  // Neutral fill in shade. The broad attenuation includes the
  // distant atlas. Local transmission varies even in full atlas shadow.
  let shadeFill=mix(diffuse,vec3f(diffuse.g),.46*veilDepth);
  // Recesses receive less sky. Use local transmission to retain relief
  // where the distant shadow atlas has already extinguished the sun.
  let baseShade=(1.-smoothstep(.04,.38,volume.y))*veilDepth;
  let wrap=.76+.48*incoming.z+.16*baseShade;
  let contour=1.+volume.z*daylight*(.09+.18*baseShade+.19*veilDepth+.08*pocket);
  let baseRadiance=contour*albedo*(sunScatter*(.95-.13*backlit)+shadeFill*.07957747*indirect*wrap);
`;
