import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Ray} from '@babylonjs/core/Culling/ray.core.js';
import {encoderPose} from './lx/9070/encoder-pick.mjs';

// Use the display projection before WebGPU depth reversal. Subtract the
// world eye in double precision, before copying a distant pose to a matrix.
function relativePose(source,origin,target){
 const m=source.matrixWorld.elements;
 Matrix.FromArrayToRef(m,0,target);
 target.setTranslationFromFloats(m[12]-origin.x,m[13]-origin.y,m[14]-origin.z);
}

export function createCockpitPicker(){
 const world=Matrix.Identity(),inverse=Matrix.Identity(),projection=Matrix.Identity(),instance=Matrix.Identity();
 const eye=new Vector3(),cameraPoint=new Vector3(),ray=Ray.Zero(),local=Ray.Zero();
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),edge=new Vector3(),normal=new Vector3();
 local.epsilon=0;

 function aim(event,rect,camera){
  if(!rect.width||!rect.height)return null;
  const x=(event.clientX-rect.left)/rect.width*2-1,y=1-(event.clientY-rect.top)/rect.height*2;
  camera.updateWorldMatrix(true,false);
  const m=camera.matrixWorld.elements;
  Matrix.FromArrayToRef(m,0,world);
  Vector3.FromArrayToRef(m,12,ray.origin);
  Matrix.FromArrayToRef(camera.projectionMatrixInverse.elements,0,inverse);
  if(camera.orthographic||camera.isOrthographicCamera){
   Vector3.TransformCoordinatesFromFloatsToRef(x,y,(camera.near+camera.far)/(camera.near-camera.far),inverse,cameraPoint);
   Vector3.TransformNormalToRef(cameraPoint,world,cameraPoint);
   ray.origin.addInPlace(cameraPoint);
   ray.direction.set(-m[8],-m[9],-m[10]);
  }else{
   Vector3.TransformCoordinatesFromFloatsToRef(x,y,.5,inverse,cameraPoint);
   Vector3.TransformNormalToRef(cameraPoint,world,ray.direction);
  }
  ray.direction.normalize();
  return ray;
 }
 function toLocal(object,index){
  const neutral=encoderPose(object);
  if(neutral&&object.parent){
   relativePose(object.parent,ray.origin,world);
   neutral.multiplyToRef(world,world);
  }else relativePose(object,ray.origin,world);
  if(index!==undefined){
   Matrix.FromArrayToRef(object.instanceMatrix.array,index*16,instance);
   instance.multiplyToRef(world,world);
  }
  if(!world.determinant())return null;
  world.invertToRef(inverse);
  inverse.getTranslationToRef(local.origin);
  Vector3.TransformNormalToRef(ray.direction,inverse,local.direction);
  // Keep the non-unit direction so triangle distances remain world metres
  // under scaled cockpit holders, including nonuniform scales.
  return local;
 }
 function hit(object,hits,instanceId){
  if(!toLocal(object,instanceId))return;
  const g=object.geometry,p=g.attributes.position,index=g.index;
  if(!g.boundingBox)g.computeBoundingBox();
  if(!local.intersectsBoxMinMax(g.boundingBox.min,g.boundingBox.max))return;
  const start=g.drawRange?.start??0,end=Math.min(index?.count??p.count,start+(g.drawRange?.count??Infinity));
  let nearest=Infinity,materialIndex=0;
  function read(i,v){
   const k=index?index.getX(i):i;
   v.set(p.getX(k),p.getY(k),p.getZ(k));
  }
  function test(material,first,last,slot=0){
   if(!material||material.visible===false)return;
   for(let i=first;i+2<last;i+=3){
    read(i,a);read(i+1,b);read(i+2,c);
    const result=local.intersectsTriangle(a,b,c);
    if(!result||result.distance>=nearest)continue;
    if(material.side!==2){
     b.subtractToRef(a,edge);c.subtractToRef(a,normal);
     Vector3.CrossToRef(edge,normal,normal);
     if((Vector3.Dot(normal,local.direction)>0)!==(material.side===1))continue;
    }
    nearest=result.distance;materialIndex=slot;
   }
  }
  if(Array.isArray(object.material)){
   for(const group of g.groups)test(object.material[group.materialIndex],Math.max(group.start,start),Math.min(group.start+group.count,end),group.materialIndex);
  }else test(object.material,start,end);
  if(nearest<Infinity)hits.push({object,distance:nearest,materialIndex});
 }
 function intersections(model,mask,pickPanel,ignore){
  const hits=[];
  for(let node=model.parent;node;node=node.parent)if(!node.visible)return hits;
  model.updateWorldMatrix(true,true);
  model.traverseVisible(object=>{
   if(!object.isMesh||!(object.layers.mask&mask))return;
   // The Me hand and shoe covers are visually animated over the actual controls.
   if(object.isSkinnedMesh&&Object.hasOwn(object,'raycast'))return;
   if(ignore(object))return;
   if(object.isInstancedMesh){
    for(let i=0;i<object.count;i++)hit(object,hits,i);
   }else hit(object,hits);
  });
  const before=hits.length;
  pickPanel?.(ray,mask,hits);
  for(let i=hits.length-1;i>=before;i--){
   const o=hits[i].object;
   if(ignore(o)||o.material?.visible===false)hits.splice(i,1);
  }
  return hits.sort((a,b)=>a.distance-b.distance);
 }
 function project(object,camera,point){
  Vector3.FromArrayToRef(camera.matrixWorld.elements,12,eye);
  relativePose(object,eye,world);
  Vector3.TransformCoordinatesToRef(point,world,cameraPoint);
  Matrix.FromArrayToRef(camera.matrixWorldInverse.elements,0,inverse);
  Vector3.TransformNormalToRef(cameraPoint,inverse,cameraPoint);
  if(cameraPoint.z>=0)return false;
  Matrix.FromArrayToRef(camera.projectionMatrix.elements,0,projection);
  Vector3.TransformCoordinatesToRef(cameraPoint,projection,point);
  return point.z>=-1&&point.z<=1;
 }
 return {aim,toLocal,intersections,project};
}
