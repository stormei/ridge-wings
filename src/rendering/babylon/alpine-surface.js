import {valleyAirFor} from './atmosphere-profile.js';

// Compile alongside the matching M42 geology and M44 lighting variants.
export function alpineSurfaceFor(search){
 return valleyAirFor(search)&&new URLSearchParams(search).get('scenery45')!=='0';
}
export const alpineSurface=alpineSurfaceFor(globalThis.location?.search);

export function alpineDriftsFor(search){
 return alpineSurfaceFor(search)&&new URLSearchParams(search).get('alpineDrifts')!=='0';
}
export const alpineDrifts=alpineDriftsFor(globalThis.location?.search);

// seamUV runs along a persistent WSW to ENE transport axis. Use the
// signed bands before the rock shader folds them into fissures. Instant
// weather changes must not spin settled snow around the world origin.
const driftRetention=`
  let transport=vec2f(.84,-.54);
  let lee=dot(snowSlope.xz,transport);
  let resolved=1.-smoothstep(3.,12.,footprint);
  let drift=snowBands.y*resolved;
  let retention=.09*slopeShelter-.05*snowSlope.z-.14*escarpment+
      .13*lee+.14*drift+.065*snowBands.x;
`;

// Approximate exposed blue ice on high, gently sloping snowfields.
// Broad scour reveals firn. Break narrow seams up with the existing
// chip field and remove them before their width falls below a pixel.
const iceDetail=`
  let firn=smoothstep(1060.,1490.,geoPoint.y)*smoothstep(.46,.74,snowSource)*
      (1.-smoothstep(.12,.32,escarpment));
  let scour=smoothstep(.03,.39,-snowBands.x-.33*drift-.23*lee);
  let split=1.-smoothstep(.012,.072+.012*footprint,abs(drift+.095*chips+.06));
  let seamIce=split*scour*(1.-smoothstep(.9,4.6,footprint));
  let exposedIce=firn*(.44*scour+.56*seamIce);
  let pack=basePack*(1.+.125*drift+.058*chips)*
      (vec3f(1.)-vec3f(.37,.24,.15)*exposedIce);
  // Tilt the snow normal across the drift so relief follows daylight.
  let driftN=normalize(snowSlope+vec3f(.54,0.,.84)*(.18*drift+.075*chips));
`;

// Save the blended photograph and DEM normal before bedrock and scree
// change them. A bright mineral highlight must never grow a snow patch.
export const snowSourceWGSL=`
 let snowSource=min(surfaceAlbedo.r,min(surfaceAlbedo.g,surfaceAlbedo.b));
 let snowSlope=normalW;
`;

export const snowSurfaceWGSL=`
 var snowCover=0.;
 let snowZone=smoothstep(340.,770.,geoPoint.y)*naturalSurface*openRock*
    (1.-smoothstep(2.45,3.4,fragmentInputs.landClass))*uniforms.runwaySize.w*
    (1.-smoothstep(9500.,19000.,dist));
 if(snowSource>.21 && snowZone>.001){
  // Positive curvature shelters drifts. North is -Z. Retreat first on
  // exposed ribs, even if the overhead image spills onto a steep wall.
  ${alpineDrifts?driftRetention:'let retention=.09*slopeShelter-.05*snowSlope.z-.14*escarpment;'}
  let rim=.21*chips+.32*fracture;
  let widthSnow=mix(.077,.22,smoothstep(1.,12.,footprint));
  let deposit=smoothstep(.44-widthSnow,.44+widthSnow,snowSource+retention+rim);
  let hold=(1.-smoothstep(.22,.55,escarpment))*(1.-steepWall);
  let evidence=snowZone*smoothstep(.21,.36,snowSource);
  snowCover=evidence*deposit*hold;
  // Replace mixed pixels at the melt line with local stone or snow.
  // Keep the photographic shading inside the pack and light it once.
  let bed=mix(surfaceAlbedo,min(surfaceAlbedo,vec3f(.24,.235,.23))*(1.+.44*fracture),.74);
  let basePack=vec3f(.96,.986,1.)*clamp(.59+.32*snowSource+.042*chips,.62,.91);
  ${alpineDrifts?iceDetail:'let pack=basePack;'}
  surfaceAlbedo=mix(surfaceAlbedo,mix(bed,pack,deposit*hold),evidence);
  normalW=normalize(mix(normalW,${alpineDrifts?'driftN':'snowSlope'},.76*snowCover));
 }
`;
