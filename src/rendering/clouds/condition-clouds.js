// Preserve Takram's native weather channels, shape erosion and optical profiles.
// Only layer placement and coverage come from the authored soaring conditions.
export function injectConditionCoverage(shader){
 const factor='vec4 factor = 1.0 - coverage * heightScale;';
 const height='weather.heightFraction = remapClamped(vec4(height), minLayerHeights, maxLayerHeights);';
 if(!shader.includes(factor)||!shader.includes(height))throw Error('Condition cloud shader anchors changed');
 return shader.replace('precision highp float;','precision highp float;\nuniform vec4 cloudLayerCoverage;')
  .replace(height,'weather.heightFraction = clamp((vec4(height)-minLayerHeights)/max(maxLayerHeights-minLayerHeights,vec4(0.001)),0.0,1.0);')
  .replace(factor,'vec4 factor = 1.0 - cloudLayerCoverage * heightScale;');
}
export function applyConditionCloudLayers(effect,native,{elevation,base,depth,highBase,highCoverage,midCoverage=0}){
 native.forEach((layer,i)=>effect.cloudLayers[i].copy(layer));
 // Native r/g weather fields describe complementary cloud populations, not
 // two copies of a thermal stamp. Shared base, different native body depths.
 effect.cloudLayers[0].altitude=elevation+base;
 effect.cloudLayers[0].height=Math.max(.001,depth*.55);
 effect.cloudLayers[1].altitude=elevation+base;
 effect.cloudLayers[1].height=Math.max(.001,depth);
 if(depth<=0){effect.cloudLayers[0].densityScale=0;effect.cloudLayers[1].densityScale=0;}
 effect.cloudLayers[2].altitude=elevation+highBase;
 if(highCoverage<=0)effect.cloudLayers[2].densityScale=0;
 // The native alpha weather texture is solid. Reuse the varying blue
 // weather channel for a broad deck, with its own coverage and erosion.
 effect.cloudLayers[3].set({channel:'b',altitude:elevation+3500,height:midCoverage>0?650:0,
  densityScale:midCoverage>0?.04:0,shapeAmount:.8,shapeDetailAmount:.25,
  weatherExponent:1,shapeAlteringBias:.35,coverageFilterWidth:.55,
  densityProfile:{expTerm:0,exponent:0,linearTerm:.2,constantTerm:.6},shadow:midCoverage>0});
}
