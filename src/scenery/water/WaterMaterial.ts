import { ShaderChunk } from 'three';

export const WATER_UNIFORMS = `
uniform float rwTime, rwWind, rwDepth;
uniform float rwSkyDetail;
uniform mat4 fjordReflectionVP,fjordReflectionInverseVP;
uniform sampler2D fjordTerrainReflection;
uniform float fjordSeparatedReflection;
uniform vec2 rwWindAxis;
uniform vec3 rwAbsorption, rwScattering, rwSunDirection;
uniform sampler2D rwSpectrum,rwSpectrumB;uniform float rwDomain,rwDomainB;
// Independent random-phase spectra, same wind direction and physical scale.
// Unit summed squared weights avoid doubling expected wave energy.
vec4 rwWaveSample(vec2 p){
 vec2 halfTexel=.5/vec2(textureSize(rwSpectrum,0));
 vec4 a=texture2D(rwSpectrum,p/rwDomain+halfTexel);
 vec4 b=texture2D(rwSpectrumB,p/rwDomainB+.5/vec2(textureSize(rwSpectrumB,0)));
 vec2 weights=vec2(.8,.6);
 vec2 slope=weights.x*a.xy+weights.y*b.xy;
 // Preserve unresolved variance, including when every sample is fully mipped.
 vec2 variance=max(vec2(0.),vec2(a.z-dot(a.xy,a.xy),b.z-dot(b.xy,b.xy)));
 return vec4(slope,dot(slope,slope)+dot(weights*weights,variance),0.);
}
// Analytic value-noise gradient: finite, continuous slopes without sine crests.
vec2 rwGradient(vec2 p){
 vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f);
 float a=fjordHash(i),b=fjordHash(i+vec2(1,0));
 float c=fjordHash(i+vec2(0,1)),d=fjordHash(i+vec2(1,1));
 return vec2(mix(b-a,d-c,u.y)*du.x,mix(c-a,d-b,u.x)*du.y);
}
float rwFresnel(float cosine){
 float c=clamp(cosine,0.,1.),eta=1.333;
 float ct=sqrt(max(0.,1.-(1.-c*c)/(eta*eta)));
 float rs=(c-eta*ct)/(c+eta*ct),rp=(eta*c-ct)/(eta*c+ct);
 return .5*(rs*rs+rp*rp);
}
`;

// FFT macro slopes and unresolved variance, plus independent capillary detail.
export const WATER_ROUGHNESS = `#include <roughnessmap_fragment>
 vec2 rwP=vec2(dot(fjordWorld.xz,rwWindAxis),dot(fjordWorld.xz,vec2(-rwWindAxis.y,rwWindAxis.x)));
 float rwFootprint=max(length(dFdx(rwP)),length(dFdy(rwP)));
 vec2 rwSlope=vec2(0.);float rwLost=0.;
 vec4 rwSpectral=rwWaveSample(rwP);
 // World-anchored, warped wind lanes and smaller catspaws. These modulate
 // slope variance, not painted colour or giant wave displacement.
 vec2 rwPatchP=(rwP-vec2(rwTime*.35,0.))/vec2(1100.,380.);
 vec2 rwWarp=vec2(fjordNoise(rwPatchP*.63+12.7),fjordNoise(rwPatchP*.71-8.3))-.5;
 vec2 rwDomainP=rwPatchP+rwWarp*1.6;
 float rwBroad=fjordNoise(rwDomainP);
 float rwSmall=mix(.5,fjordNoise(rwDomainP*3.7+23.1),exp(-pow(rwFootprint/65.,2.)));
 float rwPatch=smoothstep(.28,.72,.72*rwBroad+.28*rwSmall);
 float rwEnergy=rwWind*mix(.25,1.85,rwPatch);
 float rwLocalAmplitude=sqrt(mix(.25,1.85,rwPatch));
 rwSlope+=rwSpectral.xy*rwLocalAmplitude;
 rwLost+=max(0.,rwSpectral.z-dot(rwSpectral.xy,rwSpectral.xy))*rwLocalAmplitude*rwLocalAmplitude;
 for(int layer=0;layer<3;layer++){
  float scale=layer==0?.65:layer==1?1.73:4.17;
  float angle=float(layer)*1.13;
  mat2 rotation=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
  vec2 q=rotation*(rwP*scale)+vec2(-rwTime*(.3+float(layer)*.17),rwTime*.08)+float(layer)*19.3;
  float resolved=exp(-2.*pow(rwFootprint*scale,2.));
  float amplitude=.035*sqrt(max(0.,rwEnergy))/(1.+float(layer)*.6);
  rwSlope+=transpose(rotation)*rwGradient(q)*amplitude*resolved;
  rwLost+=amplitude*amplitude*(1.-resolved*resolved)*.35;
 }
 vec2 waterSlope=rwWindAxis*rwSlope.x+vec2(-rwWindAxis.y,rwWindAxis.x)*rwSlope.y;
 // Unresolved wind ripples must still broaden the BRDF from flight altitude.
 roughnessFactor=clamp(pow(.00008+.018*rwEnergy*rwEnergy+rwLost,.25),.095,.43);
`;

