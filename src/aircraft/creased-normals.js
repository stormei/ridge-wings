import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FlightGeometry,FlightStream} from './flight-geometry.js';

// Split by triangle corner so one glTF vertex can retain a sharp trailing
// edge. Coincident UV seams still share normals on a smoothly curving wing.
export function creasedNormals(source,angle){
 const p=source.attributes.position,indices=source.index?.array;
 const count=indices?.length??p.count,threshold=Math.cos(angle);
 const vertex=i=>indices?indices[i]:i;
 function unpack(field){
  if(!indices)return new FlightStream(field.array.slice(),field.itemSize,field.normalized);
  const n=field.itemSize,values=new field.array.constructor(count*n);
  for(let i=0;i<count;i++){
   const offset=indices[i]*n;
   for(let j=0;j<n;j++)values[i*n+j]=field.array[offset+j];
  }
  return new FlightStream(values,n,field.normalized);
 }
 const attributes={};
 for(const [name,stream] of Object.entries(source.attributes)){
  if(name!=='normal')attributes[name]=unpack(stream);
 }
 const result=new FlightGeometry(attributes,null,{...source.userData});
 result.groups=source.groups.map(g=>({...g}));
 result.drawRange={...source.drawRange};
 result.morphTargetsRelative=source.morphTargetsRelative;
 for(const [name,streams] of Object.entries(source.morphAttributes))result.morphAttributes[name]=streams.map(unpack);
 const buckets=new Map(),neighbours=[],faces=[];
 const position=i=>new Vector3(p.getX(i),p.getY(i),p.getZ(i));
 const key=v=>[v.x,v.y,v.z].map(x=>Math.round(x*10000)).join(',');
 for(let i=0;i<count;i+=3){
  const a=position(vertex(i)),b=position(vertex(i+1)),c=position(vertex(i+2));
  const face=Vector3.Cross(b.subtract(a),c.subtract(a)).normalize();
  faces.push(face);
  for(const v of [a,b,c]){
   const id=key(v);
   if(!buckets.has(id))buckets.set(id,[]);
   const list=buckets.get(id);
   list.push(face);neighbours.push(list);
  }
 }
 const normals=new Float32Array(count*3),sum=new Vector3();
 for(let i=0;i<count;i++){
  const face=faces[Math.floor(i/3)];
  sum.setAll(0);
  for(const n of neighbours[i])if(Vector3.Dot(face,n)>threshold)sum.addInPlace(n);
  if(!sum.lengthSquared())sum.copyFrom(face);
  sum.normalize().toArray(normals,i*3);
 }
 result.attributes.normal=new FlightStream(normals,3);
 return result;
}
