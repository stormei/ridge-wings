import {localForest} from '../../scenery/bjorli/bjorli-forest.js';
import {woodlandFloor} from './bjorli-forest.js';
import {fieldRows,BJORLI_GROUND_MASK} from '../../scenery/bjorli/bjorli-ground-mask.js';
import {bjorliTrial} from './bjorli10.js';
import {m74,m75,m76,m77,m78,m79} from '../../scenery/bjorli/field-features.js';
import {pasture,mountain} from './m78-land.js';
import {scree} from './m77-light.js';
import {clubSurface,laneFunction,ledgeTone} from './m76-surface.js';
import {clubGround} from './m75-shading.js';
import {fieldSurface,ridgeDepth} from './m74-shading.js';
// WGSL counterpart of scenery/terrain/terrain-surface-detail.js. Coordinates
// are local metres, with +Z south. Keep relief fixed to the ground in flight.
import {cliffFunctions,cliffGeology,legacyCliffGeology} from './cliff-geology.js';
import {fieldDetail,wallDetail,bogDetail} from './bjorli-ground-detail.js';
import {vergeDetailWGSL} from './bjorli-verge.js';
import {ledgeVegetation} from './soaring-daylight.js';
import {atmosphereTier} from './atmosphere-profile.js';
import {fieldCoverWGSL,cropCoverWGSL,detailTap} from './te3-ground.js';
import {physicalGround,physicalAtlasWGSL} from './te4-ground.js';
import {surveyGroundWGSL} from './te2-ground.js';

export const groundMaps=['mask','color','grass','gravel','normal','arm'];
export const groundNoiseWGSL=`
fn groundHash(p:vec2f)->f32{
 var q=fract(p*vec2f(.1031,.11369));
 q+=vec2f(dot(q,q.yx+vec2f(19.19,23.47)));
 return fract(q.x*q.y*(q.x+q.y));
}
fn groundNoise(p:vec2f)->f32{
 let i=floor(p);
 let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
 return mix(mix(groundHash(i),groundHash(i+vec2f(1.,0.)),f.x),
            mix(groundHash(i+vec2f(0.,1.)),groundHash(i+1.),f.x),f.y);
}
`;

const cinematic=atmosphereTier===3;
export const scenery20=!['scenery20','scenery12','terrainRealism'].some(key=>new URLSearchParams(globalThis.location?.search).get(key)==='0');
export const scenery21=scenery20&&new URLSearchParams(globalThis.location?.search).get('scenery21')!=='0';
// The same gently elongated 55–95 m stands are visible on individual
// crowns and the distant ground, even after the tree atlas thins out.
export const canopyWGSL=groundNoiseWGSL+`
fn forestPatch(stem:vec2f)->f32{
 let p=mat2x2f(.89,-.46,.46,.89)*stem*vec2f(.0105,.018)+vec2f(14.3,87.1);
 return smoothstep(.15,.85,groundNoise(p))-.5;
}
fn standTint(tone:f32)->vec3f{
 return vec3f(1.)+vec3f(.40,.30,.16)*tone;
}
`;
export const groundFunctions=groundMaps.map(name=>
 `var field_${name}Sampler:sampler;var field_${name}:texture_2d<f32>;`
).join('\n')+(cinematic?canopyWGSL:groundNoiseWGSL)+(scenery20?cliffFunctions:'')+(m76?laneFunction:'');

export const elevationWGSL=`
 let field=uniforms.elevationBox;
 let elevUV=(ground-field.xy)/field.zw;
 let grid=vec2f(textureDimensions(fieldSlope));
 let elevSample=textureSample(fieldSlope,fieldSlopeSampler,(clamp(elevUV,vec2f(0.),vec2f(1.))*(grid-1.)+.5)/grid);
 let elevNormal=elevSample.xyz*2.-1.;
 let elevBorder=.5-abs(elevUV-.5);
 let blendSlope=smoothstep(0.,.08,min(elevBorder.x,elevBorder.y))*uniforms.runwaySize.w;
 // Preserve the near mesh relief where the surveyed normal would
 // otherwise flatten it completely. Keep the detailed DEM on cliffs.
 let reliefShare=.58*smoothstep(.93,.998,abs(normalW.y))*(1.-smoothstep(1.4,3.8,field.z/grid.x));
 normalW=normalize(mix(normalW,normalize(elevNormal),blendSlope*(1.-mix(reliefShare,.94,fragmentInputs.terrainForm.y))));
 ${cinematic?'let slopeShelter=(elevSample.a*255.-128.)*(blendSlope/127.);':''}
`;

// Restore some of the photograph's fine-scale luminance after the local
// material blends. The reference is a coarser mip of the *same* tile, in
// linear light. Keep hue, feathered edges and parent transitions intact.
export const photoDetailWGSL=`
 #ifdef ALBEDO
 let detailUV=fragmentInputs.vAlbedoUV+uvOffset;
 let photoPixels=detailUV*vec2f(textureDimensions(albedoSampler));
 let photoArea=abs(dot(dpdx(photoPixels),dpdy(photoPixels).yx*vec2f(1.,-1.)));
 // Take derivatives before diverging. The residual has exactly zero
 // weight outside this footprint and distance interval.
 if(footprint<17. && dist>6. && photoWeight>0. && naturalSurface>0. && uniforms.runwaySize.w>0.){
  let coarseLevel=max(1.35,.5*log2(max(photoArea,.001))+1.5);
  let detailLuma=vec3f(.2126,.7152,.0722);
  let sourceLuma=dot(albedoTexture.rgb,detailLuma);
  let surrounding=dot(textureSampleLevel(albedoSampler,albedoSamplerSampler,detailUV,coarseLevel).rgb,detailLuma);
  let photoResidual=clamp((sourceLuma-surrounding)/(.055+surrounding),-.34,.34);
  let interior=smoothstep(.94,1.,albedoTexture.a);
  let detailAmount=.44*(1.-smoothstep(7.,17.,footprint))*smoothstep(6.,32.,dist);
  ${m77?`let detail77=detailAmount*(1.-recovery)*photoWeight*interior*naturalSurface*uniforms.runwaySize.w;
  let contrast77=clamp(photoResidual*1.42,-.37,.45);
  surfaceAlbedo*=vec3f(1.)+(vec3f(contrast77)+vec3f(-.019,-.033,.056))*detail77;`:
  'surfaceAlbedo*=1.+photoResidual*detailAmount*(1.-recovery)*photoWeight*interior*naturalSurface*uniforms.runwaySize.w;'}
 }
 #endif
`;

