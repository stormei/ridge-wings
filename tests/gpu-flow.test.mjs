import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {createFlightFrameBudget} from '../src/rendering/babylon/flight-frame-budget.js';
import {createLakeMirror,selectWater,reuseSparseCapture} from '../src/rendering/babylon/lake-mirror.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';

test('solid-angle estimate resets and changes with visible coverage',()=>{
 const c=new PilotCamera(60,1.6,.1,80000);
 c.position.set(0,10,0);c.lookAt(0,0,-300);c.updateMatrixWorld();
 const coverage={project:true};
 const level=(x,z)=>z<-600&&Math.abs(x)<25?0:null;
 assert.deepEqual(selectWater(c,level,null,null,coverage),selectWater(c,level));
 assert.ok(coverage.fraction>0&&coverage.fraction<.015&&coverage.nearest>600);
 selectWater(c,()=>0,null,null,coverage);
 assert.ok(coverage.fraction>.1);
 selectWater(c,null,null,null,coverage);
 assert.equal(coverage.fraction,0);
 assert.equal(coverage.nearest,Infinity);
});

test('sparse mirror motion, lens, view, level, age and nearest-distance limits',()=>{
 const previous={level:2,river:true,fraction:.001,nearest:300,time:0,
  world:Matrix.Translation(0,50,0),xScale:1.25,yScale:2,shiftX:0,shiftY:0};
 const source={world:Matrix.Translation(2,50,0),projection:Matrix.Scaling(1.25,2,1)};
 const selected={river:true,level:2};
 const coverage={fraction:.01,nearest:400};
 const use=(at=120,conflict=false)=>reuseSparseCapture(previous,selected,coverage,source,at,{width:832,height:520},conflict);
 assert.ok(use());
 assert.equal(use(-1),false);
 assert.equal(use(180),false);
 assert.ok(use(180,true));
 assert.equal(use(200,true),false);
 source.world=Matrix.Translation(4.5,50,0);
 assert.equal(use(),false);
 assert.ok(use(120,true));
 for(const bad of [Matrix.Translation(4.8,50,0),Matrix.Translation(0,52,0),Matrix.RotationZ(.1)]){
  source.world=bad;
  assert.equal(use(120,true),false);
 }
 source.world=Matrix.Translation(2,50,0);
 for(const [target,key,value] of [[coverage,'nearest',170],[previous,'nearest',100],[previous,'fraction',.02],
  [coverage,'fraction',.02],[source,'orthographic',true],[previous,'orthographic',true],[previous,'xScale',2],
  [previous,'shiftY',.02],[selected,'level',2.4],[selected,'river',false]]){
  const original=target[key];
  target[key]=value;
  assert.equal(use(100,true),false,key);
  target[key]=original;
 }
 previous.river=selected.river=false;
 assert.ok(use());
 selected.level=2.01;
 assert.equal(use(),false);
 assert.equal(previous.time,0);
});

test('contention reserves only one following submission, with cold probes and near uploads protected',()=>{
 const budget=createFlightFrameBudget({dataset:{}},{now:()=>0});
 try{
  budget.terrain(16);budget.begin();
  assert.ok(budget.waterConflict);
  budget.yieldWater();budget.yieldWater();budget.finish();
  budget.begin();
  assert.ok(budget.deferMovingShadows());
  assert.deepEqual(budget.captures(true,true,false,false,false),{cabin:false,outdoor:false});
  assert.equal(budget.waterConflict,false);
  budget.waterCapture();budget.finish();budget.begin();
  assert.equal(budget.captures(true,false,false,false,false).cabin,true);
  assert.ok(budget.waterConflict);
  budget.yieldWater();budget.finish();budget.begin();
  assert.equal(budget.terrain(18),null);
  assert.deepEqual(budget.captures(true,true,false,true,true),{cabin:true,outdoor:true});
  assert.equal(budget.stats.waterYields,2);
 }finally{budget.dispose();}
 assert.equal(budget.waterConflict,false);
});

