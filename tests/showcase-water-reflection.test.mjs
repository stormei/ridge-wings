import test from 'node:test';
import assert from 'node:assert/strict';
import {createWaterReflectionComposite} from '../src/showcase/showcase-water-reflection.js';
test('physical composite separates premultiplied terrain and restores targets on failure',()=>{
 const composite=createWaterReflectionComposite(32,{physical:true});
 assert.ok(composite.terrainTexture);
 assert.notEqual(composite.texture,composite.terrainTexture);
 const old={};let target=old;const modes=[];
 const renderer={getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},render:scene=>{
  modes.push(scene.children[0].material.uniforms.terrainOnly.value);
 }};
 composite.render(renderer,{}, {}, {});
 assert.deepEqual(modes,[0,1]);assert.equal(target,old);
 renderer.render=scene=>{if(scene.children[0].material.uniforms.terrainOnly.value===1)throw new Error('capture failure');};
 assert.throws(()=>composite.render(renderer,{}, {}, {}),/capture failure/);
 assert.equal(target,old);
 composite.dispose();
});
test('gameplay controls reflected cloud highlights without changing showcase',()=>{
 for(const gameplay of [false,true]){
  const composite=createWaterReflectionComposite(512,{gameplay});
  const old={};let target=old,material;
  const renderer={getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},render:scene=>{material=scene.children[0].material;}};
  const clouds={},colour={},depth={};
  composite.render(renderer,colour,depth,clouds);
  assert.equal(target,old);
  assert.equal(material.uniforms.cloudStrength.value,gameplay?.075:.10);
  assert.equal(material.uniforms.cloudHighlightControl.value,gameplay?1:0);
  assert.ok(material.fragmentShader.includes('cloud.rgb/max(cloud.a,.0001)'));
  composite.render(renderer,colour,depth,null);
  assert.equal(material.uniforms.cloudStrength.value,0);
  composite.dispose();
 }
});
