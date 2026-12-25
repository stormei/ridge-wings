// WGSL adaptation of @takram/three-clouds clouds.glsl, MIT.
// Copyright (c) 2024 Shota Matsuda. See public/assets/takram-notices.txt.
// The two low layers occupy the same proportions of the forecast column
// as the native 750–1400 m and 1000–2200 m decks. The weather model owns
// the actual local base and ceiling, including across imported fronts.
export const vanillaLayersWGSL=`
 let fullDepth=depth.y;
 base.y+=fullDepth*(250./1450.);
 depth.x=fullDepth*(650./1450.);
 depth.y=fullDepth*(1200./1450.);
`;

// Keep the Takram weather and erosion functions in their native ranges.
// Both upper bands use B because the regional weather map reserves A.
export const vanillaDensityWGSL=`
 let offset=uniforms.wind.xy*.000018;
 let local=textureSampleLevel(localWeather,localWeatherSampler,uvWeather+offset,0.).rgb;
 let body=cloudBody(local.rgbb,h,cover,uniforms.filterWidth);
 if(all(body<=vec4f(minDensity))){return vec2f(0.,-1.);}
 var warped=q;
 let curlWeight=dot(body,max(vec4f(0.),1.-h/.3));
 if(curlWeight>0. && uniforms.rayStep.z<=1.005 && uniforms.march.z>.58){
  let curl=textureSampleLevel(turbulence,turbulenceSampler,uvWeather*20.,curlMip).rgb;
  warped+=(curl*2.-1.)*350.*curlWeight;
 }
 let evolution=-normalize(q+vec3f(0.,6360000.,0.))*length(offset)*20000.;
 let drift=vec3f(uniforms.wind.x,0.,uniforms.wind.y);
 var density=erode(body,shapeAt(warped+evolution+drift*.6),uniforms.amounts);
 if(detail>0. && uniforms.rayStep.x<100. && uniforms.march.z>.28 && any(density>vec4f(0.))){
  let fine=textureSampleLevel(detailVolume,detailVolumeSampler,warped*.006+drift*.00062,0.).r;
  let grain=mix(vec4f(pow(fine,6.)),vec4f(1.-fine),saturate((h-.2)*5.));
  density=mix(density,erode(density*2.,.5,grain*uniforms.detailAmounts),detail);
 }
 density=saturate(density*uniforms.scales*(uniforms.slope*h+uniforms.intercept));
 let sum=dot(density,vec4f(1.));
 return vec2f(sum,dot(density,h)/max(.00001,sum));
`;