test('sparse river keeps a paired projection until a new capture, invalidates on lighting and terrain changes',t=>{
 const prior=globalThis.location;
 globalThis.location={search:'?gpuFlow=1'};
 t.after(()=>{if(prior)globalThis.location=prior;else delete globalThis.location;});
 let clock=0;
 t.mock.method(performance,'now',()=>clock);
 const input=new PilotCamera(60,1.6,.1,80000);
 input.position.set(0,10,0);input.lookAt(0,0,-300);
 const engine=new NullEngine(),scene=new Scene(engine);
 const renderer={scene,materials:{terrain:{revision:1}},domElement:{dataset:{},width:1280}};
 const field={sky:{name:'Sky'},reflected:{name:'Cloud'},solar:{x:0,y:1,z:0,w:1}};
 const water={setTexture(){return this;},setVector4(){return this;},setMatrix(k,m){this.matrix=m;return this;}};
 const mirror=createLakeMirror(renderer,water,field,input,true);
 mirror.levelAt=()=>null;
 mirror.riverAt=(x,z)=>z<-600&&Math.abs(x)<25?0:null;
 const tick=(at,x)=>{
  clock=at;input.position.x=x;input.updateMatrixWorld();mirror.begin();
  mirror.submit();mirror.end();
  return mirror.stats.passes;
 };
 try{
  assert.equal(tick(0,0),1);
  const first=water.matrix.clone();
  assert.equal(tick(100,1),1);
  assert.equal(mirror.stats.sparseReused,1);
  assert.ok(first.equals(water.matrix));
  field.solar.w=.5;
  assert.equal(tick(120,1.1),2);
  renderer.materials.terrain.revision++;
  assert.equal(tick(230,2),3);
  assert.equal(tick(330,3),3);
  assert.equal(tick(450,4),4);
  assert.equal(tick(451,120),5);
  assert.equal(mirror.target.getRenderWidth(),832);
 }finally{
  mirror.dispose();
  assert.equal(renderer.lakeMirror,null);
  assert.equal(scene.customRenderTargets.length,0);
  engine.dispose();
 }
});

test('Bjorli runway schedule uses fewer mirror passes and fewer synthetic conflicts at equal resolution',async t=>{
 // A controlled visibility workload, not a GPU timing or image test.
 // Keep only the mapped Rauma and inject a competing job every ninth tick.
 const {BJORLI_RUNWAY:strip}=await import('../src/scenery/bjorli/bjorli-airfield-layout.js');
 const {channelAt}=await import('../src/scenery/bjorli/m16-channel.js');
 const {reviewPose}=await import('../src/ui/scenery-review/presets.js');
 const a=strip.headingDeg*Math.PI/180;
 const poses=Array.from({length:1200},(_,i)=>{
  const f=i/1200,z=-366+660*f,x=11+6*Math.sin(2*Math.PI*f);
  const rise=Math.max(0,(Math.abs(2*f-1)-.31)/.69);
  const agl=5+36*rise*rise*(3-2*rise);
  return reviewPose({x:strip.centerX+z*Math.sin(a)-x*Math.cos(a),z:strip.centerZ-z*Math.cos(a)-x*Math.sin(a),
   agl,heading:strip.headingDeg+10*Math.sin(Math.PI*2*f),pitch:-14-.36*agl},
   {elevationMsl:()=>583,frame:{toSceneY:h=>h-583}});
 });
 const prior=globalThis.location;
 t.after(()=>{if(prior)globalThis.location=prior;else delete globalThis.location;});
 let clock=0;
 t.mock.method(performance,'now',()=>clock*1000/60);
 function replay(flow){
  clock=0;
  globalThis.location={search:flow?'?gpuFlow=1':''};
  const input=new PilotCamera(46.5,1.6,.03,80000);
  const engine=new NullEngine(),scene=new Scene(engine);
  const renderer={scene,domElement:{dataset:{},width:1280}};
  const field={sky:{name:'Sky'},reflected:{name:'Cloud'}};
  const water={setTexture(){return this;},setVector4(){return this;},setMatrix(){return this;}};
  const mirror=createLakeMirror(renderer,water,field,input,true);
  mirror.levelAt=()=>null;
  mirror.riverAt=(x,z)=>{
   const p=channelAt(x,z);
   return p?.bank>0?p.level-583+.06:null;
  };
  let conflicts=0;
  const budget=scene.flightBudget=createFlightFrameBudget(renderer.domElement);
  budget.terrain(16);
  try{
   for(const pose of poses){
    budget.begin();budget.shadows(clock%9===0);
    input.position.set(...pose.slice(7,10));
    input.quaternion.set(...pose.slice(10));input.updateMatrixWorld();
    mirror.begin();
    if(mirror.active&&clock%9===0)conflicts++;
    if(mirror.active)budget.waterCapture();
    mirror.submit();mirror.end();
    budget.finish();clock++;
   }
   return {passes:mirror.stats.passes,conflicts,width:mirror.target.getRenderWidth(),height:mirror.target.getRenderHeight()};
  }finally{budget.dispose();mirror.dispose();engine.dispose();}
 }
 const control=replay(false),trial=replay(true);
 t.diagnostic(JSON.stringify({control,trial}));
 assert.equal(trial.width,control.width);
 assert.equal(trial.height,control.height);
 assert.ok(trial.passes>0&&trial.passes<control.passes);
 assert.ok(trial.conflicts<control.conflicts);
});

