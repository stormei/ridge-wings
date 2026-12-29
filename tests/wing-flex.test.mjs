import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {WingFlexState,bendAt,createWingFlex} from '../src/aircraft/wing-flex.js';
test('FlightGear and Discus wing meshes receive spanwise flex',()=>{
 const root=sample.branch();
 for(const name of ['wings','wings.15','wings.18','WING_L_CONTINUOUS','WING_R_CONTINUOUS']){
  const mesh=sample.part(sample.box(15,.05,.4),sample.surface());mesh.name=name;root.attach(mesh);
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
 const model=sample.branch(),g=sample.box(15,.05,.4),mesh=sample.part(g,sample.surface());mesh.name='wings';model.attach(mesh);
 const before=g.attributes.position.array.slice(),flex=createWingFlex(model);
 for(let i=0;i<120;i++)flex.update(1/60,{load:2,speed:30});
 assert.deepEqual(g.attributes.position.array,before);assert.notDeepEqual(mesh.geometry.attributes.position.array,before);
 const bent=mesh.geometry.attributes.position.array.slice();flex.update(0,{load:2,speed:30});assert.deepEqual(mesh.geometry.attributes.position.array,bent);
 flex.dispose();assert.equal(mesh.geometry,g);
});
test('separate seam overlays follow a rotated wing control surface; tail stays rigid',()=>{
 const model=sample.branch(),hinge=sample.branch();hinge.name='AILERON_L';hinge.position.set(-4,.2,0);sample.xyz(hinge,0,0,.16);model.attach(hinge);
 const geometry=sample.box(3,.08,.4),mesh=sample.part(geometry,sample.surface());mesh.name='aileron';hinge.attach(mesh);
 const line=sample.part(geometry.clone(),sample.surface({unlit:true}));line.isLine=true;line.isMesh=false;line.name='AIRCRAFT_STRUCTURAL_SEAMS';line.scale.setAll(1.00065);mesh.attach(line);
 const tail=sample.part(line.geometry.clone(),line.material);tail.isLine=true;tail.isMesh=false;tail.name='TAIL_SEAMS';model.attach(tail);
 const original=line.geometry,tailPositions=tail.geometry.attributes.position.array.slice(),uv=mesh.geometry.attributes.uv.array.slice();model.updateMatrixWorld(true);
 const before=sample.Vector3.TransformCoordinates(sample.Vector3.FromArray(original.attributes.position.array,3*0),line.node.getWorldMatrix());
 const flex=createWingFlex(model);for(let i=0;i<120;i++)flex.update(1/60,{load:3,speed:30});
 const after=sample.Vector3.TransformCoordinates(sample.Vector3.FromArray(line.geometry.attributes.position.array,3*0),line.node.getWorldMatrix());
 const expected=bendAt(before.x,flex.state.left,flex.state.right);
 assert.ok(Math.abs(after.y-before.y-expected.height)<1e-6);
 assert.ok(Math.abs(after.x-before.x)<1e-6);
 assert.deepEqual(tail.geometry.attributes.position.array,tailPositions);
 assert.deepEqual(mesh.geometry.attributes.uv.array,uv);
 flex.dispose();assert.equal(line.geometry,original);
});

test('optimized flex matches full position and normal transforms on rotated, scaled controls',()=>{
 const model=sample.branch(),hinge=sample.branch();hinge.name='AILERON_L';
 sample.xyz(model,.13,.29,-.2);model.position.set(113,930,-450);
 hinge.position.set(-4,.2,.1);sample.xyz(hinge,.17,.08,-.23);hinge.scale.set(1.1,.8,1.2);model.attach(hinge);
 const original=sample.box(3,.08,.4),mesh=sample.part(original,sample.surface());hinge.attach(mesh);
 const flex=createWingFlex(model);flex.update(1/60,{load:2,speed:30});
 const toModel=mesh.node.getWorldMatrix().multiply(sample.Matrix.Invert(model.node.getWorldMatrix())),toLocal=toModel.clone().invert();
 const normalToModel=sample.Matrix.Transpose(toLocal),normalToLocal=sample.Matrix.Transpose(toModel);
 for(let i=0;i<original.attributes.position.count;i++){
  const p=sample.Vector3.TransformCoordinates(sample.Vector3.FromArray(original.attributes.position.array,3*i),toModel);
  const bend=bendAt(p.x,flex.state.left,flex.state.right);p.y+=bend.height;sample.Vector3.TransformCoordinatesToRef(p,toLocal,p);
  const n=sample.Vector3.TransformNormal(sample.Vector3.FromArray(original.attributes.normal.array,3*i),normalToModel);
  n.x-=bend.slope*n.y;sample.Vector3.TransformNormalToRef(n.normalize(),normalToLocal,n).normalize();
  assert.ok(sample.Vector3.Distance(p,sample.Vector3.FromArray(mesh.geometry.attributes.position.array,3*i))<1e-6);
  assert.ok(sample.Vector3.Distance(n,sample.Vector3.FromArray(mesh.geometry.attributes.normal.array,3*i))<1e-6);
 }
 flex.dispose();original.dispose();mesh.material.dispose();
});

test('cached span factors follow a moving control hinge and ignore aircraft world translation',()=>{
 const model=sample.branch(),hinge=sample.branch();hinge.name='AILERON_L';hinge.position.x=-4;model.attach(hinge);
 const mesh=sample.part(sample.box(3,.08,.4),sample.surface());hinge.attach(mesh);
 const original=mesh.geometry,flex=createWingFlex(model);
 for(const angle of [0,.3,-.2]){
  sample.xyz(hinge,0,0,angle);model.position.set(1200+angle,900,-3000);
  flex.update(1/60,{load:3,speed:30});
  const toModel=mesh.node.getWorldMatrix().multiply(sample.Matrix.Invert(model.node.getWorldMatrix())),toLocal=toModel.clone().invert();
  for(let i=0;i<original.attributes.position.count;i++){
   const expected=sample.Vector3.TransformCoordinates(sample.Vector3.FromArray(original.attributes.position.array,3*i),toModel);
   expected.y+=bendAt(expected.x,flex.state.left,flex.state.right).height;sample.Vector3.TransformCoordinatesToRef(expected,toLocal,expected);
   assert.ok(sample.Vector3.Distance(expected,sample.Vector3.FromArray(mesh.geometry.attributes.position.array,3*i))<1e-6);
  }
 }
 flex.dispose();original.dispose();mesh.material.dispose();
});

test('Babylon shader flex keeps static vertex buffers and deforms both colour and shadow passes',()=>{
 const root=sample.branch(),material=sample.surface(),mesh=sample.part(sample.box(15,.05,.4),material);mesh.name='wings';root.attach(mesh);
 const original=mesh.geometry,positions=original.attributes.position.array.slice();
 const flex=createWingFlex(root,{shaderDeformation:true});
 const version=mesh.geometry.attributes.position.version;
 for(let i=0;i<60;i++)flex.update(1/60,{load:2,speed:28});
 assert.equal(mesh.geometry.attributes.position.version,version);
 assert.deepEqual(mesh.geometry.attributes.position.array,positions);
 assert.notEqual(mesh.material,material);
 const pose=mesh.material.userData.wingFlex;
 assert.equal(pose.flexTips.value.x,flex.state.left);
 assert.equal(pose.flexTips.value.y,flex.state.right);
 assert.ok(pose.flexToModel.value.multiply(pose.flexToLocal.value).isIdentity());
 assert.equal(mesh.customDepthMaterial,undefined);
 assert.equal(mesh.customDistanceMaterial,undefined);
 flex.dispose();assert.equal(mesh.material,material);assert.equal(mesh.geometry,original);
 assert.equal(mesh.customDepthMaterial,undefined);assert.equal(mesh.customDistanceMaterial,undefined);
 original.dispose();material.dispose();
});

test('flex updates shared hinges once and leaves unrelated cockpit transforms to the renderer',t=>{
 const model=sample.branch(),hinge=sample.branch(),panel=sample.branch();
 hinge.name='AILERON_L';
 model.attach(hinge);model.attach(panel);
 const geometry=sample.box(2,.1,.2),material=sample.surface();
 const a=sample.part(geometry,material),b=sample.part(geometry,material);
 b.position.x=-2;
 b.updateMatrix();
 b.matrixAutoUpdate=false;
 hinge.attach(a);hinge.attach(b);
 const flex=createWingFlex(model,{shaderDeformation:true});
 t.after(()=>{flex.dispose();geometry.dispose();material.dispose();});
 const pivot=t.mock.method(hinge,'updateWorldMatrix'),cockpit=t.mock.method(panel,'updateWorldMatrix');
 for(const angle of [0,.4,-.2]){
  model.position.x+=150;
  sample.xyz(hinge,0,0,angle);
  flex.update(1/60,{load:2});
  const expected=b.local.multiply(hinge.local.multiply(model.node.getWorldMatrix()));
  assert.deepEqual(b.matrixWorld.elements,expected.m);
 }
 assert.equal(pivot.mock.callCount(),3);
 assert.equal(cockpit.mock.callCount(),0);
});
