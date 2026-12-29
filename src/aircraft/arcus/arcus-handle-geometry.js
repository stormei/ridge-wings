import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
// Photo-guided hand-grip taper. Existing control transforms and stem geometry
// stay intact; these millimetre profile adjustments are visual estimates.
export function refineArcusHandle(mesh){
 const name=mesh.userData.simulator_node_name??mesh.parent?.userData.simulator_node_name??mesh.name;
 const match=name.match(/^SYS23_(FRONT|REAR)_(AIRBRAKE|FLAP)_GRIP$/);
 if(!match||Array.isArray(mesh.material)||!/airbrake blue|carbon composite/.test(mesh.material.name))return false;
 const rear=match[1]==='REAR',flap=match[2]==='FLAP',cx=-.290,cy=flap?.025:-.055,cz=(flap?2.25:2.13)-(rear?.95:0),half=.0425;
 const source=mesh.geometry,g=source.clone(),p=g.attributes.position,n=g.attributes.normal;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),raw=(z-cz)/half,t=Clamp(raw,-1,1),scale=1.-.08*t*t,ds=Math.abs(raw)<1?-.16*t/half:0;
  p.setXYZ(i,cx+(x-cx)*scale,cy+(y-cy)*scale,z);
  const nx=n.getX(i),ny=n.getY(i),nz=n.getZ(i),normal=new Vector3(nx/scale,ny/scale,nz-ds*((x-cx)*nx+(y-cy)*ny)/scale).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);
 }
 g.computeBoundingBox();g.computeBoundingSphere();mesh.geometry=g;mesh.userData.arcusErgonomicHandle=true;return true;
}
