import {Color} from 'three';

export const airflowPalette={level:'#92cedd',lift:'#76f0a5',strongLift:'#f296ec',sink:'#63b5fb',strongSink:'#627dec'};
const {level,lift,strongLift,sink,strongSink}=Object.fromEntries(
 Object.entries(airflowPalette).map(([name,hex])=>[name,new Color(hex)]));
const clamp01=value=>Math.min(1,Math.max(0,value));

export function airflowColor(target,up){
 if(up<0)return target.copy(level).lerp(sink,clamp01(-up/.48)).lerp(strongSink,clamp01((-up-1.05)/2.3));
 return target.copy(level).lerp(lift,clamp01(up/.62)).lerp(strongLift,clamp01((up-1.9)/2.8));
}
