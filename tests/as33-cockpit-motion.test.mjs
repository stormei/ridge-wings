import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AS33Mechanisms} from '../aircraft/as33/mechanisms.js';
import {bindAS33YawString} from '../aircraft/as33/cockpit-motion.js';

globalThis.ProgressEvent ??= class { constructor(type,init){Object.assign(this,init,{type});} };

async function aircraft(){
 const file=readFileSync(new URL('../aircraft/as33/AS33-18m.glb',import.meta.url)),size=file.readUInt32LE(12);
 const doc=JSON.parse(file.subarray(20,20+size));
 delete doc.images;delete doc.textures;doc.materials=doc.materials.map(()=>({}));
 doc.buffers[0].uri='data:application/octet-stream;base64,'+file.subarray(28+size).toString('base64');
 return new GLTFLoader().parseAsync(JSON.stringify(doc),'');
}
test('AS 33 wool changes side under reversed slip while the taped root stays in place',async()=>{
 const {scene}=await aircraft(),yarn=scene.getObjectByName('Canopy_yaw_string');
 const flow=bindAS33YawString(scene),wool=scene.getObjectByName('WOOL_THREAD_3D');
 assert.equal(yarn.visible,false);assert.equal(wool.parent,yarn.parent);
 assert.equal(wool.children.length,2); // yarn and fibres, with the authored canopy tape
 const pos=wool.children[0].geometry.attributes.position;
 function ringCenter(start){
  const center=new Vector3(),p=new Vector3();
  for(let i=start;i<start+10;i++)center.add(p.fromBufferAttribute(pos,i));
  return center.multiplyScalar(.1);
 }
 const root=ringCenter(0);
 for(const sign of [1,-1]){
  for(let i=0;i<120;i++)flow.update({dt:1/60,airspeedKts:62,betaDeg:sign*12});
  assert(sign*ringCenter(pos.count-10).x>.018);
  assert(root.distanceTo(ringCenter(0))<.00001);
 }
 flow.reset();assert(Math.abs(ringCenter(pos.count-10).x)<.00001);
 flow.dispose();assert.equal(yarn.visible,true);assert.equal(wool.parent,null);
});
test('AS 33 gaiter base stays sewn down and collar follows combined pitch and roll',async()=>{
 const {scene,animations}=await aircraft(),rig=new AS33Mechanisms(scene,animations);
 const state={roll:0,pitch:0,yaw:0,flapIndex:4,gearUp:0,brake:0,groundDistance:0};
 rig.pose(state);const pos=scene.getObjectByName('Stick_|_gathered_red_leather_gaiter').geometry.attributes.position;
 const rest=pos.clone(),index=Array.from({length:pos.count},(_,i)=>i).sort((a,b)=>pos.getY(a)-pos.getY(b));
 const read=(attr,i)=>new Vector3().fromBufferAttribute(attr,i);
 const shaft=scene.getObjectByName('Stick_roll_pivot'),top=index.at(-1);
 const collar=shaft.worldToLocal(read(rest,top));rig.pose({...state,roll:1,pitch:-1},1/60);
 assert(read(pos,index[0]).distanceTo(read(rest,index[0]))<1e-6);
 assert(read(pos,top).distanceTo(shaft.localToWorld(collar.clone()))<1e-6);
 assert(read(pos,top).distanceTo(read(rest,top))>.02);
 const afterImpulse=pos.clone();
 for(let i=0;i<30;i++)rig.pose({...state,roll:1,pitch:-1},1/120);
 let movement=0;
 for(let i=0;i<pos.count;i++)movement=Math.max(movement,read(pos,i).distanceTo(read(afterImpulse,i)));
 assert(movement>.001,'Free cloth settles while the stick is held still');
 assert(read(pos,top).distanceTo(shaft.localToWorld(collar.clone()))<1e-6);
 assert(read(pos,index[0]).distanceTo(read(rest,index[0]))<1e-6);
 rig.pose(state);assert(read(pos,top).distanceTo(read(rest,top))<1e-6);
});
