import {Color,PlaneGeometry} from 'three';
import {SkyMaterial} from '@takram/three-atmosphere';
import {directionalHorizonGLSL} from '../rendering/clouds/sky-colour.js';
import {solarRadianceGLSL} from '../rendering/clouds/sun-glare.js';

// Use the clouds' already-computed Bruneton tables in scene-linear HDR.
// The same material also receives cube cameras during sky reflection captures.
export function installScatteringSky(sky,reflectionSky,textures,worldToECEF,correctAltitude,flightVisibility=null){
 const fallback=sky.material;
 const material=new SkyMaterial({...textures,correctAltitude,sun:false,moon:false,ground:true,groundAlbedo:new Color(0x424935)});
 material.worldToECEFMatrix.copy(worldToECEF);
 material.uniforms.sunDirection=fallback.uniforms.uSun;
 for(const name of ['uSun','uHorizon','uWarmHorizon','uGolden'])material.uniforms[name]=fallback.uniforms[name];
 if(flightVisibility)material.uniforms.flightVisibilityKm=flightVisibility;
 material.fragmentShader=material.fragmentShader.replace('void main() {',`
 ${flightVisibility?'uniform float flightVisibilityKm;':''}
 uniform vec3 uSun,uHorizon,uWarmHorizon;
 uniform float uGolden;
 void main() {`).replace('outputColor.a = 1.0;',`
 vec3 d=rayDirection;
 ${directionalHorizonGLSL}
 // Join distant terrain fog along the skyline; keep the angular scattering
 // and altitude-dependent colour above it. Cap solar radiance separately
 // so a tiny disc cannot dominate the aircraft reflection prefilter.
 vec3 sky=max(outputColor.rgb,vec3(0.))*10.;
 float horizonBand=1.-smoothstep(.0,.085,abs(d.y));
 ${flightVisibility?`
 // Aerosols concentrate in the valley boundary layer. The cockpit sees a
 // wider, paler band on a hazy day and a clearer upper dome above the valley.
 float heightM=max(0.,(length(vCameraPosition)-ATMOSPHERE.bottom_radius)/METER_TO_LENGTH_UNIT);
 float aerosol=(1.-smoothstep(10.,100.,flightVisibilityKm))*exp(-heightM/2400.);
 float lowSky=1.-smoothstep(.025,.42,abs(d.y));
 // In exceptionally clear air, retain blue away from the bright solar aureole.
 float clearAir=smoothstep(105.,145.,flightVisibilityKm);
 // At altitude the visible skyline lies below eye level. Let the native
 // directional scattering carry most of the colour above that skyline.
 float dip=sqrt(2.*heightM/6371000.);
 float elevation=dot(normalize(vCameraPosition),d);
 float aboveSkyline=elevation+dip;
 float transition=exp(-max(0.,aboveSkyline)*30.);
 float clearBlend=mix(.30*transition,1.,1.-smoothstep(-.024,.0,aboveSkyline));
 horizonBand=mix(horizonBand,clearBlend,clearAir);
 float clearDome=clearAir*smoothstep(.018,.32,d.y)
                *(1.-smoothstep(.70,.97,dot(d,uSun)));
 sky*=mix(vec3(1.),vec3(.87,.95,1.),clearDome);
 horizonBand+=aerosol*.65*lowSky*(1.-horizonBand);
 `:''}
 sky=mix(sky,horizon,horizonBand);
 ${solarRadianceGLSL}
 outputColor=vec4(sky,1.);
 `);
 // SkyMaterial reconstructs a ray from clip-space xy on every camera.
 const quad=new PlaneGeometry(2,2);
 sky.geometry.dispose();fallback.dispose();
 for(const mesh of [sky,reflectionSky]){
  mesh.geometry=quad;mesh.material=material;mesh.frustumCulled=false;
 }
}

export {cloudDaylight} from '../rendering/clouds/sky-colour.js';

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
