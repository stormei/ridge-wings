import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Frustum,Group,Matrix4,PerspectiveCamera,Sphere,Vector3,Vector4} from 'three';
import {FlightView,reverseProjection} from '../src/rendering/babylon/camera.js';
import {Reprojection} from '../src/rendering/babylon/reprojection.js';
import {ViewFrustum,WorldSphere} from '../src/rendering/babylon/view-frustum.js';

function setup(t){
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>engine.dispose());
 const aircraft=new Group(),camera=new PerspectiveCamera(57,1.6,.01,80000);
 aircraft.position.set(197370,1150,-42000);
 aircraft.rotation.set(.12,1.1,-.6,'YXZ');
 aircraft.add(camera);
 camera.position.set(.04,.7,-1.35);
 camera.setViewOffset(1920,1080,82,23,1728,1024);
 return {aircraft,camera,view:new FlightView().sync(camera)};
}

test('independent landscape and cockpit histories return points to their previous pixels',t=>{
 const {aircraft,camera,view}=setup(t);
 const landscape=new Reprojection(),cockpit=new Reprojection();
 const ground=new Vector4(0,-120,-1200,1).applyMatrix4(camera.matrixWorld);
 const panel=new Vector4(.1,.58,-1.8,1);
 let previousLand,previousPanel;
 for(let frame=0;frame<4;frame++){
  aircraft.position.x+=2;
  aircraft.rotation.z+=.012;
  camera.rotation.y+=.003;
  view.sync(camera);
  const centered=new Matrix4(),jittered=camera.projectionMatrix.clone();
  reverseProjection(camera.projectionMatrix.elements,centered.elements);
  jittered.elements[8]+=(frame-1.5)/1920;
  jittered.elements[9]+=(1.5-frame)/1080;
  const landMotion=landscape.advance(view.view,Matrix.FromArray(centered.elements));
  const panelMotion=cockpit.advance(view.view,Matrix.FromArray(jittered.elements),Matrix.FromArray(aircraft.matrixWorld.elements));
  const landClip=ground.clone().applyMatrix4(camera.matrixWorldInverse).applyMatrix4(centered);
  const panelClip=panel.clone().applyMatrix4(aircraft.matrixWorld).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(jittered);
  if(frame)for(const [motion,current,previous] of [[landMotion,landClip,previousLand],[panelMotion,panelClip,previousPanel]]){
   const actual=current.clone().applyMatrix4(new Matrix4().fromArray(motion.m));
   for(const axis of ['x','y','z'])assert.ok(Math.abs(actual[axis]/actual.w-previous[axis]/previous.w)<1e-7,axis);
  }
  previousLand=landClip;previousPanel=panelClip;
 }
});

test('banked off-axis visibility matches the source frustum including nonuniform scale',t=>{
 const {camera,view}=setup(t);
 const native=new ViewFrustum(),bounds=new WorldSphere();
 native.update(view);
 const reference=new Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
 const sphere=new Sphere(new Vector3(.15,0,0),.25);
 for(const z of [3,-10,-5000,-82000])for(const slope of [-2,-.75,0,.75,2]){
  const world=camera.matrixWorld.clone().multiply(new Matrix4().makeTranslation(slope*z,0,z)).scale(new Vector3(-1,3,2));
  const object={geometry:{boundingSphere:sphere},matrixWorld:world};
  const expected=sphere.clone().applyMatrix4(world);
  assert.equal(bounds.update(object).radius,expected.radius);
  assert.equal(native.intersectsObject(object),reference.intersectsSphere(expected));
 }
});
