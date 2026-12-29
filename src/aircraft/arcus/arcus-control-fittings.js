import {transferUv,bevelFaces} from '../arcus/arcus-geometry.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {readPoint} from '../arcus/arcus-geometry.js';
import {FlightStream,FlightGeometry} from '../flight-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';



// Refit six support blocks and two flush stem collars. Preserve bounds, source pivots,
// material assignments and all UV sets (including the assembled contact bake).
// No extra objects, draws or textures. Other control/rail geometry is retained.
export function refineArcusControlFitting(mesh){
 const name=mesh.userData.simulator_node_name??mesh.parent?.userData.simulator_node_name??mesh.name;
 const bearing=/^SYS24_(FRONT|REAR)_LOCK_BEARING$/.test(name)&&mesh.material.name==='Systems23 | moulded black';
 const collar=/^SEAT_REVIEW_(FRONT|REAR) \| Backrest inclination stem collar$/.test(name);
 if(!bearing&&!collar&&!/^SYS24_(FRONT|REAR)_(GEAR_SUPPORT|TRIM_GUIDE)$/.test(name))return false;
 const source=mesh.geometry;source.computeBoundingBox();const box=source.boundingBox,size=box.max.subtract(box.min),centre=box.min.add(box.max).scale(.5);
 const radius=Math.min(.0024,Math.min(size.x,size.y,size.z)*.24);
 let geometry;
 if(collar){
  // More circumference samples on the visible small metal collar, paid for
  // by dropping its wall-facing hidden cap. Keep both measured bounds and
  // the original shaft axis/pivot; no subdivision of the rest of the model.
  const half=size.clone().scaleInPlace(.5),axis=[0,1,2].sort((a,b)=>size["xyz"[a]]-size["xyz"[b]])[0],u=(axis+1)%3,v=(axis+2)%3,N=14,points=[],normals=[];
  const maxSin=Math.max(...Array.from({length:N},(_,i)=>Math.abs(Math.sin(i/N*Math.PI*2)))),rU=half["xyz"[u]],rV=half["xyz"[v]]/maxSin,bevel=Math.min(half["xyz"[axis]]*.40,Math.min(rU,rV)*.15);
  const ring=(j,i)=>{const a=i/N*Math.PI*2,p=new Vector3(),factor=j===1?1:1-bevel/Math.min(rU,rV);p["xyz"[axis]]=(j-1)*half["xyz"[axis]];p["xyz"[u]]=Math.cos(a)*rU*factor;p["xyz"[v]]=Math.sin(a)*rV*factor;return p;};
  const normal=(j,i)=>{const a=i/N*Math.PI*2,n=new Vector3();n["xyz"[u]]=Math.cos(a)/rU;n["xyz"[v]]=Math.sin(a)/rV;n.normalize();if(j!==1)n["xyz"[axis]]=j===0?-1:1;return n.normalize();};
  const emit=(a,b,c,na,nb,nc)=>{if(b.subtract(a).cross(c.subtract(a)).dot(na.clone().addInPlace(nb).addInPlace(nc))<0){[b,c]=[c,b];[nb,nc]=[nc,nb];}for(const p of[a,b,c])points.push(...p.asArray());for(const n of[na,nb,nc])normals.push(...n.asArray());};
  for(let j=0;j<2;j++)for(let i=0;i<N;i++){const k=(i+1)%N;emit(ring(j,i),ring(j,k),ring(j+1,k),normal(j,i),normal(j,k),normal(j+1,k));emit(ring(j,i),ring(j+1,k),ring(j+1,i),normal(j,i),normal(j+1,k),normal(j+1,i));}
  const front=centre["xyz"[axis]]<0?2:0,capNormal=new Vector3();capNormal["xyz"[axis]]=front===2?1:-1;
  // A real annular face leaves the existing shaft visible through the bore.
  const inner=i=>{const q=ring(front,i);q["xyz"[u]]=q["xyz"[u]]*.48;q["xyz"[v]]=q["xyz"[v]]*.48;return q;};
  for(let i=0;i<N;i++){const k=(i+1)%N;emit(ring(front,i),ring(front,k),inner(k),capNormal,capNormal,capNormal);emit(ring(front,i),inner(k),inner(i),capNormal,capNormal,capNormal);}

  geometry=new FlightGeometry({},null);geometry.setAttribute('position',new FlightStream(Float32Array.from(points),3));geometry.setAttribute('normal',new FlightStream(Float32Array.from(normals),3));
 }else{
  // One eased edge band on lock feet, gear supports and trim guides:
  // 44 triangles per block, with smooth bevel normals and planar mounts.
  const half=size.clone().scaleInPlace(.5),points=[];
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1])for(const b of [-1,1])for(const c of [-1,1]){
   const p=new Vector3();p["xyz"[axis]]=sign*half["xyz"[axis]];p["xyz"[(axis+1)%3]]=b*(half["xyz"[(axis+1)%3]]-radius);p["xyz"[(axis+2)%3]]=c*(half["xyz"[(axis+2)%3]]-radius);points.push(p);
  }
  geometry=bevelFaces(points);const p=geometry.attributes.position,n=geometry.attributes.normal,core=half.subtract(Vector3.One().scale(radius)),q=new Vector3(),normal=new Vector3();
  for(let i=0;i<p.count;i++){readPoint(p,i,q);normal.copyFrom(q).subtractInPlace(Vector3.Clamp(q,core.negate(),core)).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);}
 }
 const positions=geometry.attributes.position;for(let i=0;i<positions.count;i++)positions.setXYZ(i,positions.getX(i)+centre.x,positions.getY(i)+centre.y,positions.getZ(i)+centre.z);
 // Closest-triangle barycentric transfer keeps existing AO and texture seams
 // attached to the same physical support. This runs once at load, not in flight.
 transferUv(source,geometry);
 geometry.computeBoundingBox();geometry.computeBoundingSphere();mesh.geometry=geometry;mesh.userData.arcusRoundedControlFitting=true;return true;
}
