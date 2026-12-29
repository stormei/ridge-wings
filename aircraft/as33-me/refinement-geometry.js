import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';

export function rebaseGeometry(part,target){
 const g=part.geometry.clone();
 const local=part.node.getWorldMatrix().multiply(Matrix.Invert(target.node.getWorldMatrix()));
 const normal=Matrix.Transpose(Matrix.Invert(local)),v=new Vector3();
 for(const attr of ['position','normal','tangent']){
  const a=g.attributes[attr];if(!a)continue;
  for(let i=0;i<a.count;i++){
   v.set(a.getX(i),a.getY(i),a.getZ(i));
   if(attr==='position')Vector3.TransformCoordinatesToRef(v,local,v);
   else Vector3.TransformNormalToRef(v,attr==='normal'?normal:local,v).normalize();
   a.setXYZ(i,v.x,v.y,v.z);
  }
 }
 return g;
}

export function pivotInParent(model,parent,pivot){
 const local=model.node.getWorldMatrix().multiply(Matrix.Invert(parent.node.getWorldMatrix()));
 return Vector3.TransformCoordinates(Vector3.FromArray(pivot),local);
}
