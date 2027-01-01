// Reuse the normal-map slot only when the full linear M4 atlas is bound.
// All inputs below are part of M3's detail path. Normal and colour sample
// the same pre-wrap footprint, even inside non-uniform coverage branches.
import {landscapeMaterials} from './m83-ground.js';
import {materialExtent} from '../../scenery/bjorli/te3-trial.js';
import {surfaceEnabled,surfaceTap,surfaceMean} from './te4-surface.js';

export const physicalGround=surfaceEnabled();
export const physicalAtlasWGSL=`
 let enlbSurface=all(textureDimensions(field_normal,0)==vec2u(8192u,4096u));`;

// Page, approximate width in metres and projected rotation. The two
// coefficients of a rotation map +U and +V into the warped ground frame.
// Choose a pair per fragment, keeping the same two lookups in each layer
// as the original material path, regardless of the library size.
const page=(id,width,c,s)=>'vec4f('+id+'.,'+width.toFixed(2)+','+c+','+s+')';
const lichen=page(0,2,-.6,.8),hay=page(1,2,.6,-.8),duff=page(2,2.14,.8,.6);
const cobble=page(3,2.9,.8,.6),sand=page(4,2.53,.96,-.28),moss=page(5,3,.28,-.96);
const turf=page(6,2,.96,.28),mud=page(7,2,-.96,-.28),needles=page(8,2,.28,.96);
const leaves=page(9,1.26,-.6,.8),heath=page(10,2,.8,.6),peat=page(11,2.35,-.28,.96);
const granite=page(12,1.5,.96,.28),grit=page(13,1.9,.8,-.6);
const soil=page(14,1.3,-.28,-.96),pebbles=page(15,2,.6,-.8);

function layer(slot,mask){
 return `
     if(${mask}>.002){
      let scanPage=${slot};
      let spin=mat2x2f(scanPage.z,scanPage.w,-scanPage.w,scanPage.z);
      let scanPoint=spin*metres/scanPage.y;
      let patchX=spin*metresX/scanPage.y;
      let patchY=spin*metresY/scanPage.y;
      let colourHeight=${surfaceTap('scanPage.x','scanPoint','patchX','patchY')};
      let prominence=.45+colourHeight.a;
      let share=${mask}*prominence*prominence;
      let sourceMean=max(vec3f(.012),${surfaceMean('scanPage.x')});
      let contrast=clamp(colourHeight.rgb/sourceMean,vec3f(.15),vec3f(2.65));
      surfaceRatio+=share*contrast;
      // The filter removes the entire finish contribution at 11 cm.
      if(filtered>0.){
       let finish=${surfaceTap('scanPage.x','scanPoint','patchX','patchY',true)};
       let reliefXY=transpose(spin)*(finish.xy*2.-1.);
       surfaceSlope+=share*reliefXY;
       surfaceFinish+=share*finish.zw;
      }
      surfaceMass+=share;
     }`;
}
const accumulate=`
     let filtered=1.-smoothstep(.025,.11,footprint);
     var surfaceRatio=vec3f(0.);
     var surfaceSlope=vec2f(0.);
     var surfaceFinish=vec2f(0.);
     var surfaceMass=0.;`;

// The decoded tangent normal follows +U,+V. Resolve its two components
// into a world-space perturbation and remove the component parallel to
// the slope. Limit the tilt and fold unresolved relief into roughness.
function resolve(bank){
 return `
     let inverseMass=1./max(surfaceMass,.001);
     let tangent=surfaceSlope*inverseMass;
     let responseNR=surfaceFinish*inverseMass;
     let detailRGB=surfaceRatio*inverseMass;
     let reliefNormal=vec3f(tangent.x,${bank?'dot(tangent,bankSkew)':'0.'},tangent.y);
     let projected=reliefNormal-normalW*dot(normalW,reliefNormal);
     let tiltScale=scanWeight*family*filtered*min(1.22,.61*inverseSqrt(.0001+dot(projected,projected)));
     normalW=normalize(normalW+tiltScale*projected);
     let poreAO=mix(1.,responseNR.y,.44*filtered);
     let glossDelta=clamp(responseNR.x-.79,-.24,.16)*filtered+.035*(1.-filtered);
     grainRoughness+=scanWeight*family*glossDelta;
     surfaceAlbedo*=mix(vec3f(1.),detailRGB*poreAO,.84*scanWeight*family);
   }`;
}

