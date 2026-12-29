import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
const smooth=(a,b,x)=>{const t=Clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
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
  return new Vector3(x-Math.sign(x)*.00065*bend+Math.sign(x)*.00035*end,y-.00040*bend,centre+(z-centre)*depth-.002+.0008*end);
 }
 const e=.00001,axes=[new Vector3(e,0,0),new Vector3(0,e,0),new Vector3(0,0,e)];
 const pos=source.attributes.position,src=source.attributes.normal;
 for(let i=0;i<p.count;i++){
  const a=new Vector3(pos.getX(i),pos.getY(i),pos.getZ(i)),q=deform(a);
  p.setXYZ(i,q.x,q.y,q.z);
  // The taper preserves orientation. Cofactors give the inverse-transpose
  // normal up to a positive common scale, removed by normalization.
  const [x,y,z]=axes.map(axis=>deform(a.add(axis)).subtract(deform(a.subtract(axis))).scale(1/(2*e)));
  const normal=Vector3.Cross(y,z).scale(src.getX(i));
  Vector3.Cross(z,x).scaleAndAddToRef(src.getY(i),normal);
  Vector3.Cross(x,y).scaleAndAddToRef(src.getZ(i),normal);
  normal.normalize();
  n.setXYZ(i,normal.x,normal.y,normal.z);
 }
 g.computeBoundingBox();g.computeBoundingSphere();return g;
}
