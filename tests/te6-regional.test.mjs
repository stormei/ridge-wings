import test from 'node:test';
import assert from 'node:assert/strict';

// Flight shaders and forest pages resolve the trial once at module load.
// node --test isolates this file from the M3 and default-flight fixtures.
const search='?location=bjorli&terrainDetail=1&terrainV2=1&terrainM2=1&terrainM3=1&terrainM4=1&terrainM5=1&terrainM6=1';
globalThis.location={search};
const {enlbMaterialRadius,enlbRegional,materialExtent}=await import('../src/scenery/bjorli/te3-trial.js');
const {forestBlend}=await import('../src/scenery/vegetation/habitat.js');
const {coniferResponse}=await import('../src/rendering/babylon/bjorli-forest.js');
const {useRiverSlabs}=await import('../src/scenery/bjorli/te2-rocks.js');
const {buildShore,shorelineCells}=await import('../src/scenery/bjorli/shore-details.js');
const {channelAt}=await import('../src/scenery/bjorli/m16-channel.js');
const {tile}=await import('./fixtures/enlb-ground.mjs');
const {displacementAt,reliefInfluence}=await import('../src/scenery/bjorli/te2-displacement.js');
const {createBjorliTerrain}=await import('../src/simulation/bjorli-terrain.js');

test('regional coverage requires every terrain stage at the Bjorli origin',()=>{
 assert.equal(materialExtent,5000);
 for(const name of ['location','terrainV2','terrainM2','terrainM3','terrainM4','terrainM5','terrainM6']){
  const q=new URLSearchParams(search);
  q.set(name,name==='location'?'molde':'0');
  for(let i=0;i<2;i++){
   assert.equal(enlbRegional(q),false);
   assert.equal(enlbMaterialRadius(q),['terrainM4','terrainM5','terrainM6'].includes(name)?500:0);
   q.delete(name);
  }
 }
});

test('forest and mineral detail feather symmetrically and leave lake and remote reaches alone',()=>{
 assert.match(coniferResponse(true),/smoothstep\(4952\.,5000\./);
 for(const sign of [-1,1]){
  assert.equal(forestBlend(sign*500,0),1);
  assert.equal(forestBlend(sign*4952,sign*4952),1);
  assert.equal(forestBlend(0,sign*4976),.5);
  assert.equal(forestBlend(sign*5000,0),0);
  const point={seed:37,x:sign*2600,z:sign*2300,lake:false};
  assert.equal(useRiverSlabs(point),true);
  assert.equal(useRiverSlabs({...point,x:sign*4984}),false);
  assert.equal(useRiverSlabs({...point,lake:true}),false);
 }
});

test('regional masked materials use the survey only within one kilometre and exclude arrival sites',t=>{
 const extra={groundDetail:{ready:true,value:{}}};
 const {fragment,vertex}=tile(t,'SubstrateGroundSurveyM3',{value:{}},extra);
 const code=fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
 assert.match(vertex.CUSTOM_VERTEX_UPDATE_WORLDPOS,/worldPos.xz\)<vec2f\(500\.\)/);
 assert.match(code,/regionalWeight=\(1\.-within\)\*smoothstep\(0\.,96\.,5000\.-regionalDistance\)/);
 assert.match(code,/regionalBed\*allow\*mappedGrowth/);
 assert.match(code,/regionalBed\*plants.w\*\(1\.-coverage\)/);
 assert.match(code,/clearBed=saturate\(1\.-useMask.x-useMask.y\).*max\(useMask.z,useMask.w\)/);
 const arrival=tile(t,'SubstrateArrivalGround',{value:{}},{...extra,siteFrame:{}});
 assert.doesNotMatch(arrival.fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS,/regionalWeight|surveyRelief/);
});

test('a missing terrain sample interrupts the shore search, including at regional deposits',()=>{
 const p=[...shorelineCells().values()].flatMap(c=>c.points)
  .find(p=>!p.lake&&p.x>900&&useRiverSlabs(p)&&channelAt(p.x,p.z)?.distance<65);
 assert.ok(p);
 const level=channelAt(p.x,p.z).level-583+.06;
 const build=ground=>buildShore({points:[p]},ground,583,611,true,true);
 for(const missing of [null,NaN,undefined]){
  let samples=0;
  const heights=[level-1,level+2,missing];
  const layout=build(()=>heights[samples++]);
  assert.equal(samples,3);
  assert.deepEqual(layout,build(()=>null));
 }
});

test('the regional shoreline has eligible mapped reaches on both sides of the airfield',t=>{
 let cells=0,candidates=0,eligible=0,east=0,west=0;
 for(const cell of shorelineCells().values()){
  const before=eligible;
  for(const p of cell.points){
   const distance=Math.max(Math.abs(p.x),Math.abs(p.z));
   if(p.lake||distance>=5000){assert.equal(useRiverSlabs(p),false);continue;}
   if(distance<500)continue;
   candidates++;
   if(!useRiverSlabs(p)||!(channelAt(p.x,p.z)?.distance<=65))continue;
   eligible++;
   west=Math.min(west,p.x);
   east=Math.max(east,p.x);
  }
  if(before!==eligible)cells++;
 }
 t.diagnostic(JSON.stringify({cells,candidates,eligible,east,west}));
 assert.ok(cells>0&&eligible>0&&eligible<=candidates&&east>2000&&west< -2000);
});

test('visual expansion cannot extend displacement, change DTM contact or move the atmospheric sample',()=>{
 const airport={lat:62.235,lon:8.245278,elevationM:583,headingDeg:120,runwayM:850,widthM:12};
 const terrain=createBjorliTerrain(airport,new Map(),{dtm10:()=>608});
 const bounds={minX:-6000,maxX:6000,minZ:-6000,maxZ:6000};
 for(const x of [-5000,-2400,-500,500,2400,5000]){
  assert.equal(displacementAt(null,x,0),0);
  assert.equal(reliefInfluence(x,0,bounds),0);
  assert.equal(terrain.elevationMsl(x,2200),608);
  assert.equal(terrain.atmosphereMsl(x,2200),608);
 }
});
