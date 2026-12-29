import {shadowLight,aircraftLight} from '../src/rendering/babylon/aircraft-light-inputs.js';
import {Vector3 as SourceVector3} from '@babylonjs/core/Maths/math.vector.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Material} from '@babylonjs/core/Materials/material.js';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {createMeLighting} from '../src/rendering/babylon/as33-lighting.js';
import {wingInSky,wingPositionWGSL} from '../src/rendering/babylon/as33-wing-shadow.js';
import {bindWingFlexMaterial} from '../src/aircraft/wing-flex-material.js';

function fixture(t,panelLighting=false){
 const engine=new NullEngine();
 t.after(()=>engine.dispose());
 const scene=new Scene(engine);
 new DirectionalLight('Sun',Vector3.Down(),scene);
 new HemisphericLight('Terrain',Vector3.Up(),scene);
 function light(x){
  const source=shadowLight(0xffffff,1);
  source.position.set(x,0,8);
  source.target.position.set(x,0,0);


  Object.assign(source.shadow.camera,{left:-1,right:1,bottom:-1,top:1,near:5,far:11});
  source.shadow.camera.updateProjectionMatrix();
  source.castShadow=true;
  return source;
 }
 const sky=light(1);
 sky.shadow.intensity=.85;
 const rig={panelLighting,sun:light(0),sky,bounce:aircraftLight(0xffffff,1),ambient:{...aircraftLight(0xffffff,1),groundColor:sample.Color3.Black()},
  diffuse:aircraftLight(0xffffff,1),fill:light(0),ground:light(0)};
 const lighting=createMeLighting(scene,rig);
 lighting.sync();
 t.after(()=>lighting.dispose());
 return {scene,lighting,sky};
}

test('Me panel omits the point source while the legacy rig keeps it',t=>{
 for(const panelLighting of [true,false]){
  const {scene,lighting}=fixture(t,panelLighting);
  lighting.sync();
  assert.equal(scene.getLightByName('Me canopy bounce').isEnabled(),!panelLighting);
  assert.equal(scene.getLightByName('Me skylight').isEnabled(),true);
 }
});

test('sky irradiance changes indirect light without moving the panel shadow or accumulating tint',t=>{
 const {scene,lighting}=fixture(t);
 const key=scene.getLightByName('Me skylight'),hemi=scene.getLightByName('Me indirect');
 const axis=key.direction.clone(),target=lighting.target;
 const field={directionalSky:{x:.6,y:.8,z:0},skyTint:{x:.9,y:1,z:1.1}};
 lighting.sync(undefined,field);
 const colours=[...key.diffuse.asArray(),...hemi.diffuse.asArray()];
 assert.deepEqual(hemi.direction.asArray(),[.6,.8,0]);
 assert.ok(key.diffuse.r<key.diffuse.b&&hemi.diffuse.r<hemi.diffuse.b);
 lighting.sync(undefined,field);
 assert.deepEqual([...key.diffuse.asArray(),...hemi.diffuse.asArray()],colours);
 assert.deepEqual(key.direction,axis);
 assert.equal(lighting.target,target);
});

test('Small instrument casters are culled independently against both moving light volumes',t=>{
 const {lighting,sky}=fixture(t);
 const hand=x=>sample.sphere(new SourceVector3(x,0,0),.002);
 assert.equal(lighting.casters(hand(-.5)),1);
 assert.equal(lighting.casters(hand(.5)),3);
 assert.equal(lighting.casters(hand(1.5)),2);
 assert.equal(lighting.casters(hand(2.5)),0);
 sky.position.x=sky.target.position.x=2;
 lighting.sync();
 assert.equal(lighting.casters(hand(.5)),1);
 assert.equal(lighting.casters(hand(2.5)),2);
});