// Slope, cover class and the lit photograph estimate surface fractions.
// Positive shelter favours retained snow and loose scree. Keep a source
// brightness requirement even in gullies, so no new snowfields appear.
// Bjorli only. Select the shader once at boot so the reference path carries
// no new arithmetic or bindings. Avoid deriving normals from aerial colours.
export const terrainRealism=new URLSearchParams(globalThis.location?.search).get('terrainRealism')!=='0';
export const scenery12=terrainRealism&&new URLSearchParams(globalThis.location?.search).get('scenery12')!=='0';
const closeHeath=scenery12&&!['scenery13','scenery26','scenery35','scenery54','scenery55','floraDetail','ledgeVegetation']
  .some(key=>new URLSearchParams(globalThis.location?.search).get(key)==='0');
const mountainRelief=`
 let yGround=fragmentInputs.vPositionW.y;
 let highland=smoothstep(240.,620.,yGround);
 let incline=1.-abs(normalW.y);
 let steep=smoothstep(.018,.24,incline);
 let white=min(surfaceAlbedo.r,min(surfaceAlbedo.g,surfaceAlbedo.b));
 // Local drainage proxy from DEM convergence and grade, not photo edges.
 let drainage=max(0.,slopeShelter)*smoothstep(.008,.065,incline)*(1.-smoothstep(.21,.40,incline));
 let snow=highland*smoothstep(.28,.64,white+.085*slopeShelter+.075*drainage-.085*steep);
 let leaf=smoothstep(.003,.031,green);
 // Let the mapped woodland retain texture even in dark photographic
 // shadows. Suppress the field on pasture, roads, exposed rock and snow.
 let mappedForest=plants.x;
 let woodlandHue=smoothstep(.003,.026,surfaceAlbedo.g-.5*(surfaceAlbedo.r+surfaceAlbedo.b));
 let forestMask=max(leaf,woodlandHue*(.48+.52*mappedForest))*woodyCover;
 let canopy=forestMask*(1.-smoothstep(.10,.19,surfaceAlbedo.g))*(1.-highland)*(1.-rock);
 let mappedHeath=plants.y;
 let heath=max(leaf,mappedHeath*.75)*(1.-smoothstep(.075,.285,incline));
 // Rock outcrops dominate steep faces. Broken material accumulates
 // on talus slopes and in concavities. All fractions sum to one.
 let loose=clamp(.28+.46*smoothstep(.015,.135,incline)+.43*slopeShelter+.23*drainage,0.,1.)
           *(1.-smoothstep(.155,.31,incline));
 let mineral=(1.-snow)*(1.-heath);
 let scree=mineral*loose;
 let bedrock=mineral-scree;
 let moor=(1.-snow)*heath;
 let alpine=max(highland,steep)*(1.-canopy)*wildCover;
 let stone=alpine*mineral;
 let turf=leaf*(1.-steep)*(1.-canopy);
 let materialMask=max(alpine,max(turf,canopy));
 let regional=max(highland,smoothstep(220.,780.,dist))*(1.-smoothstep(14000.,25000.,dist))
              *(1.-smoothstep(16.,42.,footprint))*naturalSurface*uniforms.runwaySize.w;
 let alpineCoverage=alpine*regional;
 var bands=vec2f(0.);
 if((dist>220. || yGround>240.) && dist<25000. && footprint<42.){
  let p=mat2x2f(.8,.6,-.6,.8)*ground+vec2f(.21,.63)*yGround;
  bands.x=groundNoise(p*vec2f(.011,.022))-.5;
  if(footprint<10.){
   let q=mat2x2f(.91,-.415,.415,.91)*p+vec2f(83.1,17.3)+vec2f(5.,-9.)*bands.x;
   bands.y=(groundNoise(q*vec2f(.051,.084))-.5)*(1.-smoothstep(3.,10.,footprint));
  }
 }
 // Differentiate the continuous relief before mixing materials. Deriving
 // normals from photo contrast would give roads and snow edges false depth.
 // Soften the derivative reversal across the centre of each fold.
 let folds=vec2f(.19)-${terrainRealism?'sqrt(bands*bands+vec2f(.0064))':'abs(bands)'};
 // Tilt bedding planes in world space. Their intersection with the
 // measured slope follows contours, with a filtered cross-slope break.
 let bedding=dot(ground,vec2f(.13,-.07))+yGround+bands.x*8.;
 let strataWave=sin(bedding*.39)*(1.-smoothstep(2.,9.,footprint));
 var mountainHeight=dot(folds,vec2f(15.,3.4))+.92*strataWave-1.8*drainage;
 // Project the existing gravel scan onto three planes in world metres.
 // The XZ projection is sufficient for gentle slopes. Weight the other
 // two by the fourth power of the terrain normal to avoid vertical smears.
 let cragPoint=(fragmentInputs.vPositionW+vec3f(19.,6.,-11.)*bands.x)/vec3f(136.,62.,136.);
 let faceDx=dpdx(cragPoint);
 let faceDy=dpdy(cragPoint);
 let cragUV=cragPoint.xz;
 let cragDx=faceDx.xz;
 let cragDy=faceDy.xz;
 let cragWeight=stone*regional*uniforms.forestSun.w*(1.-smoothstep(3.,10.,footprint));
 var rubble=0.;
 if(cragWeight>.001){
  let squared=normalW*normalW;
  let power=squared*squared;
  let planes=power/dot(power,vec3f(1.));
  var crag=textureSampleGrad(field_gravel,field_gravelSampler,cragUV,cragDx,cragDy).rgb;
  if(planes.y<.98){
   let east=textureSampleGrad(field_gravel,field_gravelSampler,cragPoint.zy,faceDx.zy,faceDy.zy).rgb;
   let south=textureSampleGrad(field_gravel,field_gravelSampler,cragPoint.xy,faceDx.xy,faceDy.xy).rgb;
   crag=crag*planes.y+east*planes.x+south*planes.z;
  }
  rubble=clamp((dot(crag,vec3f(.2126,.7152,.0722))-.403)*1.32,-.28,.28);
  surfaceAlbedo*=1.+cragWeight*rubble*mix(.7,1.1,loose);
 }
 ${m76?ledgeTone:''}
 ${m77?scree:''}
 // Surface roughness feeds Babylon's dielectric BRDF. Smooth bare rock
 // catches broad highlights while scree and low vegetation stay matte.
 let alpineRoughness=(.67+.12*abs(bands.x)+.065*strataWave)*bedrock+(.89-.12*rubble)*scree+.97*moor+.82*snow;
 let landGradient=sign(det)*(dpdx(mountainHeight)*r1+dpdy(mountainHeight)*r2);
 let reliefAmount=clamp(alpine*(1.2*bedrock+.65*scree+.22*moor+.17*snow)+.13*turf+.48*canopy,0.,1.2);
 let gradient=sign(det)*(dpdx(groundHeight)*r1+dpdy(groundHeight)*r2)+landGradient*reliefAmount*regional${terrainRealism?'*(1.-.94*rockyArea)':''};
 let grain=dot(bands,vec2f(.59,.41));
 let contrast=mix(grain,dot(folds,vec2f(.74,.52)),stone);
 surfaceAlbedo*=1.+clamp(contrast*(.22+.70*reliefAmount),-.29,.29)*materialMask*regional;
 // Separate mineral faces, dark fissures and sunlit snow using the
 // photograph. Keep this adjustment out of the road and runway masks.
 let rockValue=dot(surfaceAlbedo,vec3f(.2126,.7152,.0722));
 let stoneGain=mix(.78,1.19,smoothstep(.05,.31,rockValue));
 let mineralTint=vec3f(.985,.996,1.015)*bedrock+vec3f(1.045,1.003,.947)*scree;
 let heathTint=mix(vec3f(.89,.995,.78),vec3f(1.095,.96,.86),.5+bands.x);
 let strata=mineralTint*stoneGain+heathTint*moor+vec3f(1.075,1.09,1.1)*snow;
 let cavity=1.-${m77?'(.23*max(0.,slopeShelter)+.17*drainage)':'(.16*max(0.,slopeShelter)+.11*drainage)'}*(1.-snow);
 surfaceAlbedo*=mix(vec3f(1.),strata*cavity,alpineCoverage);
 // In the distance shade the crown field through PBR normals, so the
 // direction follows sunlight and the response softens under cloud.
 let woodlandCover=canopy*regional;
 let crowns=woodlandCover*smoothstep(560.,2200.,dist)*(1.-smoothstep(5.,20.,footprint));
 let crownSlope=vec3f(relief.r-.502,0.,relief.g-.502);
 let projectedSlope=crownSlope-normalW*dot(normalW,crownSlope);
 normalW=normalize(normalW+projectedSlope*(1.72*crowns));
 // Broad correlated variation survives beyond the individual crowns.
 // As the projected stem shadows fade, keep a soft shaded forest floor
 // and darker gaps under taller groups. The PBR normal carries sunlight.
 if(woodlandCover>0.){
  let standTone=forestPatch(ground);
  let floorShade=smoothstep(820.,1560.,dist)*(.12-.09*standTone);
  let gap=1.-smoothstep(.04,.52,relief.b);
  surfaceAlbedo*=mix(vec3f(1.),standTint(standTone)-floorShade,woodlandCover);
  surfaceAlbedo*=1.+crowns*((relief.b-.38)*.57-.26*gap);
 }
`;

