import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

// Use transformed vertices for tyre contact and dimensional checks. Rotated
// local boxes can extend well beyond the fuselage, wheels or wing tips.
export function flightBounds(root){
 root.updateWorldMatrix(true,true);
 const min=new Vector3(Infinity,Infinity,Infinity),max=min.negate(),point=new Vector3();
 root.traverse(o=>{
  const p=o.geometry?.attributes.position;if(!p)return;
  const world=o.node.getWorldMatrix();
  for(let i=0;i<p.count;i++){
   Vector3.TransformCoordinatesFromFloatsToRef(p.getX(i),p.getY(i),p.getZ(i),world,point);
   min.minimizeInPlace(point);max.maximizeInPlace(point);
  }
 });
 return {min,max,center:Vector3.Center(min,max),size:max.subtract(min)};
}
