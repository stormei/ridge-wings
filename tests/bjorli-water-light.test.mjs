import test from 'node:test';
import assert from 'node:assert/strict';
import {Observable} from '@babylonjs/core/Misc/observable.js';
import {waterFragment} from '../src/rendering/babylon/water.js';
import {bindInlandLight} from '../src/rendering/babylon/inland-light.js';
import {integratedCurrentWGSL,reflectedCurrentWGSL} from '../src/rendering/babylon/bjorli-river.js';
import {riverReflectionWGSL} from '../src/rendering/babylon/river-reflection.js';

test('inland receivers follow the live depth targets and release their frame callbacks',()=>{
 const scene={onBeforeRenderObservable:new Observable()};
 const bound=new Map(),save=(k,v)=>{bound.set(k,v);return material;};
 const material={getScene:()=>scene,options:{samplers:[]},setMatrix:save,setVector4:save,
  setTexture:save,onBindObservable:new Observable(),onDisposeObservable:new Observable()};
 const field={ridge:{bind:m=>assert.equal(m,material)},atlas:{},matrices:[{},{}]};
 const shadows={near:{target:{},projection:{}},far:{target:{},projection:{}},eye:{x:1,y:2,z:3},power:.9};
 const mesh={subMeshes:[{effect:{setDepthStencilTexture:save}}]};
 bindInlandLight(material,field,shadows);
 assert.deepEqual(material.options.samplers,['sceneryNearDepth','sceneryFarDepth']);
 for(let i=0;i<2;i++){
  field.atlas={};
  shadows.near.target={};
  shadows.eye.x++;
  scene.onBeforeRenderObservable.notifyObservers(scene);
  material.onBindObservable.notifyObservers(mesh);
  assert.equal(bound.get('cloudAtlas'),field.atlas);
  assert.equal(bound.get('sceneryNearDepth'),shadows.near.target);
  assert.equal(bound.get('sceneryFarDepth'),shadows.far.target);
  assert.equal(bound.get('sceneryNear'),shadows.near.projection);
  assert.deepEqual(bound.get('sceneryEye').asArray(),[shadows.eye.x,2,3,.9]);
 }
 material.onDisposeObservable.notifyObservers(material);
 bound.clear();
 scene.onBeforeRenderObservable.notifyObservers(scene);
 assert.equal(bound.size,0);
});

test('water shaders only require depth samplers with active cascades',()=>{
 const lake=waterFragment(true,true,true,true,true,true);
 assert.match(lake,/sceneryTransmission\(point,/);
 assert.doesNotMatch(waterFragment(true,true,true,true,true),/sceneryNearDepth/);
 for(const source of [lake,riverReflectionWGSL]){
  assert.match(source,/landscapeClip\*vec4f\(\(ray-flatRay\)/);
  assert.equal(source.match(/textureSampleLevel\(landscapeMap,/g).length,1);
 }
 for(const source of [lake,integratedCurrentWGSL]){
  assert.equal(source.match(/fn inlandCaustic\(/g).length,1);
  assert.equal(source.match(/fn inlandRipples\(/g).length,1);
 }
 assert.doesNotMatch(reflectedCurrentWGSL,/inlandCaustic|inlandRipples/);
});