const standRelief=`
 let cover=smoothstep(.006,.052,green)*(1.-rock)*(1.-smoothstep(.13,.31,surfaceAlbedo.g));
 let fade=smoothstep(1400.,4400.,dist)*(1.-smoothstep(15000.,26000.,dist));
 let filterAmount=1.-smoothstep(5.,24.,footprint);
 let shade=dot(relief.rg-.5,uniforms.forestSun.xz)*1.2+(relief.b-.38)*.63;
 surfaceAlbedo*=1.+shade*cover*smoothstep(650.,2700.,dist)*filterAmount;
 var ridges=0.;
 if(cover*fade*filterAmount!=0.){ridges=(groundNoise(ground*.029)-.5)*.65+(groundNoise(ground*.073+vec2f(17.3,83.1))-.5)*.35;}
 groundHeight+=ridges*3.2*fade*filterAmount*cover;
 surfaceAlbedo*=1.+(ridges*.52-.12)*cover*fade*filterAmount;
 ${m77?'surfaceAlbedo*=1.-.16*cover*filterAmount*(1.-smoothstep(.12,.48,relief.b));':''}
 let gradient=sign(det)*(dpdx(groundHeight)*r1+dpdy(groundHeight)*r2)*mix(1.,max(.08,cover),fade);
`;

