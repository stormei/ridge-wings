import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {GroundPart,attachGround,groundStyle} from '../src/scenery/airfield/ground.js';
import {createRivers} from '../src/scenery/water/river-water.js';
import {riverPanel} from '../src/scenery/bjorli/m16-surface.js';
import {rapidPanel} from '../src/scenery/bjorli/rapids.js';
import {createGameplayCoastMask} from '../src/scenery/water/gameplay-coast-mask.js';
import {createShorelineImageryBlend} from '../src/scenery/terrain/shoreline-imagery-blend.js';

function fixture(t){
 const engine=new NullEngine(),scene=new Scene(engine),materials=createMaterialLibrary(scene);
 const layer=createAirfieldLayer({scene,materials,frustum:{intersectsSphere:()=>true}});
 const owner={matrixWorld:{elements:Matrix.Translation(53000,580,61000).m}};
 const draw=()=>{layer.begin();layer.submit(owner,{layers:{mask:1}});};
 t.after(()=>{layer.dispose();materials.dispose();scene.dispose();engine.dispose();});
 return {scene,owner,layer,draw};
}

test('mapped river refresh replaces GPU geometry while retaining the draw and its material',t=>{
 const {scene,owner,layer,draw}=fixture(t);
 let height=1;
 const stream=createRivers({scene:owner,rivers:[{id:42,width:20,points:[[0,0],[50,0]]}],
  sampleHeight:()=>height,isReady:()=>true});
 const eye={x:0,z:0};
 stream.update(eye,0);draw();
 const [part]=stream.root.children;
 const {mesh}=layer.entries.get(part),{material}=mesh;
 assert.equal(mesh.getVerticesData('position')[1],Math.fround(1.18));
 assert.ok(mesh.getVerticesData('reachEnd').every(v=>v===1000));
 assert.ok(mesh.getVerticesData('horizonA').every(v=>v===0));
 assert.ok(mesh.getVerticesData('horizonB').every(v=>v===0));
 for(let i=1;i<=4;i++){
  const old=mesh.geometry;
  height++;
  stream.update(eye,16*i);draw();
  assert.equal(layer.entries.get(part).mesh,mesh);
  assert.equal(mesh.material,material);
  assert.equal(mesh.getVerticesData('position')[1],Math.fround(height+.18));
  assert.ok(old.isDisposed(),'replaced geometry must be released');
  assert.equal(scene.geometries.length,1);
 }
 stream.dispose();
 assert.equal(layer.entries.size,0);
 assert.equal(scene.geometries.length,0);
 assert.equal(owner.airfieldParts.length,0);
});

test('Rauma four-component wake and deflection data survive Babylon upload',t=>{
 const {owner,layer,draw}=fixture(t);
 const panel=riverPanel(-6912,-7680,583);
 const {water,stones}=rapidPanel(panel,-6912,-7680,583);
 const part=attachGround(owner,new GroundPart(water,groundStyle()));
 draw();
 const mesh=layer.entries.get(part).mesh;
 const field=mesh.getVerticesData('color');
 assert.equal(field.length,4*mesh.getTotalVertices());
 assert.deepEqual(field,water.attributes.color.array);
 assert.ok(field.some((value,i)=>i%4===3&&value>.1&&value<1));
 assert.ok(field.some((value,i)=>i%4===0&&value<0));
 part.dispose();panel.dispose();stones.dispose();
});

test('coast handover retains an independent GPU source while a detail tile is retired',async t=>{
 const previous=globalThis.document;
 globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:new Uint8Array(64).fill(255)})})})};
 const coast=createGameplayCoastMask({lat:62.745594,lon:7.267617},false,async()=>({width:4,height:4}));
 const blend=createShorelineImageryBlend({metadata:{}});
 t.after(()=>{
  blend.dispose();coast.dispose();
  if(previous)globalThis.document=previous;else delete globalThis.document;
 });
 await coast.ready;
 await new Promise(resolve=>setImmediate(resolve));
 const slot=coast.slots.find(s=>s.loaded.value);
 assert.ok(slot);
 const {x,y,z,w}=slot.bounds.value;
 const eye={x:x+z/2,z:y+w/2};
 blend.update([],coast,eye,0);
 const copy=blend.uniforms.shoreMask.value;
 assert.notEqual(copy,slot.texture.value);
 assert.deepEqual(copy.image.data,slot.texture.value.image.data);
 let releases=0;
 copy.onDisposeObservable.add(()=>releases++);
 coast.dispose();
 assert.equal(releases,0);
 blend.update([],coast,eye,10);
 blend.update([],coast,eye,400);
 assert.equal(releases,1);
});

test('partial rapid patches refresh beyond 105 metres with worker-safe plain coordinates',async t=>{
 const {Vector3}=await import('@babylonjs/core/Maths/math.vector.js');
 const {createRapids}=await import('../src/scenery/bjorli/rapids-stream.js');
 const jobs=[],previous=globalThis.Worker;
 let worker;
 globalThis.Worker=class {
  constructor(){worker=this;}
  postMessage(data){jobs.push(structuredClone(data));}
  terminate(){}
 };
 t.after(()=>{if(previous)globalThis.Worker=previous;else delete globalThis.Worker;});
 const root=new GroundPart(),state={eye:new Vector3(30,12,45)};
 const stream=createRapids(root,state,583,true);
 const base=new GroundPart(riverPanel(-6912,-7680,583));
 t.after(()=>{stream.dispose();base.dispose();});
 base.userData.rapidReach={distanceToPoint:()=>10};
 const resident=new Map([['moving',base]]);
 stream.update(null,resident);
 assert.deepEqual(jobs[0].eye,{x:30,y:12,z:45});
 worker.onmessage({data:{id:'moving',partial:true,water:{
  position:{size:3,array:new Float32Array([0,0,0,0,0,1,1,0,0])},index:new Uint16Array([0,1,2])
 }}});
 state.eye.x+=105;stream.update(null,resident);
 assert.equal(jobs.length,1);
 state.eye.x+=1;stream.update(null,resident);
 assert.equal(jobs.length,2);
 assert.deepEqual(jobs[1].eye,{x:136,y:12,z:45});
 assert.equal(root.children.length,1);
 assert.equal(base.visible,false);
});
