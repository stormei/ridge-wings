import {atmosphere} from './takram.js';

// The flight visibility control supplies 1.4 / visibility in metres, with
// an extra reduction on exceptionally clear days. Target 5% green-channel
// contrast at that distance at sea level. Use the same clear-air floor as
// the sky lookup, with grey aerosol extinction supplying the remainder.
export function aerosolPerKm(fogDensity){
 if(!(fogDensity>0))return 0;
 const extinction=-Math.log(.05)*1000*fogDensity/1.4;
 return Math.max(atmosphere.mieExtinction.y,extinction-atmosphere.rayleighScattering.y);
}

// No additional samplers. Integrate the two exponential profiles analytically
// along a straight local ray. Takram's default exponential scales are in km⁻¹.
// Use the small-difference limit on a horizontal path, including the horizon.
export function aerialShader(cinematic){
 return `
fn airColumns(h0:f32,h1:f32)->vec2f {
 let slopes=vec2f(${atmosphere.rayleighDensity[1].expScale},${atmosphere.mieDensity[1].expScale});
 let delta=-abs(h1-h0)*slopes;
 let integral=(1.-exp(-delta))/max(delta,vec2f(.001));
 return exp(min(h0,h1)*slopes)*select(integral,1.-.5*delta,delta<vec2f(.001));
}

// air.rgb is the linear horizon radiance, air.w the aerosol coefficient.
// This uses a bounded single-scattering approximation for the directional
// component. At high opacity let diffuse airlight approach the sky colour.
fn sceneryAir(rgb:vec3f,eye:vec3f,p:vec3f,datum:f32,sun:vec3f,air:vec4f)->vec3f {
 if(air.w<=0.){return rgb;}
 let ray=p-eye;
 let d=length(ray);
 let heights=max(vec2f(0.),(vec2f(eye.y,p.y)+datum)*.001);
 let paths=airColumns(heights.x,heights.y)*(.001*d);
 let molecules=paths.x*vec3f(${atmosphere.rayleighScattering.toArray()});
 let aerosol=paths.y*air.w;
 let opticalDepth=molecules+aerosol;
 let transmission=exp(-opticalDepth);
 let mu=clamp(dot(ray,sun)/max(.001,d),-1.,1.);
 let g=${atmosphere.miePhaseFunctionG};
 let molecularPhase=.75*(1.+mu*mu);
 let aerosolPhase=(1.-g*g)*pow(1.+g*g-2.*g*mu,-1.5);
 let share=aerosol/max(vec3f(.00001),opticalDepth);
 let daylight=smoothstep(-.06,.18,sun.y);
 let phase=mix(vec3f(molecularPhase),vec3f(min(4.,aerosolPhase)),share);
 let airlight=air.rgb*(1.+.18*daylight*transmission*(phase-1.));
 ${cinematic?`
 // The old source multiplied blue extinction by blue horizon radiance
 // even on short paths dominated by neutral aerosols. Adapt scattered
 // light locally, preserving the spectral attenuation of the surface.
 let scattered=airlight*(1.-transmission);
 let Y=dot(scattered,vec3f(.2126,.7152,.0722));
 let nearby=(1.-smoothstep(.08,1.28,opticalDepth.y))*daylight;
 let veil=mix(scattered,vec3f(Y),nearby*(.32+.28*share.y));
 // Low angles into the sun retain their forward-scattering bloom.
 // Away from it, keep near hills and tree shadows distinct from far air.
 let forward=smoothstep(.42,.97,mu);
 return rgb*transmission+veil*(1.-mix(.37,.16,forward)*nearby);`:`
 return rgb*transmission+airlight*(1.-transmission);`}
}
`;
}
export const aerialWGSL=aerialShader(false);
