import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Observable} from '@babylonjs/core/Misc/observable.js';
import {createFoundationDiagnostics,rgba8EstimateBytes} from '../src/rendering/babylon/foundation-diagnostics.js';

test('RGBA8 equivalent counts each cache resource once with mip levels, faces and layers',()=>{
 const cube={width:4,height:4,isCube:true,generateMipMaps:true};
 const array={width:3,height:1,depth:4,generateMipMaps:true};
 const volume={width:1,height:1,depth:4,is3D:true,generateMipMaps:true};
 assert.equal(rgba8EstimateBytes([cube,array,cube,volume,{}]),4*(6*21+4*4+7));
});

test('opt-in diagnostics expose missing data and release observers',()=>{
 const canvas={dataset:{}};
 const scene={onMeshRemovedObservable:new Observable(),onTextureRemovedObservable:new Observable(),
  textures:[],getActiveIndices:()=>1368,getActiveMeshes:()=>({length:8})};
 const engine={onBeforeShaderCompilationObservable:new Observable(),getLoadedTexturesCache:()=>[]};
 assert.equal(createFoundationDiagnostics(canvas,scene,engine,null),null);
 const diagnostics=createFoundationDiagnostics(canvas,scene,engine,'1');
 engine.onBeforeShaderCompilationObservable.notifyObservers(engine);
 scene.onMeshRemovedObservable.notifyObservers({});
 const info={render:{calls:12,triangles:456}};
 diagnostics.sample(1,info);
 const first=JSON.parse(canvas.dataset.foundation);
 assert.equal(first.shaderStarts,1);
 assert.equal(first.activeIndices,1368);
 assert.equal(first.triangleEquivalents,456);
 assert.equal(first.meshesRemoved,1);
 assert.equal(first.activeMeshes,8);
 assert.equal(first.gpuMs,null);
 assert.equal(first.sevenRingsMs,null);
 Object.assign(canvas.dataset,{terrainLods:'z18,z17,z16,z15,z14,z13,z12',flightGpuTiming:'available',flightGpuMs:'5.1'});
 diagnostics.sample(30,info);
 const full=JSON.parse(canvas.dataset.foundation);
 assert.ok(full.sevenRingsMs>0);
 assert.equal(full.gpuMs,5.1);
 diagnostics.dispose();
 assert.equal(canvas.dataset.foundation,undefined);
 assert.ok(!engine.onBeforeShaderCompilationObservable.hasObservers());
 assert.ok(!scene.onMeshRemovedObservable.hasObservers());
 assert.ok(!scene.onTextureRemovedObservable.hasObservers());
});