export const WATER_RADIANCE = `
 vec3 rwN=inverseTransformDirection(normal,viewMatrix);
 float rwCos=max(dot(rwN,normalize(cameraPosition-fjordWorld)),0.);
 float rwF=rwFresnel(rwCos);
 vec3 rwExtinction=rwAbsorption+rwScattering;
 // Beer-Lambert attenuation + a single-scattering approximation. Illumination
 // is the weather-aware Three lighting, not a fixed blue outgoing colour.
 vec3 rwBody=totalDiffuse*(rwScattering/rwExtinction)*(1.-exp(-rwExtinction*rwDepth));
 vec2 rwUv=fjordProjected.xy/max(fjordProjected.w,.00001);
 // Approximate a wave-perturbed reflection ray using captured terrain depth.
 // Reconstruct with the oblique capture matrix, not the cloud projection.
 vec3 rwView=normalize(cameraPosition-fjordWorld);
 vec3 rwFlatRay=reflect(-rwView,vec3(0.,1.,0.));
 vec3 rwWaveRay=reflect(-rwView,rwN);
 float rwCaptureDepth=texture2D(fjordDepth,clamp(rwUv,vec2(.001),vec2(.999))).r;
 float rwRayDistance=100000.;
 if(rwCaptureDepth<.999999){
  vec4 rwHit=fjordReflectionInverseVP*vec4(rwUv*2.-1.,rwCaptureDepth*2.-1.,1.);
  if(abs(rwHit.w)>.000001)rwRayDistance=clamp(dot(rwHit.xyz/rwHit.w-fjordWorld,rwFlatRay),1.,100000.);
 }
 vec4 rwRayProjection=fjordReflectionVP*vec4(fjordWorld+rwWaveRay*rwRayDistance,1.);
 if(rwRayProjection.w>.00001&&rwWaveRay.y>0.){
  vec2 rwRayUv=rwRayProjection.xy/rwRayProjection.w*.5+.5;
  // Bound missing-geometry excursions; this is a single-depth reprojection,
  // not a ray trace. Fade smoothly back rather than stretching edge texels.
  float rwShift=length(rwRayUv-rwUv);
  float rwRayConfidence=(1.-smoothstep(.04,.12,rwShift))*smoothstep(0.,.03,rwWaveRay.y);
  rwUv=mix(rwUv,rwRayUv,rwRayConfidence);
 }
 vec2 rwSize=vec2(textureSize(fjordReflection,0));
 float rwPixels=max(length(dFdx(rwUv)*rwSize),length(dFdy(rwUv)*rwSize));
 float rwLod=clamp(log2(max(1.,max(rwPixels,roughnessFactor*roughnessFactor*rwSize.x*.30))),0.,5.);
 vec3 rwReflected=textureLod(fjordReflection,clamp(rwUv,vec2(.001),vec2(.999)),rwLod).rgb;
 // Separate coverage from radiance before filtering. Both pyramids have the
 // same footprint: subtracting premultiplied terrain recovers the sky portion
 // without another sky render. Never divide a nearly empty layer by its alpha.
 if(fjordSeparatedReflection>.5){
  vec2 edgeUv=clamp(rwUv,vec2(.001),vec2(.999));
  vec4 terrainLayer=textureLod(fjordTerrainReflection,edgeUv,rwLod);
  float coverage=clamp(terrainLayer.a,0.,1.);
  if(coverage>.01&&coverage<.99){
   vec3 terrainColour=terrainLayer.rgb/coverage;
   vec3 skyColour=max(vec3(0.),rwReflected-terrainLayer.rgb)/(1.-coverage);
   // Coverage follows exactly the same perturbed ray and roughness footprint
   // as radiance. A sharper mask here creates the pasted-on mountain outline.
   float localCoverage=coverage;
   float separationConfidence=smoothstep(.01,.05,coverage)*(1.-smoothstep(.95,.99,coverage));
   rwReflected=mix(rwReflected,mix(skyColour,terrainColour,clamp(localCoverage,0.,1.)),separationConfidence);
  }
 }
 // Experimental high-frequency sky response. Use the existing sky probe,
 // comparing wave-normal and flat-normal radiance at identical roughness.
 // The common sky brightness cancels; do not add a second environment light.
 #ifdef USE_ENVMAP
 if(rwSkyDetail>.5){
  vec3 rwFlatNormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));
  vec3 rwSkyWave=getIBLRadiance(geometryViewDir,normal,roughnessFactor);
  vec3 rwSkyFlat=getIBLRadiance(geometryViewDir,rwFlatNormal,roughnessFactor);
  vec3 rwLuma=vec3(.2126,.7152,.0722);
  float rwSkyBase=max(.02,dot(rwSkyFlat,rwLuma));
  float rwSkyContrast=clamp(dot(rwSkyWave-rwSkyFlat,rwLuma)/rwSkyBase,-.18,.18);
  // Only sky-covered pixels; never recolour terrain or duplicate solar glare.
  float rwSkyCoverage=1.-textureLod(fjordTerrainReflection,clamp(rwUv,vec2(.001),vec2(.999)),rwLod).a;
  float rwAwayFromSun=1.-smoothstep(.88,.97,dot(rwWaveRay,normalize(rwSunDirection)));
  float rwSkyResolved=1.-smoothstep(2.,8.,rwFootprint);
  rwReflected*=1.+rwSkyContrast*rwSkyCoverage*fjordSeparatedReflection*rwAwayFromSun*rwSkyResolved;
 }
 #endif
 vec2 rwEdge=min(rwUv,1.-rwUv);
 float rwValid=step(.00001,fjordProjected.w)*smoothstep(.005,.06,min(rwEdge.x,rwEdge.y));
 // Bounded aerial coherence correction for a single planar capture (not a
 // full angular convolution). Calm patches and grazing reflections survive;
 // wind-roughened patches reveal more dark body colour when viewed downward.
 float rwAerial=smoothstep(.12,.75,rwCos);
 float rwCoherence=1.-.38*rwAerial*smoothstep(.12,.36,roughnessFactor);
 outgoingLight=rwBody*(1.-rwF)+reflectedLight.directSpecular
  +mix(reflectedLight.indirectSpecular,rwReflected*rwF,rwValid)*rwCoherence;
 #include <opaque_fragment>
`;

