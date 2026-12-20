import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {loadTakramAssets,createSkyProbe} from '../src/rendering/babylon/takram.js';
import {createBabylonSky,solarBeam,skyForScene} from '../src/rendering/babylon/sky.js';

const assets=await loadTakramAssets(async url=>new Uint8Array(await readFile(url)).buffer);
const direction=degrees=>{
 const a=degrees*Math.PI/180;
 return {x:Math.cos(a),y:Math.sin(a),z:0};
};

test('solar colour follows the measured probe response without modifying incident light',t=>{
 const probe=createSkyProbe(assets);
 t.after(()=>probe.dispose());
 function beam(degrees,height,visibility){
  const sun=direction(degrees),direct=probe.sample(sun,height).direct;
  const original=direct.toArray();
  const value=solarBeam(direct,height,sun.y,visibility,new Vector4());
  assert.deepEqual(direct.toArray(),original);
  assert.ok(value.asArray().every(x=>Number.isFinite(x)&&x>=0));
  return value;
 }
 const noon=beam(60,500,95),low=beam(3,500,95);
 assert.ok(noon.z/noon.x>.85);
 assert.ok(low.z/low.x<.15);
 assert.equal(beam(-3,0,95).x,0);
 assert.ok(beam(-1,4000,95).x>0);
 const mist=beam(3,500,15),above=beam(3,4000,15);
 assert.ok(mist.x<low.x&&mist.x<above.x);
 assert.ok(mist.w>low.w&&mist.w>above.w);
});

test('M19 selects the pilot sky without adding any textures or affecting the legacy preset',t=>{
 const engine=new NullEngine();
 t.after(()=>engine.dispose());
 engine.createRawTexture3D=(data,w,h,d,...args)=>engine.createRawTexture(data,w,h*d,...args);
 const original=globalThis.location;
 t.after(()=>{if(original===undefined)delete globalThis.location;else globalThis.location=original;});
 for(const [localBudget,search,enabled] of [[true,'',true],[true,'?scenery19=0',false],[false,'',false]]){
  globalThis.location={search};
  const scene=new Scene(engine);
  const sky=createBabylonSky(scene,assets,{localBudget});
  sky.update({sunDirection:direction(3),elevation:583,altitude:600});
  const material=skyForScene(scene).sky.material;
  assert.equal(material.getActiveTextures().length,1);
  assert.equal(!!material.serialize().vectors4.solarBeam,enabled);
  assert.equal(!!skyForScene(scene).sceneryDirection,enabled);
  assert.equal(sky.directionalSky,undefined);
  assert.equal(skyForScene(scene).directionalSky,undefined);
  sky.dispose();
  assert.equal(skyForScene(scene),undefined);
  scene.dispose();
 }
});
