import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {FlightWorld} from '../src/rendering/babylon/flight-world.js';
import {GroundPart,groundGeometry,groundStyle,attachGround} from '../src/scenery/airfield/ground.js';
import {createSceneryShadows} from '../src/rendering/babylon/scenery-shadows.js';

function check(create){
 const engine=new NullEngine(),scene=new Scene(engine);
 engine.createDepthStencilTexture=()=>({dispose(){}});
 const root=new FlightWorld(0,0),group=attachGround(root,new GroundPart());
 const {positions,indices}=CreateBoxVertexData({size:1});
 const box=new GroundPart(groundGeometry(positions,{indices}),groundStyle({unlit:true}));group.add(box);
 box.castShadow=true;
 group.userData.sceneryShadowRevision=1;
 const shadows=create(scene,{dataset:{}});
 const camera={position:new Vector3()},sun=new Vector3(0,-1,0);
 const {near,far}=scene.sceneryShadows;
 for(let i=0;i<120;i++){
  camera.position.x=(i%2)*200;
  shadows.update(root,camera,sun);
  assert.equal(near.target.renderList.length,1);
  const mesh=near.target.renderList[0];
  assert.equal(mesh.name,'Scenery structures');
  assert.equal(scene.meshes.length,1);
  assert.equal(far.target.renderList[0],mesh);
  assert.equal(mesh.getMaterialForRenderPass(near.target.renderPassId),near.material);
  assert.equal(mesh.getMaterialForRenderPass(far.target.renderPassId),far.material);
 }
 const retired=pass=>Object.values(pass.material.meshMap).filter(m=>m?.isDisposed()).length;
 const result={near:retired(near),far:retired(far),nearKeys:Object.keys(near.material.meshMap).length,farKeys:Object.keys(far.material.meshMap).length};
 shadows.dispose();
 scene.dispose();engine.dispose();
 return result;
}

// Frozen M0 through M5 comparison. All six archived revisions retained
// 119 retired meshes after the same 120 moves. See docs/m6-validation.md.
const result=check(createSceneryShadows);
console.table([{revision:'M0 to M5 (recorded)',near:0,far:119,nearKeys:120,farKeys:120},
 {revision:'working',...result}]);
assert.deepEqual(result,{near:0,far:0,nearKeys:1,farKeys:1});
