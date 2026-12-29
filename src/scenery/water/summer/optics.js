import {Vector2} from '@babylonjs/core/Maths/math.vector.js';
import {createFjordSpectrum} from '../LabWaveField.js';
import {SHORT_SPECTRUM,spectrumVariance} from './short-spectrum.js';
import {VIDEO_WATER_TUNING,applyVideoWaterOptics} from './profile.js';
import {applySummerFjord} from './scale.js';
import {SOLAR_SLOPE_VARIANCE,GEOMETRIC_SLOPE_VARIANCE} from './sun-physics.js';
import {applyReflectionBlend} from './reflection-blend.js';

export function longSpectrumVariance(){
 return [{domain:16,seed:7139,gain:VIDEO_WATER_TUNING.fine*.95},{domain:60,seed:8070,gain:VIDEO_WATER_TUNING.coarse*1.30*.95}].reduce((sum,f)=>{
  const data=createFjordSpectrum(128,f.domain,f.seed,VIDEO_WATER_TUNING),v=spectrumVariance(data,128,f.domain).full;
  return sum.map((n,i)=>n+v[i]*f.gain*f.gain);
 },[0,0]);
}

// GLSL equivalent of the accepted TSL waterSunGlitter function. One solar
// contribution replaces the previous sun lobe; it is not added as emission.
export const SUMMER_SOLAR_GLSL=`
uniform sampler2D sunShortField;
uniform vec2 sunShortVariance,sunShortTemporalLost,sunLongVariance;
uniform float summerSunWind,crestEnergy;
uniform vec2 crestCentre;
float summerLambda(float cosine,float variance){
 float c=clamp(cosine,.001,1.);
 float a=c/sqrt(max(1e-12,(1.-c*c)*2.*variance));
 float e=exp(-a*a),erfc=2.*e/(2.319*a+sqrt(4.+1.52*a*a));
 return max(0.,(e-a*1.772453850906*erfc)/(2.*a*1.772453850906));
}
float summerDistribution(vec2 slope,vec2 variance,float noH){
 return exp(-.5*dot(slope*slope,1./variance))/(6.283185307*sqrt(variance.x*variance.y)*pow(noH,4.));
}
vec3 summerSun(vec3 light,vec3 colour,vec3 view,vec4 longWave,vec4 shortWave,vec2 longVariance){
 vec3 flatNormal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.));
 vec3 tangent=normalize(mat3(viewMatrix)*vec3(rwWindAxis.x,0.,rwWindAxis.y));
 vec3 flatAcross=normalize(cross(tangent,flatNormal)),flatAlong=normalize(cross(flatNormal,flatAcross));
 vec3 halfDirection=normalize(light+view);
 float noH=max(.001,dot(flatNormal,halfDirection)),noV=max(.001,dot(flatNormal,view)),noL=max(0.,dot(flatNormal,light));
 float speed=max(.2,summerSunWind);
 vec2 total=vec2(.00316*speed,.003+.00192*speed);
 vec2 broadVariance=total+${SOLAR_SLOPE_VARIANCE};
 vec2 slope=vec2(dot(halfDirection,flatAlong),dot(halfDirection,flatAcross))/noH;
 float broad=summerDistribution(slope,broadVariance,noH);
 float crestFade=1.-smoothstep(24.,48.,length(fjordWorld.xz-crestCentre));
 float crestPower=crestEnergy*crestFade*crestEnabled;
 vec2 crestVariance=vec2(${GEOMETRIC_SLOPE_VARIANCE.join(',')})*crestPower*crestPower;
 vec2 remaining=max(vec2(0.),total-longVariance-crestVariance);
 float windActive=smoothstep(.05,.5,summerSunWind);
 vec2 gains=remaining*.8/max(sunShortVariance,vec2(1e-8));
 float gain2=max(0.,min(gains.x,gains.y))*windActive*windActive;
 vec2 mean=longWave.xy+shortWave.xy*sqrt(gain2);
 vec2 residual=max(vec2(${SOLAR_SLOPE_VARIANCE}),total-longVariance-crestVariance-sunShortVariance*gain2+longWave.zw+shortWave.zw*gain2+${SOLAR_SLOPE_VARIANCE});
 vec3 crestNormal=normalize(mat3(viewMatrix)*vec3(-crestSlope.x,1.,-crestSlope.y));
 float detailNoH=max(.001,dot(crestNormal,halfDirection));
 vec3 across=normalize(cross(tangent,crestNormal)),along=normalize(cross(crestNormal,across));
 vec2 target=-vec2(dot(halfDirection,along),dot(halfDirection,across))/detailNoH-mean;
 float detailed=summerDistribution(target,residual,detailNoH);
 vec2 v=vec2(dot(view,flatAlong),dot(view,flatAcross)),l=vec2(dot(light,flatAlong),dot(light,flatAcross));
 float varianceV=dot(total,v*v)/max(1e-8,dot(v,v)),varianceL=dot(total,l*l)/max(1e-8,dot(l,l));
 float masking=1./(1.+summerLambda(noV,varianceV)+summerLambda(max(.001,noL),varianceL));
 float fresnel=.02037+.97963*pow(1.-clamp(dot(view,halfDirection),0.,1.),5.);
 return colour*mix(broad,detailed,1.)*fresnel*masking/(4.*noV)*step(.0001,noL);
}
`;

