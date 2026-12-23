import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createAlpineDetail} from '../src/scenery/terrain/alpine-detail.js';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {addMeTanks} from '../aircraft/as33-me/master-systems.js';
import {electricAirframe} from '../aircraft/as33-me/drive.js';
import {withAs33WingAir} from '../src/flight/thermal-wing-lift.js';
import {withTowHook} from '../src/flight/aerotow-physics.js';
import {solveArcusTrim} from '../src/aircraft/arcus/arcus-s-trim.js';
import {syncPhysicsGround} from '../src/scenery/terrain/terrain-physics.js';
import {flightStepSeconds as dt} from '../src/simulation/flight-clock.js';

const xml=readFileSync(new URL('../public/jsbsim-data/aircraft/as33/as33.xml',import.meta.url),'utf8');
export const model=withTowHook(addMeTanks(electricAirframe(xml)));

// Long still-air glide. Sample the M25 survey independently of browser LOD.
let sheet,grid;
const pages=new Set();
export function ground(x,z){
 const i=Math.floor(x/8000),j=Math.floor(z/8000),name=i+'_'+j;
 if(sheet!==name){
  grid=decodeRgbPng(readFileSync('public/terrain/alpine/'+name+'.png'));
  sheet=name;pages.add(name);
 }
 const u=x/10-i*800,v=z/10-j*800,a=Math.floor(u),b=Math.floor(v);
 function row(y){
  const offset=(y*801+a)*grid.channels;
  const left=grid.out.readUInt16BE(offset),right=grid.out.readUInt16BE(offset+grid.channels);
  assert(left!==65535&&right!==65535);
  return left+(right-left)*(u-a);
 }
 return (row(b)*(1-v+b)+row(b+1)*(v-b)-1000)/10;
}

// Independently compare the moving visual cache with the raw survey after
// each kilometre of travel. Exclude the local DTM and its 240 m blend.
async function verifyStream(track){
 const manifest=JSON.parse(readFileSync('public/terrain/alpine/manifest.json'));
 const detail=createAlpineDetail({manifest,async load({file}){
  const {out,channels}=decodeRgbPng(readFileSync('public/terrain/alpine/'+file));
  const data=new Uint16Array(801*801);
  for(let i=0;i<data.length;i++)data[i]=out.readUInt16BE(i*channels);
  return data;
 }});
 const scale=111320*Math.cos(manifest.lat*Math.PI/180),lod={zoom:16};
 let next=0,verified=0;
 for(const [x,,z] of track){
  if(Math.hypot(x,z)>=next){
   await detail.ensure(lod,manifest.lon+(x-6800)/scale,manifest.lon+(x+6800)/scale,
    manifest.lat-(z-6800)/111320,manifest.lat-(z+6800)/111320);
   next+=1000;
  }
  if(Math.max(Math.abs(x),Math.abs(z))<8240)continue;
  assert(Math.abs(detail.sample(x,z,-9999,lod)-ground(x,z))<1e-6);
  assert(detail.stats.resident<=12);
  verified++;
 }
 assert(verified>1000&&detail.stats.failed===0&&detail.stats.evicted>0);
 console.log({verified,...detail.stats});
 detail.dispose();
}

export async function glide({air,pilot,destination,updateWeather,wingAir=false,startMsl=4800,output='tmp/m27/glide.json'}={}){
 pages.clear();sheet=undefined;
 const sim=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:fileURLToPath(wasmBinaryUrl),log:{console:false}});
 try{
  sim.writeDataFile('aircraft/as33/as33.xml',wingAir?withAs33WingAir(model):model);
  sim.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});
  sim.setDt(dt);
  assert(sim.loadModel('as33'));
  const set=(k,v)=>sim.setPropertyValue(k,v),get=k=>sim.getPropertyValue(k);

  set('ic/lat-gc-deg',62.235);
  set('ic/long-gc-deg',8.245278);
  set('ic/terrain-elevation-ft',ground(0,0)/.3048);
  set('ic/h-sl-ft',startMsl/.3048);
  const course=destination?Math.atan2(destination.x,-destination.z)+2*Math.PI:112*Math.PI/180;
  set('ic/psi-true-deg',course*180/Math.PI);
  set('gear/gear-cmd-norm',0);
  set('gear/gear-pos-norm',0);
  const trim=solveArcusTrim({set,get,runIc:()=>sim.runIc(),speedKts:58});
  assert(trim.converged);

  const track=[];
  let x=0,z=0,minClearance=Infinity,tick=0;
  while(destination?Math.hypot(destination.x-x,destination.z-z)>500:Math.hypot(x,z)<104900){
   if(updateWeather&&tick%Math.round(15/dt)===0)await updateWeather({time:tick*dt,x,z});
   const h=ground(x,z);
   assert(syncPhysicsGround(sim,h));
   const correction=air?.({ground:h,time:tick*dt,x,z,y:get('position/h-sl-ft')*.3048-583,set,get})??0;
   const heading=get('attitude/psi-rad'),bank=get('attitude/phi-rad');
   const command=pilot?.({time:tick*dt,x,z,y:get('position/h-sl-ft')*.3048-583,heading,bank,
    speed:get('velocities/vt-fps')*.3048,bearing:course+correction});
   const demand=command?.bank??course+correction-heading;
   set('fcs/aileron-cmd-norm',Math.max(-.3,Math.min(.3,demand-bank-get('velocities/p-rad_sec')*.25)));
   set('fcs/elevator-cmd-norm',trim.elevator+(command?.elevatorOffset??0)+.8*(get('attitude/theta-rad')-.098)+.4*get('velocities/q-rad_sec'));
   assert(sim.run());
   x+=get('velocities/v-east-fps')*.3048*dt;
   z-=get('velocities/v-north-fps')*.3048*dt;
   const altitude=get('position/h-sl-ft')*.3048;
   minClearance=Math.min(minClearance,altitude-h);
   if(tick++%(destination?120:240)===0)track.push([x,altitude-583,z,heading]);
   assert(tick<600000&&minClearance>0&&Math.abs(bank)<(pilot ? .99 : .4),JSON.stringify({tick,x,z,bank,heading,altitude,h}));
  }
  track.push([x,get('position/h-sl-ft')*.3048-583,z,get('attitude/psi-rad')]);
  mkdirSync('tmp/m27',{recursive:true});
  await verifyStream(track);
  writeFileSync(output,JSON.stringify(track));
  console.log({tick,seconds:tick*dt,minClearance,pages:pages.size,end:track.at(-1),samples:track.length});
 }finally{sim.destroy();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await glide();