const brokenStone=`
 let escarpment=1.-abs(normalW.y);
 let alpineZone=smoothstep(150.,410.,fragmentInputs.vPositionW.y);
 let cliff=smoothstep(.064,.29,escarpment);
 let talus=smoothstep(.015,.13,escarpment)*(1.-smoothstep(.15,.32,escarpment));
 let frost=1.-smoothstep(.25,.53,min(surfaceAlbedo.r,min(surfaceAlbedo.g,surfaceAlbedo.b)));
 let exposed=1.-smoothstep(.002,.044,green)*(1.-.70*cliff);
 let rockyArea=max(cliff,alpineZone*mix(.81,1.,talus))*
    (woodyCover+.42*plants.z)*frost*exposed*naturalSurface*
    (1.-smoothstep(11.,28.,footprint))*(1.-smoothstep(9500.,19000.,dist))*uniforms.runwaySize.w;
 // Two oblique fracture families pinned to world metres. Tilt the
 // projections through height so a vertical face cannot smear both.
 var fracture=0.;
 var chips=0.;
 if(footprint<32.&&dist<20000.){
  let wallPoint=fragmentInputs.vPositionW;
  let seamUV=mat2x2f(.84,.54,-.54,.84)*wallPoint.xz+wallPoint.y*vec2f(.26,.93);
  let warp=groundNoise(seamUV*vec2f(.006,.011))-.5;
  let vein=groundNoise(seamUV*vec2f(.017,.042)+vec2f(1.21,.67)*warp);
  // Round the crest so its derivative does not flip sign in one pixel.
  let offsetVein=vein-.5;
  fracture=.28-sqrt(offsetVein*offsetVein+.014);
  if(footprint<7.){
   let blockUV=mat2x2f(.71,-.704,.704,.71)*wallPoint.xz+wallPoint.y*vec2f(-.85,.36);
   chips=(groundNoise(blockUV*vec2f(.076,.115)+vec2f(.48,-.82)*warp)-.5)*
      (1.-smoothstep(1.5,6.,footprint));
  }
 }
 // Differentiate the continuous shape, then apply the cover weight.
 // This keeps edges of roads, snow and vegetation out of the gradient.
 // Project the scan into all three planes. A tilted top-down UV alone
 // collapses to narrow streaks when a cliff runs parallel to that axis.
 let outcrop=fragmentInputs.vPositionW/184.;
 let stoneDx=dpdx(outcrop);
 let stoneDy=dpdy(outcrop);
 let chipFilter=1.-smoothstep(1.6,6.,footprint);
 var grit=0.;
 if(rockyArea*chipFilter*uniforms.forestSun.w>.001){
  // Use the actual triangle plane. The interpolated DEM normal may
  // point upward even on a nearly vertical strip between height samples.
  let plane=cross(stoneDx,stoneDy);
  let faceNormal=plane*inverseSqrt(max(dot(plane,plane),1e-24));
  let square=faceNormal*faceNormal;
  let planeWeight=square*square/max(dot(square,square),.0001);
  let stoneLuma=vec3f(.2126,.7152,.0722);
  let faceX=textureSampleGrad(field_gravel,field_gravelSampler,outcrop.zy,stoneDx.zy,stoneDy.zy).rgb;
  let faceY=textureSampleGrad(field_gravel,field_gravelSampler,outcrop.xz,stoneDx.xz,stoneDy.xz).rgb;
  let faceZ=textureSampleGrad(field_gravel,field_gravelSampler,outcrop.xy,stoneDx.xy,stoneDy.xy).rgb;
  let cobble=faceX*planeWeight.x+faceY*planeWeight.y+faceZ*planeWeight.z;
  grit=clamp((dot(cobble,stoneLuma)-.403)*.89,-.17,.17)*chipFilter;
 }
 ${m78?mountain:''}
 let rockProfile=fracture*3.1+chips*.85${m78?'-1.68*gully78':''};
 ${m77&&!cinematic?`let joints77=clamp(-fracture*2.8,0.,1.)*cliff;
 surfaceAlbedo*=mix(vec3f(1.),vec3f(.71,.78,.85),joints77*rockyArea);
 surfaceAlbedo*=mix(vec3f(1.),vec3f(1.12,1.055,.97)*(1.+.61*grit),talus*rockyArea);`:''}
 let rockGradient=sign(det)*(dpdx(rockProfile)*r1+dpdy(rockProfile)*r2);
 let reliefWeight=rockyArea*mix(.48,.71,cliff)*${cinematic?'.54':'1.'};
 let brokenTint=mix(vec3f(1.09,1.005,.91),vec3f(.965,.986,1.015),cliff);
 let mineralValue=dot(surfaceAlbedo,vec3f(.2126,.7152,.0722));
 // Treat clipped blue-black areas in bare highlands as baked shadow.
 // A soft reflectance toe restores mineral colour before PBR lighting,
 // so active mountain and cloud shadows continue to modulate the rock.
 let openRock=1.-plants.x;
 let shadowRecovery=(1.-smoothstep(.0,.079,mineralValue))*openRock*rockyArea;
 surfaceAlbedo+=vec3f(.069,.061,.048)*shadowRecovery;
 let ledgeLight=mix(.965,1.08,smoothstep(.04,.25,mineralValue));
 let fractureTone=clamp(.74*fracture+chips*(.28+.29*talus)+grit,-.48,.44);
 surfaceAlbedo*=mix(vec3f(1.),brokenTint*ledgeLight*(1.+fractureTone),rockyArea*${cinematic?'.62':'1.'});
`;

const meadowVariation=`
  // Vary drying and density within a parcel rather than using a
  // uniform field tint. Preserve mapped roads and narrow mown strips.
  let meadowCover=max(land.g,smoothstep(.023,.08,grass)*smoothstep(.067,.155,photoLuma))*
    (1.-land.r)*naturalSurface*season*(1.-smoothstep(.04,.19,1.-abs(normalW.y)))*
    (1.-smoothstep(2.,9.,footprint))*uniforms.runwaySize.w;
  if(meadowCover>.001){
   let swath=groundNoise(mat2x2f(.94,-.34,.34,.94)*ground*vec2f(.033,.011)+vec2f(5.2,18.3));
   let drying=smoothstep(.28,.76,mix(macroGround,swath,.66));
   let meadowTint=mix(vec3f(.76,.91,.87),vec3f(1.34,1.11,.95),drying);
   surfaceAlbedo*=mix(vec3f(1.),meadowTint,meadowCover);
   ${m78?pasture:''}
  }
`;

