import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as sample from './fixtures/render-source.mjs';
import {LXNavigation,createLXNavigationAdapter} from '../src/flight/instruments/lx/navigation.js';
import {bindCockpitInteraction,pickCockpitControl} from '../src/flight/instruments/cockpit-interaction.js';
import {AS33_LX9070_BINDINGS,bindAS33LXInteraction,createAS33LXMotion} from '../aircraft/as33/lx9070-controls.js';
import {lxControlResolver} from '../src/flight/instruments/lx/hardware.js';
import {CockpitState} from '../aircraft/discus2c-rebuild/cockpit-state.js';
import {DISCUS_LX_BINDINGS,performControl} from '../aircraft/discus2c-rebuild/cockpit-controls.js';
import {bindDiscus2cInteraction} from '../src/aircraft/discus/discus2c-aircraft.js';

function fixture(name='LX9070_softkey003'){
 const handlers={},captured=new Set(),canvas={style:{cursor:'grab'},title:'Orbit',getBoundingClientRect:()=>({left:10,top:20,width:200,height:200}),addEventListener:(name,fn)=>handlers[name]=fn,removeEventListener:name=>delete handlers[name],setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id)};
 const model=sample.branch(),mesh=sample.part(sample.panel(1,1),sample.surface());mesh.name=name;model.attach(mesh);
 const camera=new PilotCamera(60,1,.01,100);camera.position.z=2;camera.lookAt(0,0,0);
 const nav=new LXNavigation({profile:'lx9070'});let opened=0,active=true;
 const dispose=bindAS33LXInteraction(canvas,{model,navigation:nav},{camera,active:()=>active,onScreen:()=>opened++});
 const event=(extra={})=>({button:0,buttons:0,pointerId:1,clientX:110,clientY:120,shiftKey:false,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},...extra});
 const send=(name,extra)=>{const e=event(extra);handlers[name](e);return e;};
 return {model,mesh,nav,canvas,camera,captured,handlers,send,dispose,setActive:value=>active=value,get opened(){return opened;}};
}
test('actual exported Es and Me names bind every knob, softkey and display after GLTFLoader sanitization',()=>{
 const resolve=lxControlResolver(AS33_LX9070_BINDINGS);
 for(const path of ['../aircraft/as33/AS33-18m.glb','../aircraft/as33-me/AS33-Me-electric.glb']){
  const b=fs.readFileSync(new URL(path,import.meta.url)),gltf=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  const nodes=gltf.nodes.filter(n=>/^LX9070 (corner encoder|softkey|colour display|bonded cover glass)$|^LX9070 (corner encoder|softkey)\.\d+$/.test(n.name));
  assert.equal(nodes.length,14);for(const node of nodes)assert.ok(resolve({name:node.name.replace(/\s/g,'_').replace(/[.\[\]:/]/g,'')}),node.name);
 }
});
test('3D AS33 softkeys and wheel events execute shared commands with proper pointer capture',()=>{
 const f=fixture();f.send('pointerdown');assert.ok(f.captured.has(1));f.send('pointerup');assert.equal(f.nav.state.mc,2);assert.equal(f.captured.size,0);
 f.mesh.name='LX9070_corner_encoder001';const wheel=f.send('wheel',{deltaY:-1});assert.equal(f.nav.state.zoom,6.4);assert.ok(wheel.prevented&&wheel.stopped);
 f.send('wheel',{deltaY:-1,shiftKey:true});assert.equal(f.nav.state.zoom,8);f.dispose();assert.equal(Object.keys(f.handlers).length,0);
});
test('screen clicks open the popout without changing page or selections',()=>{
 const f=fixture('LX9070_bonded_cover_glass');f.send('pointerdown');f.send('pointerup');assert.equal(f.opened,1);assert.equal(f.nav.state.navPage,0);
 f.nav.powered=false;f.send('pointerdown');f.send('pointerup');assert.equal(f.opened,2);f.dispose();
});
test('dragging, cancellation, other pointers, lost active state and release outside the control never actuate',()=>{
 for(const kind of ['drag','cancel','outside','inactive']){
  const f=fixture();f.send('pointerdown');
  if(kind==='drag'){f.send('pointermove',{clientX:140});f.send('pointermove',{clientX:110});}
  if(kind==='cancel')f.send('pointercancel');
  if(kind==='inactive')f.setActive(false);
  f.send('pointerup',{clientX:kind==='outside'?310:110});assert.equal(f.nav.state.mc,1.5);assert.equal(f.captured.size,0);f.dispose();
 }
 const f=fixture();f.send('pointerdown');f.send('pointerup',{pointerId:2});assert.ok(f.captured.has(1));assert.equal(f.nav.state.mc,1.5);f.send('pointercancel');f.dispose();
});
test('camera gestures and zero/sideways wheel movements outside controls remain untouched; hover restores cursor',()=>{
 const f=fixture();f.send('pointermove');assert.equal(f.canvas.style.cursor,'pointer');assert.match(f.canvas.title,/MC/);
 f.mesh.name='Solid dashboard';f.send('pointermove');assert.equal(f.canvas.style.cursor,'grab');assert.equal(f.canvas.title,'Orbit');
 assert.ok(!f.send('pointerdown').prevented);assert.ok(!f.send('wheel',{deltaY:-1}).prevented);f.mesh.name='LX9070_corner_encoder001';assert.ok(!f.send('wheel',{deltaY:0}).prevented);f.dispose();
});
test('opaque cockpit geometry occludes controls, while the designated screen glass is interactive',()=>{
 const f=fixture();const cover=sample.part(sample.panel(1,1),sample.surface());cover.name='Opaque bracket';cover.position.z=.1;f.model.attach(cover);f.send('pointerdown');f.send('pointerup');assert.equal(f.nav.state.mc,1.5);
 cover.visible=false;f.send('pointerdown');f.send('pointerup');assert.equal(f.nav.state.mc,2);f.dispose();
 assert.equal(pickCockpitControl([{distance:1,object:{name:'panel'}},{distance:1.01,object:{name:'knob'}}],o=>o.name==='knob'?{}:null),null);
});
test('unpowered AS33 buttons and knobs cannot alter the instrument',()=>{
 const f=fixture();f.nav.powered=false;f.send('pointerdown');f.send('pointerup');assert.equal(f.nav.state.mc,1.5);f.mesh.name='LX9070_corner_encoder001';f.send('wheel',{deltaY:-1});assert.equal(f.nav.state.zoom,8);f.dispose();
});
test('AS33 knob rotates about its own centre and restores authored transforms on disposal',()=>{
 const f=fixture('LX9070_corner_encoder001');f.dispose();const p=f.mesh.geometry.attributes.position;
 for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)+5,p.getY(i)+3,p.getZ(i));
 const placed=()=>{f.mesh.updateWorldMatrix(true,false);return Vector3.TransformCoordinates(centre,f.mesh.node.getWorldMatrix());};
 const centre=new Vector3(5,3,0),before=placed();const motion=createAS33LXMotion(f.model);
 motion.actuate(AS33_LX9070_BINDINGS[1],'rotate',1);assert.ok(Vector3.Distance(placed(),before)<1e-10);assert.ok(sample.angle(f.mesh.quaternion,sample.part().quaternion)>.1);motion.dispose();assert.equal(f.mesh.position.length(),0);
});
test('Discus uses shared pointer behavior while retaining animation, power and screen-popout routing',()=>{
 const f=fixture('LX_NAV_BUTTON_4');f.dispose();const state=new CockpitState();let opened=0;const dispose=bindDiscus2cInteraction(f.canvas,{model:f.model,state,control:(id,gesture,direction)=>performControl(state,id,gesture,direction)},{camera:f.camera,onNavigationScreen:()=>opened++});
 f.send('pointerdown');f.send('pointerup');assert.equal(state.state.mc,2);assert.equal(state.animations().LX_NAV_BUTTON_4,.5);
 f.mesh.name='LX_NAV_GLASS';f.send('pointerdown');f.send('pointerup');assert.equal(opened,1);assert.equal(state.state.navPage,0);
 const adapter=createLXNavigationAdapter({getState:()=>state.state,isPowered:()=>state.powered('nav'),dispatch:(name,direction)=>state.action(name,direction)});adapter.action('navButton:3');assert.equal(state.state.mc,1.5);state.reset();assert.equal(adapter.state,state.state);
 state.state.master=false;f.mesh.name='LX_NAV_BUTTON_4';f.send('pointerdown');f.send('pointerup');assert.equal(state.state.mc,1.5);dispose();
 assert.equal(DISCUS_LX_BINDINGS.length,13);
});

test('shader-deformed yaw-string meshes cannot intercept AS33 cockpit controls',()=>{
 const f=fixture(),wool=sample.branch();wool.name='WOOL_THREAD_3D';const proxy=sample.part(sample.panel(1,1),sample.surface());proxy.position.z=.1;wool.attach(proxy);f.model.attach(wool);f.send('pointerdown');f.send('pointerup');assert.equal(f.nav.state.mc,2);f.dispose();
});
