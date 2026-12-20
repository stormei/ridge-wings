// WGSL adaptation of Takram's combined Bruneton scattering lookup.
// Copyright (c) 2017 Eric Bruneton. BSD-3-Clause, see public/assets/takram-notices.txt.
import {atmosphere} from './takram.js';
import {atmosphereTier} from './atmosphere-profile.js';

const scatteringWGSL=`
var scatteringSampler: sampler;
var scattering: texture_3d<f32>;

fn texel(x:f32,n:f32)->f32 {return (0.5+clamp(x,0.0,1.0)*(n-1.0))/n;}
fn lookupSky(height:f32,viewY:f32,sunY:f32,nu:f32,ground:bool)->vec4f {
 // Kilometres. Factor the radius difference for float32 near the surface.
 let bottom=${atmosphere.bottomRadius/1000}.0;
 let top=${atmosphere.topRadius/1000}.0;
 let H=sqrt((top-bottom)*(top+bottom));
 let rho=sqrt(height*(2.0*bottom+height));
 let r=bottom+height;
 let rmu=select(max(-rho,r*viewY),r*viewY,ground);
 let d=sqrt(rmu*rmu+H*H-rho*rho)-rmu;
 var mu=0.5+0.5*texel((d-top+r)/(rho+H-top+r),64.0);
 if(ground){
  let nearD=-rmu-sqrt(max(0.,rmu*rmu-rho*rho));
  mu=.5-.5*texel((nearD-height)/max(.00001,rho-height),64.);
 }
 let sunR=bottom*sunY;
 let a=(sqrt(sunR*sunR+H*H)-sunR-60.0)/(H-60.0);
 let minR=bottom*${atmosphere.muSMin};
 let limit=(sqrt(minR*minR+H*H)-minR-60.0)/(H-60.0);
 let muS=texel(max(1.0-a/limit,0.0)/(1.0+a),32.0);

 let x=3.5*(nu+1.0);
 let uv=vec3f((floor(x)+muS)/8.0,mu,texel(rho/H,32.0));
 return mix(textureSampleLevel(scattering,scatteringSampler,uv,0.0),
           textureSampleLevel(scattering,scatteringSampler,uv+vec3f(0.125,0.0,0.0),0.0),fract(x));
}
fn skySpectrum(s:vec4f,nu:f32)->vec3f {
 let beta=vec3f(${atmosphere.rayleighScattering.toArray()});
 let mie=s.rgb*(s.a/max(0.00001,s.r))*(beta.r/beta);
 let g=${atmosphere.miePhaseFunctionG};
 let rayPhase=0.0596831*(1.0+nu*nu);
 let miePhase=rayPhase*2.0*(1.0-g*g)/((2.0+g*g)*pow(1.0+g*g-2.0*g*nu,1.5));
 return (s.rgb*rayPhase+mie*miePhase)*vec3f(${atmosphere.skyRadianceToRelativeLuminance.toArray()});
}
`;

export const cloudAirWGSL=scatteringWGSL+`
var flightTransmissionSampler:sampler;
var flightTransmission:texture_2d<f32>;
var skyFluxSampler:sampler;
var skyFlux:texture_2d<f32>;
const earthKm=${atmosphere.bottomRadius/1000}.0;
const airKm=${(atmosphere.topRadius-atmosphere.bottomRadius)/1000}.0;
fn toSpace(h:f32,mu:f32)->vec3f {
 let H=sqrt(airKm*(2.*earthKm+airKm));
 let rho=sqrt(h*(2.*earthKm+h));
 let along=(earthKm+h)*mu;
 let d=sqrt(max(0.,along*along+H*H-rho*rho))-along;
 let uv=vec2f(texel((d-airKm+h)/(rho+H-airKm+h),256.),texel(rho/H,64.));
 return textureSampleLevel(flightTransmission,flightTransmissionSampler,uv,0.).rgb;
}
fn solarFlux(h:f32,mu:f32)->vec3f {
 let horizon=-sqrt(h*(2.*earthKm+h))/(earthKm+h);
 let sunDisk=smoothstep(horizon-.004675,horizon+.004675,mu);
 return vec3f(${atmosphere.solarIrradiance.toArray()})*vec3f(${atmosphere.sunRadianceToRelativeLuminance.toArray()})*toSpace(h,mu)*sunDisk;
}
fn diffuseFlux(h:f32,mu:f32)->vec3f {
 let uv=vec2f(texel(.5+.5*mu,64.),texel(h/airKm,16.));
 return textureSampleLevel(skyFlux,skyFluxSampler,uv,0.).rgb*6.2831853*vec3f(${atmosphere.skyRadianceToRelativeLuminance.toArray()});
}
// Return altitude, view cosine and solar cosine at distance d along the ray.
// Compute altitude by factoring r'^2 - R^2 to preserve metre-scale detail.
fn pointOnRay(h:f32,mu:f32,nu:f32,d:f32)->vec3f {
 let r=earthKm+h;
 let delta=h*(2.*earthKm+h)+d*(2.*r*mu+d);
 let endR=sqrt(earthKm*earthKm+delta);
 return vec3f(clamp(delta/(endR+earthKm),0.,airKm),(r*mu+d)/endR,(r*uniforms.sun.y+d*nu)/endR);
}
fn segment(start:vec3f,end:vec3f,ground:bool)->vec3f {
 let signY=select(1.,-1.,ground);
 let a=toSpace(start.x,signY*start.y);
 let b=toSpace(end.x,signY*end.y);
 return saturate(select(a,b,ground)/max(vec3f(1e-6),select(b,a,ground)));
}
fn aerialCloud(rgb:vec3f,dir:vec3f,nu:f32,d:f32,shadowKm:f32)->vec3f {
 let h=clamp((uniforms.cameraPosition.y+uniforms.datum)*.001,0.,airKm);
 let horizon=-sqrt(h*(2.*earthKm+h))/(earthKm+h);
 let ground=dir.y<horizon;
 let mu=select(max(dir.y,horizon+.004),dir.y,ground);
 let origin=vec3f(h,mu,uniforms.sun.y);
 let end=pointOnRay(h,mu,nu,d);
 let transmission=segment(origin,end,ground);
 var front=end;
 var lit=transmission;
 if(shadowKm>0.){
  front=pointOnRay(h,mu,nu,max(0.,d-shadowKm));
  lit=segment(origin,front,ground);
 }
 let startSky=lookupSky(h,mu,origin.z,nu,ground);
 let endSky=lookupSky(front.x,front.y,front.z,nu,ground);
 let air=max(vec4f(0.),startSky-endSky*vec4f(lit,lit.r));
 return rgb*transmission+skySpectrum(vec4f(air.rgb,air.a*smoothstep(0.,.01,origin.z)),nu);
}
`;

