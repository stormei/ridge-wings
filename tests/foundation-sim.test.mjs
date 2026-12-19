import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalFrame,relativePosition} from '../src/simulation/local-frame.js';
import {createBjorliTerrain,resolveBjorliDropoff} from '../src/simulation/bjorli-terrain.js';
import {fractionalTile} from '../src/scenery/terrain/terrain-grid-source.js';
import {syncPhysicsGround} from '../src/scenery/terrain/terrain-physics.js';

const airport={lat:62.235,lon:8.245278,elevationM:583,headingDeg:120,runwayM:850,widthM:12};
const frame=createLocalFrame(airport);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);

test('regional projection preserves east, south and MSL altitude across the flying area',()=>{
 for(const [x,z] of [[0,0],[-60000,60000],[1000,-2000]]){
  const {lat,lon}=frame.toGeographic(x,z);
  assert.equal(Math.sign(lat-airport.lat),Math.sign(-z)||0);
  assert.equal(Math.sign(lon-airport.lon),Math.sign(x));
  const local=frame.toLocal(lat,lon);
  near(local.x,x);near(local.z,z);
 }
 assert.equal(frame.toSceneY(1583),1000);
 assert.equal(frame.toMsl(-583),0);
 assert.equal(frame.toSceneY(null),null);
 assert.throws(()=>createLocalFrame({...airport,lat:90}),RangeError);
});

test('view-origin shifts preserve aircraft offset without mutating simulation state',()=>{
 const aircraft=Object.freeze({x:60000.0001,y:450,z:-2500});
 const landmark={...aircraft,x:60000};
 for(const origin of [landmark,{x:59999,y:410,z:-2400}]){
  const view=relativePosition(aircraft,origin),point=relativePosition(landmark,origin);
  assert.ok(Math.abs(Math.fround(view.x)-Math.fround(point.x)-.0001)<1e-7);
 }
});

test('terrain derivatives yield downhill true bearing and upward normal',()=>{
 const terrain=createBjorliTerrain(airport,new Map(),{dtm10:(x,z)=>x+z});
 const result=terrain.sample(2100,1000,50);
 assert.equal(result.elevationMslM,3100);
 assert.equal(result.resolutionM,10);
 near(result.aspectDeg,315);
 near(result.slopeDeg,Math.atan(Math.SQRT2)*180/Math.PI);
 near(result.normal.x,-1/Math.sqrt(3));near(result.normal.y,1/Math.sqrt(3));
 near(result.normal.z,-1/Math.sqrt(3));
 assert.throws(()=>terrain.sample(2100,1000,0),RangeError);
});

test('runway, apron, lake and DTM1 blend are independent of mesh visibility',()=>{
 const patch=new Uint8Array(2000*2000*4);
 // Sparse 700 m patch at the centre and 60 m inside its eastern boundary.
 for(const x of [0,939.5])for(const col of [Math.floor(x+999.5),Math.floor(x+999.5)+1]){
  for(const row of [999,1000])patch.set([31,64],4*(row*2000+col));
 }
 const waterPolygons=[{outer:[[2000,0],[2100,0],[2100,100],[2000,100]],holes:[]}];
 const terrain=createBjorliTerrain({...airport,waterPolygons,waterElevationM:611},new Map(),
  {dtm10:()=>600,dtm1:()=>patch});
 const runway=terrain.sample(0,0);
 assert.equal(runway.surface,'runway');assert.equal(runway.aspectDeg,null);
 assert.equal(runway.elevationMslM,583);
 assert.equal(terrain.sample(230.8,233.1).surface,'apron');
 assert.equal(terrain.elevationMsl(230.8,233.1),583);
 const blend=terrain.sample(939.5,0);
 assert.equal(blend.elevationMslM,650);assert.equal(blend.source,'Kartverket DTM1/DTM10');
 assert.equal(terrain.sample(2050,50).surface,'water');
 assert.equal(terrain.elevationMsl(2050,50),611);
});

test('missing data holds JSBSim ground, unlike real sea level, across load and eviction',()=>{
 const tiles=new Map(),terrain=createBjorliTerrain(airport,tiles);
 const x=11000,z=0,{lat,lon}=frame.toGeographic(x,z);
 const writes=[],fdm={setPropertyValue:(...args)=>writes.push(args)};
 assert.equal(terrain.sample(x,z).available,false);
 assert.equal(terrain.elevationMsl(NaN,z),null);
 for(const zoom of [10,13]){
  const t=fractionalTile(lat,lon,zoom),pixels=new Uint8Array(256*256*4);
  for(let i=0;i<pixels.length;i+=4)pixels[i]=zoom===10?128:129;
  tiles.set(`${zoom}/${Math.floor(t.x)}/${Math.floor(t.y)}`,pixels);
  const result=terrain.sample(x,z,50000);
  assert.equal(result.available,true);
  assert.equal(result.normal,null);
  assert.equal(result.source,'Mapzen Terrarium z'+zoom);
  syncPhysicsGround(fdm,result.elevationMslM);
 }
 tiles.clear();
 assert.equal(syncPhysicsGround(fdm,terrain.elevationMsl(x,z)),false);
 assert.deepEqual(writes,[['position/terrain-elevation-asl-ft',0],['position/terrain-elevation-asl-ft',256/.3048]]);
});

test('launch altitude uses the same fallback DEM as contact when z11 is missing',()=>{
 const tiles=new Map(),terrain=createBjorliTerrain(airport,tiles);
 const preview={x:11000,z:0,y:304.8,aglFt:1000};
 assert.throws(()=>resolveBjorliDropoff(terrain,preview),/unavailable/);
 const {lat,lon}=frame.toGeographic(preview.x,preview.z);
 const t=fractionalTile(lat,lon,13),pixels=new Uint8Array(256*256*4);
 for(let i=0;i<pixels.length;i+=4)pixels[i]=132;
 tiles.set(`13/${Math.floor(t.x)}/${Math.floor(t.y)}`,pixels);
 const launch=resolveBjorliDropoff(terrain,preview);
 assert.equal(launch.groundMslM,1024);
 near(frame.toMsl(launch.y)-launch.groundMslM,304.8);
});

test('runway metadata respects the mapped centre offset at both ends',async()=>{
 const {BJORLI_RUNWAY:r}=await import('../src/scenery/bjorli/bjorli-airfield-layout.js');
 const terrain=createBjorliTerrain({...airport,headingDeg:r.headingDeg},new Map(),{dtm10:()=>600});
 const angle=r.headingDeg*Math.PI/180;
 const surface=d=>terrain.sample(r.centerX+d*Math.sin(angle),r.centerZ-d*Math.cos(angle)).surface;
 for(const direction of [-1,1]){
  assert.equal(surface(424*direction),'runway');
  assert.notEqual(surface(426*direction),'runway');
 }
});
