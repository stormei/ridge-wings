import {m74,m76,m77} from '../../scenery/bjorli/field-features.js';
import {m74 as bjorliLight} from '../../scenery/bjorli/m74-profile.js';
import {valleyDaylight,soaringDaylight,cloudDepthLight,summerSky} from './soaring-daylight.js';
import {regionalLight,norwegianDaylight,regionalScattering,mountainStructure,valleyAirEnabled} from './atmosphere-profile.js';
import {atmosphere} from './atmosphere-probe.js';

// The flight visibility control supplies 1.4 / visibility in metres, with
// an extra reduction on exceptionally clear days. Target 5% green-channel
// contrast at that distance at sea level. Use the same clear-air floor as
// the sky lookup, with grey aerosol extinction supplying the remainder.
export function aerosolPerKm(fogDensity){
 if(!(fogDensity>0))return 0;
 const extinction=-Math.log(.05)*1000*fogDensity/1.4;
 return Math.max(atmosphere.mieExtinction.y,extinction-atmosphere.rayleighScattering.y);
}

export function scenery19(search=globalThis.location?.search){
 return new URLSearchParams(search).get('scenery19')!=='0';
}

// Shorter aerosol mixing height when the sun is low. A second, shallow
// population represents haze retained in the valley. Both populations
// share the visibility budget at sea level. Heights and scales are in km.
const shallowScale=-1/.38;
// The straight path integral uses the horizontal limit for level rays.
export function aerialShader(cinematic,layered=scenery19(),regional=regionalLight,calibrated=norwegianDaylight,depth=regionalScattering){
 const vector=layered?'vec3f':'vec2f';
 return `
fn airColumns(h0:f32,h1:f32)->${vector} {
 let slopes=${vector}(${atmosphere.rayleighDensity[1].expScale},${atmosphere.mieDensity[1].expScale}${layered?','+shallowScale:''});
 let delta=-abs(h1-h0)*slopes;
 let integral=(1.-exp(-delta))/max(delta,${vector}(.001));
 return exp(min(h0,h1)*slopes)*select(integral,1.-.5*delta,delta<${vector}(.001));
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
 let molecules=paths.x*vec3f(${atmosphere.rayleighScattering.asArray()});
 ${layered?`
 let lowSun=1.-smoothstep(.02,.42,sun.y);
 let pool=.25+.32*lowSun;
 let aerosol=mix(paths.y,paths.z,pool)*air.w;`:'let aerosol=paths.y*air.w;'}
 ${m74?`// Concentrate a little more haze low in the valley. Redistribute
 // only the mid-distance column, preserving cockpit and horizon contrast.
 let basinPath=(1.-smoothstep(.65,1.95,.5*(heights.x+heights.y)))*
  smoothstep(900.,5400.,d)*(1.-smoothstep(15000.,38000.,d));
 ${m76?`// Clearer upper slopes above the low valley aerosol layer.
 let upper=smoothstep(.8,1.85,heights.y)*smoothstep(2400.,10500.,d)*(1.-smoothstep(24000.,44000.,d));
 let opticalDepth=molecules+aerosol*(1.+.31*basinPath-.16*upper);`:
 'let opticalDepth=molecules+aerosol*(1.+.19*basinPath);'}`:
 'let opticalDepth=molecules+aerosol;'}
 let mu=clamp(dot(ray,sun)/max(.001,d),-1.,1.);
 ${bjorliLight&&layered?`// A shallow, sunlit layer over the Rauma. Scale with visibility
 // and fade above the valley and before the distant sky blend.
 let valleyColumn=smoothstep(110.,1690.,d)*(1.-smoothstep(7500.,26000.,d))*
  (1.-smoothstep(.74,1.83,.5*(heights.x+heights.y)))*smoothstep(.0,.19,sun.y);
 let nearSun=smoothstep(.54,.99,mu);
 let extraMist=valleyColumn*min(.12,aerosol*(.49+.37*lowSun));
 let transmission=exp(-opticalDepth-extraMist);`:'let transmission=exp(-opticalDepth);'}
 let g=${atmosphere.miePhaseFunctionG};
 let molecularPhase=.75*(1.+mu*mu);
 let aerosolPhase=(1.-g*g)*pow(1.+g*g-2.*g*mu,-1.5);
 let share=aerosol/max(vec3f(.00001),opticalDepth);
 let daylight=smoothstep(-.06,.18,sun.y);
 let phase=mix(vec3f(molecularPhase),vec3f(min(4.,aerosolPhase)),share);
 ${layered?`
 // Keep the foreland clear. At middle distances, cooler molecular
 // scattering separates ridges while the forward lobe brightens the
 // aerosol-rich air beneath them. As opacity rises converge on the sky.
 let forward=smoothstep(.42,.97,mu);
 let sunward=forward*daylight;
 let nearAir=(1.-smoothstep(.07,1.3,opticalDepth.y))*daylight;
 let directional=(phase-1.)*transmission*daylight;
 let sunset=lowSun*sunward*sunward;
 let warmth=vec3f(1.32,.96,.69);
 let spectrum=mix(vec3f(.86,.985,1.10),warmth,sunset);
 let scatterTint=mix(vec3f(1.),spectrum,nearAir*(1.-.48*share.y));
 // Same horizontal colour as the M19 sky, including reflections.
 let facing=max(0.,dot(normalize(ray.xz+vec2f(.00001)),normalize(sun.xz+vec2f(.00001))));
 let golden=smoothstep(-.055,.12,sun.y)*(1.-smoothstep(.02,.38,sun.y));
 let horizon=mix(air.rgb,vec3f(.6654,.2542,.1221),golden*.58*facing*facing*facing);
 var airlight=horizon*scatterTint*(1.+.24*directional);
 ${bjorliLight?`// Cool sky fill on shaded slopes and warm forward scattering
 // through low, backlit air. Retain contrast at the nearest bank.
 let sunMist=nearSun*(.29+.71*lowSun);
 airlight*=mix(vec3f(1.),mix(vec3f(.88,1.02,1.17),vec3f(1.55,1.22,.92),sunMist),
  valleyColumn*nearAir);`:''}
 ${m77?`let valley77=(1.-smoothstep(.55,2.3,.5*(heights.x+heights.y)))*nearAir*smoothstep(1600.,9200.,d);
 airlight*=mix(vec3f(1.),mix(vec3f(.83,.97,1.16),warmth,sunward*(.38+.62*lowSun)),valley77*.72);`:''}
 let scattered=airlight*(1.-transmission);
 let Y=dot(scattered,vec3f(.2126,.7152,.0722));
 let veil=mix(scattered,vec3f(Y),nearAir*(.26+.29*share.y)*(1.-.5*sunset));
 ${regional?`// Longer sightlines from above the valley resolve cooler ridge
 // layers. Leave close vegetation and the opaque horizon unchanged.
 let ridge=smoothstep(1800.,14500.,d)*(1.-forward)*(1.-lowSun);
 ${calibrated?`// Reduce the diffuse veil on clear paths above the aerosol layer.
 // Retain the forward lobe and the distant blue ridge separation.
 let clarity=(1.-share.y)*(1.-forward)*(1.-lowSun)*smoothstep(.35,1.85,.5*(heights.x+heights.y));
 let nearWeight=mix(.44,.18,forward)-.26*ridge+.33*clarity*(1.-smoothstep(6000.,22000.,d));`:
 `let nearWeight=mix(.44,.18,forward)-.26*ridge;`}
 ${calibrated&&depth?`// Resolve successive ridges by the column between the eye and the
 // receiver. Keep the first 1.8 km and opaque haze at their original
 // response. A low sightline retains more aerosol than a summit view.
 let layers=nearAir*smoothstep(1800.,9500.,d);
 let valley=1.-smoothstep(.45,2.25,.5*(heights.x+heights.y));
 let separation=smoothstep(.055,.38,opticalDepth.y);
 ${mountainStructure?`// Preserve contrast on clear high sightlines, with more airlight
 // in low passes as the aerosol column thickens. The existing layers
 // weight removes both corrections at close range and in opaque air.
 let depthGain=mix(-.36,.05+.36*valley,separation);`:
 'let depthGain=mix(-.22,.17+.11*valley,separation);'}
 ${valleyAirEnabled?`// The low sun illuminates the thicker aerosol column along the valley.
 // Let the long path approach the same horizon radiance as the sky.
 let glow=forward*(${cloudDepthLight?'.23+.38':'.15+.27'}*valley)*mix(vec3f(1.,.96,.90),warmth,lowSun);
 let blue=mix(vec3f(1.),vec3f(${summerSky?'.48,.89,1.14':cloudDepthLight?'.61,.86,1.08':soaringDaylight?'.62,.91,1.21':'.73,.97,1.19'}),ridge*nearAir);
 // Separate middle ridges from long blue paths in daylight.
 ${valleyDaylight?`// Shallow aerosol gathers below the ridgelines. Use the existing
 // path integral to keep haze continuous through changes in elevation.
 let basin=layers*valley*(1.-lowSun)*smoothstep(.015,.21,opticalDepth.y);
 let valleyVeil=mix(blue,vec3f(1.44,1.69,1.86),basin);
 let terrainLight=rgb*transmission*(1.-.27*basin)+veil*valleyVeil*`:
 'let terrainLight=rgb*transmission+veil*blue*'}(vec3f(1.-nearWeight*nearAir)+layers*(vec3f(depthGain${summerSky?'+ridge*mix(-.14,.13,separation)':''})+glow));
 let farAir=smoothstep(${cloudDepthLight?'17500.,73000.':'14000.,68000.'},d)*daylight;
 let haze=farAir*mix(.32,.84,smoothstep(.14,1.1,opticalDepth.y));
 return mix(terrainLight,horizon,haze);`:
 `let glow=forward*(.11+.22*valley)*vec3f(1.,.94,.82);
 let blue=mix(vec3f(1.),vec3f(.73,.97,1.19),ridge*nearAir);
 return rgb*transmission+veil*blue*(vec3f(1.-nearWeight*nearAir)+layers*(vec3f(depthGain)+glow));`}`:
 `return rgb*transmission+veil*(1.-nearWeight*nearAir)*mix(vec3f(1.),vec3f(.80,.99,1.17),ridge*nearAir);`}`:`let nearWeight=mix(.44,.18,forward);
 return rgb*transmission+veil*(1.-nearWeight*nearAir);`}`:`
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
 return rgb*transmission+airlight*(1.-transmission);`}`}
}
`;
}
export const aerialWGSL=aerialShader(false);
