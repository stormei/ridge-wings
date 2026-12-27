// Offline only. This script consumes the completed flight. Nothing from
// this reconstruction is supplied to the visual pilot or the controller.
import {readFileSync} from 'node:fs';
import {field} from './m28-field.mjs';
import {solarDirection} from '../src/atmosphere/solar-direction.js';

const dir=process.argv[2];
if(!dir)throw Error('Supply the directory of a completed M62 flight');
const read=name=>JSON.parse(readFileSync(dir+'/'+name+'.json','utf8'));
const {goal,weather,cueAir,appliedWeather}=read('report'),track=read('track');
const json=process.argv.includes('--json');
if(appliedWeather){
 for(const key of ['cloud-cover','cloud-base','wind-direction-setting','wind-speed-setting']){
  if(Number(appliedWeather[key])!==Number(weather[key]))throw Error('Unexpected runtime '+key);
 }
}
if(weather['atmosphere-model']!=='strong'||weather['time-of-day']!==14)
 throw Error('The reconstruction requires the M62 strong afternoon preset');
const sun=solarDirection(new Date(weather['condition-date']+'T12:00Z'),62.235,8.245278);
const air=field({atmosphere:weather['atmosphere-model'],cloudBase:goal.base,
 windFrom:weather['wind-direction-setting'],windMps:weather['wind-speed-setting']*.514444,
 cover:weather['cloud-cover']/100,sun});
const nearest=(points,x,z)=>Math.min(...points.map(p=>Math.hypot(x-p.x,z-p.z)));
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
let index=0;
const rows=[];
for(const [i,{pose:p,choice,veto}] of goal.scans.entries()){
 if(veto||!choice)continue;
 const turn=goal.turns.find(t=>t.time>=p.time&&t.time<(goal.scans[i+1]?.pose.time??Infinity));
 if(!turn)continue;
 const aim={x:p.x+choice.east,z:p.z+choice.south};
 const lean=choice.lean??(p.base-p.altitude)*p.windMps/3;
 const x=aim.x-lean*Math.sin(choice.direction??p.windFrom),z=aim.z+lean*Math.cos(choice.direction??p.windFrom);
 const airAtTrack=[],aimDistance=[];
 let nearCap,nearCore,thermalAtAim,cap;
 const drift={},trace=[];
 for(;index<track.length&&track[index][0]<=turn.end;index++){
  const [time,e,h,s]=track[index];
  air.setTime(time);
  const caps=air.cloudSources({x:e,y:p.base,z:s},[]);
  if(time<p.time)continue;
  if(nearCap==null){
   // A photograph has no source ID. Treat the nearest fed cap within
   // its footprint as a candidate, never as a positive identification.
   const fed=caps.filter(c=>c.cloudSupply>.4&&c.cloudTop>c.base);
   nearCap=nearest(fed,x,z);
   cap=fed.find(c=>Math.hypot(c.x-x,c.z-z)===nearCap&&nearCap<=c.cloudRadius);
   if(cap){
    drift.id=cap.id;
    drift.baseEast=Math.round(x-cap.x);
    drift.baseSouth=Math.round(z-cap.z);
    const core=sourceAt(air,cap,p.altitude);
    if(core){
     drift.driftMetres=Math.round(Math.hypot(core.x-cap.x,core.z-cap.z));
     drift.windEast=Math.round((aim.x-x)-(core.x-cap.x));
     drift.windSouth=Math.round((aim.z-z)-(core.z-cap.z));
    }
   }
  }
  const pos={x:e,y:h-583,z:s};
  if(json){
   // Include the approach. Evaluate the same site as the aircraft
   // descends, without advancing the parcels or steering the pilot.
   const core=cap&&sourceAt(air,cap,pos.y);
   const recorded=cueAir?.[index];
   if(recorded&&recorded[0]!==time)throw Error('Air sample and track time differ');
   trace.push({time,turning:time>=turn.time,x:e,z:s,altitudeMsl:h,
    measuredThermal:recorded?.[1],measuredUp:recorded?.[2],
    replayThermal:air.thermal(pos,false),atAim:air.thermal({...aim,y:pos.y},false),
    candidate:core&&{x:core.x,z:core.z,radius:core.radius,
     lift:air.thermal({x:core.x,y:pos.y,z:core.z},false),distance:Math.hypot(e-core.x,s-core.z)}});
  }
  if(time<turn.time)continue;
  if(nearCore==null){
   nearCore=nearest(air.sources(pos,false).filter(c=>c.strength>1),aim.x,aim.z);
   thermalAtAim=air.thermal({...aim,y:pos.y},false);
   const core=cap&&sourceAt(air,cap,pos.y);
   if(core){
    drift.aimEast=Math.round(aim.x-core.x);
    drift.aimSouth=Math.round(aim.z-core.z);
    drift.radius=Math.round(core.radius);
    drift.coreLift=+air.thermal({x:core.x,y:pos.y,z:core.z},false).toFixed(2);
   }
  }
  airAtTrack.push(air.thermal(pos,false));
  aimDistance.push(Math.hypot(aim.x-e,aim.z-s));
 }
 // The older track has no air samples. The one-second field replay is
 // approximate. Only the newer trace gives measured in-game air.
 const measured=cueAir?.filter(([t])=>t>=turn.time&&t<=turn.end);
 rows.push({scan:Math.round(p.time),gap:Math.round(p.base-p.altitude),windShift:Math.round(lean),
  capOffset:Math.round(nearCap),coreOffset:Math.round(nearCore),aimLift:+thermalAtAim.toFixed(2),
  trackLift:+mean(airAtTrack).toFixed(2),closest:Math.round(Math.min(...aimDistance)),
  ...(measured?.length?{thermal:+mean(measured.map(r=>r[1])).toFixed(2),totalUp:+mean(measured.map(r=>r[2])).toFixed(2)}:{}),
  seconds:+(turn.end-turn.time).toFixed(1),circles:+turn.turns.toFixed(2),
  altitude:+turn.gain.toFixed(1),energy:+turn.energyGain.toFixed(1),drift,
  ...(json?{aim,projectedBase:{x,z},trace}:{})});
}
if(json)console.log(JSON.stringify(rows));
else{
 console.table(rows.map(({drift,...row})=>row));
 console.log('Reconstructed candidate by source ID. Signed errors in metres, estimate minus model. Base and wind at scan, aim at turn entry.');
 console.table(rows.map(({scan,drift})=>({scan,...drift})));
}

function sourceAt(air,cap,y){
 // The source search uses ground cells. Searching near the glider can
 // silently substitute another thermal when the wind is strong.
 return air.sources({x:cap.sourceX,y,z:cap.sourceZ},false).find(c=>c.id===cap.id);
}
