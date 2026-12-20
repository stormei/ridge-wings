// Same Web Mercator mosaic and UVs as the base colour. Work on the
// assembled mosaic so the filter can see across internal XYZ boundaries.
export function reconstructPhoto(search){
 const params=new URLSearchParams(search);
 return ['scenery13','scenery12','terrainRealism'].every(k=>params.get(k)!=='0');
}

// For magnified imagery a coarse mip can miss the edge of a field or
// path. Estimate the two local curvatures in the original photographic
// lattice. Limit the correction at strong edges and clipped highlights.
// Use the camera footprint on both axes before branching, so elongation
// at grazing angles cannot turn into poorly filtered horizon detail.
export const photoReconstructionWGSL=reconstructPhoto(globalThis.location?.search)?`
 #ifdef ALBEDO
 let atlasSize=vec2f(textureDimensions(albedoSampler));
 let atlasRadius=max(length(dpdx(photoPixels)),length(dpdy(photoPixels)));
 let atlasInset=min(photoPixels,atlasSize-photoPixels);
 let atlasGuard=smoothstep(3.,12.,min(atlasInset.x,atlasInset.y));
 let photoGate=atlasGuard*photoWeight*uniforms.runwaySize.w*smoothstep(.95,1.,albedoTexture.a)
   *(1.-smoothstep(.85,2.35,atlasRadius))*(1.-smoothstep(1.75,5.,footprint))
   *(1.-smoothstep(1600.,4800.,dist))*(1.-verge);
 if(photoGate>.001){
  let nativeX=vec2f(1.,0.)/atlasSize;
  let nativeY=vec2f(0.,1.)/atlasSize;
  let lumaAxis=vec3f(.2126,.7152,.0722);
  let nativeLOD=max(0.,log2(max(1.,atlasRadius)));
  let westY=dot(textureSampleLevel(albedoSampler,albedoSamplerSampler,detailUV-nativeX,nativeLOD).rgb,lumaAxis);
  let eastY=dot(textureSampleLevel(albedoSampler,albedoSamplerSampler,detailUV+nativeX,nativeLOD).rgb,lumaAxis);
  let northY=dot(textureSampleLevel(albedoSampler,albedoSamplerSampler,detailUV-nativeY,nativeLOD).rgb,lumaAxis);
  let southY=dot(textureSampleLevel(albedoSampler,albedoSamplerSampler,detailUV+nativeY,nativeLOD).rgb,lumaAxis);
  let centreY=dot(albedoTexture.rgb,lumaAxis);
  let photoLow=min(centreY,min(min(westY,eastY),min(northY,southY)));
  let photoHigh=max(centreY,max(max(westY,eastY),max(northY,southY)));
  let photoRange=photoHigh-photoLow;
  let photoMean=.25*(westY+eastY+northY+southY);
  let sourceEdge=(centreY-photoMean)/(.031+photoMean);
  let localContrast=photoRange/(.062+photoHigh);
  let edgeGain=smoothstep(.018,.12,localContrast)*(1.-smoothstep(.56,.93,localContrast));
  let headroom=min(centreY,1.-centreY)/(.028+centreY);
  let contrastGain=clamp(sourceEdge*.95,-.22,.25)*edgeGain*clamp(headroom*2.,0.,1.);
  // Bring back local differences in brightness lost to the two-metre
  // scan, retaining its fine grain and the hue of the lit material.
  let paintedY=dot(surfaceAlbedo,lumaAxis);
  let fibreWeight=scan*naturalSurface*smoothstep(.009,.05,centreY)*(1.-smoothstep(.22,.39,centreY));
  let fibreTone=clamp((centreY-paintedY)/(.08+paintedY),-.43,.48)*.66*fibreWeight;
  surfaceAlbedo*=1.+photoGate*(contrastGain*(1.-.65*recovery)+fibreTone);
 }
 #endif
`:'';

// The survey image contains shadows from earlier buildings and trees.
// Blend in the existing scans at sub-texel distances around settled areas.
// Keep hard runway, snow, mountain faces and distant mosaics untouched.
export const valleyFloorWGSL=reconstructPhoto(globalThis.location?.search)?`
 let yardPoint=mat2x2f(.92,-.392,.392,.92)*ground*.086;
 let yardDx=dpdx(yardPoint);
 let yardDy=dpdy(yardPoint);
 let yardWeight=(1.-smoothstep(165.,460.,dist))*(1.-smoothstep(.13,.7,footprint))*
  (1.-smoothstep(1400.,1600.,max(abs(ground.x),abs(ground.y))))*
  (1.-smoothstep(.045,.23,1.-abs(normalW.y)))*(1.-verge)*
  smoothstep(115.,160.,length(ground-vec2f(244.,244.)))*uniforms.forestSun.w*uniforms.runwaySize.w;
 if(yardWeight>.001){
  let lawnSample=textureSampleGrad(field_grass,field_grassSampler,yardPoint,yardDx,yardDy).rgb;
  let gravelSample=textureSampleGrad(field_gravel,field_gravelSampler,yardPoint*.62,yardDx*.62,yardDy*.62).rgb;
  let yardLuma=vec3f(.2126,.7152,.0722);
  let yardBrightness=dot(surfaceAlbedo,yardLuma);
  let lawn=smoothstep(-.008,.029,surfaceAlbedo.g-.55*surfaceAlbedo.r-.45*surfaceAlbedo.b);
  let yardChips=clamp((dot(gravelSample,yardLuma)-.40)*1.55,-.38,.39);
  let blades=clamp((dot(lawnSample,yardLuma)-.12)*4.2,-.42,.52);
  let pastureTone=mix(vec3f(.11,.119,.065),vec3f(.084,.123,.043),lawn);
  let darkPatch=(1.-smoothstep(.006,.073,yardBrightness))*(1.-naturalSurface);
  let pasture=mix(surfaceAlbedo,pastureTone,.53*darkPatch);
  surfaceAlbedo=mix(surfaceAlbedo,pasture*(1.+mix(yardChips,blades,lawn)),yardWeight);
 }
`:'';
