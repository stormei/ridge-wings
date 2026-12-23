import {alpineSurface,alpineDrifts} from './alpine-surface.js';
import {mountainDaylight} from './atmosphere-profile.js';
import {alpineRock} from '../../scenery/bjorli/alpine-rock.js';
// RGBA = cliff/bedrock, blocks, scree, gravel. North first, +Z south.
// One filtered regional sample. Fade each relief scale before it aliases.
const finish=new URLSearchParams(globalThis.location?.search).get('rockGeometry')!=='0';
// Isolate resolved mineral detail from the broad, already lit rock tone.
// Use the same world-space coordinates at two mip levels so the residual
// stays registered while the camera moves across the terrain rings.
const sharp=finish&&new URLSearchParams(globalThis.location?.search).get('rockDetail')!=='0';
// The large projected wall already carries low-frequency joints. Use
// that signal for middle distance and reuse its finer scan for chips.
// Both masks fade with pixel footprint as well as camera range.
const outcropDetail=`
 let mappedStone=fragmentInputs.rockEvidence;
 let outcropMask=max(bareFace,rockyArea*openRock*min(1.,mappedStone.y*2.+mappedStone.z+.6*mappedStone.w));
 // Keep the extra contrast off wooded hillsides. A vertical wall can
 // share a coarse forest cell with its base, so retain its detail.
 let outcropWeight=outcropMask*uniforms.forestSun.w*max(openRock,steepWall);
 let middle=outcropWeight*(1.-smoothstep(2600.,6300.,dist))*
    (1.-smoothstep(2.2,7.5,footprint));
 if(middle>.004){
  let exposure=middle*max(cliff,.32*mappedStone.z);
  let pale=smoothstep(.16,.84,lithology+.56*beddingTone);
  let stoneTint=mix(vec3f(.82,.88,.95),vec3f(1.15,1.12,1.08),pale);
  let oxideTint=mix(vec3f(1.),vec3f(1.18,1.,.83),weathering);
  ${alpineDrifts?`// Recover broad joint contrast as the fine scan fades. Keep chip
  // and cavity gain unchanged, and retain the original distance cutoff.
  let broad=smoothstep(850.,2450.,dist);
  let jointBand=dot(stoneSample,vec2f(.86,1.04))+.64*beddingTone;
  let relief=clamp(jointBand*(1.+.52*broad)-.19*cutting,-.34,.30);`:
  'let relief=clamp(dot(stoneSample,vec2f(.86,1.04))+.64*beddingTone-.19*cutting,-.34,.30);'}
  // Accentuate mapped joints only while their projected footprint resolves them.
  surfaceAlbedo*=mix(vec3f(1.),stoneTint*oxideTint*(1.+${mountainDaylight?'1.28*':''}relief),exposure);
  rockHeight+=relief*exposure*.68;
 }
 let chipsWeight=outcropWeight*(1.-smoothstep(1050.,2900.,dist))*
    (1.-smoothstep(.72,2.9,footprint));
 if(chipsWeight>.004){
  let mineral=clamp(dot(chipSample,vec2f(${alpineSurface?'2.28,1.72':'1.75,1.28'}))+.34*grit,-.34,.37)*chipsWeight;
  rockHeight+=mineral*.36;
  surfaceAlbedo*=1.+mineral;
 }`;
const mineralDetail=`
 let mappedStone=fragmentInputs.rockEvidence;
 let outcropMask=max(bareFace,rockyArea*openRock*min(1.,mappedStone.y*2.+mappedStone.z+.6*mappedStone.w));
 let grainWeight=outcropMask*uniforms.forestSun.w*(1.-smoothstep(950.,2600.,dist))*
    (1.-smoothstep(.65,2.7,footprint));
 if(grainWeight>.004){
  let n2=normalW*normalW;
  let projection=n2*n2/max(.0001,dot(n2,n2));
  let samplePoint=geoPoint+vec3f(1.6,-2.1,.83)*chips+vec3f(-1.3,.95,1.8)*fracture;
  let rockUV=samplePoint/43.+vec3f(.11,.43,.79);
  let sharpStone=cliffPlanes(rockUV,geoDx/43.,geoDy/43.,projection);
  let softStone=cliffPlanes(rockUV,geoDx/10.75,geoDy/10.75,projection);
  let ridgeBand=dot(sharpStone-softStone,vec2f(1.8,1.45));
  let mineral=clamp(ridgeBand+.48*sharpStone.y+.36*grit,-.38,.40)*grainWeight;
  rockHeight+=mineral*.32;
  surfaceAlbedo*=1.+mineral;
 }`;
