import {plane,GroundPart,groundStyle} from '../src/scenery/airfield/ground.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene} from '@babylonjs/core/scene.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {createLakeMirror,selectLake} from '../src/rendering/babylon/lake-mirror.js';
import {waterFragment} from '../src/rendering/babylon/water.js';

function view(){
 const camera=new PilotCamera(60,1.6,.1,80000);
 camera.position.set(0,120,0);camera.lookAt(0,0,-180);camera.updateMatrixWorld();
 return camera;
}
test('dominant visible level ignores lakes behind the eye or above it',()=>{
 const camera=view();
 assert.equal(selectLake(camera,(x,z)=>z<0?72:27),72);
 assert.equal(selectLake(camera,(x,z)=>z<0?142:27),null);
 assert.equal(selectLake(camera,()=>null),null);
 assert.equal(selectLake(camera,(x,z)=>Math.abs(x)<120?32:75),32);
});

test('mirror submissions omit the aircraft, water and stale landscape draws',()=>{
 const engine=new NullEngine(),scene=new Scene(engine);
 const state={refresh:true};scene.mePass=state;
 const renderer={scene,domElement:{dataset:{}}},textures=new Map();
 const water={setTexture(k,v){textures.set(k,v);return this;},setVector4(){return this;},setMatrix(){return this;}};
 const field={sky:{name:'Sky'},reflected:{name:'Cloud'}};
 const pass=createLakeMirror(renderer,water,field,view());
 try{
  pass.levelAt=()=>28;
  pass.begin();assert.equal(pass.active,false);
  state.refresh=false;pass.begin();assert.equal(pass.active,true);
  assert.deepEqual(pass.draws,[field.sky,field.reflected]);
  const object=new GroundPart(plane(1,1),groundStyle({unlit:true}));
  object.frustumCulled=false;
  for(const name of ['Aircraft','Bjorli mapped channels','tile:1_0','Forest shadows','Forest LOD 1','REGIONAL_BUILDINGS']){
   object.name=name;assert.ok(!pass.includes(object));
  }
  // M92 forest pages submit directly (see m92-forest.test.mjs). Only
  // clipped terrain uses the general filter, independent of mesh names.
  object.name='Terrain';
  object.material.userData.clipMin={x:0,y:0};
  assert.ok(pass.includes(object));
  const list=pass.target.renderList;
  let invalidations=0;
  const sentinel={_markSubMeshesAsLightDirty(){invalidations++;}};
  scene.meshes.push(sentinel);
  try{
   pass.draws.push(object);pass.submit();
   assert.ok(scene.customRenderTargets.includes(pass.target));
   assert.equal(pass.target.renderList.length,3);
   pass.end();assert.equal(scene.customRenderTargets.length,0);
   assert.equal(pass.target.renderList.length,0);
   assert.equal(pass.draws.length,0);
   assert.equal(pass.target.renderList,list);
   assert.equal(invalidations,0);
  }finally{scene.meshes.splice(scene.meshes.indexOf(sentinel),1);}
  object.geometry.dispose();object.material.dispose();
 }finally{pass.dispose();assert.equal(renderer.lakeMirror,null);engine.dispose();}
});

test('legacy materials stay free of the extra textures and M15 gates the projected level',()=>{
 for(const valley of [false,true]){
  assert.doesNotMatch(waterFragment(valley,true),/landscapeClip|shoreMap/);
  const code=waterFragment(valley,true,true);
  assert.match(code,/abs\(point.y-uniforms.landscapePlane.x\)/);
  assert.match(code,/lakeRadiance\(point,n,view/);
  assert.doesNotMatch(code,/bankBox/);
 }
});
