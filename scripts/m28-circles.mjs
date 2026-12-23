import {field} from './m28-field.mjs';
export function median(v){
 v.sort((a,b)=>a-b);
 return (v[Math.floor(v.length/2)]+v[Math.ceil(v.length/2)-1])/2;
}
// Repeatable pilot proxy. Sample a horizontal circle around the strongest
// available source in a local search. Use the recorded group radius and
// altitude, and a fixed circling sink allowance. No map of historic cores.
export function circles(group,atmosphere){
 const w=field({atmosphere,turbulence:0});
 const rates=[];
 for(let i=0;i<24;i++){
  const p={x:30000+(i%6)*8500,z:11000+Math.floor(i/6)*13000,y:group.msl-583};
  w.setTime(900+i*60);
  w.cloudSources(p);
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
 return {n:rates.length,net:median(rates)};
}