export function scannedField(){
 if(!physicalGround)return '';
 return `
    // Road edges and wetland cells are deliberately excluded from
    // plantBed. Treat them independently inside the regional footprint.
    let enlbRange=smoothstep(0.,${materialExtent>500?96:35}.,${materialExtent}.-max(abs(ground.x),abs(ground.y)));
    let unbuilt=enlbRange*strength*(1.-useMask.y)*(1.-whiteStone)*(1.-rockFace)*
       (1.-smoothstep(.03,.42,riverEdge));
    let peatWeight=unbuilt*useMask.x*(1.-smoothstep(.04,.42,roadEdge));
    // The packed road mask represents a 12 m transverse profile. Do
    // not cross into pavement, the graded apron or the runway paint.
    let cutEdge=10.-12.*roadEdge+.5*sod-.29*chips;
    let aggregateWeight=unbuilt*smoothstep(.0,.35,cutEdge)*(1.-smoothstep(.56,1.85,cutEdge));
    let scanWeight=saturate(fieldWeight+farm+peatWeight+aggregateWeight)*
       (1.-smoothstep(.068,.23,footprint));
    if(enlbSurface && scanWeight>.001){
     let metres=uv*2.;
     let metresX=dx*2.;
     let metresY=dy*2.;
     let woody=smoothstep(.24,.68,max(plantBed.y,plants.x)+.27*scatter-.21*sod);
     let clearing=1.-woody;
     // Tie the swath highlights to the cut geometry. The seam of cut
     // stems persists after its individual leaves become subpixel.
     let swathLine=(abs(localStrip.x)+.13*(plantBed.z-.5))/2.8;
     let swathLay=sin(3.141593*swathLine);
     let mownBand=(1.-smoothstep(15.,26.,abs(localStrip.x)))*
       (1.-smoothstep(376.,423.,abs(localStrip.y)))*smoothstep(6.6,8.,abs(localStrip.x))*clearing;
     let ridgeLine=1.-smoothstep(.045,.46,abs(swathLay)+.13*sod);
     let windrow=mownBand*(.23*swathLay+.31*ridgeLine);
     surfaceAlbedo*=1.+scanWeight*windrow;
     structure+=mownBand*(.022*ridgeLine+.013*swathLay);
     // Interpolate within one family. Where two families are equally
     // likely, fall back to the continuously blended M3 substrate. This
     // keeps the two-page budget without hard biome or material seams.
     var lowerPage=${turf};
     var upperPage=${hay};
     var blendTop=0.;
     var family=1.;
     let humidity=saturate(max(surveyDamp,.6*wet+.23*recess)-.29*brokenGround);
     let weathering=smoothstep(.09,.34,1.-surfaceUp+.17*brokenGround+.18*chips);
     let exposedGround=max(weathering,smoothstep(.14,.34,.42*brokenGround-.46*sod+.19*chips+.11*surveyDamp));
     let exposed=exposedGround*(1.-.76*woody);
     let highGround=smoothstep(315.,515.,pos.y);
     let shrub=max(plants.y,highGround*(1.-plants.w));
     let tundra=shrub*(1.-woody);
     let shoulderWeight=(1.-smoothstep(.13,1.38,stripEdge.x+.64*sod+.42*chips+.65*patchesRGB.g))*
       (1.-smoothstep(416.,428.,abs(localStrip.y)))*plantBed.x;
     let gravel=${landscapeMaterials()?'max(gravel83,max(aggregateWeight,shoulderWeight))':'max(aggregateWeight,shoulderWeight)'};
     if(gravel>.14){
      // The continuous scan enters under the loose shoulder stones.
      lowerPage=${grit};
      upperPage=${sand};
      blendTop=saturate(.38+.84*chips-.57*sod);
      family=smoothstep(.14,.33,gravel);
     }else if(peatWeight>.14){
      lowerPage=${peat};
      upperPage=${moss};
      blendTop=smoothstep(-.13,.29,sod-.42*humidity+.47*scatter);
      family=smoothstep(.14,.33,peatWeight);
      grainRoughness-=.14*peatWeight*humidity*family;
     }else if(exposed>.5){
      family=smoothstep(.5,.72,exposed);
      if(weathering>.5){
       lowerPage=${granite};
       upperPage=${lichen};
       blendTop=smoothstep(-.22,.38,moss-.58*weathering+.27*scatter);
      }else{
       lowerPage=${soil};
       upperPage=${mud};
       blendTop=smoothstep(.13,.63,humidity);
      }
      family*=smoothstep(0.,.16,abs(weathering-.5));
     }else if(woody>.5){
      // Forest type is an inference from broad vegetation, hue and
      // elevation. Preserve the photo's spatial colour and canopy shade.
      lowerPage=${duff};
      let deciduous=.83*plantBed.z+.17*greenGround+.42*patchesRGB.g+.15*plants.y+.19*highGround-.15*humidity;
      let mat=.52*sod+.43*scatter+.30*humidity-.18*dryGrass;
      let wetMoss=smoothstep(.08,.31,mat);
      let mixedLeaf=smoothstep(.39,.64,deciduous);
      upperPage=select(${needles},${leaves},mixedLeaf>.5);
      blendTop=.88*smoothstep(0.,.45,abs(mixedLeaf-.5));
      if(wetMoss>.5){
       upperPage=${moss};
       blendTop=.92*(2.*wetMoss-1.);
      }else{
       blendTop*=1.-2.*wetMoss;
      }
      family=smoothstep(.5,.81,woody);
     }else if(tundra>.5){
      lowerPage=${heath};
      upperPage=${lichen};
      blendTop=saturate(.11+.58*highGround+.49*chips-.37*sod);
      family=smoothstep(.5,.77,tundra);
     }else{
      blendTop=smoothstep(-.10,.19,.77*dryGrass+.42*clumpHeight+.34*thatch+
        .18*(1.-greenGround)+.5*cropBed.y-.23*surveyDamp);
      family=1.-smoothstep(.23,.5,max(woody,tundra));
     }
     // End both sides of an ambiguous class at the unmodified parent.
     if(gravel<=.14){
      family*=1.-smoothstep(0.,.14,gravel);
      if(peatWeight<=.14){
       family*=1.-smoothstep(0.,.14,peatWeight);
       if(exposed<=.5){family*=1.-smoothstep(.29,.5,exposed);}
      }
     }
     if(family>.002){
      let underPart=1.-blendTop;
      ${accumulate}
      ${layer('lowerPage','underPart')}
      ${layer('upperPage','blendTop')}
      ${resolve(false)}
     }
`;
}

export function scannedBank(){
 if(!physicalGround)return '';
 return `
    // Follow the cut as well as the river bed. The projection is oblique
    // and locked in world metres to avoid dragging detail with the camera.
    let scanWeight=bankLife*(1.-smoothstep(.08,.25,footprint));
    if(enlbSurface && scanWeight>.001){
     let bankSkew=vec2f(.49,-.68);
     let metres=reach/.14;
     let metresX=reachX/.14;
     let metresY=reachY/.14;
     // Smoothly trade the dry parent cobbles for washed pebbles or
     // moss on the upper bank. Both transitions return through cobbles.
     let wash=damp-turfCap;
     let cap=select(${moss},${pebbles},wash>0.);
     let upperPage=select(${sand},cap,abs(wash)>.5);
     let blendTop=select(fines*(1.-2.*abs(wash)),2.*abs(wash)-1.,abs(wash)>.5);
     let underPart=1.-blendTop;
     let family=1.;
     ${accumulate}
     ${layer(cobble,'underPart')}
     ${layer('upperPage','blendTop')}
     ${resolve(true)}
`;
}
