// Match cloud aerial perspective to terrain fog without moving cloud bases.
// Native-shape gameplay path: colour attenuation only, not the legacy shelf
// opacity removal or finite-distance cutoff below. Preserve nearby detail.
export function cloudAerialBlend(distance,density){
 const x=Math.max(0,Math.min(1,(distance-2000)/6000));
 return x*x*(3-2*x)*(1-Math.exp(-Math.pow(Math.max(0,distance*density),2)));
}
export function blendNativeCloudAtmosphere(source){
 const hook='outputColor = color;';
 if(!source.includes('precision highp float;')||!source.includes(hook))throw Error('Native cloud atmosphere anchors changed');
 return source.replace('precision highp float;',`precision highp float;
uniform vec3 gameplayCloudHorizon;
uniform float gameplayFogDensity;
uniform float gameplayAerialStrength;`)
 .replace(hook,`
 if(frontDepth>0.0){
  float opticalDistance=max(0.0,frontDepth*gameplayFogDensity);
  float aerialBlend=smoothstep(2000.0,8000.0,frontDepth)
    *(1.0-exp(-opticalDistance*opticalDistance))*gameplayAerialStrength;
  color.rgb=mix(color.rgb,gameplayCloudHorizon*color.a,clamp(aerialBlend,0.0,1.0));
 }
 outputColor = color;`);
}

// Work in premultiplied radiance; fade before the finite march boundary.
export function blendGameplayCloudHorizon(source){
 const precision='precision highp float;',hook='outputColor = color;';
 if(!source.includes(precision)||!source.includes(hook))throw new Error('Cloud output changed; review gameplay horizon');
 return source.replace(precision,precision+'\nuniform vec3 gameplayCloudHorizon;\nuniform float gameplayFogDensity;\nuniform float gameplayCloudRange;').replace(hook,`
 if(frontDepth>0.0){
  float opticalDistance=frontDepth*gameplayFogDensity;
  float aerialBlend=min(0.9,1.0-exp(-opticalDistance*opticalDistance));
  color.rgb=mix(color.rgb,gameplayCloudHorizon*color.a,aerialBlend);
  // Suppress the accumulated opaque shelf at long, near-horizontal rays.
  // Planet-space elevation works for banking and reflected cameras alike.
  float elevation=abs(dot(normalize(cameraPosition),rayDirection));
  float distantShelf=(1.0-smoothstep(0.025,0.13,elevation))
    *smoothstep(9000.0,22000.0,frontDepth);
  color*=1.0-0.32*distantShelf;
  color*=1.0-smoothstep(gameplayCloudRange*0.72,gameplayCloudRange,frontDepth);
 }
 outputColor = color;`);
}
