import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';

export function modelBounds(root){
 const min=new Vector3(Infinity,Infinity,Infinity),max=min.negate(),point=new Vector3();
 function visit(part,parent){
  part.updateWorld(parent);
  const p=part.geometry?.attributes.position;
  if(p)for(let i=0;i<p.count;i++){
   Vector3.TransformCoordinatesFromFloatsToRef(p.getX(i),p.getY(i),p.getZ(i),part.world,point);
   min.minimizeInPlace(point);max.maximizeInPlace(point);
  }
  for(const child of part.children)visit(child,part.world);
 }
 visit(root,Matrix.Identity());
 return {min,max,size:max.subtract(min)};
}
