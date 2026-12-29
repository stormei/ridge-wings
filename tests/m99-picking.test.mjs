import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Vector3 as Point} from '@babylonjs/core/Maths/math.vector.js';
import {Ray} from '@babylonjs/core/Culling/ray.core.js';
import {createCockpitPicker} from '../src/flight/instruments/cockpit-picking.js';
import {bindEncoderPick} from '../src/flight/instruments/lx/9070/encoder-pick.mjs';
import {createElevatorTrim,trimTravel} from '../src/flight/elevator-trim.js';

const rect={left:12,top:16,width:300,height:200};
const event=(x,y)=>({clientX:rect.left+(x+1)*rect.width/2,clientY:rect.top+(1-y)*rect.height/2});
const close=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);

test('Babylon picking agrees with the previous camera rays for shifted and orthographic projections',()=>{
 sample.sourceScene();
 const picker=createCockpitPicker();
 for(const camera of [new PilotCamera(60,1.5,.02,4000),sample.ortho(-.75,.25,.13,1.13,.02,4000)]){
  if(!camera.orthographic)sample.viewOffset(camera,600,400,75,26,300,200);
  camera.position.set(-47000.249,150.4,35100.52);
  sample.xyz(camera,.31,-.72,.15);
  camera.updateMatrixWorld();
  for(const [x,y] of [[0,0],[-.8,.12],[.23,.9]]){
   const ray=picker.aim(event(x,y),rect,camera);
   assert.ok(ray instanceof Ray);
   const m=camera.projection.m;
   const local=new Vector3((x+m[8])/m[0],(y+m[9])/m[5],-1);
   const origin=camera.position.clone();
   if(camera.orthographic){
    origin.addInPlace(new Vector3((x-m[12])/m[0],(y-m[13])/m[5],0).applyRotationQuaternionInPlace(camera.quaternion));
    local.set(0,0,-1);
   }
   const direction=local.normalize().applyRotationQuaternionInPlace(camera.quaternion);
   for(const axis of ['x','y','z']){
    close(ray.origin[axis],origin[axis],.0002);
    close(ray.direction[axis],direction[axis]);
   }
  }
 }
});

test('control distances stay in metres at regional coordinates across scaled and mirrored holders',()=>{
 const picker=createCockpitPicker(),camera=new PilotCamera(55,1.5,.005,80000);
 camera.position.set(65000.1234,204.1,-82500.7512);
 const model=sample.branch();
 model.position.copyFrom(camera.position);
 model.scale.set(-2,1,3);
 const plane=sample.part(sample.panel(1,1),sample.surface({unlit:true}));
 plane.position.z=-.2;model.attach(plane);
 const pointer=event(.03,.06),ray=picker.aim(pointer,rect,camera);
 const hit=(mask=3)=>picker.intersections(model,mask,(r,m,hits)=>{
  assert.equal(r,ray);
  assert.equal(m,mask);
  hits.push({object:model,distance:1});
 },()=>false);
 const expected=.6/-ray.direction.z;
 close(hit()[0].distance,expected);
 const local=new Point(0,0,0);
 assert.ok(picker.project(plane,camera,local));close(local.x,0);close(local.y,0);
 plane.material.side=sample.BACKSIDE;assert.equal(hit().length,1);
 plane.material.side=sample.DOUBLESIDE;plane.layers.mask=4;
 assert.equal(hit().length,1);assert.equal(hit(7).length,2);
 plane.geometry.drawRange.count=0;assert.equal(hit(7).length,1);
 plane.geometry.drawRange.count=6;plane.material.visible=false;assert.equal(hit(7).length,1);
});

test('rotating an LX knob keeps its neutral capture area while parent motion and release still apply',()=>{
 const picker=createCockpitPicker(),camera=new PilotCamera(60,1,.01,100);
 camera.position.z=2;
 const model=sample.branch(),knob=sample.part(sample.panel(.5,.5),sample.surface({unlit:true}));
 knob.name='encoder';model.attach(knob);
 const dispose=bindEncoderPick(model,[{rotate:'mode',nodes:['encoder']}]);
 picker.aim(event(0,0),rect,camera);
 const hits=()=>picker.intersections(model,3,null,()=>false);
 knob.position.x=1;assert.equal(hits()[0].object,knob);
 model.position.x=1;assert.equal(hits().length,0);
 model.position.x=0;dispose();assert.equal(hits().length,0);
});

test('trim knob retains its rail transform once, projects buttons, and maps rail clicks to the correct trim sign',t=>{
 const previous=globalThis.document,buttons=[];
 globalThis.document={body:{append(element){if(element.tag==='button')buttons.push(element);}},
  createElement:tag=>({tag,style:{},classList:{toggle(){}},setAttribute(){},addEventListener(){}})};
 t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;});
 const canvas={dataset:{},getBoundingClientRect:()=>rect},trim=createElevatorTrim(canvas);
 const g=new sample.FlightGeometry({});
 g.setAttribute('position',new sample.FlightStream(new Float32Array([-.24,-.21,-.87,-.22,-.21,-.87,-.22,-.215,-.87,
  -.24,-.21,-.96,-.22,-.21,-.96,-.22,-.21,-.78]),3));
 const model=sample.branch(),rail=sample.part(g,sample.surface({unlit:true})),camera=new PilotCamera(60,1.5,.01,100);
 rail.name='trimlever';model.attach(rail);rail.position.set(27000,11,-39000);
 trim.bind(model);
 const knob=rail.children[0];
 assert.equal(knob.name,'TRIM_MOVING_KNOB');assert.equal(knob.position.length(),0);
 camera.position.copyFrom(rail.position).addInPlace(new Vector3(-.23,.1,-.87104));
 sample.xyz(camera,-Math.PI/2,0,0);
 trim.update(camera,true,true);
 assert.ok(buttons.every(b=>!b.hidden&&Number.isFinite(parseFloat(b.style.left))));
 const click=z=>{
  const p=sample.project(rail.position.add(new Vector3(-.23,-.212,z)),camera);
  assert.ok(trim.click(event(p.x,p.y),camera,true));
  const command=trim.step(4);trim.update(camera,true,true);
  return command;
 };
 close(click(-.87104+trimTravel),-1);
 close(knob.position.z,trimTravel);
 close(click(-.87104-trimTravel),1);
 close(knob.position.z,-trimTravel);
 assert.equal(trim.click(event(0,0),camera,false),false);
});
