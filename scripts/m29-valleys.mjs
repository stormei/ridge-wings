// Run m29-observations.py first. Compare actual 10 m flow, including
// terrain and shelter, using Juvvasshoe as an approximate upper wind.
import {readFileSync} from 'node:fs';
import {field,regionalTerrain} from './m28-field.mjs';
const rad=Math.PI/180;
for(const [id,lat,lon] of [[1230,62.2667,8.2],[1233,62.0833,9.1167],[1245,62.6,9.6667]]){
 const {x,z}=regionalTerrain.frame.toLocal(lat,lon);
 const y=regionalTerrain.atmosphereMsl(x,z)-583+10;
 const rows=JSON.parse(readFileSync('tmp/m29/'+id+'-26.json'));
 const errors=[];
 for(const enabled of [false,true]){
  const w=field({atmosphere:'stable',regionalTerrain:{...regionalTerrain,bjorliAtlas:enabled},turbulence:0});
  let square=0;
  for(const [,d,v,from,ms] of rows){
   w.configure({windFrom:d-8,windMps:v/1.15});
   const a=w.sample({x,y,z},false);
   square+=(a.east+ms*Math.sin(from*rad))**2+(a.north+ms*Math.cos(from*rad))**2;
  }
  errors.push(+Math.sqrt(square/rows.length).toFixed(3));
 }
 console.log(id,rows.length,errors);
}
