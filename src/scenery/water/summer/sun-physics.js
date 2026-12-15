// Ported from the WebGPU fjord comparison; metres, seconds and optics retained.
import {CREST_BANDS,gravityWave} from './scale.js';
export const SUN_RADIUS=.004675;
// Uniform solar disc mapped through the reflection half-angle into slope space.
export const SOLAR_SLOPE_VARIANCE=Math.tan(SUN_RADIUS*.5)**2/4;
export const GEOMETRIC_SLOPE_VARIANCE=CREST_BANDS.reduce((sum,b)=>{const a=b.amplitudeM*gravityWave(b.wavelengthM).k,wind=80*Math.PI/180,along=Math.cos(b.angle)*Math.sin(wind)-Math.sin(b.angle)*Math.cos(wind),across=Math.cos(b.angle)*Math.cos(wind)+Math.sin(b.angle)*Math.sin(wind);return [sum[0]+a*a*along*along*.5,sum[1]+a*a*across*across*.5];},[0,0]);
export function sunSlopeVariance(windMps){const u=Math.max(.2,windMps);return {along:.00316*u+SOLAR_SLOPE_VARIANCE,cross:.003+.00192*u+SOLAR_SLOPE_VARIANCE};}
export function gaussianLambda(cosine,variance){const c=Math.max(.001,Math.min(1,cosine)),a=c/Math.sqrt(Math.max(1e-12,(1-c*c)*2*variance));const erfc=2*Math.exp(-a*a)/(2.319*a+Math.sqrt(4+1.52*a*a));return Math.max(0,(Math.exp(-a*a)-a*Math.sqrt(Math.PI)*erfc)/(2*a*Math.sqrt(Math.PI)));}
export function partitionVariance(total,long,short,crest=[0,0],budget=.8){
 const remaining=total.map((v,i)=>Math.max(0,v-long[i]-crest[i]));
 const gain2=Math.max(0,Math.min(...remaining.map((v,i)=>v*budget/Math.max(1e-8,short[i]))));
 return {gain2,residual:total.map((v,i)=>Math.max(SOLAR_SLOPE_VARIANCE,v-long[i]-crest[i]-short[i]*gain2+SOLAR_SLOPE_VARIANCE))};
}
