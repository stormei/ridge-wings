import {readFileSync} from 'node:fs';
import {circles,median} from './m28-circles.mjs';
import {fryaWind} from '../src/atmosphere/frya-day.js';
const observed=JSON.parse(readFileSync('benchmarks/m28-observed.json'));
for(const key of ['fit','check']){
 const group=observed[key];
 console.log(key,group.climb,'fair',circles(group,'fair'),'Frya',circles(group,'frya'));
 const drift=fryaWind(0,0,900,8*.514444,293);
 console.log('aloft vector error',Math.hypot(drift.x-group.east,drift.z-group.south));
}
// Compare the frozen noon background to other hours without feeding them
// back into the map. This measures temporal transfer before local deflection.
const residuals=[];
for(const [id,lat,lon] of [[1230,62.2667,8.2],[1238,62.1167,9.2833],[1380,61.65,10.1167]]){
 const v=fryaWind((lon-8.245278)*111320*Math.cos(62.235*Math.PI/180),(62.235-lat)*111320,10,8*.514444,293);
 for(const [hour,,,from,speed] of observed.stations[id]){
  if(hour===12)continue;
  residuals.push(Math.hypot(v.x+speed*Math.sin(from*Math.PI/180),v.z-speed*Math.cos(from*Math.PI/180)));
 }
}
console.log('other hours',residuals.length,'median vector error',median(residuals),'max',Math.max(...residuals));
