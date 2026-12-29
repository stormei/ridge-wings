import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {applyVisibility,decodeVisibility} from '../aircraft/as33-me/master-visibility.js';

const read=name=>readFileSync(new URL('../aircraft/as33-me/'+name,import.meta.url));

test('AS 33 Me indirect return reaches the pedals and both sills while preserving the daylight bake',async t=>{
 const glb=read('AS33-Me-electric-v1.glb');
 // Exercise the real hierarchy and part transforms without decoding images in Node.
 const loader=new GLTFLoader().register(parser=>({
  name:'daylight_fixture',
  beforeRoot(){parser.json.materials=parser.json.materials.map(({name})=>({name}));}
 }));
 const binary=glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength);
 const {scene}=await loader.parseAsync(binary,'');
 const light=decodeVisibility(gunzipSync(read('master-visibility.bin')));
 t.after(()=>light.map.dispose());
 const parts=new Map();
 scene.traverse(m=>{if(m.isMesh)parts.set(m.userData.name,m);});
 const samples=part=>parts.get('R2 '+part).geometry.attributes.meDaylight;
 const weights=part=>{
  const a=samples(part);
  return Array.from({length:a.count},(_,i)=>a.array[4*i+2]/65535);
 };
 // The same material is used on the pedal rubber and in the upper panel.
 // The return must stay in model space regardless of aircraft position.
 scene.position.set(28000,1300,-34000);
 scene.rotation.set(-.1,2.3,.65);
 applyVisibility(scene,light);
 const receivers=['Pedal rubber','Pedal rubber.001','Heel mat','Toe board','Formed liner',
  'Port moulded sill return','Starboard moulded sill return'];
 for(const part of receivers){
  const [offset,count]=light.header.vertices[part],a=samples(part);
  assert.equal(a.count,count);
  assert.equal(a.itemSize,4);
  assert.equal(a.normalized,true);
  for(let i=0;i<count;i++){
   assert.equal(a.array[4*i],light.vertices[2*(offset+i)]);
   assert.equal(a.array[4*i+1],light.vertices[2*(offset+i)+1]);
  }
  for(let i=0;i<count;i++){
   const packed=a.array[4*i+3];
   assert.equal((packed&255)-128,light.directions[2*(offset+i)]);
   assert.equal((packed>>8)-128,light.directions[2*(offset+i)+1]);
  }
  const values=weights(part);
  assert(values.some(v=>v>.05),part);
  assert(Math.max(...values)<.16,part);
  assert(Math.max(...values)-Math.min(...values)>.01,part);
 }
 for(const part of ['Button seat','Compass backing','Variometer hand','Joystick socket','LX9070 volume wheel']){
  assert(weights(part).every(v=>v===0),part);
 }
 assert.equal(samples('Carbon instrument board'),undefined);
 assert.equal(parts.get('R2 Carbon instrument board').material.userData.meVisibility.map,light.map);
 const baseline=await loader.parseAsync(binary,'');
 baseline.scene.traverse(m=>{if(m.isMesh)parts.set(m.userData.name,m);});
 applyVisibility(baseline.scene,{...light,cabinReturn:false});
 for(const part of receivers)assert(weights(part).every(v=>v===0),part);
});