// Weathering follows broken bedding in world space. Derivatives of
// the same relief field drive highlights on the exposed edges.
const faceDetail=`
  let face=mineralMask.x*(1.-smoothstep(.38,1.9,footprint));
  if(face>.001){
   let p=fragmentInputs.vPositionW;
   let skew=vec2f(dot(p,vec3f(.62,.16,-.79)),dot(p,vec3f(.22,1.,.32)));
   let seam=groundNoise(skew*vec2f(.049,.16)+chips*.65+fracture*1.7);
   let crack=1.-smoothstep(.012,.088+footprint*.04,abs(seam-.46));
   let flake=groundNoise(skew*vec2f(.26,.52)+seam*1.7)-.5;
   let ledge=(flake*.32-crack*.21)*face;
   rockHeight+=ledge*.51;
   surfaceAlbedo*=1.+ledge;
  }`;
export function rockSurfaceShader(useAlpine){return `
 var rockHeight=0.;
 var mineralMask=vec4f(0.);
 if(rockyArea>.001 && dist<4400. && footprint<6.){
  let deposit=fragmentInputs.rockEvidence;
  let weight=rockyArea*openRock*(1.-smoothstep(2400.,4400.,dist))*
    (1.-smoothstep(2.,6.,footprint));
  mineralMask=deposit*weight*vec4f(cliff,1.-cliff*.85,.32+.68*talus,1.-cliff);
  let blocks=min(1.,mineralMask.y+.54*mineralMask.z);
  let fines=min(1.,mineralMask.w+.65*mineralMask.z);
  var facet=0.;
  if(blocks>.001 && footprint<1.8){
   // Stagger angular caps and break up their outlines with the existing
   // warped fracture field. Elevation keeps the cells short on steep slopes.
   let p=mat2x2f(.84,.54,-.54,.84)*ground*.17+
      vec2f(.07,-.11)*fragmentInputs.vPositionW.y+vec2f(chips,fracture)*.42;
   let row=floor(p.y);
   let q=p+vec2f(.5*row,0.);
   let seed=groundHash(floor(q));
   let u=fract(q)-.5;
   let v=abs(u+vec2f(.25,-.16)*(seed-.5));
   let edge=max(max(v.x,v.y),abs(u.x+u.y*.74)*.87);
   let cap=max(0.,.32+.15*seed-edge);
   facet=(min(cap,.22+.08*seed)-.076)*(1.-smoothstep(.35,1.8,footprint));
   rockHeight=facet*blocks*1.65;
  }
  let gravelDetail=grit;
  if(fines>.001 && footprint<.48){
   let stone=textureSampleGrad(field_gravel,field_gravelSampler,medium*1.8,mx*1.8,my*1.8).rgb;
   let grain=clamp(dot(stone,vec3f(.21,.72,.07))-.4,-.27,.27);
   let gritHeight=grain*(1.-smoothstep(.08,.48,footprint))*fines;
   rockHeight+=gritHeight*.12;
   surfaceAlbedo*=1.+gritHeight*.84;
  }
  ${finish?faceDetail:''}
  let jointTone=mineralMask.x*(.64*beddingTone-.26*cutting+.26*stoneSample.y);
  let debris=blocks*(facet*1.32+chips*.33)+fines*(gravelDetail*.85+fracture*.42);
  surfaceAlbedo*=clamp(1.+jointTone+debris,.58,1.53);
 }
 ${sharp?(useAlpine?outcropDetail:mineralDetail):''}
 // Take derivatives in uniform control flow, with the same orientation
 // as the existing rock relief. Bound abrupt steps across map boundaries.
 let debrisGradient=sign(det)*(dpdx(rockHeight)*r1+dpdy(rockHeight)*r2);
 normalW=normalize(normalW-debrisGradient/max(max(abs(det),1e-8),length(debrisGradient)*1.65));
`;}
export const rockSurfaceWGSL=rockSurfaceShader(alpineRock);
