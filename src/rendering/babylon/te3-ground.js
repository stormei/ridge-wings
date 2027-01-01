import {scannedBank} from './te4-ground.js';
import {materialExtent} from '../../scenery/bjorli/te3-trial.js';
// Two periodic 1920×2048 planes in one linear texture, with 64 px of
// horizontal wrap per side. The JPEG has exactly half these dimensions.
// Supply pre-wrap derivatives. The square fallback stays unmodified.
export function detailTap(coords,x,y,bank=false){
 const field='field_arm,field_armSampler';
 const page=bank?'.515625':'.015625';
 const atlas='vec2f('+page+'+fract(('+coords+').x)*.46875,('+coords+').y)';
 const uv=bank?atlas:'select('+coords+','+atlas+',enlbAtlas)';
 return 'textureSampleGrad('+field+','+uv+',('+x+')*pageScale,('+y+')*pageScale).rgb';
}

// ENLB M3. Reuse the land mask, survey and two existing scan projections.
// Preserve the clearances of the graded strip even where the DTM response
// is deliberately zero. x = permitted fraction, y = woody, z = broad growth.
export const fieldCoverWGSL=`
  let within=smoothstep(0.,35.,500.-max(abs(ground.x),abs(ground.y)));
  let maintained=(1.-smoothstep(44.,56.,width))*(1.-smoothstep(383.,430.,abs(localStrip.y)));
  let permitted=allow*within*max(maintained,fragmentInputs.surveyRelief.a);
  plantBed=vec3f(permitted,land.r,macroGround);
${materialExtent>500?`
  // Bridge to class coverage before the one-metre survey ends. The
  // local land mask includes hard surfaces and wetland exclusions. Its
  // blue parcel channel fades out with coverage at the 1.6 km edge.
  let regionalDistance=max(abs(ground.x),abs(ground.y));
  let regionalWeight=(1.-within)*smoothstep(0.,96.,${materialExtent}.-regionalDistance);
  if(regionalWeight>0. && dist<460.){
   let mappedGrowth=saturate(max(land.r+land.g,plants.x+plants.y+plants.z));
   let clearBed=saturate(1.-useMask.x-useMask.y)*(1.-smoothstep(.03,.42,max(useMask.z,useMask.w)));
   let regionalBed=regionalWeight*clearBed;
   plantBed.x+=regionalBed*allow*mappedGrowth;
   // The local seasonal noise vanishes outside the airfield. Recover a
   // continuous metre-scale phase from the existing world-space warp.
   plantBed.z=mix(plantBed.z,saturate(.5+(uv.x-ground.x*.5)),regionalWeight);
   cropBed.x=max(cropBed.x,regionalBed*plants.w*(1.-coverage));
  }`:''}
`;

// The meadow across the river is mapped as farmland. The standard
// planting exclusion includes farmland, so carry its safe row coverage
// separately. The blue channel already removes roads and buildings.
// Retain the photographed change from dry stubble to green pasture.
export const cropCoverWGSL=materialExtent>500?`
   cropBed=vec2f(cropWeight*mix(1.,fragmentInputs.surveyRelief.a,
     smoothstep(0.,35.,500.-max(abs(ground.x),abs(ground.y)))),rowTone);
`:`
   cropBed=vec2f(cropWeight*fragmentInputs.surveyRelief.a*
     smoothstep(0.,35.,500.-max(abs(ground.x),abs(ground.y))),rowTone);
`;
export const cropMaterialWGSL=`
    let farm=cropBed.x*strength*(1.-whiteStone)*(1.-rockFace)*
      saturate(1.-useMask.x-useMask.y)*(1.-smoothstep(.04,.47,alongBank));
    if(farm>.001){
     let swath=clamp(3.6*cropBed.y+.25*dryGrass,-.6,.6);
     let streak=clamp(.5*sod+.51*clumpHeight+.35*scanRGB.g-.15*chips,-.48,.56);
     let dryDown=smoothstep(-.12,.26,dryGrass+.26*swath+.18*streak+.15*form.x);
     let cuttings=mix(vec3f(.051,.100,.025),vec3f(.222,.177,.067),dryDown);
     let stubble=mix(cuttings,vec3f(.275,.205,.091),.68*(1.-greenGround));
     let tone=mix(surfaceAlbedo,stubble*clamp(.52+3.1*value,.69,1.46),.52);
     surfaceAlbedo=mix(surfaceAlbedo,tone*(1.+.31*swath+.66*streak),farm);
     structure+=farm*(.048*streak+.029*swath+.012*dryDown);
     grainRoughness+=farm*(.071*dryDown-.11*surveyDamp);
    }
`;