/** Preserve diffuse fill but allow only the actual sun to make a direct glint. */
export function sunOnlySpecularChunk(): string {
  return ShaderChunk.lights_fragment_begin.replaceAll(
    'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
    `{ vec3 rwBefore=reflectedLight.directSpecular;
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
      float rwSolar=step(.995,dot(directLight.direction,normalize(mat3(viewMatrix)*rwSunDirection)));
      if(rwSolar>.5){
        // A bounded two-scale sun BRDF: retain the broad lobe, redistribute
        // a small fraction into moving, resolved capillary facets. Not
        // emissive white speckles or a second light source.
        vec2 rwGlintQ=(rwP-vec2(rwTime*.72,rwTime*.11))*.45;
        vec2 rwGlintSlope=(rwGradient(rwGlintQ)+.45*rwGradient(rwGlintQ*1.91+17.3))*.055*sqrt(max(0.,rwEnergy));
        vec2 rwGlintWorld=rwWindAxis*rwGlintSlope.x+vec2(-rwWindAxis.y,rwWindAxis.x)*rwGlintSlope.y;
        vec3 rwGlintNormal=normalize(geometryNormal+mat3(viewMatrix)*vec3(-rwGlintWorld.x,0.,-rwGlintWorld.y));
        vec3 rwGlintDx=dFdx(rwGlintNormal),rwGlintDy=dFdy(rwGlintNormal);
        float rwGlintVariance=.25*(dot(rwGlintDx,rwGlintDx)+dot(rwGlintDy,rwGlintDy));
        PhysicalMaterial rwGlintMaterial=material;
        // Finite minimum width approximates the solar disc; derivative
        // variance broadens subpixel glints instead of letting them alias.
        rwGlintMaterial.roughness=clamp(pow(pow(max(.07,material.roughness*.48),4.)+rwGlintVariance,.25),.07,material.roughness);
        ReflectedLight rwGlintLight=ReflectedLight(vec3(0.),vec3(0.),vec3(0.),vec3(0.));
        RE_Direct(directLight,geometryPosition,rwGlintNormal,geometryViewDir,geometryClearcoatNormal,rwGlintMaterial,rwGlintLight);
        float rwGlintWeight=.22*(1.-smoothstep(1.,5.,rwFootprint))*smoothstep(0.,.08,rwEnergy);
        reflectedLight.directSpecular=rwBefore+mix(reflectedLight.directSpecular-rwBefore,rwGlintLight.directSpecular,rwGlintWeight);
        // Finite-facet occupancy approximation: clustered flashes separated
        // by darker gaps, anchored in world space and advected continuously.
        // Symmetric noise + symmetric thresholds give a statistical mean of
        // one, redistributing the solar highlight instead of boosting it.
        vec2 rwClusterP=(rwP-vec2(rwTime*.72,rwTime*.11))/vec2(4.7,2.9);
        float rwClusterNoise=.68*fjordNoise(rwClusterP)+.32*fjordNoise(rwClusterP*1.79+vec2(31.7,8.3));
        float rwClusterSignal=2.*smoothstep(.28,.72,rwClusterNoise)-1.;
        // Estimate the full pixel footprint in the cluster domain. Fade to
        // the averaged BRDF before the small clusters become undersampled.
        float rwClusterFootprint=max(length(dFdx(rwClusterP)),length(dFdy(rwClusterP)))*1.79;
        float rwClusterResolved=1.-smoothstep(.25,1.,rwClusterFootprint);
        float rwClusterGain=1.+.75*rwClusterSignal*rwClusterResolved*smoothstep(0.,.08,rwEnergy);
        reflectedLight.directSpecular=rwBefore+(reflectedLight.directSpecular-rwBefore)*rwClusterGain;
      }
      reflectedLight.directSpecular=mix(rwBefore,reflectedLight.directSpecular,rwSolar);
    }`,
  );
}
