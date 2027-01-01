// Keep the original shader available without a runtime branch or sampler.
export const terrainDetailEnabled=new URLSearchParams(globalThis.location?.search).get('terrainDetail')==='1';

// The 14 m lichen, straw and duff fields form mineral, plant and litter
// colonies. Their fine projections, roots and gravel determine which
// material is exposed at a boundary. All values are linear reflectance.
// The derivative of structure is taken outside the non-uniform branch.
export const mosaicWGSL=`
    let stoneLine=.52*chips+.84*brokenGround+.18*form.x;
    let gravelFraction=smoothstep(-.13,.21,stoneLine-.34*dryGrass+.22*mineralCover);
    let outcropMask=saturate(mineralCover+(.55+.45*gravelFraction)*
      (1.-foliage)*(1.-greenGround)*smoothstep(.025,.24,1.-surfaceUp));
    let moss=smoothstep(-.18,.15,.49*sod+.62*scanRGB.g+.65*patchesRGB.b-.41*chips-.35*recess);
    let litterShare=smoothstep(-.12,.21,scatter-.38*dryGrass+.25*recess+.35*litterDetail);
    let wet=saturate(.59*recess+.68*alongBank-.44*brokenGround-.15*rootHeight);
    // Upright live blades stand above matted, ochre cuttings. On the
    // forest floor the same damp pockets collect litter instead.
    let clumpHeight=.61*dryGrass+.52*bladeHeight+.33*rootHeight+.22*fibres;
    let growth=smoothstep(-.21,.19,.3*sod+.49*patchesRGB.r-.34*clumpHeight+.12*live-.09*recess);
    let turf=mix(vec3f(.238,.170,.071),vec3f(.047,.109,.021),growth);
    let turfLuma=clamp(.95+.55*fibres+.42*clumpHeight+.46*scanRGB.g,.45,1.58);
    let mossBed=mix(vec3f(.045,.040,.021),vec3f(.128,.158,.044),moss);
    let woodBed=mix(mossBed,vec3f(.204,.105,.036),litterShare*.88);
    let facets=mix(vec3f(.097,.082,.063),vec3f(.305,.303,.277),gravelFraction);
    let lichen=moss*(1.-smoothstep(.09,.36,abs(stoneLine)))*(1.-alongBank);
    let bedrock=mix(facets,vec3f(.200,.208,.113),.64*lichen)*(1.+.55*chips);
    let bedding=mix(turf*turfLuma,woodBed*(1.+.62*litterDetail+.35*scatter),leafCover);
    let reflectance=mix(bedding,bedrock,outcropMask);
    let heightField=mix(mix(clumpHeight,scatter+.19*moss,leafCover),
      .63*brokenGround+.17*gravelFraction,outcropMask);
    // Keep mapped exposure. Limit local contrast before differentiating
    // and leave roads, snow, open water and the runway to their own layers.
    let shelter=clamp(.12-.36*heightField+.18*wet,0.,.34);
    let materialWeight=weathered*(.62+.13*strawCover-.16*rockFace);
    let detailColour=reflectance*clamp(.43+3.16*value,.56,1.47)*(1.-shelter);
    surfaceAlbedo=mix(surfaceAlbedo,detailColour,materialWeight);
    // Preserve the source hue and extent on pale stone and snow. Fade
    // from broken edges to fine grain instead of a uniform interior.
    let paleGrain=clamp(.38*brokenGround+.16*chips+.15*scatter,-.19,.19);
    surfaceAlbedo*=1.+weathered*clamp(.79*heightField-.11*wet,-.39,.39)+
      whiteStone*naturalGround*mix(clamp(1.35*brokenGround,-.56,.42),paleGrain,whiteStone);
    structure+=weathered*(.079*heightField+.037*gravelFraction*outcropMask-.021*wet);
    grainRoughness+=weathered*(.058*leafCover-.19*wet-.062*gravelFraction*outcropMask);
`;

// Reuse the native grass and gravel scans on the graded verge. The
// elongated cut pattern follows the strip while the scan stays aligned
// with adjacent ground. Avoid evaluating six independent noise fields.
export const cutStripWGSL=`
   let turfScan=textureSampleGrad(field_grass,field_grassSampler,medium*1.6,mx*1.6,my*1.6);
   let cuts=groundNoise(localStrip*vec2f(.46,.038));
   let worn=groundNoise(localStrip*vec2f(1.25,.21)+cuts*.41);
   let smallScale=1.-smoothstep(.08,.57,footprint);
   let root=clamp((dot(turfScan.rgb,weights)-.122)*4.4,-.42,.53);
   let edgeNoise=.92*(worn-.5)+.72*(cuts-.5)+root*.78;
   let fringe=shoulder+edgeNoise;
   let grassEdge=smoothstep(.25,1.9,fringe);
   let hay=smoothstep(.20,.81,cuts*.52+worn*.29+.19*macroGround+.48*root);
   let lane=sin(1.52*localStrip.x+.55*macroGround+.17*worn);
   let bend=lane*(1.-smoothstep(.19,1.26,footprint));
   let greenTurf=mix(vec3f(.041,.087,.016),vec3f(.194,.180,.066),hay);
   let compressed=greenTurf*(.95+.105*bend+.58*root);
   var gravelTone=vec3f(.177,.143,.092);
   if(grassEdge<1.){
    let grit=textureSampleGrad(field_gravel,field_gravelSampler,uv*.71,dx*.71,dy*.71).rgb;
    gravelTone*=clamp(grit*2.55,vec3f(.53),vec3f(1.71));
   }
   let track=mix(gravelTone,compressed,grassEdge);
   surfaceAlbedo=mix(surfaceAlbedo,track,stripWeight*(.68+.18*smallScale));
   groundHeight+=stripWeight*smallScale*(.024*grassEdge+.023*root+.007*bend);
`;
