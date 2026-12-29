import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
// The donor pilot's lower clothing is slightly wider than the Arcus shell.
// Narrow only the lower-body fit, fading out below the arms. Height, seated
// position, head and stick-hand references remain unchanged.
export function fitArcusFrontPilotLowerBody(body){
 let changed=0;body.traverse(mesh=>{if(!mesh.isMesh||mesh.userData.arcusLowerBodyFit)return;
  const geometry=mesh.geometry.clone(),p=geometry.attributes.position,n=geometry.attributes.normal,normal=new Vector3();
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),t=Clamp((y-.46)/.10,0,1),scale=.94+.06*t*t*(3-2*t);
   if(scale===1)continue;
   p.setX(i,x*scale);if(n){const nx=n.getX(i),slope=t>0&&t<1?.06*6*t*(1-t)/.10:0;
    normal.set(nx/scale,n.getY(i)-nx*x*slope/scale,n.getZ(i)).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);}
  }
  geometry.computeBoundingBox();geometry.computeBoundingSphere();mesh.geometry=geometry;mesh.userData.arcusLowerBodyFit=true;changed++;
 });return changed;
}
