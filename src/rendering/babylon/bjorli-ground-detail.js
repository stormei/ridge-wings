// Applied after the M11 local materials, before the residual photograph.
// Use grad samples in divergent control flow. Both axes of the projection
// and the corresponding filter footprint are fixed in world metres.
export const fieldDetail= `
  let rootMat=max(land.r,land.g);
  let greenCover=max(rootMat,smoothstep(.28,.7,grass));
  let lowHeath=1.-smoothstep(.14,.62,abs(fragmentInputs.landClass-2.));
  let mowing=verge*allow*smoothstep(8.,12.,width)*(1.-smoothstep(75.,180.,dist));
  let duff=max(greenCover,lowHeath*.76)*(1.-smoothstep(.18,.41,1.-abs(normalW.y)))*
    naturalSurface*uniforms.runwaySize.w*uniforms.forestSun.w*
    (1.-smoothstep(420.,1320.,dist))*(1.-smoothstep(.68,3.5,footprint))*
    (1.-smoothstep(.22,.42,min(surfaceAlbedo.r,min(surfaceAlbedo.g,surfaceAlbedo.b))));
  let matWeight=max(duff,mowing*uniforms.runwaySize.w*uniforms.forestSun.w);
  if(matWeight>.001){
   // Two incommensurate scales. The broad scan carries tussocks at
   // approach height while the fine scan fades first under minification.
   let mossBasis=mat2x2f(.38,.925,-.925,.38)*.36;
   let fineMat=1.-smoothstep(.06,.48,footprint);
   let tussocks=textureSampleGrad(field_grass,field_grassSampler,mossBasis*medium,mossBasis*mx,mossBasis*my).rgb;
   var fibres=tussocks;
   if(fineMat>.001){
    fibres=textureSampleGrad(field_grass,field_grassSampler,uv*.67,dx*.67,dy*.67).rgb;
   }
   let clump=groundNoise(medium*.68+vec2f(12.,2.));
   let pad=mix(tussocks,fibres,fineMat*(.38+.45*clump));
   let tawny=smoothstep(.26,.75,clump+.28*lowHeath-.21*land.r);
   let matTint=mix(vec3f(.74,.94,.74),vec3f(1.29,1.055,.87),tawny);
   let glint=clamp((dot(pad,weights)-.122)*4.4,-.37,.42);
   let fleck=clamp((pad-vec3f(dot(pad,weights)))*1.6,vec3f(-.16),vec3f(.12));
   surfaceAlbedo*=mix(vec3f(1.),matTint*(1.+glint)+fleck,matWeight);
  }
`;

// A rock face can be almost parallel to either oblique projection in
// brokenStone. Slice a volume instead to keep the shadow texture isotropic.
// The field modulates mineral albedo, leaving dynamic shadows in the BRDF.
export const wallDetail=`
 let rockFill=rockyArea*(.33+.67*shadowRecovery)*(1.-smoothstep(1.5,7.,footprint));
 if(rockFill>.001){
  let stratumP=fragmentInputs.vPositionW*vec3f(.124,.195,.124)+vec3f(.76,-.39,.56)*fracture;
  let stratumStep=vec2f(11.3,-9.7);
  let stratumUV=stratumP.xz+floor(stratumP.y)*stratumStep;
  let grain3D=mix(groundNoise(stratumUV),groundNoise(stratumUV+stratumStep),
    smoothstep(0.,1.,fract(stratumP.y)))-.5;
  // A narrower cross-cut follows sloping bedding planes, breaking up
  // the broad volume without isolating bright circular patches.
  let joint=groundNoise(stratumP.xz*2.37+stratumP.y*vec2f(.43,-.78)+grain3D*1.4);
  let ledge=abs(fract(stratumP.y*.58+stratumP.x*.16+grain3D*.58+joint*.19)-.5);
  let fissure=(1.-smoothstep(.012,.16,ledge))*(1.-smoothstep(.36,1.35,footprint));
  let occludedCrack=smoothstep(-.42,.42,grain3D+.22*chips);
  let quartz=mix(vec3f(.88,.86,.81),vec3f(1.18,1.15,1.11),occludedCrack);
  surfaceAlbedo*=mix(vec3f(1.),quartz*(1.12+.09*grain3D+grit*.58-.22*fissure),rockFill);
 }
`;

// In standard mode soften dark imprints in the mapped western bog using
// a muted minimum peat reflectance. Cinematic uses its own photo filter.
export const bogDetail=`
  let bog=marsh*smoothstep(425.,458.,-localStrip.y)*(1.-smoothstep(760.,980.,-localStrip.y))*
   (1.-smoothstep(175.,305.,width))*(1.-rock)*photoWeight*uniforms.runwaySize.w*
   (1.-smoothstep(900.,1700.,dist));
  if(bog>.001){
   let hummock=groundNoise(medium);
   let peat=vec3f(.046,.052,.031)*(.76+.47*hummock);
   let damp=surfaceAlbedo+.8*max(peat-surfaceAlbedo,vec3f(0.));
   surfaceAlbedo=mix(surfaceAlbedo,damp,bog);
  }
`;
