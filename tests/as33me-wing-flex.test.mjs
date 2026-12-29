import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AnimationMixer,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {bendAt,createWingFlex} from '../src/aircraft/wing-flex.js';

test('AS 33 Me wing fittings follow the local bend while elevator tape stays rigid',async()=>{
 const bytes=readFileSync(new URL('../aircraft/as33-me/AS33-Me-electric-v1.glb',import.meta.url));
 const loader=new GLTFLoader().register(parser=>({
  name:'wing_test',
  beforeRoot(){parser.json.materials=parser.json.materials.map(({name})=>({name}));}
 }));
 const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const mixer=new AnimationMixer(scene);
 const actions=['Airbrakes','Ailerons','FlapDetents'].map(name=>{
  const action=mixer.clipAction(animations.find(clip=>clip.name===name)).play();
  action.paused=true;
  return action;
 });
 // Inspect referenced vertices only. Both seal draws share one position array.
 const parts=[],point=new Vector3();
 scene.updateMatrixWorld(true);
 scene.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const {index,attributes:{position}}=mesh.geometry;
  const vertices=new Set(index.array);
  let wing=false,tail=false;
  for(const i of vertices){
   point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
   if(Math.abs(point.x)<=.32)continue;
   if(point.z < -4)tail=true;
   else wing=true;
  }
  assert.ok(!(wing&&tail),mesh.name+' combines wing and tail');
  if(wing||tail)parts.push({mesh,vertices,position,wing});
 });
 assert.ok(parts.filter(p=>p.wing).length>=136);
 assert.ok(parts.filter(p=>!p.wing&&p.mesh.parent.name.includes('hinge_•_seal')).length===2);
 for(const shaderDeformation of [false,true]){
  const flex=createWingFlex(scene,{span:9,branch:null,shaderDeformation});
  for(const t of [0,.5,1]){
   for(const action of actions)action.time=action.getClip().duration*t;
   mixer.update(0);
   scene.updateMatrixWorld(true);
   flex.state.left=-.18+.88*t;
   flex.state.right=.7-.88*t;
   flex.update(0);
   for(const {mesh,vertices,position,wing} of parts){
    if(shaderDeformation){
     const uniforms=mesh.material.userData.wingFlex;
     assert.equal(!!uniforms,wing,mesh.name);
     if(!wing)continue;
     assert.equal(mesh.customDepthMaterial,undefined);
     assert.deepEqual(uniforms.flexTips.value.asArray(),[flex.state.left,flex.state.right]);
     assert.ok(uniforms.flexToModel.value.m.every((v,i)=>Math.abs(v-mesh.matrixWorld.elements[i])<2e-6),mesh.name);
    }else{
     const actual=new Vector3();
     for(const i of vertices){
      point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld);
      if(wing)point.y+=bendAt(point.x,flex.state.left,flex.state.right,9).height;
      actual.fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld);
      assert.ok(point.distanceTo(actual)<2e-6,mesh.name);
     }
    }
   }
  }
  flex.dispose();
 }
});
