// Reconstruct two bands of diffuse reflectance on the assembled aerial.
// The native sample is already filtered by Babylon. Measure the web-map
// texel pitch from the UV/world differential so both neighbours follow the
// same field across imagery ring changes. Keep the close sky-light detail
// separate. Never pass photograph gradients to normals or shadow visibility.
export const m9PhotoWGSL=`
 #ifdef ALBEDO
 {
  let photo=fragmentInputs.vAlbedoUV+uvOffset;
  let dx=dpdx(photo);
  let dy=dpdy(photo);
  let xyPitch=max(length(dpdx(ground)),length(dpdy(ground)));
  let mapSize=vec2f(textureDimensions(albedoSampler));
  let texelSpan=max(length(dx*mapSize),length(dy*mapSize));
  let pixelsPerM=texelSpan/max(.001,xyPitch);
  let inset=min(photo,1.-photo)-4.*(abs(dx)+abs(dy));
  let usable=min(photo,1.-photo)*mapSize;
  let edgePixels=min(usable.x,usable.y);
  let range9=1./fragmentInputs.position.w;
  let distant=smoothstep(35.,350.,range9);
  // Fade oblique views before the horizon. Keep high-altitude nadir
  // views in range without letting a coarse mip cross an atlas edge.
  let weight9=photoWeight*uniforms.runwaySize.w*(1.-smoothstep(10.,28.,footprint))
    *(1.-smoothstep(9000.,17000.,range9));
  if(weight9>.001 && uniforms.airfieldPhoto<.5 && texelSpan>.00001 && edgePixels>2.){
   let luma=vec3f(.2126,.7152,.0722);
   // Avoid quantized mip selection and native-pixel shimmer. Mip levels
   // grow with projected pixel size at altitude and remain in metres
   // when zoomed in on an over-resolved photograph.
   let fineRadius=max(2.,max(2.65*texelSpan,1.65*pixelsPerM));
   let coarseRadius=max(4.*fineRadius,19.*pixelsPerM);
   let fine9=textureSampleLevel(albedoSampler,albedoSamplerSampler,photo,log2(fineRadius));
   let broad9=textureSampleLevel(albedoSampler,albedoSamplerSampler,photo,log2(coarseRadius));
   #ifdef GAMMAALBEDO
   let original9=toLinearSpaceVec3(albedoTexture.rgb);
   let fineRGB=toLinearSpaceVec3(fine9.rgb);
   let broadRGB=toLinearSpaceVec3(broad9.rgb);
   #else
   let original9=albedoTexture.rgb;
   let fineRGB=fine9.rgb;
   let broadRGB=broad9.rgb;
   #endif
   let centre=dot(original9,luma);
   let average=dot(fineRGB,luma);
   let regional=dot(broadRGB,luma);
   let residual=(centre-average)/max(.06,average);
   let fineEdge=smoothstep(.75,1.85,edgePixels/fineRadius);
   let broadEdge=smoothstep(.75,1.85,edgePixels/coarseRadius);
   let valid9=smoothstep(.94,1.,min(fine9.a,albedoTexture.a))*fineEdge;
   let support=smoothstep(.035,.10,centre)*valid9;
   if(footprint<2.5 && min(inset.x,inset.y)>0. && uniforms.airfieldPhoto<.5){
    shadeDetail=.36*clamp(residual,-.18,.18)*support*photoWeight
      *(1.-smoothstep(.22,.55,abs(residual)))*(1.-smoothstep(.7,2.5,footprint));
   }
   // Reject clipped points, deep baked shadows, high-contrast boundaries,
   // water and mapped stands. The earlier clearing repair remains intact.
   let map9=fragmentInputs.landUse;
   let masked9=max(fragmentInputs.landPlants.x,max(map9.x,map9.w));
   let blue9=smoothstep(.004,.034,original9.b-original9.g);
   let reflectance9=weight9*valid9*(1.-masked9)*(1.-blue9)
     *smoothstep(.018,.075,centre)*(1.-smoothstep(.36,.76,centre));
   let middle=(average-regional)/(.035+regional);
   let broadTrust=broadEdge*smoothstep(.94,1.,broad9.a)*(1.-smoothstep(.35,.9,abs(middle)));
   let fineTrust=1.-smoothstep(.37,.98,abs(residual));
   // A dark outlier often contains cast shade. Reduce the gain there.
   // Scale RGB together to avoid inventing pigment or shifting land cover.
   let fineSignal=clamp(residual,-.22,.34)*fineTrust;
   let broadSignal=clamp(middle,-.26,.38)*broadTrust;
   let detail9=mix(.32,1.14,distant)*fineSignal+mix(.42,.83,distant)*broadSignal;
   let return9=clamp(detail9,-.32,.44)*mix(.42,1.,smoothstep(.028,.113,centre));
   surfaceAlbedo*=1.+reflectance9*return9;
  }
 }
 #endif
`;
