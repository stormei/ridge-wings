import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Ray} from '@babylonjs/core/Culling/ray.core.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';

export const vertex=(positions,i,out=new Vector3())=>Vector3.FromArrayToRef(positions.array,i*3,out);
export const world=(part,p)=>Vector3.TransformCoordinatesToRef(p,part.node.getWorldMatrix(),p);
export const local=(part,p)=>Vector3.TransformCoordinatesToRef(p,Matrix.Invert(part.node.getWorldMatrix()),p);
export function span(points){
 const min=new Vector3(Infinity,Infinity,Infinity),max=min.negate();
 for(const point of points){min.minimizeInPlace(point);max.maximizeInPlace(point);}
 return {min,max};
}

// Keep a local-space hierarchy for the many repeated control sweep rays.
const indexCache=new WeakMap();
function tree(triangles){
 const bounds=span(triangles.flat()),size=bounds.max.subtract(bounds.min);
 if(triangles.length<=24)return {...bounds,triangles};
 const axis=size.x>size.y?(size.x>size.z?'x':'z'):(size.y>size.z?'y':'z');
 const center=t=>t[0][axis]+t[1][axis]+t[2][axis];
 triangles.sort((a,b)=>center(a)-center(b));
 const mid=triangles.length>>1;
 return {...bounds,left:tree(triangles.slice(0,mid)),right:tree(triangles.slice(mid))};
}
function indexFor(geometry){
 const p=geometry.attributes.position;
 if(!p?.count)return;
 if(!indexCache.has(p)){
  const {index}=geometry,points=Array.from({length:p.count},(_,i)=>vertex(p,i));
  const triangles=[];
  const at=i=>points[index?index.getX(i):i];
  for(let i=0;i<(index?.count??p.count);i+=3)triangles.push([at(i),at(i+1),at(i+2)]);
  indexCache.set(p,tree(triangles));
 }
 return indexCache.get(p);
}
export function crossings(eye,direction,parts,near=0,far=Infinity){
 const result=[],ray=Ray.Zero();ray.epsilon=0;
 for(const object of parts){
  const index=indexFor(object.geometry);if(!index)continue;
  const inverse=Matrix.Invert(object.node.getWorldMatrix());
  Vector3.TransformCoordinatesToRef(eye,inverse,ray.origin);
  Vector3.TransformNormalToRef(direction,inverse,ray.direction);
  ray.length=far;
  const visit=branch=>{
   if(!ray.intersectsBoxMinMax(branch.min,branch.max,1e-9))return;
   if(!branch.triangles){visit(branch.left);visit(branch.right);return;}
   for(const [a,b,c] of branch.triangles){
    const hit=ray.intersectsTriangle(a,b,c);
    if(!hit||hit.distance<near)continue;
    if(object.material.side!==Mesh.DOUBLESIDE){
     const facing=Vector3.Dot(Vector3.Cross(b.subtract(a),c.subtract(a)),ray.direction);
     if((object.material.side===Mesh.BACKSIDE)!==(facing>0))continue;
    }
    result.push({object,distance:hit.distance,point:eye.add(direction.scale(hit.distance))});
   }
  };
  visit(index);
 }
 return result.sort((a,b)=>a.distance-b.distance);
}

export function expand(box,point){
 box.min.minimizeInPlace(point);
 box.max.maximizeInPlace(point);
 return box;
}
export function include(box,other){
 return expand(expand(box,other.min),other.max);
}
export function padded(box,margin){
 const v=Vector3.One().scale(margin);
 box.min.subtractInPlace(v);box.max.addInPlace(v);
}
export function transformBounds(min,max,part){
 const corners=[];
 for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z])
  corners.push(world(part,new Vector3(x,y,z)));
 return span(corners);
}
export function bounds(part){
 const box=span([]);
 part.traverse(o=>{
  if(!o.geometry?.attributes.position)return;
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
  const {min,max}=o.geometry.boundingBox;
  include(box,transformBounds(min,max,o));
 });
 return box;
}
export function overlaps(a,b){
 return a.min.x<=b.max.x&&a.max.x>=b.min.x&&a.min.y<=b.max.y&&a.max.y>=b.min.y&&a.min.z<=b.max.z&&a.max.z>=b.min.z;
}
export function distanceToSurface(mesh,point){
 // Work in millimetres for sub-millimetre details. Babylon’s degeneracy
 // tolerance would otherwise classify fine triangles as isolated vertices.
 const p=local(mesh,point.clone()).scaleInPlace(1000),nearest=new Vector3();
 const {attributes:{position},index}=mesh.geometry;
 const a=new Vector3(),b=new Vector3(),c=new Vector3();
 let distance=Infinity;
 const at=(i,out)=>vertex(position,index?index.getX(i):i,out).scaleInPlace(1000);
 for(let i=0;i<(index?.count??position.count);i+=3)
  distance=Math.min(distance,Vector3.ProjectOnTriangleToRef(p,at(i,a),at(i+1,b),at(i+2,c),nearest));
 return distance/1000;
}
export function skinSampler(mesh){
 const {bones,boneInverses}=mesh.skeleton;
 const bind=Matrix.FromArray(mesh.bindMatrix.elements);
 const palette=bones.map((bone,i)=>bind.multiply(Matrix.FromArray(boneInverses[i].elements)).multiply(bone.node.getWorldMatrix()));
 const {position,skinWeight}=mesh.geometry.attributes;
 const floor=new Vector3(),cuff=new Vector3();
 return i=>{
  vertex(position,i,floor);
  Vector3.TransformCoordinatesToRef(floor,palette[1],cuff);
  Vector3.TransformCoordinatesToRef(floor,palette[0],floor);
  return Vector3.Lerp(floor,cuff,skinWeight.getY(i));
 };
}

// Lower-bound branch distances let the sweep skip triangles that cannot
// improve the minimum. Keep the same full set of posed vertex samples.
export function nearestClearance(triangles){
 const root=tree(triangles),closest=new Vector3();
 let minimum=Infinity;
 function consider(branch,p){
  const {min,max}=branch;
  if(p.x+minimum<min.x||p.x-minimum>max.x||p.y+minimum<min.y||
     p.y-minimum>max.y||p.z+minimum<min.z||p.z-minimum>max.z)return;
  if(branch.triangles){
   for(const [a,b,c] of branch.triangles)minimum=Math.min(minimum,Vector3.ProjectOnTriangleToRef(p,a,b,c,closest));
  }else{consider(branch.left,p);consider(branch.right,p);}
 }
 return point=>{consider(root,point);return minimum;};
}
