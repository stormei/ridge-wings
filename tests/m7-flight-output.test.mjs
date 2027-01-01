import test from 'node:test';
import assert from 'node:assert/strict';
import {Observable} from '@babylonjs/core/Misc/observable.js';
import {attachOutputOcclusion} from '../src/rendering/babylon/flight-output.js';

test('main-output contact binds only native four-sample float resolves through resize',()=>{
 const scene={},m=new Float64Array(16);
 m[5]=-2;m[10]=.001;m[11]=-1;m[14]=1;
 const output={onSizeChangedObservable:new Observable(),onApplyObservable:new Observable()};
 attachOutputOcclusion(output,{getScene:()=>scene,projection:{m}});
 const apply=(enabled,height)=>{
  const {texture,depthStencilTexture}=output.inputTexture;
  const bindings=[];
  output.onApplyObservable.notifyObservers({
   _bindTexture:(...args)=>bindings.push(args),
   setFloat4:(...args)=>bindings.push(args)
  });
  assert.deepEqual(bindings,[['sceneDepth',enabled?depthStencilTexture:texture],
   ['contactParams',.001,1,height,+enabled]]);
 };
 for(const [height,samples,format,active] of [
  [720,4,'r32float',true],[900,1,'depth32float',false],
  [1000,4,'depth24plus-stencil8',false],[1080,4,'r32float',true]
 ]){
  const target=output.inputTexture={height,samples,texture:{height},
   depthStencilTexture:{_hardwareTexture:{format}}};
  output.onSizeChangedObservable.notifyObservers(output);
  assert.equal(target.samples,samples);
  assert.equal(target.resolveMSAADepth,active);
  apply(active,height);
 }
 scene.mePass={visible:true};
 apply(false,1080);
 scene.mePass.visible=false;
 m[11]=0;
 apply(false,1080);
});