test('M6 warm reflection forecast separates distant terrain and probes without changing close water cadence',t=>{
 const prior=globalThis.location;
 t.after(()=>{if(prior)globalThis.location=prior;else delete globalThis.location;});
 let frame;
 t.mock.method(performance,'now',()=>frame*1000/60);
 function run(enabled){
  frame=0;
  globalThis.location={search:'?location=bjorli&terrainV2=1&terrainM2=1&terrainM3=1&terrainM4=1&terrainM5=1&terrainM6=1&gpuFlow=1&mirrorSchedule='+enabled};
  const input=new PilotCamera(55,1.6,.1,80000);
  input.position.set(0,10,0);input.lookAt(0,0,-60);
  const engine=new NullEngine(),scene=new Scene(engine);
  const renderer={scene,domElement:{dataset:{},width:1280}};
  const field={sky:{name:'Sky'},reflected:{name:'Cloud'}};
  const water={setTexture(){return this;},setVector4(){return this;},setMatrix(){return this;}};
  const mirror=createLakeMirror(renderer,water,field,input,true);
  mirror.levelAt=()=>0;
  const budget=scene.flightBudget=createFlightFrameBudget(renderer.domElement);
  budget.terrain(16);
  const times=[];
  let uploads=0,conflicts=0,probes=0,want=false;
  try{
   for(;frame<100;frame++){
    if(frame%5===0&&frame>0){
     budget.terrain(12);
     want=true;
    }
    budget.begin();
    if(budget.captures(want,false,false,false,false).cabin){want=false;probes++;}
    input.position.x=frame*.45;input.updateMatrixWorld();
    mirror.begin();
    if(mirror.active){times.push(frame);budget.waterCapture();}
    mirror.submit();mirror.end();
    budget.finish();
    uploads+=budget.renderedUploads;
    if(budget.renderedUploads&&times.at(-1)===frame)conflicts++;
   }
   return {times,uploads,probes,conflicts,hits:budget.stats.predictionHits};
  }finally{budget.dispose();mirror.dispose();engine.dispose();}
 }
 const control=run(0),candidate=run(1);
 t.diagnostic(JSON.stringify({control,candidate}));
 assert.deepEqual(candidate.times,control.times);
 assert.equal(candidate.hits,control.times.length-1);
 assert.equal(candidate.uploads,control.uploads);
 assert.equal(candidate.probes,control.probes);
 assert.equal(candidate.conflicts,1);
 assert.ok(candidate.conflicts<control.conflicts);
});

test('mirror forecast preserves forced, near and deadline terrain releases',async()=>{
 const budget=createFlightFrameBudget({dataset:{}},{now:()=>0,frameLimit:1});
 try{
  budget.terrain(16);budget.begin();
  budget.reserveWater();budget.reserveWater();
  const due=budget.terrain(13);
  budget.finish();
  await due;
  assert.equal(budget.stats.deadline,1);
  budget.begin();
  assert.equal(budget.terrain(18),null);
  assert.equal(budget.terrain(10,true),null);
  assert.equal(budget.captures(true,false,false,true,false).cabin,true);
  budget.waterCapture();budget.finish();
  assert.equal(budget.renderedUploads,3);
  assert.equal(budget.stats.waterReservations,1);
  assert.equal(budget.stats.predictionUploads,1);
 }finally{budget.dispose();}
});