function atmosphereSource(solar){
 return scatteringWGSL+`
uniform elevation: f32;
${solar?'uniform solarBeam:vec4f;':''}
fn skyRadiance(dir:vec3f)->vec3f {
 let h=clamp((uniforms.cameraPosition.y+uniforms.elevation)*.001,0.,59.);
 let nu=clamp(dot(dir,uniforms.sun),-1.,1.);
 return skySpectrum(lookupSky(h,dir.y,uniforms.sun.y,nu,false),nu);
}
@fragment fn main(input:FragmentInputs)->FragmentOutputs {
 let dir=normalize(input.ray);
 let heightM=max(0.,uniforms.cameraPosition.y+uniforms.elevation);
 let visibility=uniforms.light.w;
 let aerosol=(1.-smoothstep(10.,100.,visibility))*exp(-heightM/2400.);
 let clear=smoothstep(105.,145.,visibility);
 let elevation=dir.y+sqrt(2.*heightM/6371000.);
 let transition=exp(-max(0.,elevation)*30.);
 let clearBand=mix(.30*transition,1.,1.-smoothstep(-.024,0.,elevation));
 var band=mix(1.-smoothstep(0.,.085,abs(dir.y)),clearBand,clear);
 band+=aerosol*.65*(1.-smoothstep(.025,.42,abs(dir.y)))*(1.-band);
 ${solar?`
 // Continuously narrow the horizon veil as the observer climbs through the
 // aerosol layer. Keep zero elevation matched to the terrain fog colour.
 let hazeWidth=mix(.074,.024,clear)*mix(.58,1.,exp(-heightM/2400.))+.12*aerosol;
 band=exp(-abs(dir.y)/hazeWidth)*(1.-.66*clear*smoothstep(300.,3500.,heightM));
 band=max(band,1.-smoothstep(-.055,-.018,elevation));`:''}
 let cosine=dot(dir,uniforms.sun);
 let dome=clear*smoothstep(.018,.32,dir.y)*(1.-smoothstep(.7,.97,cosine));
 ${atmosphereTier===3?`
 // Give the zenith more depth, leaving the horizon and the solar
 // aureole in the original spectrum. This never tints incident light.
 let upperSky=smoothstep(.02,.52,dir.y)*smoothstep(.03,.34,uniforms.sun.y)
               *(1.-smoothstep(.40,.98,cosine))*(1.-aerosol);
 let radiance=max(vec3f(0.),skyRadiance(dir))*10.*mix(vec3f(1.),vec3f(.64,.76,.94),max(upperSky,.4*dome));`:`
 let radiance=max(vec3f(0.),skyRadiance(dir))*10.*mix(vec3f(1.),vec3f(.87,.95,1.),dome);`}
 let sky=mix(vec3f(.046,.057,.032)*uniforms.light.x,mix(radiance,horizonColor(dir),band),smoothstep(-.14,-.01,dir.y));
 ${solar?`
 // Chord distance remains well-conditioned even at the solar centre.
 // Filter the 0.535 degree disc at the current pixel footprint. The
 // scattering table supplies the broad halo. Add only the narrow forward
 // lobe here, before the existing volumetric cloud composite.
 let separation=length(dir-uniforms.sun);
 let aa=max(.00008,.55*max(length(dpdx(dir)),length(dpdy(dir))));
 let radius=.004675;
 let disk=(1.-smoothstep(radius-aa,radius+aa,separation))*min(1.,radius*radius/(aa*aa));
 let limb=.42+.58*sqrt(max(0.,1.-separation*separation/(radius*radius)));
 let density=uniforms.solarBeam.w;
 let angularWidth=mix(.011,.042,density);
 let relative=separation/angularWidth;
 let halo=(.58+.75*density)*inverseSqrt(pow(1.+relative*relative,3.));
 let beam=uniforms.solarBeam.rgb*(disk*38.*limb+halo);
 fragmentOutputs.color=vec4f(sky+beam,1.);`:`
 let angle=acos(clamp(cosine,-1.,1.));
 let aa=max(fwidth(angle),.00008);
 let disk=1.-smoothstep(.004675-aa,.004675+aa,angle);
 let daylight=smoothstep(-.015,.035,uniforms.sun.y);
 let solarColor=mix(vec3f(1.,.48,.18),vec3f(1.,.96,.87),smoothstep(.01,.3,uniforms.sun.y));
 fragmentOutputs.color=vec4f(sky+solarColor*daylight*(disk*32.+.16*exp(-angle*angle/.0025)),1.);`}
}
`;
}
export const atmosphereWGSL=atmosphereSource(false);
export const solarAtmosphereWGSL=atmosphereSource(true);
