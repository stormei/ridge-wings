import {mesh as piece,FlightMaterial,image,box} from './fixtures/as33.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bindDisplays} from '../aircraft/as33-me/master-displays.js';
import {defaults} from '../aircraft/as33-me/master-systems.js';
import {finishCabin} from '../aircraft/as33-me/master-finish.js';

test('mechanical instruments keep moving between LCD samples, CU-34 uploads only when dirty',t=>{
 const ctx={save(){},restore(){},fillRect(){},fillText(){},strokeRect(){}};
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 t.after(()=>delete globalThis.document);
 const meshes=new Map();
 function node(name){
  if(!meshes.has(name))meshes.set(name,piece(undefined,new FlightMaterial({map:image()})));
  return meshes.get(name);
 }
 const state=defaults(),navigation={config:{provider:{}},needsDisplay:false};
 const drive={chargeAh:17,extended:false,travel:0,rpm:0,command:0,thrust:0,isolated:false};
 const displays=bindDisplays(node,state,navigation,drive);
 t.after(()=>displays.dispose());
 const frame={iasKph:106,altitudeM:1340,headingDeg:359,varioMps:1,sampled:true};
 let reads=0;
 const lazy=()=>{reads++;return frame};
 const needle=node('Airspeed hand'),hand=node('Variometer hand'),card=node('Compass card').material.map;
 const cu=node('cu34-lcd').material.map;
 displays.update(0,frame);
 const initial=needle.quaternion.clone(),climb=hand.quaternion.clone(),offset=card.offset.x,upload=cu.version;
 displays.mechanical(110,1.6,0);
 displays.update(16,lazy);
 assert.equal(reads,0);
 assert(!initial.equals(needle.quaternion)&&!climb.equals(hand.quaternion));
 assert(Math.abs(card.offset.x-offset-359/360)<1e-8);
 const current=needle.quaternion.clone();
 displays.update(75,lazy);
 assert.equal(reads,1);
 assert.equal(cu.version,upload);
 displays.refresh();
 assert(current.equals(needle.quaternion));
 assert.equal(cu.version,upload);
 for(const change of [()=>state.motorPage=1,()=>drive.chargeAh=16.75,()=>state.motorSeconds=1.1,
    ()=>drive.extended=true,()=>drive.travel=5,()=>drive.rpm=2320,
    ()=>state.motorBus=false,()=>state.motorBus=true]){
  const v=cu.version;change();displays.refresh();assert.equal(cu.version,v+1);
 }
 displays.update(90,{...frame,mechanicalMps:-2});
 assert(initial.equals(needle.quaternion)&&!hand.quaternion.equals(climb));
 const safe=hand.quaternion.clone();
 displays.mechanical(189,NaN,70);
 assert(safe.equals(hand.quaternion));
});
test('selector fluting is masked by the cap angle before changing colour and normals',()=>{
 const mesh=piece(box(),new FlightMaterial({name:'R2 | Switchgear | ribbed polymer'}));
 mesh.userData.name='R2 Selector grip';
 finishCabin(mesh);
 const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <color_fragment>',uniforms:{}};
 mesh.material.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/float coverage=\(1\.-shoulder\)/);
 assert.match(shader.fragmentShader,/sin\(phase\)\*coverage/);
});
