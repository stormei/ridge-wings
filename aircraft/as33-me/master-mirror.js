import {Frustum,Matrix4,DoubleSide,Float32BufferAttribute,MeshBasicMaterial,PerspectiveCamera,Vector3} from 'three';

// Convex motor mirror approximation. A virtual pupil above the shoulder
// clears the aft bulkhead, leaving the actual bay doors and skin in view.
export function motorMirror(model,face){
 let feed;
 const cam=new PerspectiveCamera(74,320/460,.035,10);
 const geometry=face.geometry=face.geometry.clone();
 const pos=geometry.getAttribute('position'),uv=[];
 geometry.computeBoundingBox();
 const box=geometry.boundingBox,size=box.getSize(new Vector3());
 for(let i=0;i<pos.count;i++)uv.push((pos.getX(i)-box.min.x)/size.x,(pos.getY(i)-box.min.y)/size.y);
 geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
 face.material=new MeshBasicMaterial({side:DoubleSide,color:0xe8edf0});
 face.material.userData.meMirror=true;
 const aim=new Vector3();
 const eye=new Vector3(),volume=new Frustum(),clip=new Matrix4();
 let next=0;
 function update(renderer,_scene,now,viewer){
  if(now<next||!face.visible)return;
  if(viewer){
   viewer.updateWorldMatrix(true,false);face.updateWorldMatrix(true,false);
   volume.setFromProjectionMatrix(clip.multiplyMatrices(viewer.projectionMatrix,viewer.matrixWorldInverse));
   if(!volume.intersectsObject(face))return;
   model.worldToLocal(viewer.getWorldPosition(eye));
  }else eye.set(0,.81,-1.67);
  // At pilot distance this is a small instrument. A closer inspection
  // retains the full rate. The mirror is never drawn off screen.
  const close=viewer&&eye.distanceTo(box.getCenter(aim))<.44;
  next=now+(close?32:62);
  const x=Math.max(-.105,Math.min(.105,eye.x)),y=Math.max(-.10,Math.min(.10,eye.y-.81));
  // The convex image moves against the eye. Project the lean onto
  // the mirror plane, attenuating the shift as the eye moves aft.
  const distance=Math.max(.34,box.getCenter(aim).distanceTo(eye));
  const magnification=Math.max(.73,Math.min(1.38,.66/distance));
  model.localToWorld(cam.position.set(-.14+x*.18,1.15+y*.12,-1.18));
  model.localToWorld(aim.set(-.016-x*.68*magnification,1.49-y*.48*magnification,-2.30));
  cam.up.set(0,1,0).transformDirection(model.matrixWorld);
  cam.lookAt(aim);cam.layers.mask=face.layers.mask;
  feed??=renderer.createMotorMirror(model,face);
  feed.update(cam);
 }
 return {update,dispose:()=>feed?.dispose()};
}
