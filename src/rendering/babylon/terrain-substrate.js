// Linear scan channels carry independent, normalized height/luma fields.
// Use the same underlying sample for colour, cavity, slope and roughness.
// The fine projection is near native scale (2.00, 2.00 and 2.14 metres).
// The second projection describes larger patches, not giant leaves.
import {fieldMaterialWGSL,cropMaterialWGSL,detailTap} from './te3-ground.js';
import {scannedField,physicalGround} from './te4-ground.js';
import {landscapeMaterials,openSurfaceWGSL,landscapeWGSL,regionalWGSL} from './m83-ground.js';
import {terrainDetailEnabled,mosaicWGSL} from './terrain-mosaic.js';
export function substrateShader(ground,detail=terrainDetailEnabled,materials=false){
 const field=ground?'field_arm,field_armSampler':'substrate,substrateSampler';
 const atlas=materials&&ground&&detail;
 const landscape=atlas&&physicalGround&&landscapeMaterials();
 return `
   let resolvedGround=1.-smoothstep(.19,.68,footprint);
   let resolvedRange=1.-smoothstep(140.,460.,rangeM);
   let strength=resolvedGround*resolvedRange*uniforms.substrateReady*dry*margin;
   ${landscape?openSurfaceWGSL:''}
   if(strength>.001){

    let patchUV=fieldUV*3.1+vec2f(.67,.71);
    let patchesRGB=${atlas?detailTap('patchUV','gx*3.1','gy*3.1'):`textureSampleGrad(${field},patchUV,gx*3.1,gy*3.1).rgb`}-.5;
    // Filter the small-scale structures independently of the patch field.
    let resolvedFine=1.-smoothstep(.045,.19,footprint);
    var scanRGB=vec3f(0.);
    if(resolvedFine>.001){
     ${ground?`// Reuse the AO read on close tiles. Keep its UV even
     // outside the mask so a material change cannot shift the grain.
     if(soilSample.r<0.){soilSample=${atlas?detailTap('uv','dx','dy'):`textureSampleGrad(${field},uv,dx,dy).rgb`};}`:
     `let soilUV=stoneUV*8.2+vec2f(.27,.15);
     let soilSample=textureSampleGrad(${field},soilUV,sx*8.2,sy*8.2).rgb;`}
     scanRGB=(soilSample-.5)*resolvedFine;
    }
    let brokenGround=patchesRGB.r+.54*scanRGB.r;
    let dryGrass=patchesRGB.g+.38*patchesRGB.r+.52*scanRGB.g;
    let scatter=patchesRGB.b+.70*scanRGB.b;
    let recess=clamp(-form.x,-1.,1.);
    let alongBank=max(roadEdge,riverEdge);
    let greenGround=smoothstep(.001,.026,warmth);
    let foliage=saturate(plants.x+.53*plants.y);
    let mineralCover=saturate(rockFace+alongBank+.64*smoothstep(.10,.72,form.x)*(1.-greenGround));
    let leafCover=saturate(foliage+.34*(1.-greenGround)*smoothstep(.02,.09,value))*(1.-mineralCover);
    let strawCover=saturate(1.-leafCover-mineralCover);
    // Mask the centre of bright snow separately. Maintain the photographed
    // boundary while breaking the graded snow/earth fringe with the scan.
    let whiteStone=smoothstep(.36,.69,value)*(1.-greenGround);
    let naturalGround=strength*(1.-useMask.y)*(1.-.55*plants.w)*(1.-.43*useMask.x);
    let weathered=naturalGround*(1.-whiteStone);
${detail?mosaicWGSL:`    let duff=smoothstep(.02,.38,scatter+.14*recess-.24*dryGrass);
    let straw=smoothstep(-.05,.29,dryGrass-.08*recess-.04*live);
    let crust=smoothstep(.025,.35,brokenGround-.06*recess);
    let wet=saturate(.57*recess+.5*alongBank-.36*brokenGround);
    // Rust and ochre leaves over cool humus, pale grass seed heads and
    // crustose lichen. Keep the aerial image as the low-frequency colour.
    let organic=mix(vec3f(.059,.049,.024),vec3f(.29,.17,.060),duff);
    let hay=mix(vec3f(.045,.088,.024),vec3f(.34,.249,.105),straw);
    let stone=mix(vec3f(.092,.081,.068),vec3f(.29,.294,.205),crust);
    let layer=stone*mineralCover+organic*leafCover+hay*strawCover;
    let pattern=dot(vec3f(brokenGround,scatter,dryGrass),vec3f(mineralCover,leafCover,strawCover));
    let weight=weathered*(.39+.19*strawCover+.23*abs(pattern))*(1.-.56*rockFace);
    let contrast=clamp(.86*pattern-.14*wet,-.46,.52);
    surfaceAlbedo=mix(surfaceAlbedo,layer*clamp(.42+value*3.2,.54,1.5),weight)*(1.+weathered*contrast);
    let melt=whiteStone*(1.-whiteStone)*naturalGround;
    surfaceAlbedo*=1.+melt*clamp(1.4*brokenGround,-.6,.4)+whiteStone*naturalGround*.23*patchesRGB.r;
    structure+=weathered*(.083*pattern+.043*crust*mineralCover-.029*wet);
    grainRoughness+=weathered*(.055*leafCover-.18*wet-.048*crust);`}
    ${atlas?fieldMaterialWGSL+cropMaterialWGSL+scannedField():''}
   }
   ${landscape?landscapeWGSL:landscapeMaterials()?regionalWGSL:''}
`;}
