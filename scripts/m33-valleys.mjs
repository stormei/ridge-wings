// Leave out the valley's own anemometer for each prediction. Match the
// M29 summit-wind threshold. Evaluate horizontal vectors at 10 m AGL.
import {replayDay} from './m33-replay.mjs';
import {regionalTerrain,field} from './m28-field.mjs';
import {setImportedAtmosphere} from '../src/atmosphere/atmosphere-profile.js';
import {solarDirection} from '../src/atmosphere/solar-direction.js';
const groups=new Map();
for(const day of ['05-24','06-04','06-11']){
 const session=await replayDay(day);
 const rows=session.data.reports;
 const times=new Set(rows.filter(r=>r.id==='01362'&&r.speed>=5).map(r=>r.time));
 const w=field({atmosphere:'imported',turbulence:0});
 for(const r of rows.filter(r=>['01230','01233','01245'].includes(r.id)&&times.has(r.time)&&Number.isFinite(r.speed)).sort((a,b)=>a.time-b.time)){
  const {x,z}=regionalTerrain.frame.toLocal(r.lat,r.lon);
  const s=await session.sample({x,z},r.time,r.id);
  setImportedAtmosphere(s.profile);
  w.configure({windMps:s.wind*.514444,windFrom:s.direction,hourOfDay:s.localHour,
   sun:solarDirection(new Date(r.time),r.lat,r.lon)});
  const v=w.ridgeAt({x,z,y:regionalTerrain.atmosphereMsl(x,z)-583+10}).w;
  const a=r.direction*Math.PI/180;
  const group=groups.get(r.id)??{n:0,sum:0};
  group.n++;group.sum+=(v.x+r.speed*Math.sin(a))**2+(v.z-r.speed*Math.cos(a))**2;
  groups.set(r.id,group);
 }
}
for(const [id,g] of groups)console.log(id,g.n,Math.sqrt(g.sum/g.n));
