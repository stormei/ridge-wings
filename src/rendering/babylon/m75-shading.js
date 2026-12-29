// Reuse the filtered ground photo and scan. Scatter the residual at field
// scale so directional mowing survives without dominating the approach.
export const clubGround=`
 let localField=(1.-smoothstep(360.,680.,length(delta)))*allow*uniforms.runwaySize.w*
  (1.-smoothstep(610.,1180.,dist))*(1.-smoothstep(1.4,4.,footprint));
 if(localField>.001){
  let fieldPatch=groundNoise(ground*.036+vec2f(coarse,macroGround)*.89);
  let turfMask=max(verge,fieldBand*landingSide)*(1.-land.r);
  let pastureTone=mix(vec3f(.084,.128,.042),vec3f(.194,.17,.076),
    smoothstep(.18,.82,fieldPatch*.68+.32*macroGround));
  let sodLuma=dot(surfaceAlbedo,weights);
  let variety=clamp(sodLuma*6.8,.68,1.31);
  let wild=mix(surfaceAlbedo,pastureTone*(.54+.46*variety),.64*turfMask);
  // Retain the actual apron access tracks and exposed soils. The scan
  // breaks up enlarged pixels while the original aerial colours define use.
  let margin=(1.-turfMask)*(1.-land.r)*(1.-smoothstep(.15,.4,rock))*photoWeight;
  let photoGrain=clamp(dot(originalField,weights)/max(.04,sodLuma),.55,1.55);
  var gravelTone=wild*(.74+.26*photoGrain)*(.89+.22*fieldPatch);
  let gritWeight=margin*(1.-smoothstep(70.,230.,dist))*(1.-smoothstep(.08,.55,footprint));
  if(gritWeight>.001){
   let gravelUV=mat2x2f(.73,.42,-.42,.73);
   let fleck=textureSampleGrad(field_gravel,field_gravelSampler,gravelUV*uv,gravelUV*dx,gravelUV*dy).rgb;
   gravelTone*=1.+gritWeight*clamp((dot(fleck,weights)-.16)*3.,-.39,.44);
  }
  surfaceAlbedo=mix(surfaceAlbedo,mix(wild,mix(gravelTone,originalField,.32),margin),localField);
 }
`;

// A horizon reflection lobe for the tiny panes. No cube-map render or
// per-window probe. PBR lighting still controls the brightness at night.
export const clubGlass=`
 let sight=reflect(-viewDirectionW,normalW);
 let rim=1.-abs(dot(viewDirectionW,normalW));
 let skyline=.105+.044*sin(sight.x*13.+sight.z*6.)+.024*sin(sight.z*35.);
 let skyMix=smoothstep(skyline-.029,skyline+.029,sight.y);
 let reflection=mix(vec3f(.026,.048,.041),vec3f(.32,.46,.59),skyMix);
 surfaceAlbedo=mix(surfaceAlbedo,reflection,.54+.41*rim*rim);
`;
