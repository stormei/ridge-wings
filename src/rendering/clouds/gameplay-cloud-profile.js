// Based on Takram CloudLayer defaults and the documented custom-layer example:
// https://github.com/takram-design-engineering/three-geospatial/tree/main/packages/clouds
// One cumulus body avoids independently shaped base/tower shelves. Quality
// affects sampling elsewhere, never the cloud species or condensation height.
export function applyGameplayCloudProfile(effect,{elevation,base,depth,activity,highActivity,highBase,highCoverage,midCoverage=0}){
 // Match the installed Takram texture scales and native layer morphology.
 // Thermal gating controls formation, without replacing native weather noise.
 effect.localWeatherRepeat.setScalar(100);
 effect.shapeRepeat.setScalar(.0003);
 effect.shapeDetailRepeat.setScalar(.006);
 effect.powderScale=.8;
 effect.powderExponent=150;
 effect.scatterAnisotropy1=.7;
 effect.scatterAnisotropy2=-.2;
 effect.scatterAnisotropyMix=.5;
 effect.skyLightScale=.95;
 effect.groundBounceScale=.35;
 effect.cloudLayers[0].set({channel:'r',altitude:elevation+base,height:depth,
  densityScale:depth>0?.2*activity:0,shapeAmount:1,shapeDetailAmount:1,
  weatherExponent:.65,shapeAlteringBias:.35,coverageFilterWidth:.6,
  densityProfile:{expTerm:0,exponent:0,linearTerm:.75,constantTerm:.25},shadow:true});
 // Coverage data does not specify layer altitude. This is explicitly an
 // estimated mid-level deck, independent of surface thermals and high cirrus.
 effect.cloudLayers[1].set({channel:'g',altitude:elevation+3500,height:midCoverage>0?650:0,
  densityScale:midCoverage>0?.04:0,shapeAmount:1,shapeDetailAmount:1,
  weatherExponent:1,shapeAlteringBias:.35,coverageFilterWidth:.6,
  densityProfile:{expTerm:0,exponent:0,linearTerm:.75,constantTerm:.25},shadow:midCoverage>0});
 effect.cloudLayers[2].set({channel:'b',altitude:elevation+highBase,height:450,
  densityScale:highCoverage>0&&highActivity>0?.003:0,shapeAmount:.4,shapeDetailAmount:0,
  weatherExponent:1,shapeAlteringBias:.35,coverageFilterWidth:.5,
  densityProfile:{expTerm:0,exponent:0,linearTerm:.75,constantTerm:.25},shadow:false});
 effect.cloudLayers[3].set({height:0,densityScale:0,shadow:false});
}
