import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {InspectionCamera,InspectionOrbit,inspectionRay} from '../src/rendering/babylon/inspection.js';
import {FlightView} from '../src/rendering/babylon/camera.js';
import {VIEWS} from '../src/scenery/vegetation/viewer-camera.js';

class Canvas extends EventTarget {
  style={touchAction:'pan-y'};
  clientHeight=600;
  setPointerCapture(id){this.captured=id;}
  input(type,values={}){
    this.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{
      pointerId:1,button:0,clientX:0,clientY:0,deltaMode:0,...values
    }));
  }
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} vs ${b}`);

test('all Bjorli preset centre rays agree with the flight view, including vertical inspection',()=>{
  const c=new InspectionCamera(),view=new FlightView();
  for(const [[x,z,h],[tx,tz,th]] of Object.values(VIEWS)){
    c.position.set(x,h,z);
    const target=new Vector3(tx,th,tz);
    c.lookAt(target);
    const ray=inspectionRay(c,0,0);
    // World matrix storage rounds the eye to float32.
    assert.ok(Vector3.Distance(ray.origin,c.position)<.0001);
    close(Vector3.Distance(ray.direction,target.subtract(c.position).normalize()),0);
    close(Vector3.Distance(view.sync(c).forward,ray.direction),0);
    close(Vector3.Distance(c.getWorldDirection(new Vector3()),ray.direction),0);
  }
});

test('perspective rays retain east, up, vertical field of view and aspect after a resize',()=>{
  const c=new InspectionCamera(90,1,.2,1000);
  c.position.set(0,2,5);c.lookAt(0,2,0);
  c.aspect=2;c.updateProjectionMatrix();
  const {direction}=inspectionRay(c,1,1);
  close(Vector3.Distance(direction,new Vector3(2,1,-1).normalize()),0);
  close(Vector3.TransformCoordinates(new Vector3(0,0,-c.near),c.projection).z,-1);
  close(Vector3.TransformCoordinates(new Vector3(0,0,-c.far),c.projection).z,1);
});

test('orbit, pan and zoom respect painting, limits, damping reset and listener cleanup',()=>{
  const c=new InspectionCamera(90),canvas=new Canvas(),controls=new InspectionOrbit(c,canvas);
  c.position.set(0,0,100);controls.update();
  let starts=0;
  controls.addEventListener('start',()=>starts++);
  canvas.input('pointerdown');canvas.input('pointermove',{clientX:150});canvas.input('pointerup');
  close(c.position.x,-100);
  canvas.input('pointerdown',{button:2});canvas.input('pointermove',{clientX:30});canvas.input('pointerup');
  close(controls.target.z,-10);
  controls.minDistance=15;controls.maxDistance=120;
  canvas.input('wheel',{deltaY:1000});close(controls.getDistance(),120);
  canvas.input('wheel',{deltaY:-3000});close(controls.getDistance(),15);
  controls.enabled=false;
  canvas.input('wheel',{deltaY:1000});close(controls.getDistance(),15);
  assert.equal(starts,4);
  controls.enabled=controls.enableDamping=true;
  canvas.input('pointerdown');canvas.input('pointermove',{clientY:30});canvas.input('pointerup');
  controls.stop();
  const initial=c.position.clone();controls.update();
  close(Vector3.Distance(initial,c.position),0);
  controls.dispose();
  assert.equal(canvas.style.touchAction,'pan-y');
  canvas.input('wheel',{deltaY:1000});
  assert.equal(starts,5);
  close(controls.getDistance(),15);
});
