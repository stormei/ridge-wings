import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WingFlexState,bendAt,createWingFlex} from '../src/aircraft/wing-flex.js';
test('FlightGear and Discus wing meshes receive spanwise flex',()=>{
 const root=new THREE.Group();
 for(const name of ['wings','wings.15','wings.18','WING_L_CONTINUOUS','WING_R_CONTINUOUS']){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(15,.05,.4),new THREE.MeshBasicMaterial());mesh.name=name;root.add(mesh);
 }
 const originals=root.children.map(m=>m.geometry),flex=createWingFlex(root);
 for(let i=0;i<60;i++)flex.update(1/60,{load:2,speed:28});
 for(const [i,mesh] of root.children.entries()){
  assert.notEqual(mesh.geometry,originals[i]);
  assert.deepEqual(mesh.geometry.attributes.position.array,root.children[0].geometry.attributes.position.array);
 }
 flex.dispose();
 root.children.forEach((mesh,i)=>assert.equal(mesh.geometry,originals[i]));
});
test('root stays fixed, smooth spanwise flex increases towards the tip',()=>{
 assert.deepEqual(bendAt(0,.3,.3),{height:0,slope:0});
 assert.equal(bendAt(.32,.3,.3).height,0);
 assert.ok(bendAt(6,.3,.3).height>bendAt(3,.3,.3).height);
 assert.equal(bendAt(-5,.3,.3).height,bendAt(5,.3,.3).height);
});
test('load response is damped, bounded and independent of frame rate',()=>{
 const run=(hz,load)=>{const s=new WingFlexState();for(let i=0;i<hz*4;i++)s.update(1/hz,{load,speed:30});return s.left;};
 assert.ok(run(60,3)>run(60,1));assert.ok(run(60,-1)<0);
 assert.ok(Math.abs(run(30,2)-run(120,2))<.001);
 assert.ok(run(60,50)<.71);assert.ok(Math.abs(run(60,1)-.14)<.001);
});
test('deformation is reversible and does not mutate shared geometry',()=>{
 const model=new THREE.Group(),g=new THREE.BoxGeometry(15,.05,.4),mesh=new THREE.Mesh(g,new THREE.MeshBasicMaterial());mesh.name='wings';model.add(mesh);
 const before=g.attributes.position.array.slice(),flex=createWingFlex(model);
 for(let i=0;i<120;i++)flex.update(1/60,{load:2,speed:30});
 assert.deepEqual(g.attributes.position.array,before);assert.notDeepEqual(mesh.geometry.attributes.position.array,before);
 const bent=mesh.geometry.attributes.position.array.slice();flex.update(0,{load:2,speed:30});assert.deepEqual(mesh.geometry.attributes.position.array,bent);
 flex.dispose();assert.equal(mesh.geometry,g);
});
test('separate seam overlays follow a rotated wing control surface; tail stays rigid',()=>{
 const model=new THREE.Group(),hinge=new THREE.Group();hinge.name='AILERON_L';hinge.position.set(-4,.2,0);hinge.rotation.z=.16;model.add(hinge);
 const geometry=new THREE.BoxGeometry(3,.08,.4),mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial());mesh.name='aileron';hinge.add(mesh);
 const line=new THREE.LineSegments(new THREE.EdgesGeometry(geometry),new THREE.LineBasicMaterial());line.name='AIRCRAFT_STRUCTURAL_SEAMS';line.scale.setScalar(1.00065);mesh.add(line);
 const tail=new THREE.LineSegments(line.geometry.clone(),line.material);tail.name='TAIL_SEAMS';model.add(tail);
 const original=line.geometry,tailPositions=tail.geometry.attributes.position.array.slice(),uv=mesh.geometry.attributes.uv.array.slice();model.updateMatrixWorld(true);
 const before=new THREE.Vector3().fromBufferAttribute(original.attributes.position,0).applyMatrix4(line.matrixWorld);
 const flex=createWingFlex(model);for(let i=0;i<120;i++)flex.update(1/60,{load:3,speed:30});
 const after=new THREE.Vector3().fromBufferAttribute(line.geometry.attributes.position,0).applyMatrix4(line.matrixWorld);
 const expected=bendAt(before.x,flex.state.left,flex.state.right);
 assert.ok(Math.abs(after.y-before.y-expected.height)<1e-6);
 assert.ok(Math.abs(after.x-before.x)<1e-6);
 assert.deepEqual(tail.geometry.attributes.position.array,tailPositions);
 assert.deepEqual(mesh.geometry.attributes.uv.array,uv);
 flex.dispose();assert.equal(line.geometry,original);
});

