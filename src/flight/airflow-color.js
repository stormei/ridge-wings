import {Color3} from '@babylonjs/core/Maths/math.color.js';

export const airflowPalette={level:'#92cedd',lift:'#76f0a5',strongLift:'#f296ec',sink:'#63b5fb',strongSink:'#627dec'};
const {level,lift,strongLift,sink,strongSink}=Object.fromEntries(
 Object.entries(airflowPalette).map(([name,hex])=>[name,Color3.FromHexString(hex).toLinearSpace(true)]));
const clamp01=value=>Math.min(1,Math.max(0,value));

export function airflowColor(target,up){
 const falling=up<0;
 const t=clamp01(falling?-up/.48:up/.62);
 const u=clamp01(falling?(-up-1.05)/2.3:(up-1.9)/2.8);
 const mid=falling?sink:lift,end=falling?strongSink:strongLift;
 target.r=(level.r+(mid.r-level.r)*t)*(1-u)+end.r*u;
 target.g=(level.g+(mid.g-level.g)*t)*(1-u)+end.g*u;
 target.b=(level.b+(mid.b-level.b)*t)*(1-u)+end.b*u;
 return target;
}
