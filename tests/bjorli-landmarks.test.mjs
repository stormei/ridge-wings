import {plane,GroundPart} from '../src/scenery/airfield/ground.js';
import {FlightWorld} from '../src/rendering/babylon/flight-world.js';
import {loadFlightGLTF} from '../src/aircraft/flight-gltf.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
const engine=new NullEngine(),assets=new Scene(engine);assets.useRightHandedSystem=true;
test.after(()=>engine.dispose());
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sites,clearCorridors,createPriorityLandmarks,inMardalChannel} from '../src/scenery/bjorli/priority-landmarks.js';
import {buildLandmark} from '../src/scenery/bjorli/landmark-models.js';
import {sampleTrollDetail} from '../src/scenery/terrain/troll-detail.js';
import surveys from '../src/scenery/terrain/bjorli-surveys.json' with {type:'json'};
import track from '../assets/source/bjorli/kylling-track.json' with {type:'json'};

const read=path=>readFileSync(new URL('../'+path,import.meta.url));
const detail=Object.fromEntries(Object.keys(surveys).map(id=>{
 const b=read('public/terrain/bjorli-'+id+'.u16');
 return [id,new Uint16Array(b.buffer,b.byteOffset,b.byteLength/2)];
}));
const at=(x,z)=>sampleTrollDetail(detail,62.235-z/111320,8.245278+x/(111320*Math.cos(62.235*Math.PI/180)),250);
const close=(a,b,tol)=>assert.ok(Math.abs(a-b)<tol,a+' versus '+b);

test('surveys have valid coverage, pixel-centre decoding and blended edges',()=>{
 for(const [name,s] of Object.entries(surveys)){
  const values=detail[name];
  assert.equal(values.length,s.width*s.height);
  assert.ok(values.every(v=>v>0&&v<20000));
  const lat=s.north-(s.north-s.south)*(Math.floor(s.height/2)+.5)/s.height;
  const lon=s.west+(s.east-s.west)*(Math.floor(s.width/2)+.5)/s.width;
  close(sampleTrollDetail(detail,lat,lon,0),values[Math.floor(s.height/2)*s.width+Math.floor(s.width/2)]/10,.001);
  assert.equal(sampleTrollDetail(detail,lat,s.west,95),95);
 }
});

test('Kyllingbrua rail heads meet both approaches, clear Rauma and land on both banks',async()=>{
 const buf=read('assets/source/bjorli/kyllingbrua.glb');
 const {scene}=await loadFlightGLTF(assets,'asset.glb',{bytes:new Uint8Array(buf)});
 const steel=[],footings=[];
 scene.traverse(o=>{
  if(!o.isMesh)return;
  const p=o.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i)-9630,h=p.getY(i)+258.74,z=p.getZ(i)-11476;
   if(o.material.name==='Steel')steel.push([x,z,h]);
   if(p.getY(i)<-32)footings.push([x,z,h]);
  }
 });
 const line=track.slice(6,14);
 const approaches=buildLandmark('kylling',()=>0).attributes.position;
 for(const [x,z,h] of track.filter((_,i)=>i<=6||i>=13))close(at(x,z),h-.46,.01);
 for(const i of [0,7]){
  const [x,z,h]=line[i],[u,v]=line[i?6:1];
  const length=Math.hypot(u-x,v-z);
  for(const sign of [-1,1]){
   const rx=x+sign*.755*(z-v)/length,rz=z+sign*.755*(u-x)/length;
   let miss=Infinity;
   for(let j=0;j<approaches.count;j++){
    miss=Math.min(miss,Math.hypot(approaches.getX(j)-rx,approaches.getZ(j)-rz,approaches.getY(j)+583-h));
   }
   close(miss,.0375,.0015);
   close(Math.min(...steel.map(([a,b,y])=>Math.hypot(a-rx,b-rz,y-h))),.0375,.001);
  }
 }
 assert.ok(footings.length>0);
 for(const [x,z,h] of footings)assert.ok(h<at(x,z));
 const [x,z,h]=line[3];
 close(at(x,z),200.6,.25);
 close(h-at(x,z),58.2,.3);
});

test('all 13 object groups generate finite coloured triangles in the ENLB frame',()=>{
 assert.equal(new Set(sites.map(s=>s[0])).size,13);
 for(const [id,x,z,r] of sites){
  const g=buildLandmark(id,(u,v)=>.035*u+.21*v);
  const {position,color,normal}=g.attributes;
  if(id.endsWith('fossen')){
   for(const a of [g.attributes.uv,g.attributes.riverSlope]){
    assert.equal(a.count,position.count);
    assert.ok(a.array.every(Number.isFinite));
   }
   assert.ok(g.attributes.uv.getY(position.count-1)>100);
  }
  assert.ok(position.count>0&&position.count%3===0,id);
  for(const attr of [position,color,normal]){
   assert.equal(attr.count,position.count);
   assert.ok(attr.array.every(Number.isFinite),id);
  }
  for(let i=0;i<position.count;i++)assert.ok(Math.hypot(position.getX(i)-x,position.getZ(i)-z)<r,id);
  g.dispose();
 }
});

test('pistes and tracks clear trees only in mapped corridors',()=>{
 const excluded=clearCorridors();
 for(const [x,z] of [track[3],[-1648.55,-3442.62],[-2271,-2600]])assert.ok(excluded(x,z));
 assert.ok(!excluded(0,0));
});

test('scenery unloads on long jumps and releases terrain references',()=>{
 const mesh=new GroundPart(plane(1,1));
 const rings=[{mesh,segments:1,bounds:{minX:-10000,minZ:-10000,maxX:10000,maxZ:10000}}];
 const scene=new FlightWorld(0,0);
 let state;
 const layer=createPriorityLandmarks(scene,rings,s=>{state=s;});
 layer.update({x:0,z:0},0);
 assert.deepEqual(state.models,['einbu']);
 layer.update({x:90000,z:60000},1000);
 assert.deepEqual(state.models,[]);
 layer.dispose();
 assert.equal(scene.children.length,0);
});

test('Mardalsfossen has two free flights, spreading curtains and impact spray over the surveyed basins',()=>{
 const ground=(x,z)=>at(x,z)-583;
 const g=buildLandmark('mardalsfossen',ground);
 const {position:p,riverSlope:grade,uv}=g.attributes;
 const drops=[[-6504,-26314,-6497,-26370,257],[-6354,-26609,-6360,-26689,190]];
 for(const [x,z,u,v,h] of drops){
  close(ground(x,z)-ground(u,v),h,1);
  let clearance=0,width=0,mist=0;
  for(let i=0;i<p.count;i++){
   const a=p.getX(i),b=p.getZ(i),f=grade.getX(i);
   if(f<0&&Math.hypot(a-u,b-v)<70)mist++;
   if(f<1||f>=2||b>z+3||b<v-3)continue;
   clearance=Math.max(clearance,p.getY(i)-ground(a,b));
   if(f>1.8)width=Math.max(width,Math.abs(a-u));
   assert.ok(Number.isFinite(uv.getY(i)));
  }
  assert.ok(clearance>30&&width>19&&mist>=30,JSON.stringify({clearance,width,mist}));
 }
 g.dispose();
});

test('the Mardal replacement covers the straight ELVIS chord and retains downstream water',()=>{
 for(let i=0;i<=30;i++){
  const t=i/30;
  assert.ok(inMardalChannel(-6342.1-17.8*t,-26580.5-192.6*t));
 }
 assert.ok(!inMardalChannel(-6346,-26820));
 assert.ok(!inMardalChannel(-6460,-26600));
});
