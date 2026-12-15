import * as T from 'three';
const smooth=(a,b,x)=>{const t=T.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Visual interpretation of Schempp-Hirth cockpit photographs, not factory
// dimensions. Reuse all authored vertices/UVs; no added topology or hardware.
export function reshapeArcusPaddedRim(source){
 source.computeBoundingBox();const centre=(source.boundingBox.min.z+source.boundingBox.max.z)*.5;
 const g=source.clone(),p=g.attributes.position,n=g.attributes.normal;
 function deform(q){
  const x=q.x,y=q.y,z=q.z,ax=Math.abs(x);
  const bend=Math.exp(-Math.pow((ax-.173)/.047,2)-Math.pow((y-.194)/.048,2));
  const crown=(1-smooth(.045,.13,ax))*smooth(.215,.240,y);
  const end=smooth(.19,.24,ax)*(1-smooth(-.025,.035,y));
  // Broad shallow end returns meet the mounting edge; tighter shoulders and
  // a flatter crown remove the constant-depth tube without moving the panel.
  const depth=2.*(1.-.11*bend-.09*crown-.32*end);
  return new T.Vector3(x-Math.sign(x)*.00065*bend+Math.sign(x)*.00035*end,y-.00040*bend,centre+(z-centre)*depth-.002+.0008*end);
 }
 const e=.00001,a=new T.Vector3(),b=new T.Vector3(),axes=[new T.Vector3(e,0,0),new T.Vector3(0,e,0),new T.Vector3(0,0,e)],jac=new T.Matrix3(),cols=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 for(let i=0;i<p.count;i++){
  a.fromBufferAttribute(source.attributes.position,i);p.setXYZ(i,...deform(a));
  for(let k=0;k<3;k++)cols[k].copy(deform(b.copy(a).add(axes[k]))).sub(deform(b.copy(a).sub(axes[k]))).multiplyScalar(1/(2*e));
  jac.set(cols[0].x,cols[1].x,cols[2].x,cols[0].y,cols[1].y,cols[2].y,cols[0].z,cols[1].z,cols[2].z).invert().transpose();
  const normal=new T.Vector3().fromBufferAttribute(source.attributes.normal,i).applyMatrix3(jac).normalize();n.setXYZ(i,...normal);
 }
 g.computeBoundingBox();g.computeBoundingSphere();return g;
}
