import {landscapeMaterials,regionalWGSL} from './m83-ground.js';
import {substrateShader} from './terrain-substrate.js';
// Reuse the three colour scans already bound at detailed sites. Elsewhere
// these are the only extra maps, independent of the ENLB land masks.
export const scanSamplers=['field_grass','field_gravel','field_color'];
export const scanDeclarations=scanSamplers.map(name=>
 'var '+name+'Sampler:sampler; var '+name+':texture_2d<f32>;').join('\n');

// The orthophoto sets the colour and field boundaries. Recover structure
// between its texels and the two-metre close scans, without embossing
// photographic shadows. All coordinates are in world metres across rings.
export function terrainGrainShader(detail,ground,materials=false){return `
 var grainRoughness=0.;
 {
  let pos=fragmentInputs.vPositionW;
  let rangeM=length(scene.vEyePosition.xyz-pos);
  let surfaceUp=abs(terrainNormal.y);
  let rockFace=1.-smoothstep(.57,.91,surfaceUp);
  let response=uniforms.forestSun.w*uniforms.runwaySize.w*
    (1.-smoothstep(550.,1600.,rangeM))*(1.-smoothstep(.44,1.55,footprint));
  // Warp before taking derivatives. Bound the slope of the phase shift
  // so it breaks the repeat without folding either projection over.
  var shift=vec2f(0.);
  if(rangeM<1700.){shift=sin(mat2x2f(.072,-.037,.029,.091)*pos.xz)*5.;}
  let fieldUV=mat2x2f(.8,-.6,.6,.8)*(pos.xz+shift)/43.;
  let gx=dpdx(fieldUV);
  let gy=dpdy(fieldUV);
  let stoneUV=mat2x2f(.96,.28,-.28,.96)*(pos.xz-.55*shift.yx)/17.;
  let sx=dpdx(stoneUV);
  let sy=dpdy(stoneUV);
  let px=dpdx(pos);
  let py=dpdy(pos);
  var structure=0.;
  var grainMask=0.;
  if(response>.001 && uniforms.airfieldPhoto<.5){
   let lumaAxis=vec3f(.2126,.7152,.0722);
   let value=dot(surfaceAlbedo,lumaAxis);
   let warmth=surfaceAlbedo.g-.48*surfaceAlbedo.r-.52*surfaceAlbedo.b;
   let vegetation=smoothstep(.002,.045,warmth)*(1.-rockFace);
   // Exclude bright snow, water-like blue and the authored runway cut.
   let dry=1.-smoothstep(.012,.062,surfaceAlbedo.b-surfaceAlbedo.g);
   let stripEdge=abs(localStrip)-uniforms.runwaySize.xy;
   let margin=select(1.,smoothstep(0.,2.,max(stripEdge.x,stripEdge.y)),uniforms.runwaySize.x>0.);
   grainMask=response*dry*(1.-smoothstep(.31,.59,value))*margin;
   // Mean linear luminance measured from the source scans. Modulate
   // the received colour around unity rather than replacing local soil.
   // Alpha stores linear scan displacement, centred on the measured
   // mean of each source. The opaque 1K JPEGs have no displacement.
   let packedGrass=textureDimensions(field_grass,0).x>=2048u;
   var swardColour=vec3f(0.);
   var rootHeight=0.;
   var sod=0.;
   var chips=0.;
   if(rockFace<1.){
    let mat=textureSampleGrad(field_grass,field_grassSampler,fieldUV,gx*.78,gy*.78);
    // Preserve the scan's clover, ochre stems and exposed mineral soil.
    // Remove its mean hue so the underlying imagery controls the season.
    let ratios=mat.rgb*vec3f(6.25,8.4,21.);
    swardColour=clamp(ratios-vec3f(dot(ratios,lumaAxis)),vec3f(-.62),vec3f(.62));
    rootHeight=select(0.,mat.a-.370,packedGrass)*(1.-rockFace);
    sod=clamp(dot(mat.rgb,lumaAxis)/.122-1.+1.4*rootHeight,-.48,.58)*(1.-rockFace);
    let gravel=textureSampleGrad(field_gravel,field_gravelSampler,stoneUV,sx,sy).rgb;
    chips=dot(gravel,lumaAxis)/.402-1.;
   }
   if(rockFace>.001){
    // Crossfade the side projections instead of stretching an aerial
    // texture down a cliff. Keep the scale and mip derivatives paired.
    let side=terrainNormal.xz*terrainNormal.xz;
    let axis=side.x/max(.0001,side.x+side.y);
    let east=textureSampleGrad(field_gravel,field_gravelSampler,pos.zy/58.,px.zy/58.,py.zy/58.);
    let north=textureSampleGrad(field_gravel,field_gravelSampler,pos.xy/58.,px.xy/58.,py.xy/58.);
    chips=mix(chips,dot(mix(north.rgb,east.rgb,axis),lumaAxis)/.402-1.,rockFace);
   }
   chips=clamp(chips,-.56,.51);
   // Let higher tufts win at mixed edges and expose aggregate in
   // gaps. Keep the pure endpoints and remove islands below pixel size.
   let boundary=4.*vegetation*(1.-vegetation);
   let transition=boundary*(1.-smoothstep(.28,1.25,footprint));
   let live=saturate(vegetation+transition*(.72*sod-.42*chips));
   // At flight scale, mix pockets of exposed forest humus and moss
   // on a separate orientation from the turf. Keep tile edges continuous.
   let coverMask=saturate(1.-useMask.x-useMask.y-plants.w);
   let soil=saturate(plants.x+.46*plants.y)*(1.-rockFace)*coverMask;
   let bedMask=soil*(1.-smoothstep(.14,.65,footprint));
   var litterDetail=0.;
   var litterHue=vec3f(0.);
   var bedHeight=0.;
   if(bedMask>.001){
    let bed=textureSampleGrad(field_color,field_colorSampler,stoneUV*1.71,sx*1.34,sy*1.34);
    let rawHeight=select(0.,bed.a-.372,textureDimensions(field_color,0).x>=2048u);
    let intensity=dot(bed.rgb,lumaAxis);
    bedHeight=rawHeight*bedMask;
    litterDetail=clamp(intensity*3.94-1.+1.3*rawHeight,-.65,.91)*bedMask;
    litterHue=clamp(bed.rgb-vec3f(intensity),vec3f(-.09),vec3f(.09))*bedMask;
   }
   let fine=1.-smoothstep(.07,.31,footprint);
   var fibres=0.;
   var thatch=0.;
   var bladeHeight=0.;
   if(fine>.001 && live>.001){
    let eye=scene.vEyePosition.xyz-pos;
    let parallax=eye.xz*(fine*(.105*rootHeight+.017*sod-.018*chips)/max(abs(eye.y),.32*rangeM+.01));
    let tuftUV=stoneUV*3.7+vec2f(.17,.24)+mat2x2f(.96,.28,-.28,.96)*parallax*(3.7/17.);
    let tuft=textureSampleGrad(field_grass,field_grassSampler,tuftUV,sx*2.8,sy*2.8);
    let blade=select(0.,tuft.a-.370,packedGrass);
    let straw=clamp(dot(tuft.rgb,lumaAxis)/.122-1.+1.8*blade,-.6,.83);
    let cover=fine*live*(1.-.63*bedMask);
    bladeHeight=blade*cover;
    fibres=straw*cover;
    thatch=clamp((tuft.r-tuft.g)*5.+.11+.52*straw,-.42,.44)*cover;
   }
   let grain=sod*mix(.64,1.24,live)*(1.-.58*bedMask)+chips*mix(.72,.31,live)+fibres+.94*litterDetail;
   let fleck=live-vegetation;
   // Tussocks and exposed roots grade into a narrow earth layer.
   // Retain the local exposure and hue at both pure endpoints.
   let loam=transition*(1.-smoothstep(.12,.49,abs(live-.5)))*(1.-rockFace);
   let patches=coverMask*(1.-rockFace)*smoothstep(.003,.03,warmth);
   let sward=patches*(swardColour*vec3f(.71,.92,.45)+vec3f(-.095,.11,-.12));
   let tint=sward+litterHue+vec3f(-.16,.095,-.24)*sod*live+vec3f(-.34,.15,-.46)*fleck+
            vec3f(.33,-.12,-.20)*thatch+vec3f(.09,-.06,-.11)*loam;
   // Darken only exposed pockets between sod and grit. No new taps.
   let pocket=transition*saturate(.21-sod-.55*chips);
   surfaceAlbedo*=1.-grainMask*.105*pocket;
   // A shaded rock photograph can carry a second, baked shadow under
   // the dynamic light. Recover the toe only on exposed mineral faces.
   let mineral=rockFace*(1.-smoothstep(.005,.032,warmth))*(1.-smoothstep(.065,.18,value));
   surfaceAlbedo+=grainMask*mineral*vec3f(.034,.033,.031);
   surfaceAlbedo*=vec3f(1.)+grainMask*clamp(vec3f(grain)+tint,vec3f(-.68),vec3f(1.12));
   structure=.061*sod+.026*chips+.012*fibres+.025*fleck+
     .10*rootHeight+.054*bladeHeight+.085*bedHeight;
   grainRoughness=grainMask*(.04*live-.04*rockFace-.095*grain);
   // Break the surface along the actual displaced shoulders. Coarse
   // aggregate emerges through shallow turf on convex, exposed ground.
   // Concavities retain fines and water. Use the scan to resolve the
   // mixed edge inside each triangle without drawing the grid itself.
   let form=fragmentInputs.terrainForm;
   if(form.y>.001){
    let natural=grainMask*coverMask*(1.-max(useMask.z,useMask.w));
    let exposure=smoothstep(.035,.28,1.-surfaceUp);
    // Bare convexities with a large local change of grade expose stone
    // even where the low-resolution elevation field looks almost flat.
    let broken=smoothstep(.49,.93,form.x);
    let weathering=saturate(exposure+(.24+.68*broken)*(1.-.74*vegetation));
    let fracture=.38*chips-.47*sod-.79*rootHeight;
    let rim=smoothstep(.13,.78,form.x+fracture*form.y)*form.y;
    let basin=smoothstep(.05,.76,-form.x-.36*fracture*form.y)*form.y;
    let outcrop=natural*rim*weathering;
    let deposit=natural*basin;
    var aggregate=vec3f(.186,.174,.151)*(1.+chips);
    // The larger tilted ledges need a second scale of fractured faces.
    // Vary the strike relative to the finer pieces of loose scree.
    if(outcrop>.005){
     let slab=textureSampleGrad(field_gravel,field_gravelSampler,fieldUV*1.45,gx*1.45,gy*1.45);
     let facets=clamp(dot(slab.rgb,lumaAxis)/.402-1.,-.62,.57);
     let joint=smoothstep(.04,.26,-facets-.21*chips);
     aggregate*=1.+.66*facets-.41*joint;
     structure+=outcrop*(.22*facets-.15*joint);
    }
    let humus=vec3f(.076,.059,.035)*(1.+.48*chips+.38*litterDetail);
    surfaceAlbedo=mix(surfaceAlbedo,aggregate,.81*outcrop);
    surfaceAlbedo=mix(surfaceAlbedo,humus,.46*deposit*(1.-.65*live));
    surfaceAlbedo*=vec3f(1.)+natural*rim*vec3f(.22,.13,.026)-
      deposit*vec3f(.34,.19,.22);
    structure+=outcrop*(.13*chips-.045*sod)-deposit*(.04-.035*litterDetail);
    grainRoughness-=.18*deposit+.056*outcrop;
   }
   // Cross section in metres. Use the same scans as the adjacent meadow,
   // but let accumulated gravel and damp soil replace the baked imagery.
   let roadEdge=useMask.z;
   let riverEdge=useMask.w;
   if(max(roadEdge,riverEdge)>.001){
    let swardTone=sin(pos.x*.23+sin(pos.z*.24))*cos(pos.z*.17-pos.x*.093);
    let grit=clamp(.47+.46*swardTone+.85*chips-.56*sod,0.,1.);
    let shingle=mix(vec3f(.144,.118,.082),vec3f(.31,.297,.269),grit)*(1.+.81*chips);
    let turf=mix(vec3f(.056,.102,.025),vec3f(.187,.18,.058),saturate(.49+.48*swardTone-.72*sod));
    let reeds=turf*(1.+sod+.67*fibres);
    let silt=vec3f(.069,.052,.028)*(1.+.51*chips+.53*sod);
    let cut=10.-12.*roadEdge+.5*sod-.29*chips;
    let channel=1.-smoothstep(.14,1.48,abs(cut-3.34-.24*swardTone));
    let shoulder=1.-smoothstep(.16,1.56,cut+.42*swardTone);
    let moist=mix(reeds*vec3f(.72,.91,.69),silt,.39+.42*grit);
    let verge=mix(mix(reeds,moist,channel),shingle,shoulder);
    let bars=smoothstep(.27,.71,riverEdge+.23*swardTone+.53*chips-.23*sod);
    let wet=smoothstep(.77,1.,riverEdge);
    let shore=mix(reeds,mix(shingle,silt,wet*.68),bars);
    let toe=grainMask*smoothstep(.01,.42,riverEdge);
    let vergeCover=grainMask*smoothstep(.19,.48,roadEdge);
    surfaceAlbedo=mix(surfaceAlbedo,shore,toe*.91);
    surfaceAlbedo=mix(surfaceAlbedo,verge,vergeCover*.91);
    structure+=toe*(.068*chips-.061*bars)+vergeCover*(.052*sod-.082*channel);
    grainRoughness-=.15*toe*wet+.11*channel*vergeCover;
   }
   ${detail?substrateShader(ground,undefined,materials):landscapeMaterials()?regionalWGSL:''}
   // Fractured bedrock. Stratification follows height on both cliff
   // projections and breaks at faults carried by the gravel scan.
   if(rockFace>.02){
    let strata=dot(pos,vec3f(.31,.74,.29))+2.2*chips+sin(.14*pos.z)+1.86*sin(.17*pos.x-.23*pos.y);
    let seam=smoothstep(.68,.97,sin(strata*2.2))*(1.-smoothstep(.34,1.58,footprint));
    // A steep wall may cover many vertical metres per horizontal
    // texel. Filter against the 3D pixel footprint on that plane.
    let ledge=rockFace*response*(1.-smoothstep(.18,.78,max(length(px),length(py))));
    surfaceAlbedo=mix(surfaceAlbedo,vec3f(.157,.148,.133)*(1.+chips),.28*ledge);
    surfaceAlbedo*=1.+ledge*(.21*chips+.098*sin(strata)-.25*seam);
    structure+=ledge*(.068*chips-.083*seam);
   }
  }
  // Differentiate before applying coverage so masks cannot raise a lip.
  let dh=vec2f(dpdx(structure),dpdy(structure));
  var relief=vec3f(0.);
  if(grainMask>0.){
   let across=cross(py,normalW);
   let jacobian=dot(px,across);
   let tilt=sign(jacobian)*(dh.x*across+dh.y*cross(normalW,px));
   let limit=max(max(abs(jacobian),1e-8),length(tilt)*4.);
   relief=tilt*(grainMask*(1.-.65*rockFace)/limit);
  }
  // Retain the DEM normal as the mean slope. Several layers of rock
  // relief can otherwise turn a shaded slope into isolated sunlit dots.
  let reliefMask=(1.-smoothstep(.73,.98,surfaceUp))*uniforms.runwaySize.w;
  if(reliefMask>0.){
   let ripple=normalW-terrainNormal;
   let resolved=1.-smoothstep(.12,1.2,footprint);
   let attenuation=inverseSqrt(1.+dot(ripple,ripple)*mix(78.,17.,resolved));
   normalW=mix(normalW,terrainNormal+ripple*attenuation,reliefMask);
  }
  if(grainMask>0.||reliefMask>0.){normalW=normalize(normalW-relief);}
 }
`;}
export const terrainGrainWGSL=terrainGrainShader(false);
