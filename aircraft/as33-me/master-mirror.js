import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {FlightView} from '../../src/rendering/babylon/camera.js';
import {ViewFrustum} from '../../src/rendering/babylon/view-frustum.js';
import {geometryCentre} from '../as33/control-pose.js';
import {cockpitSurface} from '../as33/display-surface.js';

// Convex motor mirror approximation. A virtual pupil above the shoulder
// clears the aft bulkhead, leaving the actual bay doors and skin in view.
export function motorMirror(model,face){
 let feed;
 const cam=new FlightView();
 Object.assign(cam,{fov:74,aspect:320/460,near:.035,far:10,orthographic:false});
 Matrix.PerspectiveFovRHToRef(cam.fov*Math.PI/180,cam.aspect,cam.near,cam.far,cam.projection,true,false);
 cam.projection.invertToRef(cam.inverseProjection);
 const geometry=face.geometry=face.geometry.clone();
 const pos=geometry.getAttribute('position'),uv=new Float32Array(2*pos.count);
 const centre=geometryCentre(geometry),{min,max}=geometry.boundingBox;
 for(let i=0;i<pos.count;i++){
  uv[i*2]=(pos.getX(i)-min.x)/(max.x-min.x);
  uv[i*2+1]=(pos.getY(i)-min.y)/(max.y-min.y);
 }
 geometry.setAttribute('uv',{array:uv,itemSize:2,count:pos.count,normalized:false,version:0});
 face.material=cockpitSurface({name:'AS 33 Me motor mirror',unlit:true,side:Mesh.DOUBLESIDE,
  color:Color3.FromInts(232,237,240).toLinearSpace(true),userData:{meMirror:true}});
 const aim=new Vector3(),up=new Vector3();
 const eye=new Vector3(),volume=new ViewFrustum(),viewerPose=new FlightView();
 const world=Matrix.Identity(),inverse=Matrix.Identity();
 let next=0;
 function update(renderer,_scene,now,viewer){
  if(now<next||!face.visible)return;
  face.updateWorldMatrix(true,false);
  Matrix.FromArrayToRef(model.matrixWorld.elements,0,world);
  if(viewer){
   volume.update(viewerPose.sync(viewer));
   if(!volume.intersectsObject(face))return;
   world.invertToRef(inverse);
   Vector3.TransformCoordinatesToRef(viewerPose.position,inverse,eye);
  }else eye.set(0,.81,-1.67);
  // At pilot distance this is a small instrument. A closer inspection
  // retains the full rate. The mirror is never drawn off screen.
  const range=Vector3.Distance(eye,centre);
  next=now+(viewer&&range<.44?32:62);
  const x=Math.max(-.105,Math.min(.105,eye.x)),y=Math.max(-.10,Math.min(.10,eye.y-.81));
  // The convex image moves against the eye. Project the lean onto
  // the mirror plane, attenuating the shift as the eye moves aft.
  const magnification=Math.max(.73,Math.min(1.38,.66/Math.max(.34,range)));
  Vector3.TransformCoordinatesFromFloatsToRef(-.14+x*.18,1.15+y*.12,-1.18,world,cam.position);
  Vector3.TransformCoordinatesFromFloatsToRef(-.016-x*.68*magnification,1.49-y*.48*magnification,-2.30,world,aim);
  Vector3.TransformNormalFromFloatsToRef(0,1,0,world,up);
  Matrix.LookAtRHToRef(cam.position,aim,up.normalize(),cam.view);
  cam.view.invertToRef(cam.world);
  cam.world.decompose(undefined,cam.rotation);
  aim.subtractToRef(cam.position,cam.forward);
  cam.forward.normalize();
  cam.layers=face.layers;
  feed??=renderer.createMotorMirror(model,face);
  feed.update(cam);
 }
 return {update,dispose:()=>feed?.dispose()};
}