export function applySummerOptics(shader,{short,crests,sunWind}){
 applyVideoWaterOptics(shader,false,true);applySummerFjord(shader);crests.apply(shader);
 Object.assign(shader.uniforms,{sunShortField:{value:short.texture},sunShortVariance:{value:new Vector2(...short.variance)},sunShortTemporalLost:{value:new Vector2(...short.temporalLost)},sunLongVariance:{value:new Vector2(...longSpectrumVariance())},summerSunWind:sunWind});
 const main='void main() {';
 if(!shader.fragmentShader.includes(main))throw Error('Summer water main shader changed');
 shader.fragmentShader=shader.fragmentShader.replace(main,SUMMER_SOLAR_GLSL+'\n'+main);
 const anchor='float rwFootprint=';
 const data=`
 vec2 solarUvA=rwP/rwDomain,solarUvB=rwP/rwDomainB+vec2(.37,.13);
 vec4 solarA=textureGrad(rwSpectrum,solarUvA,dFdx(solarUvA),dFdy(solarUvA));
 vec4 solarB=textureGrad(rwSpectrumB,solarUvB,dFdx(solarUvB),dFdy(solarUvB));
 float solarWind=sqrt(clamp(rwWind/.21,0.,2.));
 vec2 solarGains=vec2(we_fine*.95,we_coarse*1.30*.95)*solarWind;
 vec2 solarLostA=max(vec2(0.),.5*vec2(solarA.z+solarA.w,solarA.z-solarA.w)-solarA.xy*solarA.xy);
 vec2 solarLostB=max(vec2(0.),.5*vec2(solarB.z+solarB.w,solarB.z-solarB.w)-solarB.xy*solarB.xy);
 vec4 summerLong=vec4(solarA.xy*solarGains.x+solarB.xy*solarGains.y,solarLostA*solarGains.x*solarGains.x+solarLostB*solarGains.y*solarGains.y);
 vec2 summerLongVariance=sunLongVariance*solarWind*solarWind;
 vec2 solarShortUv=rwP/${SHORT_SPECTRUM.domainM};
 vec4 solarShort=textureGrad(sunShortField,solarShortUv,dFdx(solarShortUv),dFdy(solarShortUv));
 vec4 summerShort=vec4(solarShort.xy,max(vec2(0.),solarShort.zw-solarShort.xy*solarShort.xy)+sunShortTemporalLost);
 `;
 if(!shader.fragmentShader.includes(anchor))throw Error('Summer spectral shader anchor changed');
 shader.fragmentShader=shader.fragmentShader.replace(anchor,data+anchor);
 const oldSun=/\{ vec3 rwBefore=reflectedLight.directSpecular;[\s\S]*?reflectedLight.directSpecular=mix\(rwBefore,reflectedLight.directSpecular,rwSolar\);\s*\}/g;
 if(!oldSun.test(shader.fragmentShader))throw Error('Summer direct sun shader changed');
 shader.fragmentShader=shader.fragmentShader.replace(oldSun,`{
  vec3 summerBefore=reflectedLight.directSpecular;
  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
  float summerSolar=step(.995,dot(directLight.direction,normalize(mat3(viewMatrix)*rwSunDirection)));
  reflectedLight.directSpecular=summerBefore;
  if(summerSolar>.5)reflectedLight.directSpecular+=summerSun(directLight.direction,directLight.color,geometryViewDir,summerLong,summerShort,summerLongVariance)*we_sunStrength;
 }`);
 applyReflectionBlend(shader);
}
