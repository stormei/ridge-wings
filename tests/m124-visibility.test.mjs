import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {createSceneryVisibility,indexBlocks} from '../src/rendering/babylon/scenery-visibility.js';
import {GroundPart,groundStyle,plane} from '../src/scenery/airfield/ground.js';

test('blocks enclose indexed triangle corners including the final partial block',()=>{
 const p=new Float32Array([0,0,0,21,22,23,4,-1,6,1,0,-7]);
 const indices=new Uint16Array(771).fill(3);
 indices.set([0,1,2],189);
 indices.set([1,2,3],768);
 const {data,size,step}=indexBlocks(p,indices);
 assert.equal(size,5);assert.equal(step,192);
 assert.deepEqual([...data.slice(8,16)],[1,0,-7,0,0,0,0,0]);
 for(let j=0;j<indices.length;j++){
  const block=Math.floor(j/step)*8;
  for(let k=0;k<3;k++)assert.ok(Math.abs(p[indices[j]*3+k]-data[block+k])<=data[block+k+4]);
 }
});
test('large 32-bit road indices stay triangle-aligned and within the slot',()=>{
 const p=new Float32Array(70000*3);
 p[69999*3]=3700;
 const indices=new Uint32Array(393216).fill(69999);
 const {size,step,data}=indexBlocks(p,indices);
 assert.ok(size<=256);assert.equal(step%3,0);
 assert.equal(data[(size-1)*8],3700);
});
test('terrain contact changes produce new bounds without changing topology',()=>{
 const p=new Float32Array(9),indices=new Uint16Array([0,1,2]);
 const a=indexBlocks(p,indices);
 p[4]=60;
 const b=indexBlocks(p,indices);
 assert.equal(a.data[1],0);
 assert.equal(b.data[1]+b.data[5],60);
 assert.deepEqual([...indices],[0,1,2]);
});
test('no compute support leaves the existing direct submission path intact',()=>{
 assert.equal(createSceneryVisibility({getCaps:()=>({supportComputeShaders:false})},{}),null);
});
test('site frame and owner type route buildings and nested transport while excluding runway and preflight',t=>{
 const engine=new NullEngine(),scene=new Scene(engine),materials=createMaterialLibrary(scene);
 const seen=[],renderer={scene,materials,frustum:{intersectsSphere:()=>true},
  sceneryVisibility:{add:(mesh,p)=>seen.push([p.name,mesh.getWorldMatrix().m[12]])}};
 const layer=createAirfieldLayer(renderer);
 t.after(()=>{layer.dispose();materials.dispose();scene.dispose();engine.dispose();});
 const make=name=>Object.assign(new GroundPart(plane(2,2),groundStyle()),{name});
 const group=new GroundPart(),road=make('road'),house=make('house');
 group.position.x=10;group.add(road);
 const owner={matrixWorld:{elements:Matrix.Translation(51000,500,-44000).m},
  airfieldParts:[make('runway')],transportParts:[group],buildingParts:[house]};
 const camera={layers:{mask:1}};
 layer.begin();
 for(const parts of [owner.airfieldParts,owner.transportParts,owner.buildingParts])layer.submit(owner,camera,parts);
 assert.deepEqual(seen,[['road',51010],['house',51000]]);
 renderer.preflight=new Set([road]);
 layer.submit(owner,camera,owner.transportParts);
 layer.submit(owner,{layers:{mask:0}},owner.buildingParts);
 assert.equal(seen.length,2);
});
