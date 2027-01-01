import {valleyDaylight} from './soaring-daylight.js';
import {alpineSurface} from './alpine-surface.js';
import {mountainStructure} from './atmosphere-profile.js';
import {alpineRock} from '../../scenery/bjorli/alpine-rock.js';
import {surfaceEnabled,surfaceTap,surfaceMean} from './te4-surface.js';
// field_normal.xy retains the floor scan. Z contains Poly Haven relative
// luminance and W the Trollveggen detail crop (see the source.txt beside
// cliff-surface.png). Fade the non-periodic image to neutral at its border.
// The half-period second projection fills the transition with another scale.
export const cliffFunctions=`
fn slabScan(uv:vec2f,gx:vec2f,gy:vec2f)->vec2f{
 ${surfaceEnabled()?`// The M4 page replaces the legacy floor normal and cliff channels.
 // Use the lichen rock's luminance and height for both triplanar passes.
 if(all(textureDimensions(field_normal,0)==vec2u(8192u,4096u))){
  let slabRock=${surfaceTap(0,'uv','gx','gy')};
  let stoneLuma=vec3f(.2126,.7152,.0722);
  let reflectance=dot(slabRock.rgb,stoneLuma)/max(.012,dot(${surfaceMean(0)},stoneLuma));
  return clamp(vec2f(.5*(reflectance-1.),slabRock.a-.5),vec2f(-.5),vec2f(.5));
 }`:''}
 let phase=fract(uv);
 let margin=min(phase,1.-phase);
 let coverage=smoothstep(.015,.115,min(margin.x,margin.y));
 let stone=textureSampleGrad(field_normal,field_normalSampler,uv,gx,gy).zw-.5;
 return vec2f(stone.x,stone.y*coverage);
}
fn cliffPlanes(p:vec3f,gx:vec3f,gy:vec3f,w:vec3f)->vec2f{
 let eastSlab=slabScan(p.zy,gx.zy,gy.zy);
 let ledgeSlab=slabScan(p.xz,gx.xz,gy.xz);
 let northSlab=slabScan(p.xy,gx.xy,gy.xy);
 return eastSlab*w.x+ledgeSlab*w.y+northSlab*w.z;
}
`;

// Use the smooth terrain normal for projection weights. Triangle normals
// would stamp the DEM triangulation across the joints. World-space warping
// bends the bedding gradually without locking texture phase to the LOD grid.
function geology(alpine){
 // Fixed world spans, including the gradients. The broad panel keeps
 // the original mountain scale while the secondary scan resolves chips.
 const span=alpine&&alpineSurface?'76.':'113.';
 return `
 let geoPoint=fragmentInputs.vPositionW;
 let geoDx=dpdx(geoPoint);
 let geoDy=dpdy(geoPoint);
 let faceFilter=1.-smoothstep(5.,17.,footprint);
 let exposureRock=smoothstep(.18,.55,escarpment);
 // On near-vertical slabs even a few pale overhead pixels stretch into streaks.
 ${alpine?`// A smooth DEM normal can point up on a vertical triangle. The
 // projected-area ratio measures where a nadir photograph collapses.
 let faceArea=cross(geoDx,geoDy);
 let geometricN=abs(faceArea)*inverseSqrt(max(dot(faceArea,faceArea),1e-20));
 let collapse=1.-smoothstep(.12,.39,geometricN.y);
 let steepWall=max(smoothstep(.39,.73,escarpment),collapse);
 let slab=steepWall*naturalSurface*uniforms.runwaySize.w*`:
 'let slab=smoothstep(.5,.83,escarpment)*naturalSurface*uniforms.runwaySize.w*'}
    (woodyCover+.42*plants.z)*(1.-smoothstep(9500.,19000.,dist));
 let bareFace=max(rockyArea*max(exposureRock,.43*talus*openRock),slab);
 var stoneSample=vec2f(0.);
 ${alpineRock?'var chipSample=vec2f(0.);':''}
 var cutting=0.;
 var beddingTone=0.;${alpine?alpineVariables:''}
 if(bareFace>.0001&&faceFilter>0.){
  let warped=geoPoint.xz+geoPoint.y*vec2f(.35,-.28);
  let fold=groundNoise(warped/320.)-.5;
  let seam=groundNoise(warped/89.+vec2f(3.1,8.4))-.5;
  let offset=vec3f(48.,-41.,66.)*fold+vec3f(-8.,11.,4.)*seam;
  let q=geoPoint+offset;
  ${alpine?`// Disallow the horizontal projection as its UV area vanishes.
  // Keep smooth horizontal orientation unless it too is degenerate.
  let facing=mix(abs(normalW),geometricN,collapse*(1.-smoothstep(.03,.36,escarpment)));
  let orientation=facing*vec3f(1.,1.-steepWall,1.);
  let squareN=orientation*orientation;`:'let squareN=normalW*normalW;'}
  let axisWeight=squareN*squareN/max(.0001,dot(squareN,squareN));
  let panel=vec3f(267.,410.,267.);
  let large=cliffPlanes(q/panel,geoDx/panel,geoDy/panel,axisWeight);
  ${alpineRock?`// Tilt the secondary fracture set across the long vertical joints.
  // Transform gradients with the same shear for stable mip selection.
  let shear=mat3x3f(vec3f(1.,.21,0.),vec3f(-.17,1.,.24),vec3f(0.,-.29,1.));
  let fine=cliffPlanes(shear*q/${span}+vec3f(.37,.54,.64),shear*geoDx/${span},shear*geoDy/${span},axisWeight);
  let resolve=1.-smoothstep(${alpineSurface&&alpine?'1.1,4.8':'1.45,6.2'},footprint);
  chipSample=fine;`:`let fine=cliffPlanes((q+geoPoint*.08)/69.+vec3f(.37,.54,.64),geoDx/64.,geoDy/64.,axisWeight);
  let resolve=1.-smoothstep(.85,4.5,footprint);`}
  stoneSample=(large*vec2f(.65,.82)+fine*vec2f(.87,.62)*resolve)*uniforms.forestSun.w;
  // Sloping beds intersect steeper joint sets. A screen-space width
  // bound removes subpixel cavities as the aircraft gains height.
  let bedCoord=dot(q,vec3f(.23,1.,.32))+.85*chips;
  let jointCoord=dot(q,vec3f(.83,-.25,-.57))+9.*seam;
  let bed=groundNoise(vec2f(bedCoord*.056,dot(q.xz,vec2f(.006,-.009))));
  let joint=groundNoise(vec2f(jointCoord*.042,q.y*.006));
  let fissure=1.-smoothstep(.006,.053+footprint*.009,min(abs(bed-.47),abs(joint-.54)));
  cutting=fissure*(1.-smoothstep(.65,3.7,footprint));
  beddingTone=(bed-.5)*.24+(joint-.5)*.15;${alpine?alpineBands:''}
 }
 let stoneShape=stoneSample.y*.64+stoneSample.x*.11+beddingTone*.75-cutting*.12;
 let stoneGrad=sign(det)*(dpdx(stoneShape)*r1+dpdy(stoneShape)*r2);
 let stoneLimit=max(abs(det),1e-9);
 let geomSlope=stoneGrad*(stoneLimit/max(stoneLimit,length(stoneGrad)*2.5));
 if(bareFace>0.){
${alpine?alpineColour:`  let lumaRock=dot(surfaceAlbedo,vec3f(.2126,.7152,.0722));
  // Suppress baked blue-black shadows and aerial stretching while
  // retaining regional tone, snow and vegetated ledges.
  let medianRock=mix(.119,.154,smoothstep(40.,920.,geoPoint.y));
  let baseRock=mix(clamp(lumaRock,.06,.29),medianRock,.32+.37*exposureRock);
  let rockHue=mix(vec3f(1.065,1.012,.94),vec3f(.99,1.,1.035),exposureRock);
  let coarseTone=stoneSample.y*1.34+beddingTone-cutting*.28;
  let scatterChips=stoneSample.x*mix(1.36,.68,exposureRock)+grit*talus;
  let stoneReturn=clamp(1.+coarseTone+scatterChips,.42,1.77);
  surfaceAlbedo=mix(surfaceAlbedo,baseRock*rockHue*stoneReturn,bareFace*faceFilter*.87);`}
 }
`;}