test('Aircraft shadows run once before probes and cabin colour and deactivate outside the cockpit',t=>{
 const {scene,lighting,sky}=fixture(t);
 const sun=new RenderTargetTexture('sun',16,scene);
 const {target}=lighting;
 const passes=scene.customRenderTargets;
 const cabin=new RenderTargetTexture('cabin',16,scene);
 passes.push(cabin);
 for(let i=0;i<2;i++){
  lighting.schedule(sun);
  assert.deepEqual(passes,[sun,target,cabin]);
  for(const map of [sun,target]){
   assert.equal(map._shouldRender(),true);
   assert.equal(map._shouldRender(),false);
  }
  lighting.finish();
  assert.deepEqual(passes,[cabin]);
  assert.equal(sun.refreshRate,1);
 }
 sky.castShadow=false;
 lighting.sync();
 lighting.schedule(sun);
 assert.deepEqual(passes,[sun,cabin]);
 assert.equal(target._shouldRender(),false);
 assert.equal(scene.getLightByName('Me skylight').getShadowGenerator().darkness,1);
 lighting.finish();
 sky.castShadow=true;
 lighting.sync();
 assert.equal(scene.getLightByName('Me skylight').getShadowGenerator().darkness,1-sky.shadow.intensity);
});

test('Shadow winding follows the panel without changing colour, cutouts or bending shaders',t=>{
 const {scene,lighting}=fixture(t);
 const sun=new RenderTargetTexture('sun',16,scene);
 const mesh=new Mesh('gauge',scene);
 const colour=mesh.material=new Material('bezel',scene);
 const source=sample.surface();
 function caster(){
  lighting.setCaster(mesh,source,sun);
  const depth=mesh.getMaterialForRenderPass(sun.renderPassId);
  assert.equal(depth,mesh.getMaterialForRenderPass(lighting.target.renderPassId));
  assert.equal(mesh.material,colour);
  return depth;
 }
 const solid=caster();
 assert.equal(solid.backFaceCulling,true);
 assert.equal(solid.cullBackFaces,false);
 source.shadowSide=sample.DOUBLESIDE;
 assert.equal(caster().backFaceCulling,false);
 assert.equal(colour.backFaceCulling,true);
 source.alphaTest=.5;
 assert.equal(caster(),undefined);
 source.alphaTest=0;
 colour.shadowDepthWrapper={};
 assert.equal(caster(),undefined);
});

test('translated cockpit lighting preserves the same local key direction and world culling',t=>{
 const {scene,lighting,sky}=fixture(t);
 const origin=new Vector3(40500,987,-28300);
 const key=scene.getLightByName('Me skylight');
 const direction=key.direction.clone();
 sky.position.set(origin.x+1,origin.y,origin.z+8);
 sky.target.position.set(origin.x+1,origin.y,origin.z);
 lighting.sync(origin);
 assert.deepEqual(key.position.asArray(),[1,0,8]);
 assert.ok(direction.equalsWithEpsilon(key.direction));
 assert.equal(lighting.casters(sample.sphere(sky.target.position.clone(),.001)),2);
 assert.equal(sky.position.x,40501);
});

