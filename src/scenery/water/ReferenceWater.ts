import {ADVANCED_UNIFORMS,ADVANCED_ROUGHNESS,ADVANCED_RADIANCE} from './AdvancedWater.ts';

// Photo-reference variant: preserve the Lab generator, but let broad wind
// streaks and sheltered-looking patches dominate over individual crests.
// These are procedural surface regions, not terrain-derived shelter data.
export const REFERENCE_UNIFORMS=ADVANCED_UNIFORMS.replace(
 'slope*=1.25;variance*=1.5625;', 'slope*=.95;variance*=.9025;',
);
export const REFERENCE_ROUGHNESS=ADVANCED_ROUGHNESS.replace(
 / vec2 rwPatchP=[\s\S]*?(?= rwSlope\+=)/,
 ` vec2 rwPatchP=(rwP-vec2(rwTime*.22,0.))/vec2(850.,300.);
 vec2 rwWarp=vec2(fjordNoise(rwPatchP*.53+12.7),fjordNoise(rwPatchP*.67-8.3))-.5;
 vec2 rwDomainP=rwPatchP+rwWarp*2.1;
 float rwBroad=fjordNoise(rwDomainP);
 float rwSmall=mix(.5,fjordNoise(rwDomainP*3.1+23.1),exp(-pow(rwFootprint/85.,2.)));
 // More frequent wind lanes, with smaller catspaws breaking up calm regions.
 // Keep a modest wind-relative floor rather than near-mirror holes. Neither
 // component is a colour overlay or a camera-distance contrast boost.
 float rwPatch=smoothstep(.34,.62,.65*rwBroad+.35*rwSmall);
 float rwEnergy=rwWind*mix(.30,1.85,rwPatch);
 float rwLocalAmplitude=sqrt(mix(.30,1.85,rwPatch));
`,
).replace('pow(.00008+.018*rwEnergy*rwEnergy+rwLost,.25),.095,.43',
 'pow(.00005+.026*rwEnergy*rwEnergy+rwLost,.25),.085,.43');
export const REFERENCE_RADIANCE=ADVANCED_RADIANCE.replace(
 '1.-.38*rwAerial*smoothstep(.12,.36,roughnessFactor)',
 '1.-.48*rwAerial*smoothstep(.12,.36,roughnessFactor)',
);