const alpineVariables=`
 var lithology=0.;
 var weathering=0.;
 let wallCover=${valleyDaylight?'max(slab,.76*bareFace*cliff)':'slab'}*faceFilter;
 photoWeight*=1.-wallCover;`;

const alpineBands=`
  // Tilted, folded seams cut through the cliff instead of running
  // down the map. Weathering follows sheltered ledges and talus.
  // Let the broad colour changes follow irregular rock masses. Using
  // bed alone here produces parallel stripes across neighbouring peaks.
  let patchTone=groundNoise(vec2f(q.x+.74*q.z+.27*q.y,q.y-.52*q.z)/47.)-.5;
  lithology=smoothstep(-.45,.45,fold+.12*(bed-.5)+.38*seam+.44*patchTone);
  weathering=smoothstep(.06,.55,seam+.46*(joint-.5)+.24*talus-.18*cutting);`;

const alpineColour=`  // Keep local chroma and contrast on slopes with usable photography.
  // Near vertical use folded mineral bands independent of the image.
  let gneiss=mix(vec3f(.083,.087,.094),vec3f(.19,.173,.148),lithology);
  let oxide=mix(vec3f(1.),vec3f(1.18,.96,.74),weathering);
  let mica=mix(gneiss*oxide,vec3f(.132,.138,.078),weathering*talus*.53);
  let mineralRGB=mix(clamp(surfaceAlbedo,vec3f(.026),vec3f(.42)),mica,.29+.71*steepWall);
  let ledgeTone=stoneSample.y*1.62+beddingTone*.55+stoneSample.x*.91+grit*talus;
  let cavityTone=1.-.32*cutting;
  ${mountainStructure?`// At range favour the mip-filtered wall and broad mineral patches.
  // Never increase the fine seam, cavity or gravel responses.
  let massif=smoothstep(3200.,8100.,dist)*(1.-smoothstep(12500.,19000.,dist));
  let strata=clamp(.82*stoneSample.y+.38*(lithology-.5),-.24,.24);
  ${valleyDaylight?`// Reuse the filtered cliff scan and joint masks. Keep exposed planes
  // distinct from fracture recesses at gliding distances.
  let facetTone=clamp(stoneSample.y*2.8+1.65*beddingTone+.85*fracture+.55*chips,-.48,.62);
  let facetLight=1.+cliff*faceFilter*(.20+facetTone-.22*cutting);
  let reflectance=mineralRGB*clamp(1.+ledgeTone+massif*strata,.45,1.85)*cavityTone*facetLight;`:
  'let reflectance=mineralRGB*clamp(1.+ledgeTone+massif*strata,.45,1.85)*cavityTone;'}`:
  'let reflectance=mineralRGB*clamp(1.+ledgeTone,.45,1.85)*cavityTone;'}
  let faceMix=max(wallCover,bareFace*faceFilter*${alpineSurface?'.84':'.62'});
  surfaceAlbedo=mix(surfaceAlbedo,reflectance,faceMix);`;

export const cliffGeology=geology(true);
export const legacyCliffGeology=geology(false);