test('opaque bending parts share a depth shader across the two aircraft lights and bind the current attachment pose',t=>{
 const {scene,lighting}=fixture(t);
 const sun=new RenderTargetTexture('sun',16,scene);
 const attach=(side,tip)=>{
  const part=sample.part(sample.box(),sample.surface({side}));
  const flex=bindWingFlexMaterial(part,9);
  t.after(()=>flex.dispose());
  const toModel=Matrix.Translation(tip*10,0,0);
  const update=x=>flex.update(toModel,toModel.clone().invert(),x,-x);
  update(tip);
  const mesh=new Mesh('brake blade',scene),colour=mesh.material=new Material('blade',scene);
  colour.shadowDepthWrapper={};
  colour.backFaceCulling=side!==sample.DOUBLESIDE;
  colour.cullBackFaces=side!==sample.BACKSIDE;
  const assign=()=>{
   lighting.setCaster(mesh,part.material,sun);
   const depth=mesh.getMaterialForRenderPass(lighting.target.renderPassId);
   assert.equal(mesh.getMaterialForRenderPass(sun.renderPassId),depth);
   assert.equal(mesh.material,colour);
   return depth;
  };
  return {mesh,part,depth:assign(),assign,update};
 };
 const port=attach(sample.DOUBLESIDE,.2),starboard=attach(sample.DOUBLESIDE,.3),cap=attach(sample.BACKSIDE,.4);
 assert.equal(port.depth,starboard.depth);
 assert.equal(port.depth.backFaceCulling,false);
 assert.equal(cap.depth.backFaceCulling,true);
 assert.equal(cap.depth.cullBackFaces,false);
 const wrapper=port.depth.shadowDepthWrapper;
 assert.equal(wrapper,cap.depth.shadowDepthWrapper);
 assert.equal(wrapper.standalone,true);
 const base=wrapper.baseMaterial,poses=[];
 assert.ok(base.shaderPath.vertexSource.includes(wingPositionWGSL));
 assert.deepEqual(base.options.attributes,['position']);
 const uniforms={setMatrix:(name,m)=>{if(name==='meToModel')poses.push(m.m[12]);},
  setFloat4:(name,...values)=>poses.push(values)};
 base.getEffect=()=>uniforms;
 for(const blade of [port,starboard])base.onBindObservable.notifyObservers(blade.mesh);
 port.update(-.1);
 base.onBindObservable.notifyObservers(port.mesh);
 assert.deepEqual(poses,[2,[.2,-.2,9,0],3,[.3,-.3,9,0],2,[-.1,.1,9,0]]);
 for(const field of ['alphaTest','transparent','wireframe','displacementMap']){
  port.part.material[field]=1;
  assert.equal(port.assign(),undefined);
  port.part.material[field]=0;
  assert.equal(port.assign(),port.depth);
 }
});

test('skylight box test retains both bend directions through a rotated and nonuniformly scaled attachment',t=>{
 const {sky,lighting}=fixture(t);
 const part=sample.part(sample.box(.1,.1,.1),sample.surface());
 const flex=bindWingFlexMaterial(part,9);
 t.after(()=>flex.dispose());
 part.scale.set(2,.5,1);
 sample.xyz(part,0,0,-Math.PI/2);
 const axis=Matrix.Scaling(2,.5,1);
 const frustum=sky.shadow.getFrustum();
 for(const sign of [1,-1]){
  part.position.x=1+sign*1.25;
  part.updateMatrixWorld();
  const broad=sample.sphere(part.position,1.1);
  flex.update(axis,axis.clone().invert(),0,0);
  assert.equal(wingInSky(part,frustum),false);
  assert.equal(lighting.casters(broad,part)&2,0);
  assert.equal(lighting.casters(broad,part)&1,lighting.casters(broad)&1);
  flex.update(axis,axis.clone().invert(),0,-sign*.3);
  assert.ok(wingInSky(part,frustum));
  assert.equal(lighting.casters(broad,part)&2,2);
 }
 part.position.x=5;part.updateMatrixWorld();
 assert.equal(wingInSky(part,frustum),false);
 part.material.alphaTest=.5;
 assert.ok(wingInSky(part,frustum));
});

test('direct sunlight only skips wings whose full bend envelope misses the cockpit map',t=>{
 const {lighting,sky}=fixture(t);
 const part=sample.part(sample.box(.1,.1,.1),sample.surface());
 const flex=bindWingFlexMaterial(part,9);
 t.after(()=>flex.dispose());
 part.position.set(0,1.25,0);
 part.updateMatrixWorld();
 const broad=sample.sphere(part.position,1.1),axis=Matrix.Identity();
 assert.equal(lighting.casters(broad),3);
 flex.update(axis,axis,0,.4);
 assert.equal(lighting.casters(broad,part),0);
 flex.update(axis,axis,-.4,0);
 assert.equal(lighting.casters(broad,part),3);
 sky.castShadow=false;
 lighting.sync();
 flex.update(axis,axis,0,.4);
 assert.equal(lighting.casters(broad,part),1);
});
