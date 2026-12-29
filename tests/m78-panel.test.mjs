import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Vector3,Raycaster,Quaternion,Matrix4,PerspectiveCamera} from 'three';
import {createCockpitPicker} from '../src/flight/instruments/cockpit-picking.js';
import {decodeVisibility,applyVisibility} from '../aircraft/as33-me/master-visibility.js';
import {meBatchKey} from '../aircraft/as33-me/master-batches.js';
import {readMeDeck} from '../src/rendering/babylon/me-deck.js';
import {createNativePanel} from '../src/rendering/babylon/me-panel.js';

async function fixture(t){
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const loader=new GLTFLoader().register(parser=>({
  name:'panel_test',
  beforeRoot(){parser.json.materials=parser.json.materials.map(({name})=>({name}));}
 }));
 const read=name=>readFileSync(new URL('../aircraft/as33-me/'+name,import.meta.url));
 const glb=read('AS33-Me-electric-v1.glb');
 const model=await loader.parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'');
 const light=decodeVisibility(gunzipSync(read('master-visibility.bin')));
 t.after(()=>light.map.dispose());
 applyVisibility(model.scene,light);
 const data=await readMeDeck(model,true),{deck}=data;
 model.scene.position.set(3620.1,980.04,-22000.05);
 model.scene.rotation.set(.4,.8,-.2);
 model.scene.updateMatrixWorld(true);
 const originals=deck.children.slice();
 const native=createNativePanel(scene,data,meBatchKey);
 function draw(){
  const draws=[];
  native.traverse(model.scene,o=>assert.ok(!native.parts.has(o)),(o,e)=>{
   draws.push(e);
   e.mesh.isVisible=true;
  });
  return draws;
 }
 return {native,deck,originals,draw};
}

test('native batches preserve indexed fields, split on motion, hide and rejoin',async t=>{
 const {native,deck,originals,draw}=await fixture(t);
 assert.ok(native.parts.size>=280&&native.groups.length>10);
 assert.equal(deck.children.length+native.parts.size,originals.length);
 // The wider prototype changed the panel illumination. Keep these
 // surfaces on the existing path until there is a matched visual check.
 for(const name of ['R2_Carbon_instrument_board','R2_Compass_card','R2_speed','R2_mechanical']){
  assert.ok(deck.children.some(o=>o.name===name),name);
 }
 const submitted=draw();
 for(const group of native.groups){
  assert.ok(submitted.includes(group));
  let start=0,base=0;
  const indices=group.mesh.getIndices();
  for(const entry of group.members){
   for(const i of entry.indices)assert.equal(indices[start++],i+base);
   for(const [key,a] of Object.entries(entry.fields)){
    const values=group.mesh.getVerticesData(key==='uv1'?'uv2':key);
    const size=key==='color'?4:a.itemSize;
    const scale=a.normalized?1/(a.array instanceof Uint8Array?255:65535):1;
    for(let i=0;i<a.array.length;i++){
     const offset=(base+Math.floor(i/a.itemSize))*size+i%a.itemSize;
     assert.equal(values[offset],Math.fround(a.array[i]*scale),key);
    }
   }
   base+=entry.fields.position.array.length/3;
  }
  assert.equal(start,indices.length);
 }
 const group=native.groups[0],member=group.members[1],p=member.part.position.clone();
 member.part.position.x+=.003;
 assert.ok(draw().includes(member));
 assert.equal(group.mesh.isVisible,false);
 member.part.visible=false;
 assert.ok(!draw().includes(member));
 member.part.visible=true;member.part.position.copy(p);
 assert.ok(draw().includes(group));
 assert.equal(member.mesh.isVisible,false);
 deck.visible=false;
 assert.equal(draw().length,0);
 assert.equal(group.mesh.isVisible,false);
 native.dispose();
 assert.deepEqual(deck.children.map(o=>o.id),originals.map(o=>o.id));
 assert.ok(group.mesh.isDisposed());
});

test('mechanical needles follow the panel at world distances without affecting other parts',async t=>{
 const {native,deck,originals,draw}=await fixture(t);
 for(const name of ['R2_Airspeed_hand','R2_Variometer_hand']){
  const part=originals.find(o=>o.name===name);
  for(const angle of [-2.5,0,.32,1.93]){
   assert.equal(native.rotateNeedle(part,angle),true);
   draw();
   const q=new Quaternion().setFromAxisAngle(new Vector3(0,-.157,1).normalize(),angle);
   const expected=new Matrix4().compose(part.position,q,part.scale).premultiply(deck.matrixWorld);
   assert.ok(expected.elements.every((x,i)=>Math.abs(x-part.matrixWorld.elements[i])<1e-8));
  }
 }
 native.dispose();
});

test('native hits match original GLB triangles at instrument and switch locations',async t=>{
 const {native,deck}=await fixture(t);
 const parts=[...native.parts.keys()];
 const picker=createCockpitPicker(),camera=new PerspectiveCamera(55,1,.01,80000);
 const eye=new Vector3(0,.81,-1.67).applyMatrix4(deck.parent.matrixWorld);
 let matched=0;
 for(const target of parts.filter(o=>/wheel|key|lever|grip|socket|button/i.test(o.name))){
  target.geometry.computeBoundingSphere();
  const aim=target.geometry.boundingSphere.center.clone().applyMatrix4(target.matrixWorld);
  const ray=new Raycaster(eye,aim.sub(eye).normalize());
  const reference=ray.intersectObjects(parts,false).filter(h=>h.object.visible);
  const hits=[];
  camera.position.copy(eye);
  camera.lookAt(aim.add(eye));
  const panelRay=picker.aim({clientX:1,clientY:1},{left:0,top:0,width:2,height:2},camera);
  native.pick(panelRay,ray.layers.mask,hits);
  hits.sort((a,b)=>a.distance-b.distance);
  if(!reference.length){assert.equal(hits.length,0);continue;}
  assert.ok(hits.length);
  assert.equal(hits[0].object.name,reference[0].object.name,target.name);
  assert.ok(Math.abs(hits[0].distance-reference[0].distance)<1e-6);
  matched++;
 }
 assert.ok(matched>25);
 native.dispose();
});
