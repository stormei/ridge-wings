import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sample from './fixtures/render-source.mjs';
import {createChaseCamera} from '../src/flight/chase-camera.js';

const options={position:new Vector3(),heading:0,orbitYaw:0,orbitPitch:.3,distance:5,dt:1/60};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);

test('close chase translates exactly with aircraft, even with uneven physics steps',()=>{
 const rig=createChaseCamera(),camera=new PilotCamera();rig.update(camera,options);
 const offset=camera.position.clone(),rotation=camera.quaternion.clone();
 for(const [i,dt] of [1/30,1/144,.05,1/60].entries()){
  const position=new Vector3(100+i*.5,500+i*.13,-200-i*.7);
  rig.update(camera,{...options,position,dt});
  near(Vector3.Distance(camera.position.subtract(position),offset),0);
  near(1-Math.abs(camera.quaternion.dot(rotation)),0);
 }
});
test('zoom preserves requested distance and world-up horizon',()=>{
 const rig=createChaseCamera(),camera=new PilotCamera();
 for(const distance of [80,20,10,5,3]){
  rig.update(camera,{...options,distance,heading:1,orbitYaw:.8});
  near(Vector3.Distance(camera.position,options.position),distance);
  assert.deepEqual(camera.up.asArray(),[0,1,0]);
 }
});
test('heading smoothing wraps across north without a full orbit',()=>{
 const rig=createChaseCamera(),camera=new PilotCamera();
 rig.update(camera,{...options,heading:Math.PI*2-.01});const before=camera.position.clone();
 rig.update(camera,{...options,heading:.01});assert.ok(Vector3.Distance(camera.position,before)<.1);
});
test('orbit smoothing is frame-rate independent',()=>{
 function simulate(fps){const rig=createChaseCamera(),camera=new PilotCamera();rig.update(camera,options);for(let i=0;i<fps;i++)rig.update(camera,{...options,heading:1,orbitPitch:.6,dt:1/fps});return camera.position}
 near(Vector3.Distance(simulate(30),simulate(144)),0);
});
test('reset discards stale chase angle after cockpit mode',()=>{
 const rig=createChaseCamera(),camera=new PilotCamera();rig.update(camera,options);rig.reset();rig.update(camera,{...options,heading:Math.PI});
 assert.ok(camera.position.z<0);
});

test('downward orbit clears the eye and near plane across sloping ground',()=>{
 const rig=createChaseCamera(),camera=new PilotCamera(58,2.4,1);
 const groundHeight=(x,z)=>.32*x+.18*z;
 const radius=Math.hypot(1,Math.tan(29*Math.PI/180)*Math.hypot(1,2.4));
 for(let i=0;i<120;i++){
  rig.update(camera,{...options,groundHeight,orbitPitch:-.35,orbitYaw:i*.09,distance:15,dragging:true});
  const {x,y,z}=camera.position;
  assert.ok(y-radius>groundHeight(x+radius,z+radius));
 }
});
test('clearance releases after takeoff and reset clears orbit history',()=>{
 const rig=createChaseCamera(),camera=new PilotCamera(58,1.6,1);
 const low={...options,groundHeight:()=>0,orbitPitch:-.35};
 rig.update(camera,low);
 const high={...low,position:new Vector3(0,100,0),orbitYaw:1};
 rig.update(camera,high);
 assert.equal(rig.jitterScale,0);
 assert.ok(camera.position.y>100+5*Math.sin(-.35));
 for(let i=0;i<180;i++)rig.update(camera,high);
 near(rig.jitterScale,1);
 near(camera.position.y,100+5*Math.sin(-.35));
 rig.update(camera,low);rig.reset();rig.update(camera,high);
 near(camera.position.y,100+5*Math.sin(-.35));
 near(rig.jitterScale,1);
});

test('parked pivot rejects contact chatter across north but still responds to orbit and zoom',()=>{
 const rig=createChaseCamera(),camera=new PilotCamera();
 const stopped={...options,onGround:true,groundSpeed:.01,heading:2*Math.PI-.001};
 rig.update(camera,stopped);
 const eye=camera.position.clone(),rotation=camera.quaternion.clone();
 for(let i=0;i<120;i++){
  const sign=i%2?1:-1;
  rig.update(camera,{...stopped,groundSpeed:i%3?.08:.01,heading:.001*sign,
   position:new Vector3(.004*sign,.003*sign,0)});
  assert.deepEqual(camera.position.asArray(),eye.asArray());
  assert.deepEqual(camera.quaternion.asArray(),rotation.asArray());
  near(rig.jitterScale,0);
 }
 rig.update(camera,{...stopped,orbitYaw:1,distance:15,dragging:true});
 near(camera.position.length(),15);
 assert.ok(Math.abs(camera.position.x)>1);
});

test('slow creep stays bounded and takeoff or reset releases the parked pivot',()=>{
 const rig=createChaseCamera(),camera=new PilotCamera();
 const stopped={...options,onGround:true,groundSpeed:0};
 rig.update(camera,stopped);
 const initial=camera.position.clone();
 rig.update(camera,{...stopped,position:new Vector3(.1,0,0)});
 near(camera.position.x-initial.x,.075);
 rig.update(camera,{...stopped,position:new Vector3(.1,0,0),onGround:false});
 near(camera.position.x-initial.x,.1);
 rig.update(camera,stopped);
 rig.reset();
 rig.update(camera,{...stopped,position:new Vector3(.01,0,0)});
 near(camera.position.x-initial.x,.01);
});

test('cumulative heading drift cannot restart the orbit until rollout',()=>{
 const rig=createChaseCamera(),camera=new PilotCamera();
 const stopped={...options,onGround:true,groundSpeed:.001};
 rig.update(camera,stopped);
 const eye=camera.position.clone();
 for(let i=1;i<=600;i++){
  rig.update(camera,{...stopped,heading:i*.00003});
  assert.deepEqual(camera.position.asArray(),eye.asArray());
 }
 rig.update(camera,{...stopped,groundSpeed:.5,heading:.018});
 assert.ok(Vector3.Distance(eye,camera.position)>.001);
});
