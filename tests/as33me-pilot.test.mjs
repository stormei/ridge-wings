import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {createGeometryLibrary} from '../src/rendering/babylon/geometry.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DetachedBindMode,Matrix4,PerspectiveCamera,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {prepareAS33} from '../aircraft/as33/flight.js';
import {loadPilot} from '../aircraft/as33-me/master-pilot.js';
import {views} from '../aircraft/as33-me/master-views.js';

function parse(name){
 const data=readFileSync(new URL('../aircraft/as33-me/AS33-Me-'+name+'.glb',import.meta.url));
 return new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
}

test('Fitted cockpit pilot uses the aircraft mixer and leaves the empty-seat controls intact',async t=>{
 globalThis.self=globalThis;
 globalThis.createImageBitmap=async()=>({width:32,height:32});
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 t.after(()=>{delete globalThis.document;delete globalThis.createImageBitmap;delete globalThis.self;});
 const [aircraft,pilot]=await Promise.all([
  parse('electric-v1'),loadPilot({loadAsync:()=>parse('pilot-fit')},{batch:false})
 ]);
 const batched=await loadPilot({loadAsync:()=>parse('pilot-fit')});
 const draws=batched.children.filter(o=>o.isSkinnedMesh);
 assert.equal(draws.length,1);
 const combined=draws[0].geometry;
 assert.equal(combined.index.count,86042*3);
 assert.equal(combined.attributes.position.count,combined.attributes.pfControl.count);
 assert.deepEqual(new Set(Array.from(combined.attributes.pfControl.array).filter((_,i)=>i%2===0)),new Set([0,1,2,3]));
 const me=prepareAS33(aircraft,{pilot});
 t.after(()=>me.dispose());
 const find=name=>me.model.getObjectByProperty('name',name);
 const buckle=find('R2_Rotary_harness_buckle'),shell=find('R2_Instrument_binnacle');
 assert(me.master&&me.hasPilot&&!pilot.visible&&buckle.visible);
 assert.equal(me.panelControls.ids.size,65);
 assert.equal(pilot.children.length,6);
 // Original fitted mesh used 140,544 triangles. Keep a separate pilot
 // budget including all garments, shoe overlays and both hand surfaces.
 const triangles=pilot.children.reduce((n,o)=>n+o.geometry.index.count/3,0);
 assert(triangles<=88000&&triangles>0);
 const finishes=new Set();
 const material=pilot.children[0].material;
 const surfaces=[material.pilotGrain,material.pilotSeams,material.pilotWear];
 assert(surfaces.every(m=>m.isTexture));
 assert.equal(new Set(surfaces).size,3);
 // Verify the actual WebGPU input buffers and make CPU reskinning a test failure.
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const {sync}=createGeometryLibrary(scene);
 for(const source of pilot.children){
  const target=new Mesh(source.name,scene);
  const original=source.applyBoneTransform;
  source.applyBoneTransform=()=>assert.fail('pilot must use GPU skinning');
  assert(sync(target,source));
  assert(sync(target,source));
  source.applyBoneTransform=original;
  const a=source.geometry.attributes;
  const control=target.getVerticesData('pfControl'),atlas=target.getVerticesData('pfAtlas');
  const surface=target.getVerticesData('pfSurface');
  for(let i=0;i<a.position.count;i+=23){
   assert.equal(control[2*i],a.skinIndex.getX(i));
   assert.equal(control[2*i+1],Math.fround(a.skinWeight.getX(i)));
   assert.equal(atlas[4*i],a.uv.getX(i));
   assert.equal(atlas[4*i+3],Math.fround(a.uv1.getY(i)));
   assert.equal(surface[4*i+1],Math.fround(a._surface.getY(i)));
  }
 }
 const disposed=new Set();
 for(const texture of surfaces){
  texture.addEventListener('dispose',()=>disposed.add(texture));
 }
 t.after(()=>assert.equal(disposed.size,3));
 for(const part of pilot.children){
  assert(part.isSkinnedMesh&&part.receiveShadow&&part.userData.foregroundCastsShadow);
  assert.equal(part.bindMode,DetachedBindMode);
  assert.equal(part.geometry.attributes._surface.count,part.geometry.attributes.position.count);
  assert.equal(part.material,material);
  const {uv,uv1,_surface}=part.geometry.attributes;
  assert.equal(uv.count,_surface.count);
  assert(uv.array.every(Number.isFinite));
  assert.equal(uv1.count,uv.count);
  assert(uv1.normalized&&uv1.array instanceof Uint16Array);
  // Each band is split by body side. Check the fitted panels by finish.
  const bands={0:[1344,1728],1:[0,896],2:[896,1344],4:[1728,2112],5:[1728,2112]};
  const right=part.name.startsWith('PF_Right')||part.name==='PF_Stick_hand';
  for(let i=0;i<uv1.count;i++){
   const [x,y]=[uv1.getX(i),(1-uv1.getY(i))*2112];
   const band=bands[Math.round(_surface.getY(i)*16)];
   if(!band)continue;
   assert((x>.5)===right&&y>=band[0]&&y<band[1],part.name+' wear atlas');
  }
  for(let i=0;i<uv.count;i++)finishes.add(Math.round(_surface.getY(i)*16));
  const hits=[];
  part.raycast(null,hits);
  assert.deepEqual(hits,[]);
 }
 assert.deepEqual([...finishes].sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i));
 me.setCockpitView(true);
 assert(pilot.visible&&!buckle.visible);
 me.setInspectionView('Pedals');
 assert(!shell.visible);
 const [eye,aim,fov]=views.Pedals;
 const camera=new PerspectiveCamera(fov,1.45,.005,2);
 camera.position.fromArray(eye);camera.lookAt(...aim);camera.updateMatrixWorld();
 // Deliberately far from the origin. GPU skinning must stay in model space.
 me.model.position.set(32671,1301,-77107);
 me.model.rotation.set(.2,-.7,.3);
 const p=new Vector3(),moved=new Vector3(),expected=new Vector3();
 const grip=find('PF_Stick_hand'),left=find('PF_Resting_hand');
 const pivot=new Vector3(0,.394,-1.222),rad=Math.PI/180;
 let soft=0,rigid=0;
 for(const [roll,pitch,yaw] of [[0,0,0],[1,-1,1],[-1,1,-1],[.43,.66,.5],[-.7,-.2,-.33]]){
  me.pose(1/120,{roll,pitch,yaw});
  me.model.updateMatrixWorld(true);
  const motion=new Matrix4().makeRotationZ(13*roll*rad).multiply(new Matrix4().makeRotationX(-10*pitch*rad));
  for(let i=0;i<grip.geometry.attributes.position.count;i+=37){
   const w=grip.geometry.attributes.skinWeight.getX(i);
   if(w>0&&w<1)soft++;
   if(w===1)rigid++;
   p.fromBufferAttribute(grip.geometry.attributes.position,i);
   moved.copy(p).sub(pivot).applyMatrix4(motion).add(pivot);
   expected.copy(p).lerp(moved,w);
   assert(grip.getVertexPosition(i,p).distanceTo(expected)<.000002);
  }
  expected.fromBufferAttribute(left.geometry.attributes.position,30);
  assert(left.getVertexPosition(30,p).distanceTo(expected)<1e-7);
  for(const [side,sign] of [['Left',1],['Right',-1]]){
   const shoe=find('PF_'+side+'_shoe');
   const origin=new Vector3(.093*sign,.278,-.706);
   const angle=sign*yaw*12*rad;
   const transform=new Matrix4().makeRotationX(angle);
   for(let i=0;i<shoe.geometry.attributes.position.count;i+=11){
    expected.fromBufferAttribute(shoe.geometry.attributes.position,i).sub(origin);
    expected.y+=Math.max(0,-sign*yaw)*.028;
    expected.applyMatrix4(transform).add(origin);
    shoe.getVertexPosition(i,p);
    assert(p.distanceTo(expected)<.000002);
    p.project(camera);
    assert(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1,'foot clipped in pedal view');
   }
  }
 }
 assert(soft&&rigid);
 me.setCockpitView(false);
 assert(!pilot.visible&&shell.visible&&buckle.visible);
 me.setCockpitView(true);
 me.setInspectionView('Harness');
 assert(!pilot.visible&&shell.visible&&buckle.visible);
 me.setInspectionView('Hands');
 assert(pilot.visible&&!buckle.visible);
 me.setPilotVisible(false);assert(!pilot.visible&&buckle.visible);
 me.setPilotVisible(true);
 me.panelControls.actuate('releasePort');me.panelControls.actuate('releaseStarboard');
 me.pose(1/120);
 assert(!pilot.visible);
 me.reset();me.pose(1/120);
 assert(pilot.visible&&!buckle.visible);
});