// Low scrub on sloping, green shelves. Tilt the chip projection through height
// to keep tufts distinct on steep walls. Take derivatives before masking so
// the edge of an orthophoto patch never produces a raised rim.
// Reuse the cliff fracture field, grass scan and filtered crown relief.
// Keep the plant mask independent of the optional M53 valley lighting.
const alpineHeath=`
 if(dist<1650. && naturalSurface>0. && escarpment>.035 && escarpment<.71){
   let shelfHue=max(.042*grass,min(surfaceAlbedo.g-surfaceAlbedo.b,surfaceAlbedo.g-.86*surfaceAlbedo.r));
   let shelter=chips+.65*fracture+.48*grit+(relief.b-.38)*.54;
   let shelfMask=smoothstep(.003,.026,shelfHue)*smoothstep(.035,.14,escarpment)
     *(1.-smoothstep(.40,.71,escarpment))*naturalSurface*frost*uniforms.runwaySize.w
     *(woodyCover+.42*plants.z)*(1.-smoothstep(770.,1650.,dist));
   let mat=shelfMask*smoothstep(-.42,.24,shelter);
   let tips=smoothstep(-.33,.51,shelter+heathGrain);
   let turfTint=mix(vec3f(.021,.042,.015),vec3f(.164,.193,.065),tips);
   surfaceAlbedo=mix(surfaceAlbedo,turfTint,mat*.62);
   groundHeight+=mat*(.12*shelter+.014*heathGrain);
 }
`;

const shelfScrub=`
 // Reuse the filtered canopy height for rounded tips. The oblique
 // rock chips break up the projection across the fall line.
 let shelfWidth=max(footprint,max(length(geoDx),length(geoDy)));
 let scrubHeight=chips*1.45+(relief.b-.38)*1.22+grit*.76;
 let scrubGradient=sign(det)*(dpdx(scrubHeight)*r1+dpdy(scrubHeight)*r2);
 let shelf=smoothstep(.048,.21,escarpment)*(1.-smoothstep(.57,.86,escarpment));
 let greenShelf=smoothstep(.001,.022,shelfPigment)*shelf*naturalSurface*frost*uniforms.runwaySize.w
    *(woodyCover+.42*plants.z)*(1.-smoothstep(6200.,10500.,dist));
 let scrubCover=greenShelf*smoothstep(-.62,.05,scrubHeight+.75*beddingTone-.34*cutting)
    *(1.-smoothstep(2.,6.,shelfWidth));
 let bud=smoothstep(-.27,.63,scrubHeight+grit);
 let scrubColour=mix(vec3f(.014,.029,.015),vec3f(.134,.163,.052),bud);
 surfaceAlbedo=mix(surfaceAlbedo,scrubColour,.82*scrubCover);
`;

