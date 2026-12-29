import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {bankMask,channelWGSL,shoalWGSL} from '../src/rendering/babylon/bjorli-banks.js';
import {waterFragment} from '../src/rendering/babylon/water.js';
import {waterRuns} from '../src/scenery/bjorli/bjorli-water-runs.js';

test('water runs match the local WorldCover extract and stay in row bounds',()=>{
 assert.equal(execFileSync(process.execPath,['scripts/m12-water-mask.mjs'],{encoding:'utf8'}),
  readFileSync('src/scenery/bjorli/bjorli-water-runs.js','utf8'));
 for(let i=0;i<waterRuns.length;i+=3){
  const [row,a,b]=waterRuns.slice(i,i+3);
  assert.ok(row>=0&&row<800&&a>=0&&a<b&&b<=800);
 }
});

test('local river shading leaves every lake discard byte intact, even near mask edges',()=>{
 const w=899,h=807,source=new Uint8Array(4*w*h);
 for(let i=0;i<w*h;i++)source[4*i+3]=i%256;
 const packed=bankMask(source,w,h);
 for(let i=0;i<w*h;i++)assert.equal(packed[i*2],i%256);
 const at=(x,z)=>packed[(Math.floor((z+1600)/4)*w+Math.floor((x+1600)/4))*2+1];
 assert.equal(at(0,0),0);
 assert.equal(at(-150,-255),255);
 assert.equal(at(1660,-255),0);
 assert.ok(packed.some((v,i)=>i%2===1&&v>0&&v<255));
 assert.throws(()=>bankMask(source,799,h),RangeError);
});

test('both water lighting profiles share a lake bank response only for the enabled variant',()=>{
 for(const valley of [true,false]){
  assert.doesNotMatch(waterFragment(valley),/bankMap|shallows|capillary/);
  const code=waterFragment(valley,true);
  assert.ok(code.includes(shoalWGSL));
  assert.match(code,/normalSlope=.*chop\+small/);
  assert.equal(code.includes('lakeSkyVisibility(point,reflected)'),valley);
 }
 assert.match(channelWGSL,/naturalSurface/);
 assert.doesNotMatch(channelWGSL,/discard|vertexOutputs/);
});

test('Bjorli reflections use the world eye even with a rebased cockpit camera',async t=>{
 const {PilotCamera,FlightWorld}=await import('../src/rendering/babylon/flight-world.js');
 const {NullEngine}=await import('@babylonjs/core/Engines/nullEngine.js');
 const {Scene}=await import('@babylonjs/core/scene.js');
 const {Vector3}=await import('@babylonjs/core/Maths/math.vector.js');
 const {createWater}=await import('../src/rendering/babylon/water.js');
 const engine=new NullEngine(),scene=new Scene(engine);
 const renderer={scene,camera:{position:Vector3.Zero()},materials:{texture:t=>t}};
 const camera=new PilotCamera(),parent=new FlightWorld(0,0);
 // The pilot pose is absolute. Compose the local cockpit offset against the moving aircraft frame.
 const seat=new Vector3(0,22,0);
 parent.position.set(6800,28,839);
 const ctx={setTransform(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},
  getImageData(x,y,w,h){return {data:new Uint8ClampedArray(w*h*4)};}};
 const waterPolygon={outer:[[6000,0],[10000,0],[10000,4000],[6000,4000]],holes:[]};
 const previous=globalThis.document;
 let water;
 t.after(()=>{water?.dispose();engine.dispose();});
 try{
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  water=createWater(new FlightWorld(0,0),renderer,{icao:'ENLB',elevationM:583,waterElevationM:611,waterPolygon},camera);
 }finally{
  if(previous===undefined)delete globalThis.document;
  else globalThis.document=previous;
 }
 const surface=water.mesh.material;
 const captured=[];
 const set=surface.setVector3.bind(surface);
 surface.setVector3=(name,value)=>{
  if(name==='eye')captured.push(value.asArray());
  return set(name,value);
 };
 for(const x of [6800,6862]){
  parent.position.x=x;parent.updateMatrixWorld();
  Vector3.TransformCoordinatesToRef(seat,parent.world,camera.position);
  water.update(camera.position,1,{windFrom:260,windKts:12},Vector3.Up(),1,
   {waveSpeed:1,coarse:1,waveSize:1,body:1,reflection:1,sunStrength:1});
 }
 assert.deepEqual(captured,[[6800,50,839],[6862,50,839]]);
 assert.deepEqual(renderer.camera.position.asArray(),[0,0,0]);
});