// A ~2.8 m cutter swath, with compressed wheel paths and laid grass along
// its trailing edge. The mowing boundary wanders independently of the
// scan. Filter the wheel marks before the broader change in blade lay.
// Widths, pigment and seasonal growth are visual hypotheses.
export const fieldMaterialWGSL=`
    let fieldWeight=plantBed.x*weathered*(1.-rockFace)*(1.-smoothstep(.03,.42,alongBank))*
      saturate(1.-useMask.x-useMask.y-plants.w);
    if(fieldWeight>.001){
     let trees=smoothstep(.15,.84,max(plantBed.y,foliage)+.36*scatter-.18*sod);
     let lowSpot=saturate(surveyDamp-.48*fragmentInputs.surveyRelief.z+.18*recess);
     let drift=plantBed.z-.5;
     let pasture=localStrip+vec2f(.48*drift+.075*shift.x,.42*shift.y);
     let cut=(1.-trees)*(1.-smoothstep(21.,33.,abs(pasture.x)+14.*drift+1.4*sod))*
        (1.-smoothstep(371.,419.,abs(pasture.y)));
     let lay=cos(pasture.x*1.122);
     let path=abs(fract(pasture.x/2.8+.5)-.5)*2.8;
     let compressed=(1.-smoothstep(.036,.185,abs(path-.81)))*resolvedFine*cut;
     let strawLine=smoothstep(1.04,1.39,path+.15*sod)*cut*(1.-smoothstep(.11,.38,footprint));
     let stalk=clamp(.48*dryGrass+.53*fibres-.32*sod+.43*scanRGB.g,-.7,.7);
     let seed=smoothstep(-.09,.33,stalk+1.38*drift+.20*strawLine-.29*lowSpot-.18*cut);
     let blades=mix(vec3f(.045,.100,.019),vec3f(.135,.192,.047),
       saturate(.48+drift+.71*sod+.38*lowSpot-.27*compressed));
     let meadow=mix(blades,vec3f(.273,.211,.084),seed);
     let hay=meadow*(1.+cut*(.105*lay-.175*compressed)+.14*strawLine);
     // Moss on moist hummocks, dry needles, and openings to humus in
     // between. A common height field drives relief, colour and roughness.
     let hummock=.48*scatter+.46*litterDetail+.64*sod-.24*chips;
     let bryophyte=smoothstep(-.08,.29,hummock+.48*lowSpot-.56*drift);
     let peat=mix(vec3f(.061,.043,.024),vec3f(.202,.115,.046),litterShare);
     let heath=mix(peat,vec3f(.107,.151,.031),bryophyte)*(1.+.46*litterDetail);
     let bareSoil=smoothstep(.22,.49,.41*chips+.57*brokenGround-.52*sod+.13*compressed);
     let growthBed=mix(hay,heath,trees);
     let soilBed=mix(growthBed,vec3f(.132,.095,.057)*(1.+chips),bareSoil);
     let roots=mix(.61*sod+.38*stalk+.18*strawLine-.22*compressed,hummock,trees)-.32*bareSoil;
     let localLight=clamp(.63+2.65*value,.71,1.29)*clamp(1.+roots-.16*lowSpot,.48,1.58);
     surfaceAlbedo=mix(surfaceAlbedo,soilBed*localLight,.74*fieldWeight);
     structure+=fieldWeight*(.043*roots+.015*bryophyte*trees-.009*compressed);
     grainRoughness+=fieldWeight*(.058*seed-.086*compressed-.15*lowSpot);
    }
`;

// Natural mixed river gravel. Project along a fixed oblique axis so
// grade changes cannot drag the scan. A second rotated projection groups
// fragments by deposit. Both samples are confined to the mapped bank.
export const bankMaterialWGSL=`
   let bankLife=bankWeight*zone*(1.-smoothstep(.13,.6,footprint));
   if(bankLife>.001 && enlbAtlas && uniforms.airfieldPhoto<.5){
    let reach=stoneP.xz+stoneP.y*vec2f(.49,-.68);
    let reachX=stoneX.xz+stoneX.y*vec2f(.49,-.68);
    let reachY=stoneY.xz+stoneY.y*vec2f(.49,-.68);
    let bend=mat2x2f(.8,-.6,.6,.8);
    let beds=${detailTap('bend*reach*.71','bend*reachX*.71','bend*reachY*.71',true)}-.5;
    var rocks=vec3f(0.);
    let nearBed=1.-smoothstep(.036,.16,footprint);
    if(nearBed>.001){
     let terrace=reach*2.55+vec2f(.26,-.19)*(outwash-.5);
     rocks=(${detailTap('terrace','reachX*2.66','reachY*2.66',true)}-.5)*nearBed;
    }
    let fines=smoothstep(.16,.82,fineSediment+.41*flecks-.24*joint+.87*beds.g-.46*rocks.r);
    let crust=smoothstep(.29,.79,seam+.34*crack-.58*joint-.32*steep+beds.b+.42*rocks.b);
    let turfCap=crust*(1.-damp)*smoothstep(.16,.86,1.-steep+.25*outwash);
    let russet=mix(vec3f(.085,.055,.033),vec3f(.231,.191,.143),fines);
    let raised=smoothstep(-.12,.18,rocks.r+.65*beds.r-.36*rocks.g);
    let aggregate=mix(vec3f(.101,.092,.083),stone*.49+vec3f(.072,.064,.056),raised);
    let sorted=mix(aggregate,russet,.16+.68*fines);
    let bedding=mix(sorted,vec3f(.099,.141,.043),turfCap);
    let fineHeight=mix(rocks.r,rocks.g,fines);
    let gravelRelief=mix(fineHeight+.47*beds.r,rocks.b+.6*beds.b,turfCap);
    let pores=clamp(.74+.54*crack+.29*flecks-.26*joint+1.28*gravelRelief,.38,1.69);
    let layers=bedding*pores*mix(1.,cobbles,.72-.52*fines);
    surfaceAlbedo=mix(surfaceAlbedo,layers*mix(vec3f(1.),vec3f(.51,.59,.65),damp),.83*bankLife);
    grainRoughness+=bankLife*(.054*turfCap-.18*damp-.105*gravelRelief);
    bedDisplacement=bankLife*(.063*gravelRelief+.021*raised);
    ${scannedBank()}
   }
`;

// Evaluate derivatives in uniform control flow. Use the same tangent
// frame as the ground detail and bound the additional normal tilt.
export const bankNormalWGSL=`
 let bedGradient=sign(det)*(dpdx(bedDisplacement)*r1+dpdy(bedDisplacement)*r2);
 if(bedDisplacement!=0.){
  normalW=normalize(normalW-bedGradient/max(abs(det)+1e-8,3.3*length(bedGradient)));
 }
`;
