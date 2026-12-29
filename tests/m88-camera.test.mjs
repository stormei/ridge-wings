import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Vector3,Vector4,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {PilotCamera} from '../src/rendering/babylon/flight-world.js';
import * as sample from './fixtures/render-source.mjs';
function transform(p,matrix){
 const m=matrix.m;
 return new Vector4(...[0,1,2,3].map(i=>p.x*m[i]+p.y*m[4+i]+p.z*m[8+i]+p.w*m[12+i]));
}
function place(aircraft,camera,frame){
 Quaternion.RotationYawPitchRollToRef(1.1,.12,-.6+.012*frame,aircraft.quaternion);
 aircraft.updateMatrixWorld();
 Vector3.TransformCoordinatesToRef(new Vector3(.04,.7,-1.35),aircraft.local,camera.position);
 aircraft.quaternion.multiplyToRef(Quaternion.RotationAxis(Vector3.Up(),.003*frame),camera.quaternion);
 camera.updateMatrixWorld();
}
import {FlightView,reverseProjection} from '../src/rendering/babylon/camera.js';
import {Reprojection} from '../src/rendering/babylon/reprojection.js';
import {ViewFrustum,WorldSphere} from '../src/rendering/babylon/view-frustum.js';

function setup(t){
 const engine=new NullEngine({useHighPrecisionMatrix:true});
 t.after(()=>engine.dispose());
 const aircraft=sample.branch(),camera=new PilotCamera(57,1.6,.01,80000);
 aircraft.position.set(197370,1150,-42000);
 place(aircraft,camera,0);
 sample.viewOffset(camera,1920,1080,82,23,1728,1024);
 return {aircraft,camera,view:new FlightView().sync(camera)};
}

test('independent landscape and cockpit histories return points to their previous pixels',t=>{
 const {aircraft,camera,view}=setup(t);
 const landscape=new Reprojection(),cockpit=new Reprojection();
 const ground=transform(new Vector4(0,-120,-1200,1),camera.world);
 const panel=new Vector4(.1,.58,-1.8,1);
 let previousLand,previousPanel;
 for(let frame=0;frame<4;frame++){
  aircraft.position.x+=2;
  place(aircraft,camera,frame+1);
  view.sync(camera);
  const centered=Matrix.Identity(),jittered=camera.projection.clone();
  reverseProjection(camera.projectionMatrix.elements,centered.m);
  jittered.m[8]+=(frame-1.5)/1920;
  jittered.m[9]+=(1.5-frame)/1080;
  const landMotion=landscape.advance(view.view,Matrix.FromArray(centered.m));
  const panelMotion=cockpit.advance(view.view,Matrix.FromArray(jittered.m),Matrix.FromArray(aircraft.matrixWorld.elements));
  const landClip=transform(transform(ground,camera.view),centered);
  const panelClip=transform(transform(transform(panel,aircraft.local),camera.view),jittered);
  if(frame)for(const [motion,current,previous] of [[landMotion,landClip,previousLand],[panelMotion,panelClip,previousPanel]]){
   const actual=transform(current,motion);
   for(const axis of ['x','y','z'])assert.ok(Math.abs(actual[axis]/actual.w-previous[axis]/previous.w)<1e-7,axis);
  }
  previousLand=landClip;previousPanel=panelClip;
 }
});

test('banked off-axis visibility matches the source frustum including nonuniform scale',t=>{
 const {camera,view}=setup(t);
 const native=new ViewFrustum(),bounds=new WorldSphere();
 native.update(view);
 const sphere={center:new Vector3(.15,0,0),radius:.25};
 for(const z of [3,-10,-5000,-82000])for(const slope of [-2,-.75,0,.75,2]){
  const world=Matrix.Scaling(-1,3,2).multiply(Matrix.Translation(slope*z,0,z)).multiply(camera.world);
  const object={geometry:{boundingSphere:sphere},matrixWorld:{elements:world.m}};
  // Independently compare distances in view space against all six planes.
  const p=camera.projection.m,x=slope*z-.15,r=.75;
  const inside=-z+r>=camera.near&&-z-r<=camera.far&&[-1,1].every(sign=>
   sign*(x*p[0]+z*p[8])+z<=r*Math.hypot(p[0],1+sign*p[8])&&
   sign*z*p[9]+z<=r*Math.abs(1+sign*p[9]));
  assert.ok(Math.abs(bounds.update(object).radius-r)<1e-12);
  assert.equal(native.intersectsObject(object),inside);
 }
});
