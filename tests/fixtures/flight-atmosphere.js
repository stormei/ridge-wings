export {cloudDaylight} from '../../src/rendering/clouds/sky-colour.js';

export function shadeCloudVolume(source){
 const direct='vec3 radiance = sunIrradiance * approximateMultipleScattering(opticalDepth, cosTheta);';
 const powder='radiance *= 1.0 - powderScale * exp(-media.extinction * powderExponent);';
 if(!source.includes(direct)||!source.includes(powder))throw new Error('Cloud lighting shader changed');
 // Apply powder to directional light only. Thin forward-lit edges retain
 // transmitted sunlight, and the skylight still illuminates the shaded base.
 return source.replace(powder,'').replace(direct,direct+`
 #ifdef POWDER
 float backlit=smoothstep(.35,.95,cosTheta);
 radiance*=1.-powderScale*(1.-.8*backlit)*exp(-media.extinction*powderExponent);
 #endif`);
}
