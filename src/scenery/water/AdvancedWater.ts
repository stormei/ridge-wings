import {WATER_UNIFORMS,WATER_ROUGHNESS,WATER_RADIANCE} from './WaterMaterial.ts';
import {LAB_UNTILING} from './LabSampling.ts';

// Independent fine/coarse footprint filtering, with today's shared radiance model.
export const ADVANCED_UNIFORMS='uniform float rwWhitecaps;\n'+WATER_UNIFORMS.replace(
 /vec4 rwWaveSample\(vec2 p\)\{[\s\S]*?\n\}/,
 LAB_UNTILING.replace('uniform sampler2D fjordSlopeNear,fjordSlopeFar;','')+`
 vec4 rwWaveSample(vec2 p){
  vec4 a=fjordUntiledMoments(rwSpectrum,p/rwDomain);
  vec4 b=fjordUntiledMoments(rwSpectrumB,p/rwDomainB+vec2(.37,.13));
  // Modest depth cue in the longer-wave field only. Scale its second moment
  // by gain squared so unresolved energy remains consistent with the slopes.
  b.xy*=1.30;b.zw*=1.69;
  // textureGrad already removes subpixel frequencies independently in the
  // 16 m and 60 m fields. Do not fade the entire band a second time: longer
  // resolved crests must survive after its fine ripples have disappeared.
  // The filtered second moments below transfer lost slopes into roughness.
  vec2 slope=a.xy+b.xy;
  float variance=max(0.,a.z-dot(a.xy,a.xy))+max(0.,b.z-dot(b.xy,b.xy));
  // Stronger chop without enlarging wavelengths or bypassing aerial filtering.
  slope*=1.25;variance*=1.5625;
  return vec4(slope,dot(slope,slope)+variance,0.);
 }`,
);
// Lightweight breaking proxy, not a persistent foam simulation. Foam follows
// wind-advected irregular patches and energetic slopes, with pixel-size fading.
export const ADVANCED_RADIANCE=WATER_RADIANCE.replace('#include <opaque_fragment>',`
 if(rwWhitecaps>0.){
  vec2 foamP=(rwP-vec2(rwTime*.85,rwTime*.09))/vec2(11.,4.);
  float foamNoise=.7*fjordNoise(foamP)+.3*fjordNoise(foamP*2.13+17.);
  float foamPatch=smoothstep(mix(.79,.59,rwWhitecaps),.88,foamNoise);
  float foamCrest=smoothstep(.055,.18,length(rwSpectral.xy)*rwLocalAmplitude);
  float foamResolved=1.-smoothstep(1.,7.,rwFootprint);
  float foamCover=clamp(rwWhitecaps*foamPatch*foamCrest*foamResolved*.7,0.,.55);
  // Weather-lit foam, not emissive white paint; mix removes specular under foam.
  outgoingLight=mix(outgoingLight,totalDiffuse*.65,foamCover);
 }
 #include <opaque_fragment>
`);
export const ADVANCED_ROUGHNESS=WATER_ROUGHNESS.replace(
 / for\(int layer=0;layer<3;layer\+\+\)\{[\s\S]*?\n \}/,
 ' // Lab supplies fine ripple slopes; no extra value-noise overlay.',
);
