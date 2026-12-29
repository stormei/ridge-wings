import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {createWaterReflectionComposite} from '../src/showcase/showcase-water-reflection.js';
import {drawWaterPass} from '../src/scenery/water/raster-pass.js';

test('physical composite separates premultiplied terrain and restores targets on failure',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const composite=createWaterReflectionComposite(scene,32,{physical:true});
 assert.ok(composite.terrainTexture);
 assert.notEqual(composite.texture,composite.terrainTexture);
 const old={},modes=[];
 const state={_currentRenderTarget:old,bindFramebuffer(target){this._currentRenderTarget=target;}};
 let fail=false;
 const renderer={draw(material,target){
  drawWaterPass(state,()=>{
   state.bindFramebuffer(target);
   const mode=material.uniforms.terrainOnly.value;
   modes.push(mode);
   if(fail&&mode===1)throw new Error('capture failure');
  });
 }};
 composite.render(renderer,{}, {}, {});
 assert.deepEqual(modes,[0,1]);assert.equal(state._currentRenderTarget,old);
 fail=true;
 assert.throws(()=>composite.render(renderer,{}, {}, {}),/capture failure/);
 assert.equal(state._currentRenderTarget,old);
 composite.dispose();
});
test('gameplay controls reflected cloud highlights without changing showcase',t=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 for(const gameplay of [false,true]){
  const composite=createWaterReflectionComposite(scene,512,{gameplay});
  let material;
  const renderer={draw(pass,target){material=pass;assert.equal(target,composite.texture);}};
  const clouds={},colour={},depth={};
  composite.render(renderer,colour,depth,clouds);
  assert.equal(material.uniforms.cloudStrength.value,gameplay?.075:.10);
  assert.equal(material.uniforms.cloudHighlightControl.value,gameplay?1:0);
  assert.ok(material.fragmentShader.includes('cloud.rgb/max(cloud.a,.0001)'));
  composite.render(renderer,colour,depth,null);
  assert.equal(material.uniforms.cloudStrength.value,0);
  composite.dispose();
 }
});
