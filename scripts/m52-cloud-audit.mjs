// Offline simulation diagnostic. Never imported by the cockpit pilot.
// Classify the centre of each cap before the guide footprint attenuates it.
import {field} from './m28-field.mjs';
import {solarDirection} from '../src/atmosphere/solar-direction.js';

const sun=solarDirection(new Date('2026-06-21T12:00Z'),62.235,8.245278);
const air=field({atmosphere:'strong',cloudBase:1750,windFrom:140,windMps:8*.514444,cover:.48,sun});
const route=[[0,0],[-14000,-21800],[-26000,-32000],[-39200,-47000],[-50289,-56554]];
const groups={growing:[],mature:[],fading:[]};
for(let time=0;time<2400;time+=30){
 const leg=Math.floor(time/600),f=time/600-leg;
 const [x,z]=route[leg].map((v,i)=>v+(route[leg+1][i]-v)*f);
 air.setTime(time);
 for(const c of air.cloudSources({x,y:1750,z},[])){
  if(!Number.isFinite(c.cloudSupply)||c.cloud<.05||Math.hypot(c.x-x,c.z-z)>5000)continue;
  const trend=c.cloudSupply-c.cloud;
  // Sample clear cases only. The shader blends continuously in between.
  const stage=trend>.10?'growing':trend<-.10?'fading':
   Math.abs(trend)<.05&&c.cloud>.4?'mature':null;
  if(!stage)continue;
  groups[stage].push([100,400].map(offset=>air.thermal({x:c.x,y:c.base-offset,z:c.z},false)));
 }
}
for(const [stage,rows] of Object.entries(groups)){
 if(!rows.length)throw Error('No samples for '+stage);
 for(const [index,belowBaseM] of [100,400].entries()){
  const v=rows.map(pair=>pair[index]);
  console.log({stage,belowBaseM,count:v.length,meanThermalMps:v.reduce((a,b)=>a+b,0)/v.length,
   aboveOneMps:v.filter(x=>x>1).length/v.length});
 }
}
