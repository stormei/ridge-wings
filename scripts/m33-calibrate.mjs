import {lom} from './m33-lom.mjs';
import {replayDay} from './m33-replay.mjs';
import {field,regionalTerrain} from './m28-field.mjs';
import {median} from './m28-circles.mjs';
import {solarDirection} from '../src/atmosphere/solar-direction.js';
import {setImportedAtmosphere} from '../src/atmosphere/atmosphere-profile.js';
import {mountainWave} from '../src/atmosphere/terrain-airflow.js';
import frya from '../benchmarks/m28-observed.json' with {type:'json'};
import june from '../benchmarks/m29-june.json' with {type:'json'};

for(const day of process.argv.slice(2).length?process.argv.slice(2):['05-24','06-11','03-14']){

 if(day==='03-14'){
  const layer=await lom();
  console.log(day,layer);
  const height=(x,z)=>regionalTerrain.atmosphereMsl(x,z)??NaN;
  for(const msl of [5210,6000]){
   const values=[];
   for(let x=1000;x<=21000;x+=300)for(let z=37500;z<=52500;z+=300){
    const ground=height(x,z);
    values.push(mountainWave({p:{x,z},height,ground,agl:msl-ground,...layer,ridge:1,shelter:0,regional:true}).wave);
   }
   console.log(msl,values.sort((a,b)=>a-b)[Math.floor(.99*(values.length-1))]-.8);
  }
  continue;
 }
 const session=await replayDay(day);
 for(const group of day==='05-24'?[frya.fit,frya.check]:[june['11']]){
  const rates=[];
  for(let i=0;i<24;i++){
   const p={x:30000+(i%6)*8500,z:11000+Math.floor(i/6)*13000,y:group.msl-583};
   const s=await session.sample(p);
   setImportedAtmosphere(s.profile);
   const w=field({atmosphere:'imported',turbulence:0,windMps:s.wind*.514444,windFrom:s.direction,
    cover:s.cover/100,hourOfDay:s.localHour,sun:solarDirection(new Date(s.timestamp),s.lat,s.lon)});
   w.setTime(900+i*60);w.cloudSources(p);
   const core=w.sources(p).filter(c=>c.top>p.y&&c.ground<p.y-150&&Math.hypot(c.x-p.x,c.z-p.z)<5000)
    .sort((a,b)=>b.strength-a.strength)[0];
   if(!core)continue;
   let total=0;
   for(let j=0;j<16;j++){
    const a=j*Math.PI/8;
    total+=w.thermal({x:core.x+group.radius*Math.cos(a),z:core.z+group.radius*Math.sin(a),y:p.y},false);
   }
   rates.push(total/16-.8);
  }
  console.log(day,group.msl,group.climb,rates.length,median(rates),rates.filter(v=>v>.3).length,median(rates.filter(v=>v>.3)));
 }
}
