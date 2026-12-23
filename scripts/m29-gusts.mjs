// GHCNh gust excess stratified by terrain exposure. No vertical gust or
// verified rotor labels are available in these station reports.
import {readFileSync} from 'node:fs';
import {regionalTerrain as t} from './m28-field.mjs';
import {mountainWave} from '../src/atmosphere/terrain-airflow.js';
import {createLocalFrame} from '../src/simulation/local-frame.js';
const frame=createLocalFrame({lat:62.235,lon:8.245278,elevationM:583});
const height=(x,z)=>t.atmosphereMsl(x,z)??NaN;
for(const [id,lat,lon] of [[1230,62.2667,8.2],[1233,62.0833,9.1167],[1245,62.6,9.6667]]){
 const {x,z}=frame.toLocal(lat,lon),ground=height(x,z);
 const pairs=JSON.parse(readFileSync('tmp/m29/'+id+'-22.json'));
 for(const early of [true,false]){
  const bins=[[],[]];
  for(const [month,d,v,,,excess] of pairs){
   if(v<10||excess===null||excess<0||(month<=8)!==early)continue;
   const a=d*Math.PI/180,wind={x:-Math.sin(a)*v,z:Math.cos(a)*v};
   const {rotor}=mountainWave({p:{x,z},height,ground,wind,stability:.97,ridge:1,shelter:0,regional:true,agl:150});
   if(rotor<.15||rotor>=.5)bins[Number(rotor>=.5)].push(excess);
  }
  console.log(id,early?'Jan–Aug':'Sep–Dec',bins.map(b=>({n:b.length,p90:b.length<10?null:+b.sort((a,b)=>a-b)[Math.floor((b.length-1)*.9)].toFixed(2)})));
 }
}