export function groundShader(substrate,survey=false,materials=false){return `
 let dist=length(scene.vEyePosition.xyz-fragmentInputs.vPositionW);
 let rock=smoothstep(.22,.65,1.-abs(normalW.y));
 let width=abs(localStrip.x);
 var verge=smoothstep(8.,13.,width)*(1.-smoothstep(42.,52.,width));
 ${cinematic?`// Most terrain fragments lie outside the runway strip.
 if(verge>0.){verge*=1.-smoothstep(380.,462.,abs(localStrip.y)+14.*(groundNoise(ground*.08)-.5));}`:
 'verge*=1.-smoothstep(410.,435.,abs(localStrip.y));'}
 let detail=1.-smoothstep(120.,650.,dist);
 // All close scans share a two-metre repeat. Vary their phase together
 // over several repeats so colour, normals and roughness stay registered.
 // Keep the field world-locked and take derivatives after the warp.
 var uv=ground*.5;
 if(dist<1120.){
  let phase=vec2f(groundNoise(ground*.105),groundNoise(ground*.083+vec2f(27.,13.)));
  uv+=(phase-.5)*${m77?'.75':'.46'};
 }
 let medium=mat2x2f(.83,-.55,.55,.83)*ground*.065+vec2f(.37,.19);
 let dx=dpdx(uv);
 let dy=dpdy(uv);
 let mx=dpdx(medium);
 let my=dpdy(medium);
 var bump=vec2f(0.);
 var arm=vec3f(1.,.97,0.);
 ${substrate?'var soilSample=vec3f(-1.);':''}
 let scanFade=1.-smoothstep(45.,75.,dist);
 // The local blends end by 1800 m. In Cinematic keep the exclusion
 // map over the airfield when viewing it from higher up as well.
 // Gradients stay outside the branch for consistent texture LODs.
 let maskDx=dpdx(ground/3200.+.5);
 let maskDy=dpdy(ground/3200.+.5);
 var grass=0.;
 ${materials&&physicalGround?physicalAtlasWGSL:''}
 ${closeHeath?'var heathGrain=0.;':''}
 var groundHeight=0.;
 var scan=0.;
 ${materials?`var plantBed=vec3f(0.); var cropBed=vec2f(0.);
 let enlbPageSize=textureDimensions(field_arm,0);
 let enlbAtlas=enlbPageSize.x==2u*enlbPageSize.y && uniforms.substrateReady>.5;
 let pageScale=vec2f(select(1.,.46875,enlbAtlas),1.);`:''}
 var naturalSurface=1.;${survey?'\n var surveyDamp=0.;':''}
 ${cinematic?'var recovery=0.; var wetSoil=0.;':''}
 if(dist<1800.||verge!=0.${cinematic?'||all(abs(ground)<vec2f(1600.))':''}){
  let lowland=1.-smoothstep(300.,500.,fragmentInputs.vPositionW.y);
  let localRange=1.-smoothstep(1100.,1900.,length(ground));
  let maskUV=ground/3200.+.5;
  let edge=.5-abs(maskUV-.5);
  let coverage=smoothstep(0.,.045,min(edge.x,edge.y));
  let maskScale=min(1.,${BJORLI_GROUND_MASK.size}./f32(textureDimensions(field_mask).x));
  let land=textureSampleGrad(field_mask,field_maskSampler,1.-maskScale*(1.-maskUV),maskDx*maskScale,maskDy*maskScale)*coverage;
  ${cinematic||scenery12?`let marsh=land.a*(1.-smoothstep(.04,.19,land.b));
  let parcel=(land.b-coverage*(128./255.))*(1.-marsh);`:'let parcel=land.b-coverage*(128./255.);'}
  ${fieldRows?`
  // Agricultural cells exclude the normal grass/soil mix. Keep the
  // photographed parcel colour, adding blade-scale highlights and hay
  // windrows along its mapped axis. The blue mask already vetoes roads.
  let cropWeight=smoothstep(.008,.094,parcel)*coverage*uniforms.runwaySize.w*
   (1.-smoothstep(650.,1580.,dist))*(1.-smoothstep(1.8,5.,footprint));
  if(cropWeight>.001){
   let rowTone=clamp((parcel-.294)*.94,-.16,.17);
   let growth=groundNoise(ground*.081+vec2f(4.3,11.7))-.5;
   let mottling=groundNoise(ground*.41+growth)-.5;
   let cutHay=textureSampleGrad(field_grass,field_grassSampler,medium*2.7,mx*2.7,my*2.7).rgb;
   let fibre=clamp(dot(cutHay,vec3f(.2126,.7152,.0722))-.122,-.09,.13);
   let stubble=(mottling*.21+fibre*2.4)*(1.-smoothstep(.17,1.25,footprint));
   let tone=vec3f(1.)+rowTone*vec3f(1.18,1.,.78)+growth*vec3f(.34,.19,.09)+stubble;
   surfaceAlbedo*=mix(vec3f(1.),tone,cropWeight);
   groundHeight+=cropWeight*(.065*rowTone+.024*stubble);
   ${materials?cropCoverWGSL:''}
  }`:'  surfaceAlbedo*=1.+parcel*.16*(1.-smoothstep(550.,1400.,dist));'}
  let season=lowland*localRange*(1.-smoothstep(750.,1800.,dist))*(1.-rock)*(1.-land.a);
  // Evaluate procedural detail only where the original blend has weight.
  var macroGround=0.;
  if(season!=0.||verge!=0.){macroGround=groundNoise(ground*.065)*.6+groundNoise(ground*.014)*.4;}
  let weights=vec3f(.2126,.7152,.0722);
  ${scenery12&&!cinematic?bogDetail:''}
  ${cinematic?`
  #ifdef ALBEDO
  // Attenuate dark photographic crown imprints in the approach clearings.
  // Require brighter neighbours at metre scale and preserve hard surfaces.
  let along=abs(localStrip.y);
  let clearing=(1.-land.a)+marsh*smoothstep(425.,458.,-localStrip.y);
  let corridor=smoothstep(280.,425.,along)*(1.-smoothstep(740.,980.,along))*
    (1.-smoothstep(175.,305.,width))*(1.-rock)*clearing*photoWeight;
  if(corridor>.001&&uniforms.elevationBox.z>0.){
    let recoveryUV=fragmentInputs.vAlbedoUV+uvOffset;
    let texelSpan=uniforms.elevationBox.z/f32(textureDimensions(albedoSampler).x);
    let average=textureSampleLevel(albedoSampler,albedoSamplerSampler,recoveryUV,clamp(log2(23./texelSpan),1.,7.)).rgb;
    // Dark clumps can cover the entire mip footprint. In the mapped
    // western marsh, bound the reference by a low wet-soil reflectance.
    let localMean=textureSampleLevel(albedoSampler,albedoSamplerSampler,recoveryUV,clamp(log2(5./texelSpan),0.,7.)).rgb;
    // Derive confidence from two fixed metre footprints, independent of
    // the moving sun. Preserve continuous, naturally dark wetland.
    let depression=dot(average-localMean,weights);
    let confidence=smoothstep(.003,.027,depression);
    let restored=max(average,marsh*vec3f(.046,.052,.031));
    let reference=dot(restored,weights);
    let darkness=max(0.,1.-dot(surfaceAlbedo,weights)/max(.012,reference));
    // A monotone lift preserves shading inside the footprint. Thresholding
    // dark pixels to the average instead would invert the edge contrast.
    let shadow=darkness/(.28+darkness)*smoothstep(.012,.055,reference);
    let seam=1.-smoothstep(0.,39.,abs(along-425.));
    recovery=corridor*max(.97*shadow,.28*seam*(1.-smoothstep(40.,87.,width)));
    recovery*=mix(1.,.62+.38*confidence,marsh);
    let pores=(groundNoise(ground*.76)-.5)*(1.-smoothstep(.42,1.6,footprint));
    let bank=clamp((localMean-average)/max(reference,.025),vec3f(-.38),vec3f(.38));
    wetSoil=clamp(marsh*corridor*(.63+.48*pores+.28*confidence),0.,1.);
    let groundGrain=mix(macroGround,groundNoise(ground*.37),marsh);
    surfaceAlbedo=mix(surfaceAlbedo,restored*(.90+.15*groundGrain),recovery);
    surfaceAlbedo*=1.+wetSoil*(bank*.34+vec3f(.42,.38,.31)*pores);
  }
  #endif`:''}
  let photoLuma=dot(surfaceAlbedo,weights);
  let woodland=vec3f(.057,.071,.033)*mix(.75,1.3,macroGround)*clamp(photoLuma*3.,.65,1.4);
  let meadow=vec3f(.12,.15,.065)*mix(.82,1.2,macroGround);
  surfaceAlbedo=mix(surfaceAlbedo,woodland,land.r*season*${cinematic?'.56':'.78'});
  surfaceAlbedo=mix(surfaceAlbedo,meadow,land.g*season*${cinematic?'.34':'.5'});
  grass=(1.-rock)*smoothstep(-.015,.075,surfaceAlbedo.g-(surfaceAlbedo.r+surfaceAlbedo.b)*.5);
  var coarse=0.;
  if(detail!=0.){coarse=groundNoise(ground*.7)-.5;}
  groundHeight+=coarse*mix(.009,.034,rock)*detail;
  surfaceAlbedo*=(1.+coarse*.13*detail)*mix(vec3f(1.),vec3f(.98,1.015,.97),grass*detail);

  let delta=ground-vec2f(230.8,233.1);
  let apronLocal=mat2x2f(-.85793,.51376,-.51376,-.85793)*delta;
  // Feather the unpaved landing area up to the actual hardstand, keeping
  // the far side of the runway clear of the clubhouse exclusion.
  let turn=saturate((apronLocal.y-41.)/25.);
  let leftLimit=-31.-15.*turn*turn*turn;
  let rightLimit=26.-9.*smoothstep(26.,34.,apronLocal.y);
  let apronMargin=max(max(leftLimit-apronLocal.x,apronLocal.x-rightLimit),abs(apronLocal.y-38.)-28.);
  let apron=smoothstep(-.5,4.,apronMargin+coarse*1.8);
  // The parachute field continues beyond the mown runway verge.
  let landingSide=smoothstep(16.,24.,apronLocal.x)*(1.-smoothstep(310.,360.,apronLocal.x));
  let fieldBand=1.-smoothstep(17.,26.,abs(apronLocal.y-42.+coarse*2.));
  verge=max(verge,landingSide*fieldBand*(1.-land.r)*.86);
  let turf=mix(vec3f(.075,.105,.033),vec3f(.16,.195,.078),macroGround);
  let allow=(1.-land.a)*apron;
  naturalSurface=allow*(1.-verge);
  ${materials?fieldCoverWGSL:''}
  surfaceAlbedo=mix(surfaceAlbedo,turf,verge*allow*.64);
  ${m79?`let mown79=smoothstep(6.,7.,width)*(1.-smoothstep(36.,56.,width))*(1.-smoothstep(424.,466.,abs(localStrip.y)))*allow;
  let stripe79=.5+.5*cos(1.67*width+.28*coarse+.09*sin(.07*localStrip.y));
  let meadow79=mix(vec3f(.043,.101,.022),vec3f(.17,.205,.057),macroGround);
  surfaceAlbedo=mix(surfaceAlbedo,meadow79*(.76+.25*stripe79+.48*coarse),mown79*.83);`:''}
  ${m78?`let verge78=verge*allow*detail*smoothstep(12.,18.,width);
  groundHeight+=verge78*(.11*(macroGround-.5)+.04*coarse);
  ${m79?'':`let ditch78=1.-smoothstep(.38,2.2,abs(width-29.+2.1*macroGround));
  groundHeight-=verge78*.18*ditch78;
  surfaceAlbedo*=1.-.25*verge78*ditch78;`}`:''}
  let bare=(1.-max(land.r,land.g))*coverage*smoothstep(.11,.3,photoLuma)*(1.-smoothstep(350.,600.,length(delta)));
  scan=max(max(grass,verge),max(land.r*.8,bare*.85))*allow*(1.-smoothstep(250.,1100.,dist))
          *(1.-smoothstep(.5,2.,footprint))*(1.-smoothstep(.2,.4,rock))*uniforms.forestSun.w;
  if(scan>.001){
   var paint=vec3f(0.);
   ${cinematic?`
   // Crossfade the actual scans too. Switching the texture at a fixed
   // verge threshold leaves a visible dark stripe past the runway end.
   let grain=textureSampleGrad(field_grass,field_grassSampler,uv,dx,dy).rgb;
   ${closeHeath?'heathGrain=clamp((dot(grain,weights)-.12)*5.,-.48,.58)*detail*scan;':''}
   let cut=surfaceAlbedo*clamp(dot(grain,weights)/.12,.65,1.45);
${bjorliTrial().ground?`   // Gradients were taken before branching. Only omit taps whose
   // smoothstep coefficient is exactly zero, including the two soil scales.
   let patchHeight=clamp(dot(grain,weights)/.122-1.,-.55,.55);
   let pasture=smoothstep(.012,.36,max(max(land.r,land.g),grass)+patchHeight*.13*detail);
   var soil=vec3f(0.);
   var gravel=vec3f(0.);
   if(verge<.87){
    if(pasture>0.){
     let scaleMix=smoothstep(.25,1.2,footprint);
     var near=vec3f(0.);
     var far=vec3f(0.);
     if(scaleMix<1.){near=textureSampleGrad(field_color,field_colorSampler,uv,dx,dy).rgb;}
     if(scaleMix>0.){far=textureSampleGrad(field_color,field_colorSampler,medium,mx,my).rgb;}
     soil=mix(near,far,scaleMix)*mix(vec3f(.78,.81,.71),vec3f(.53,.72,.40),land.g);
    }
    if(pasture<1.){gravel=textureSampleGrad(field_gravel,field_gravelSampler,uv*.7,dx*.7,dy*.7).rgb*.82;}
   }
`:`   let near=textureSampleGrad(field_color,field_colorSampler,uv,dx,dy).rgb;
   let far=textureSampleGrad(field_color,field_colorSampler,medium,mx,my).rgb;
   let soil=mix(near,far,smoothstep(.25,1.2,footprint))*mix(vec3f(.78,.81,.71),vec3f(.53,.72,.40),land.g);
   let gravel=textureSampleGrad(field_gravel,field_gravelSampler,uv*.7,dx*.7,dy*.7).rgb*.82;
   let patchHeight=clamp(dot(grain,weights)/.122-1.,-.55,.55);
   let pasture=smoothstep(.012,.36,max(max(land.r,land.g),grass)+patchHeight*.13*detail);
`}   paint=mix(mix(gravel,soil,pasture),cut,smoothstep(0.,.87,verge));`:`
   // Keep the single-material fast paths outside the transition bands.
   let cutWeight=smoothstep(.06,.14,verge);
   let soilWeight=smoothstep(.025,.24,max(max(land.r,land.g),max(grass,verge))+.11*coarse);
   if(cutWeight<1.){
    if(soilWeight<1.){
     paint=textureSampleGrad(field_gravel,field_gravelSampler,uv*.7,dx*.7,dy*.7).rgb*.82;
    }
    if(soilWeight>0.){
     // The near and far scales overlap only through the mip transition.
     let soilBlend=smoothstep(.25,1.2,footprint);
     var near=vec3f(0.);
     var far=vec3f(0.);
     if(soilBlend<1.){near=textureSampleGrad(field_color,field_colorSampler,uv,dx,dy).rgb;}
     if(soilBlend>0.){far=textureSampleGrad(field_color,field_colorSampler,medium,mx,my).rgb;}
     let soil=mix(near,far,soilBlend)*mix(vec3f(.78,.81,.71),vec3f(.53,.72,.40),max(land.g,verge));
     paint=mix(paint,soil,soilWeight);
    }
   }
   if(cutWeight>0.){
    let grain=textureSampleGrad(field_grass,field_grassSampler,uv,dx,dy).rgb;
    ${closeHeath?'heathGrain=clamp((dot(grain,weights)-.12)*5.,-.48,.58)*detail*scan;':''}
    paint=mix(paint,surfaceAlbedo*clamp(dot(grain,weights)/.12,.65,1.45),cutWeight);
   }`}
   surfaceAlbedo*=mix(1.,clamp(dot(paint,weights)*3.2,.5,1.5),scan*.65);
   surfaceAlbedo=mix(surfaceAlbedo,paint*.95,scan*.86);
   ${cinematic?`
   // Preserve the terrain colour under close grass while breaking up
   // the two-metre soil repeat. Never paint roads, aprons or the lake.
   let meadowWeight=max(land.g,max(grass,.68*bare)*(1.-land.r))*scan*(1.-verge)*(1.-smoothstep(90.,430.,dist));
   if(meadowWeight>.001){
    let blade=textureSampleGrad(field_grass,field_grassSampler,medium,mx,my).rgb;
    let turfVariation=clamp((dot(blade,weights)-.122)*5.,-.28,.28);
    surfaceAlbedo*=1.+meadowWeight*turfVariation;
   }`:''}
   if(dist<75.){
    ${materials&&physicalGround?'if(!enlbSurface){':''}
    bump=(textureSampleGrad(field_normal,field_normalSampler,uv,dx,dy).xy*2.-1.)*(1.-verge)*scanFade;
    ${materials&&physicalGround?'}':''}
    ${substrate?`// The detailed layout uses all 16 texture slots. Once the
    // relief scan is ready, its litter height supplies AO and roughness.
    soilSample=${materials?detailTap('uv','dx','dy'):'textureSampleGrad(field_arm,field_armSampler,uv,dx,dy).rgb'};
    let raised=smoothstep(.16,.65,soilSample.b);
    arm=select(soilSample,vec3f(.43+.57*raised,.73+.23*raised,0.),uniforms.substrateReady>.5);`:
    'arm=textureSampleGrad(field_arm,field_armSampler,uv,dx,dy).rgb;'}
    surfaceAlbedo*=mix(1.,mix(.8,1.,arm.r),scan*scanFade);
   }
  }
  ${terrainRealism?meadowVariation+vergeDetailWGSL:''}
  ${scenery12?fieldDetail:''}
  ${localForest&&scenery12?woodlandFloor:''}
  ${m74?fieldSurface:''}
  ${m75?clubGround:''}
  ${m76?clubSurface:''}${survey?surveyGroundWGSL:''}
 }
 // On standard ground the close scan replaces this fraction of the
 // photograph. Avoid restoring photo detail on top of the scan.
 ${cinematic?'':'let recovery=scan*.86;'}
 let green=surfaceAlbedo.g-max(surfaceAlbedo.r,surfaceAlbedo.b);
 ${ledgeVegetation?`// Include yellow-green heather while rejecting neutral and red stone.
 let shelfPigment=min(surfaceAlbedo.g-surfaceAlbedo.b,surfaceAlbedo.g-.84*surfaceAlbedo.r);`:''}
 let relief=textureSample(crownRelief,crownReliefSampler,ground/624.).rgb;
 let r1=cross(dpdy(fragmentInputs.vPositionW),normalW);
 let r2=cross(normalW,dpdx(fragmentInputs.vPositionW));
 let det=dot(dpdx(fragmentInputs.vPositionW),r1);
 ${terrainRealism?brokenStone:''}
 ${scenery12?wallDetail:''}${scenery21?cliffGeology:scenery20?legacyCliffGeology:''}
 ${ledgeVegetation?shelfScrub:closeHeath?alpineHeath:''}
 ${cinematic?mountainRelief:standRelief}
 normalW=normalize(normalW+vec3f(bump.x,0.,bump.y)*scan*.3);
 normalW=normalize((abs(det)+1e-8)*normalW-gradient${terrainRealism?'-rockGradient*reliefWeight':''}${scenery20?'-geomSlope*bareFace*faceFilter*.76':''}${ledgeVegetation?'-scrubGradient*scrubCover*1.45':''});
