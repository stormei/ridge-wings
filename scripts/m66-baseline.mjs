// Read-only source and asset inventory plus an offline M66 air and cloud replay.
// Run from the project root. Keep screenshots, provider caches and local settings out.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {field} from './m28-field.mjs';
import {solarDirection} from '../src/atmosphere/solar-direction.js';
import {createAdvectedColumns,referenceWind} from '../src/simulation/advected-moisture.js';
import {parcelTransport} from '../src/simulation/parcel-transport.js';
import {createMoistVolume} from '../src/rendering/clouds/moist-volume.js';
import {createThermalWeatherMap} from '../src/rendering/clouds/thermal-weather-map.js';

const hash=()=>createHash('sha256');
const digest=path=>hash().update(readFileSync(path)).digest('hex');
function files(paths){
 return execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z','--',...paths],
  {encoding:'utf8',maxBuffer:8*1024*1024}).split('\0').filter(Boolean).sort();
}
export function inventory(){
 const paths=files(['src/atmosphere','src/simulation','src/rendering','src/scenery','src/app/environment.js',
  'src/flight/thermal-wing-lift.js','src/flight/air-bumps.js',
  'aircraft/as33-me/AS33-Me-electric-v1.glb','benchmarks/m27-visual.json','benchmarks/m35-forest.json']);
 const source=Object.fromEntries(paths.map(path=>[path,digest(path)]));
 const assets={};
 for(const group of ['terrain','scenery','vegetation','models','textures','assets','molde-quays.glb','water-presets.json']){
  const paths=files(['public/'+group]),h=hash();
  for(const path of paths)h.update(path+'\0'+digest(path)+'\n');
  assets[group]={count:paths.length,sha256:h.digest('hex')};
 }
 // These files also host gameplay and menu code. Flag changes for human review.
 const shared=Object.fromEntries(['src/app/game.js','src/ui/scenery-review/explorer.js','index.html','package-lock.json']
  .map(path=>[path,digest(path)]));
 return {source,assets,shared};
}

export function replay(){
 const base=1750,depth=1250,cover=.44,windFrom=135,windMps=9*.514444;
 const sun=solarDirection(new Date('2026-06-21T12:00Z'),62.235,8.245278);
 const wind=referenceWind('strong',base,windFrom,windMps);
 const native=readFileSync('src/rendering/babylon/fields/weather.bin');
 const output={};
 // Four independent moving windows, probing four levels spaced 400 m apart.
 for(const [name,x,z] of [['bjorli',0,0],['romsdalen',-24648,-26160],['fjord',-37093,-42079],['molde',-50699,-56839]]){
  const air=field({atmosphere:'strong',cloudBase:base,cover,windFrom,windMps,sun});
  const columns=createAdvectedColumns(parcelTransport),volume=createMoistVolume();
  const map=createThermalWeatherMap({width:512,height:512,data:new Uint8Array(native)});
  const flow=hash(),moisture=hash(),weather=hash();
  let wet=0,feeding=0;
  for(let t=0;t<=240;t+=2){
   air.setTime(t);
   const focus={x:x-20*t,y:base,z:z-26*t};
   const caps=columns(air.cloudSources(focus,[]),air,focus,t,'strong');
   for(const y of [base-1200,base-800,base-400,base]){
    const a=air.sample({...focus,y},false);
    const values=[a.east,a.north,a.up,a.thermal,a.ridge,a.wave,a.rotorUp,a.turbulence];
    if(!values.every(Number.isFinite))throw Error('Invalid atmospheric sample at '+name);
    flow.update(JSON.stringify(values.map(v=>Math.round(v*10000))));
   }
   for(const s of caps)if(s.moistColumn?.feed>.25)feeding++;
   if(t%10)continue;
   wet+=volume.update(caps,focus,depth,cover,null,{set(){}});
   map.update(caps,focus,depth,583,{x:wind.x*t,y:wind.z*t},cover,null,true);
   moisture.update(volume.bytes);
   weather.update(map.data);
  }
  output[name]={wet,feeding,flow:flow.digest('hex'),moisture:moisture.digest('hex'),weather:weather.digest('hex')};
 }
 return output;
}