test('optimized flex matches full position and normal transforms on rotated, scaled controls',()=>{
 const model=new THREE.Group(),hinge=new THREE.Group();hinge.name='AILERON_L';
 model.rotation.set(.13,.29,-.2);model.position.set(113,930,-450);
 hinge.position.set(-4,.2,.1);hinge.rotation.set(.17,.08,-.23);hinge.scale.set(1.1,.8,1.2);model.add(hinge);
 const original=new THREE.BoxGeometry(3,.08,.4),mesh=new THREE.Mesh(original,new THREE.MeshBasicMaterial());hinge.add(mesh);
 const flex=createWingFlex(model);flex.update(1/60,{load:2,speed:30});
 const toModel=new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(mesh.matrixWorld),toLocal=toModel.clone().invert();
 const normalToModel=new THREE.Matrix3().getNormalMatrix(toModel),normalToLocal=new THREE.Matrix3().getNormalMatrix(toLocal);
 for(let i=0;i<original.attributes.position.count;i++){
  const p=new THREE.Vector3().fromBufferAttribute(original.attributes.position,i).applyMatrix4(toModel);
  const bend=bendAt(p.x,flex.state.left,flex.state.right);p.y+=bend.height;p.applyMatrix4(toLocal);
  const n=new THREE.Vector3().fromBufferAttribute(original.attributes.normal,i).applyMatrix3(normalToModel);
  n.x-=bend.slope*n.y;n.normalize().applyMatrix3(normalToLocal).normalize();
  assert.ok(p.distanceTo(new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i))<1e-6);
  assert.ok(n.distanceTo(new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.normal,i))<1e-6);
 }
 flex.dispose();original.dispose();mesh.material.dispose();
});

test('cached span factors follow a moving control hinge and ignore aircraft world translation',()=>{
 const model=new THREE.Group(),hinge=new THREE.Group();hinge.name='AILERON_L';hinge.position.x=-4;model.add(hinge);
 const mesh=new THREE.Mesh(new THREE.BoxGeometry(3,.08,.4),new THREE.MeshBasicMaterial());hinge.add(mesh);
 const original=mesh.geometry,flex=createWingFlex(model);
 for(const angle of [0,.3,-.2]){
  hinge.rotation.z=angle;model.position.set(1200+angle,900,-3000);
  flex.update(1/60,{load:3,speed:30});
  const toModel=new THREE.Matrix4().copy(model.matrixWorld).invert().multiply(mesh.matrixWorld),toLocal=toModel.clone().invert();
  for(let i=0;i<original.attributes.position.count;i++){
   const expected=new THREE.Vector3().fromBufferAttribute(original.attributes.position,i).applyMatrix4(toModel);
   expected.y+=bendAt(expected.x,flex.state.left,flex.state.right).height;expected.applyMatrix4(toLocal);
   assert.ok(expected.distanceTo(new THREE.Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i))<1e-6);
  }
 }
 flex.dispose();original.dispose();mesh.material.dispose();
});

test('WebGL shader flex keeps static vertex buffers and deforms both colour and shadow passes',()=>{
 const root=new THREE.Group(),material=new THREE.MeshStandardMaterial(),mesh=new THREE.Mesh(new THREE.BoxGeometry(15,.05,.4),material);mesh.name='wings';root.add(mesh);
 const original=mesh.geometry,positions=original.attributes.position.array.slice();
 let previousHook=false;material.onBeforeCompile=shader=>{previousHook=true;shader.uniforms.existing={value:1};};
 const flex=createWingFlex(root,{shaderDeformation:true});
 const version=mesh.geometry.attributes.position.version;
 for(let i=0;i<60;i++)flex.update(1/60,{load:2,speed:28});
 assert.equal(mesh.geometry.attributes.position.version,version);
 assert.deepEqual(mesh.geometry.attributes.position.array,positions);
 assert.notEqual(mesh.material,material);
 for(const pass of [mesh.material,mesh.customDepthMaterial,mesh.customDistanceMaterial]){
  const shader={uniforms:{},vertexShader:'#include <beginnormal_vertex>\n#include <begin_vertex>'};
  pass.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.includes('transformed=(flexToLocal*vec4(flexPosition,1.)).xyz'));
  assert.equal(shader.uniforms.flexTips.value.x,flex.state.left);
  assert.equal(shader.uniforms.flexTips.value.y,flex.state.right);
 }
 assert.equal(previousHook,true);
 flex.dispose();assert.equal(mesh.material,material);assert.equal(mesh.geometry,original);
 assert.equal(mesh.customDepthMaterial,undefined);assert.equal(mesh.customDistanceMaterial,undefined);
 original.dispose();material.dispose();
});

test('flex updates shared hinges once and leaves unrelated cockpit transforms to the renderer',t=>{
 const model=new THREE.Group(),hinge=new THREE.Group(),panel=new THREE.Group();
 hinge.name='AILERON_L';
 model.add(hinge,panel);
 const geometry=new THREE.BoxGeometry(2,.1,.2),material=new THREE.MeshBasicMaterial();
 const a=new THREE.Mesh(geometry,material),b=new THREE.Mesh(geometry,material);
 b.position.x=-2;
 b.updateMatrix();
 b.matrixAutoUpdate=false;
 hinge.add(a,b);
 const flex=createWingFlex(model,{shaderDeformation:true});
 t.after(()=>{flex.dispose();geometry.dispose();material.dispose();});
 const pivot=t.mock.method(hinge,'updateWorldMatrix'),cockpit=t.mock.method(panel,'updateWorldMatrix');
 for(const angle of [0,.4,-.2]){
  model.position.x+=150;
  hinge.rotation.z=angle;
  flex.update(1/60,{load:2});
  const expected=new THREE.Matrix4().multiplyMatrices(model.matrixWorld,hinge.matrix).multiply(b.matrix);
  assert.deepEqual(b.matrixWorld.elements,expected.elements);
 }
 assert.equal(pivot.mock.callCount(),3);
 assert.equal(cockpit.mock.callCount(),0);
});