`;}
export const groundWGSL=groundShader(false);

// Both atmospheric paths share the same lit photograph. The original
// grade includes its own fog, so use only the first part with sceneryAir.
export const groundPhotoGrade=`
 let fogDepth=1./fragmentInputs.position.w;
 let grade=smoothstep(2500.,18000.,fogDepth);
 var landRGB=pow(max(finalColor.rgb,vec3f(0.)),vec3f(1.015));
 let luma=dot(landRGB,vec3f(.2126,.7152,.0722));
 landRGB=max(mix(vec3f(luma),landRGB,mix(1.045,1.015,grade)),vec3f(0.));
 landRGB*=mix(mix(.98,1.045,smoothstep(.04,.55,luma)),1.,grade);
 landRGB*=mix(vec3f(1.015,1.,.99),vec3f(1.),grade);
 ${m74?ridgeDepth:''}
`;
export const groundGrade=groundPhotoGrade+`
 let haze=fogDepth*uniforms.terrainFog.w*25000.;
 let amount=smoothstep(3200.,32000.,haze)*uniforms.runwaySize.z;
 landRGB=mix(landRGB,vec3f(dot(landRGB,vec3f(.2126,.7152,.0722))),amount*.14);
 landRGB=mix(landRGB,uniforms.terrainFog.rgb,amount*.14);
 let horizon=saturate((haze-4200.)/22000.)*uniforms.runwaySize.z;
 let cool=uniforms.terrainFog.rgb*vec3f(.56,.68,.9);
 let farColor=mix(vec3f(.7*dot(landRGB,vec3f(.2126,.7152,.0722))),cool,.94);
 // Preserve the blue skylight on steep, shaded slopes.
 landRGB*=mix(vec3f(1.),vec3f(1.035,1.052,1.21),1.-smoothstep(.05,.85,dot(normalW,uniforms.forestSun.xyz)));
 let opticalDepth=fogDepth*uniforms.terrainFog.w*1.22;
 let attenuated=mix(landRGB,farColor,horizon*.82);
 finalColor=vec4f(mix(uniforms.terrainFog.rgb,attenuated,exp(-opticalDepth*opticalDepth)),finalColor.a);
`;
