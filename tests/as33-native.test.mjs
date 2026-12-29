import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {TransformNode} from '@babylonjs/core/Meshes/transformNode.js';
import {Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {loadAS33Player} from '../aircraft/as33/player.js';
import {decodeVisibility} from '../aircraft/as33-me/master-visibility.js';
import {readMeDeck} from '../src/rendering/babylon/me-deck.js';
import {createNativePanel} from '../src/rendering/babylon/me-panel.js';
import {meBatchKey,createRigidFittings} from '../src/rendering/babylon/me-rigid.js';
import {createWingFlex} from '../src/aircraft/wing-flex.js';
import {createFlightRoot,loadFlightGLTF} from '../src/aircraft/flight-gltf.js';

const bytes=path=>readFileSync(new URL('../aircraft/'+path,import.meta.url));
const paths=['as33/AS33-18m.glb','as33-me/AS33-Me-electric-v1.glb'];
function fixture(t){
 const engine=new NullEngine({useHighPrecisionMatrix:true}),scene=new Scene(engine);
 scene.useRightHandedSystem=true;
 globalThis.document={createElement:()=>({getContext:()=>({drawImage(){}})})};
 t.after(()=>{delete globalThis.document;engine.dispose();});
 return scene;
}

for(const [index,url] of paths.entries())test('Native airframe, cockpit and teardown '+url,t=>verify(t,index===1,url));
async function verify(t,isMe,url){
 const scene=fixture(t);
 let decoded=0,closed=0;
 const {visual,glider}=await loadAS33Player({scene,url,isMe,bytes:bytes(url),
  pilotBytes:isMe?bytes('as33-me/AS33-Me-pilot-fit.glb'):undefined,
  visibility:isMe?decodeVisibility(gunzipSync(bytes('as33-me/master-visibility.bin'))):undefined,
  imageDecoder(){decoded++;return {width:2,height:2,close(){closed++;}};}});
 const aircraft=createFlightRoot(scene);
 const wing=createWingFlex(visual.model,{span:9,branch:isMe?null:/^(Port|Starboard)_/,shaderDeformation:true});
 aircraft.attach(visual.model);
 aircraft.position.set(62342.4,1000.85,-45678.3);
 Quaternion.RotationYawPitchRollToRef(.9,.11,-.83,aircraft.quaternion);
 const update=()=>{
  aircraft.updateMatrixWorld(true);
  // Snapshot before forcing the M104 path so parent refreshes cannot
  // mask a stale descendant in the selective traversal.
  const poses=new Map();
  aircraft.traverse(part=>poses.set(part,Array.from(part.matrixWorld.elements)));
  for(const [part,pose] of poses){
   assert.deepEqual(pose,Array.from(part.node.computeWorldMatrix(true).m),part.name);
  }
  visual.model.traverse(o=>{
   assert.ok(o.node instanceof TransformNode);
   assert.equal(o.node.parent,o.parent.node);
   assert.ok(o.matrixWorld.elements.every(Number.isFinite));
   if(o.geometry)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
  });
 };
 update();
 visual.setCockpitView(true);
 for(let i=0;i<3;i++){
  visual.pose(.016,{groundSpeed:15,roll:.2,pitch:.5,yaw:-.3,gearUp:0,brake:.25,flapIndex:5,canopy:0});
  visual.mechanical?.(80,1.5,120);
 }
 update();
 assert.equal(glider.animations.flatMap(a=>a.tracks).length,isMe?103:48);
 const seal=glider.nodes.find(n=>n.name.includes('flexible_rudder_seal'));
 assert.ok(seal.morphTargetInfluences.some(x=>x>0));
 assert.ok(seal.geometry.morphAttributes.position.some(t=>t.array.some(x=>x!==0)));
 assert.ok(visual.glass.length);
 if(isMe){
  assert.ok(visual.hasPilot);
  assert.equal(visual.panelControls.ids.size,65);
  assert.equal(visual.finish.covers,7);
  assert.deepEqual(visual.finish.visibility,{planes:10,surfaces:656});
  const deck=await readMeDeck(glider,true),panel=createNativePanel(scene,deck,meBatchKey);
  const rigid=createRigidFittings(scene,visual.model,panel.parts);
  assert.equal(panel.parts.size,285);
  assert.equal(panel.groups.length,20);
  assert.equal(rigid.size,84);
  panel.dispose();rigid.dispose();
 }
 wing.dispose();visual.dispose();visual.dispose();aircraft.dispose();
 assert.equal(scene.transformNodes.length,0);
 assert.ok(decoded>0);assert.equal(decoded,closed);
}

test('Native loader releases partially prepared images on decode failure and cancellation',async t=>{
 const scene=fixture(t),url=paths[0];
 for(const abort of [false,true]){
  const controller=new AbortController();
  let made=0,released=0;
  await assert.rejects(loadFlightGLTF(scene,url,{bytes:bytes(url),signal:controller.signal,imageDecoder(){
   if(made===1){if(abort)controller.abort();else throw Error('Decode failed');}
   made++;return {width:1,height:1,close(){released++;}};
  }}),abort?{name:'AbortError'}:/Decode failed/);
  assert.equal(made,released);assert.equal(scene.transformNodes.length,0);
 }
});
