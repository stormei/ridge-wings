import * as T from 'three';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';

// Refit six support blocks and two flush stem collars. Preserve bounds, source pivots,
// material assignments and all UV sets (including the assembled contact bake).
// No extra objects, draws or textures. Other control/rail geometry is retained.
export function refineArcusControlFitting(mesh){
 const name=mesh.userData.simulator_node_name??mesh.parent?.userData.simulator_node_name??mesh.name;
 const bearing=/^SYS24_(FRONT|REAR)_LOCK_BEARING$/.test(name)&&mesh.material.name==='Systems23 | moulded black';
 const collar=/^SEAT_REVIEW_(FRONT|REAR) \| Backrest inclination stem collar$/.test(name);
 if(!bearing&&!collar&&!/^SYS24_(FRONT|REAR)_(GEAR_SUPPORT|TRIM_GUIDE)$/.test(name))return false;
 const source=mesh.geometry;source.computeBoundingBox();const box=source.boundingBox,size=box.getSize(new T.Vector3()),centre=box.getCenter(new T.Vector3());
 const radius=Math.min(.0024,Math.min(size.x,size.y,size.z)*.24);
 let geometry;
 if(collar){
  // More circumference samples on the visible small metal collar, paid for
  // by dropping its wall-facing hidden cap. Keep both measured bounds and
  // the original shaft axis/pivot; no subdivision of the rest of the model.
  const half=size.clone().multiplyScalar(.5),axis=[0,1,2].sort((a,b)=>size.getComponent(a)-size.getComponent(b))[0],u=(axis+1)%3,v=(axis+2)%3,N=14,points=[],normals=[];
  const maxSin=Math.max(...Array.from({length:N},(_,i)=>Math.abs(Math.sin(i/N*Math.PI*2)))),rU=half.getComponent(u),rV=half.getComponent(v)/maxSin,bevel=Math.min(half.getComponent(axis)*.40,Math.min(rU,rV)*.15);
  const ring=(j,i)=>{const a=i/N*Math.PI*2,p=new T.Vector3(),factor=j===1?1:1-bevel/Math.min(rU,rV);p.setComponent(axis,(j-1)*half.getComponent(axis));p.setComponent(u,Math.cos(a)*rU*factor);p.setComponent(v,Math.sin(a)*rV*factor);return p;};
  const normal=(j,i)=>{const a=i/N*Math.PI*2,n=new T.Vector3();n.setComponent(u,Math.cos(a)/rU);n.setComponent(v,Math.sin(a)/rV);n.normalize();if(j!==1)n.setComponent(axis,j===0?-1:1);return n.normalize();};
  const emit=(a,b,c,na,nb,nc)=>{if(new T.Vector3().subVectors(b,a).cross(new T.Vector3().subVectors(c,a)).dot(na.clone().add(nb).add(nc))<0){[b,c]=[c,b];[nb,nc]=[nc,nb];}for(const p of[a,b,c])points.push(...p);for(const n of[na,nb,nc])normals.push(...n);};
  for(let j=0;j<2;j++)for(let i=0;i<N;i++){const k=(i+1)%N;emit(ring(j,i),ring(j,k),ring(j+1,k),normal(j,i),normal(j,k),normal(j+1,k));emit(ring(j,i),ring(j+1,k),ring(j+1,i),normal(j,i),normal(j+1,k),normal(j+1,i));}
  const front=centre.getComponent(axis)<0?2:0,capNormal=new T.Vector3().setComponent(axis,front===2?1:-1);
  // A real annular face leaves the existing shaft visible through the bore.
  const inner=i=>{const q=ring(front,i);q.setComponent(u,q.getComponent(u)*.48);q.setComponent(v,q.getComponent(v)*.48);return q;};
  for(let i=0;i<N;i++){const k=(i+1)%N;emit(ring(front,i),ring(front,k),inner(k),capNormal,capNormal,capNormal);emit(ring(front,i),inner(k),inner(i),capNormal,capNormal,capNormal);}

  geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 }else{
  // One eased edge band on lock feet, gear supports and trim guides:
  // 44 triangles per block, with smooth bevel normals and planar mounts.
  const half=size.clone().multiplyScalar(.5),points=[];
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1])for(const b of [-1,1])for(const c of [-1,1]){
   const p=new T.Vector3();p.setComponent(axis,sign*half.getComponent(axis));p.setComponent((axis+1)%3,b*(half.getComponent((axis+1)%3)-radius));p.setComponent((axis+2)%3,c*(half.getComponent((axis+2)%3)-radius));points.push(p);
  }
  geometry=new ConvexGeometry(points);const p=geometry.attributes.position,n=geometry.attributes.normal,core=half.clone().addScalar(-radius),q=new T.Vector3(),normal=new T.Vector3();
  for(let i=0;i<p.count;i++){q.fromBufferAttribute(p,i);normal.copy(q).sub(new T.Vector3().copy(q).clamp(core.clone().negate(),core)).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);}
 }
 geometry.translate(centre.x,centre.y,centre.z);
 // Closest-triangle barycentric transfer keeps existing AO and texture seams
 // attached to the same physical support. This runs once at load, not in flight.
 const p=source.attributes.position,index=source.index,a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),point=new T.Vector3(),closest=new T.Vector3(),bary=new T.Vector3(),triangle=new T.Triangle();
 const uvKeys=Object.keys(source.attributes).filter(k=>/^uv\d*$/.test(k));const dst=geometry.attributes.position;
 const outputs=new Map(uvKeys.map(k=>[k,new Float32Array(dst.count*source.attributes[k].itemSize)]));
 for(let i=0;i<dst.count;i++){
  point.fromBufferAttribute(dst,i);let best=Infinity,bestIndices,bestBary;
  for(let j=0;j<(index?.count??p.count);j+=3){
   const ia=index?index.getX(j):j,ib=index?index.getX(j+1):j+1,ic=index?index.getX(j+2):j+2;
   triangle.set(a.fromBufferAttribute(p,ia),b.fromBufferAttribute(p,ib),c.fromBufferAttribute(p,ic));triangle.closestPointToPoint(point,closest);
   const distance=point.distanceToSquared(closest);if(distance>=best)continue;
   triangle.getBarycoord(closest,bary);best=distance;bestIndices=[ia,ib,ic];bestBary=[bary.x,bary.y,bary.z];
  }
  for(const k of uvKeys){const attribute=source.attributes[k],out=outputs.get(k);for(let component=0;component<attribute.itemSize;component++)out[i*attribute.itemSize+component]=bestIndices.reduce((sum,j,v)=>sum+attribute.getComponent(j,component)*bestBary[v],0);}
 }
 for(const [key,array]of outputs)geometry.setAttribute(key,new T.BufferAttribute(array,source.attributes[key].itemSize));
 geometry.computeBoundingBox();geometry.computeBoundingSphere();mesh.geometry=geometry;mesh.userData.arcusRoundedControlFitting=true;return true;
}
