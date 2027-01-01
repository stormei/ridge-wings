// The detailed ground material already occupies the 16 fragment texture
// slots. Fetch the survey once per in-bounds vertex, using one interpolator.
export const surveyFragmentDeclaration='\nvarying surveyRelief: vec4f;\n';
export const surveyVertexDeclarations=surveyFragmentDeclaration+
 'var field_surveySampler:sampler; var field_survey:texture_2d<f32>;\n';

// A metre per cell, +X east and +Z south, first centre (-499.5,-499.5).
// Premultiply before interpolation so excluded and missing vertices have
// no influence on the slope or wetness of their neighbours.
export const surveyVertexSample=`
 vertexOutputs.surveyRelief=vec4f(0.);
 if(all(abs(worldPos.xz)<vec2f(500.))){
  let surveyUV=worldPos.xz*.001+.5;
  let data=textureSampleLevel(field_survey,field_surveySampler,surveyUV,0.);
  let signedRelief=(data.rgb*255.-128.)/127.;
  vertexOutputs.surveyRelief=vec4f(signedRelief,1.)*data.a;
 }
`;

// Blend *towards* the measured normal before small-scale bump mapping.
// Adding the measured grade would double the slope already in the DEM.
// A depression on gentle ground suggests moisture retention. The response
// is a material heuristic and carries no water level or collision height.
export const surveyGroundWGSL=`
  let survey=fragmentInputs.surveyRelief;
  if(survey.a>.001 && uniforms.airfieldPhoto<.5){
   let border=500.-max(abs(ground.x),abs(ground.y));
   let coverageM=smoothstep(0.,35.,border)*(1.-smoothstep(.6,2.,footprint));
   let valid=survey.a*coverageM*naturalSurface*(1.-useMask.y)*uniforms.runwaySize.w;
   let profile=survey.xyz/survey.a;
   let up=normalize(vec3f(-profile.x,1.,-profile.y));
   normalW=normalize(mix(normalW,up,.52*valid));
   let basin=smoothstep(.08,.40,-profile.z)*smoothstep(.92,.99,up.y);
   surveyDamp=valid*basin*(1.-.55*land.r);
   surfaceAlbedo*=1.-surveyDamp*vec3f(.19,.12,.14);
  }
`;
