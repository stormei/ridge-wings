import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneryRegions,siteFrame,localRings,coverage} from '../src/scenery/terrain/scenery-regions.js';
import {sampleLodSurfaceHeight} from '../src/scenery/terrain/terrain-clipmap.js';
import {fieldFeatures} from '../src/scenery/bjorli/field-features.js';
import {gradeStrip} from '../src/scenery/terrain/site-terrain.js';
import {FlightWorld} from '../src/rendering/babylon/flight-world.js';
import {groundStyle} from '../src/scenery/airfield/ground.js';
import {createForestBatches} from '../src/scenery/vegetation/forest-batches.js';
import {createSiteTerrain} from '../src/scenery/terrain/site-terrain.js';

const molde={icao:'ENML',lat:62.745594,lon:7.267617,elevationM:3,headingDeg:70.98,runwayM:2220};
const bjorli={icao:'ENLB',lat:62.235,lon:8.245278,elevationM:583,headingDeg:122,runwayM:850};
const f=siteFrame(molde,bjorli);
const point=(x,z=0)=>({x:f.x+x*f.sx,z:f.z+z,y:580});
const ring=()=>({mesh:{visible:true,geometry:{attributes:{position:{array:new Float32Array([0,580,0,1,581,0,0,582,1,1,583,1])}}}},zoom:16,
 segments:1,bounds:{minX:f.x-500*f.sx,maxX:f.x+500*f.sx,minZ:f.z-500,maxZ:f.z+500}});
test('Molde departure projects the Bjorli field in the terrain frame on both axes and in MSL',()=>{
 assert.ok(f.x>49000&&f.x<51000&&f.z>56000&&f.z<58000);
 assert.equal(f.y,580);
 const back=siteFrame(bjorli,molde);
 assert.ok(Math.abs(f.x+back.x*f.sx)<1e-7);
 const p=f.local(point(230,241),{});
 assert.ok(Math.abs(p.x-230)<1e-7);
 assert.equal(p.z,241);assert.equal(p.y,0);
 const r=ring(),[local]=localRings(f,[r]);
 assert.ok(Math.abs(sampleLodSurfaceHeight(local,0,0)-1.5)<1e-7);
 r.bounds={...r.bounds,minX:f.x+1};
 assert.equal(sampleLodSurfaceHeight(local,0,0),null);
 assert.equal(gradeStrip(bjorli,230,233,49),0);
 assert.equal(gradeStrip(bjorli,0,0,21),0);
 assert.equal(gradeStrip(bjorli,2000,0,21),21);
});
test('site features are independent of renderer, cockpit, flight and starting location',()=>{
 const baseline=fieldFeatures('?location=bjorli');
 for(const q of ['?location=molde&m79=0','?location=voss&aircraft=ls8','?location=molde&preview=cockpit']){
  assert.deepEqual(fieldFeatures(q),baseline);
 }
 assert.ok(baseline.m79);
 assert.equal(fieldFeatures('?location=molde&field79=0').m79,false);
});
test('only load adjacent sites, wait for coverage, retire and reacquire without duplicate loads',async()=>{
 const r=ring(),states=[];
 let loads=0,released=0;
 const regions=createSceneryRegions({origin:molde,sites:{molde,bjorli},rings:[r],
  load:async({id})=>{assert.equal(id,'bjorli');loads++;return {update(){},dispose(){released++;}};},
  report:(_,phase)=>states.push(phase)});
 const step=async x=>{regions.update(point(x),500,.016);await Promise.resolve();};
 await step(-74000);assert.equal(loads,0);
 await step(-13000);await step(-9000);assert.equal(states.at(-1),'visible');
 r.mesh.visible=false;await step(300);assert.equal(states.at(-1),'resident');
 r.mesh.visible=true;r.zoom=12;await step(100);assert.equal(states.at(-1),'visible');
 r.zoom=17;await step(100);assert.equal(states.at(-1),'detail');
 await step(15500);await step(2000);assert.equal(loads,1);
 await step(19000);assert.equal(released,1);
 await step(100);assert.equal(loads,2);regions.dispose();assert.equal(released,2);
 assert.equal(coverage([r],0,0),0);
});
test('late resources are disposed after a jump out of range',async()=>{
 let resolve,signal,disposed=0;
 const regions=createSceneryRegions({origin:molde,sites:{bjorli},rings:[],
  load:(_,s)=>{signal=s;return new Promise(fn=>{resolve=fn;});}});
 regions.update(point(0),1,.016);regions.update(point(30000),2,.016);
 assert.ok(signal.aborted);resolve({dispose(){disposed++;}});await Promise.resolve();
 assert.equal(disposed,1);
});


test('forest instance positions and subsequent contact updates use the flight frame',()=>{
 const root=new FlightWorld(0,0),materials=Array.from({length:5},()=>groundStyle({unlit:true}));
 const batches=createForestBatches(root,materials,false,f);
 batches.a.add(2,[230,3,241,9,1,.5,2,1,0,0,1,1],0,3);
 const data=root.children[0].geometry.attributes.baseHeight.data.array;
 assert.ok(Math.abs(data[0]-point(230).x)<.01);
 assert.equal(data[1],583);
 assert.ok(Math.abs(data[2]-point(230,241).z)<.01);
 batches.a.refreshContact({x:230,z:241},(x,z)=>{
  assert.ok(Math.abs(x-230)<.01&&Math.abs(z-241)<.01);
  return 4;
 },3);
 assert.equal(data[1],584);
 batches.dispose();materials.forEach(m=>m.dispose());
});

test('arrival runways grade both height arrays but leave other regions untouched',async()=>{
 const site=createSiteTerrain(bjorli,{bjorli,other:{...molde,icao:'TEST'}});
 const frame=siteFrame(bjorli,molde);
 const positions=new Float32Array([frame.x,100,frame.z,0,100,0]),base=new Float32Array([100,100]);
 const active=await site.prepare(7.26,7.28,62.75,62.74);
 site.apply(active,positions,base,.04);
 assert.ok(Math.abs(base[0]-frame.y-.04)<.001);
 assert.equal(positions[1],base[0]);
 assert.equal(base[1],100);
 assert.equal((await site.prepare(8.2,8.3,62.3,62.2)).length,0);
});
