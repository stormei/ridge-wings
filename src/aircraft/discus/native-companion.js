import {Vector3,Quaternion,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {WingFlexState,bendAt} from '../wing-bending.js';

export const discusCanopy=material=>material.name==='Canopy | clear acrylic';

// Companions use the authored 15 m LOD2 asset with gear stowed. Compute
// local wing offsets once before the aircraft starts moving in world space.
export function createDiscusCompanion(asset,name){
 const plane=asset.instantiate(name);
 const {min,max}=plane.bounds(),scale=15/(max.x-min.x);
 const cg=plane.find('PHYSICS_CG');
 cg.computeWorldMatrix(true);
 const offset=cg.getAbsolutePosition().scale(-scale);
 for(const node of plane.nodes.rootNodes){
  node.scaling.scaleInPlace(scale);
  node.position.addInPlace(offset);
 }
 plane.find('GEAR_WHEEL').setEnabled(false);
 for(const side of ['L','R']){
  const door=plane.find('GEAR_DOOR_'+side);
  const {hinge_axis_blender:[x,y,z],extended_angle}=door.metadata.gltf.extras;
  door.rotationQuaternion.multiplyInPlace(Quaternion.RotationAxis(new Vector3(x,z,-y).normalize(),-extended_angle));
 }
 const flex=new WingFlexState(),wings=[];
 for(const mesh of plane.meshes){
  let node=mesh;
  while(node&&!/^(WING_[LR]_CONTINUOUS$|AILERON_|AIRBRAKE_)/i.test(node.name))node=node.parent;
  if(!node)continue;
  mesh.makeGeometryUnique();
  const matrix=mesh.computeWorldMatrix(true),inverse=Matrix.Invert(matrix);
  const positions=mesh.getVerticesData('position').slice(),normals=mesh.getVerticesData('normal').slice();
  const out=positions.slice(),normal=normals.slice();
  const weights=[],localUp=Vector3.TransformNormal(Vector3.Up(),inverse);
  const localGradient=new Vector3(matrix.m[0],matrix.m[4],matrix.m[8]);
  for(let i=0;i<positions.length;i+=3){
   const x=Vector3.TransformCoordinates(Vector3.FromArray(positions,i),matrix).x;
   const {height,slope}=bendAt(x,1,1);
   weights.push({left:x<0,height,slope:slope*Vector3.Dot(localUp,Vector3.FromArray(normals,i))});
  }
  mesh.setVerticesData('position',out,true);
  mesh.setVerticesData('normal',normal,true);
  const n=new Vector3();
  wings.push(()=>{
   for(let j=0;j<weights.length;j++){
    const i=j*3,w=weights[j],tip=w.left?flex.left:flex.right;
    out[i]=positions[i]+localUp.x*w.height*tip;
    out[i+1]=positions[i+1]+localUp.y*w.height*tip;
    out[i+2]=positions[i+2]+localUp.z*w.height*tip;
    n.set(normals[i],normals[i+1],normals[i+2]);
    localGradient.scaleAndAddToRef(-w.slope*tip,n);
    n.normalize().toArray(normal,i);
   }
   mesh.updateVerticesData('position',out,true);
   mesh.updateVerticesData('normal',normal);
  });
 }
 return {plane,update(dt,pilot){
  plane.pose(pilot.position,Math.PI-pilot.heading,-pilot.pitch,pilot.bank);
  flex.update(dt,{load:1/Math.max(.6,Math.cos(pilot.bank)),speed:pilot.circling?23:28,roll:pilot.bank});
  for(const update of wings)update();
 }};
}
