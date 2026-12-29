import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {FlightGeometry,FlightStream} from '../flight-geometry.js';

export const readPoint=(p,i,v)=>v.set(p.getX(i),p.getY(i),p.getZ(i));
export function smoothRamp(v,a,b){
 const t=Math.min(1,Math.max(0,(v-a)/(b-a)));
 return t*t*(3-2*t);
}

export function expanded(source){
 const attributes={};
 for(const [name,a] of Object.entries(source.attributes)){
  const data=new a.array.constructor(source.index.count*a.itemSize);
  source.index.array.forEach((i,j)=>data.set(a.array.subarray(i*a.itemSize,(i+1)*a.itemSize),j*a.itemSize));
  attributes[name]=new FlightStream(data,a.itemSize,a.normalized);
 }
 return new FlightGeometry(attributes,null,{...source.userData});
}

// Compute barycentric coordinates after projection onto the closest face.
// UV seams remain separate even where the source shares positions.
export function transferUv(source,target){
 const keys=Object.keys(source.attributes).filter(k=>/^uv\d*$/.test(k));if(!keys.length)return;
 const p=source.attributes.position,ix=source.index,q=target.attributes.position;
 const point=new Vector3(),closest=new Vector3(),a=new Vector3(),b=new Vector3(),c=new Vector3();
 const outputs=keys.map(k=>[k,source.attributes[k],new Float32Array(q.count*source.attributes[k].itemSize)]);
 for(let i=0;i<q.count;i++){
  readPoint(q,i,point);
  let best=Infinity;
  for(let j=0;j<(ix?.count??p.count);j+=3){
   const ia=ix?ix.getX(j):j,ib=ix?ix.getX(j+1):j+1,ic=ix?ix.getX(j+2):j+2;
   readPoint(p,ia,a);readPoint(p,ib,b);readPoint(p,ic,c);
   const distance=projectDetail(point,a,b,c,closest);
   if(distance>=best)continue;
   const u=b.subtract(a),v=c.subtract(a),w=closest.subtract(a);
   const uu=u.dot(u),uv=u.dot(v),vv=v.dot(v),uw=u.dot(w),vw=v.dot(w),det=uu*vv-uv*uv;
   if(det<=0)continue;
   best=distance;
   const x=(vv*uw-uv*vw)/det,y=(uu*vw-uv*uw)/det;
   for(const [,attr,out]of outputs)for(let d=0;d<attr.itemSize;d++){
    out[i*attr.itemSize+d]=attr.getComponent(ia,d)*(1-x-y)+attr.getComponent(ib,d)*x+attr.getComponent(ic,d)*y;
   }
  }
 }
 for(const[k,attr,data]of outputs)target.setAttribute(k,new FlightStream(data,attr.itemSize));
}

// The 24 points lie on six caps, twelve bevel strips and eight corner cuts.
// Sort vertices on each outward facing plane to get watertight CCW triangles.
export function bevelFaces(points){
 const positions=[];
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
  if(!(x||y||z))continue;
  const axis=new Vector3(x,y,z).normalize();
  const far=Math.max(...points.map(p=>axis.dot(p)));
  const face=points.filter(p=>far-axis.dot(p)<1e-9);
  const centre=face.reduce((a,b)=>a.addInPlace(b),new Vector3()).scale(1/face.length);
  const u=face[0].subtract(centre).normalize(),v=axis.cross(u);
  const angle=p=>Math.atan2(v.dot(p.subtract(centre)),u.dot(p.subtract(centre)));
  face.sort((a,b)=>angle(a)-angle(b));
  for(let i=1;i<face.length-1;i++)positions.push(...face[0].asArray(),...face[i].asArray(),...face[i+1].asArray());
 }
 return new FlightGeometry({position:new FlightStream(Float32Array.from(positions),3),normal:new FlightStream(new Float32Array(positions.length),3)},null);
}

// Remove 24 low-curvature interior edges on each fixed sill. Retain all
// boundary vertices, the profile extrema and the original vertex normals.
export function sillGeometry(source){
 const g=source.clone(),p=g.attributes.position,n=g.attributes.normal;
 const points=Array.from({length:p.count},(_,i)=>readPoint(p,i,new Vector3()));
 const normals=points.map((_,i)=>readPoint(n,i,new Vector3()));
 const edges=new Map(),boundary=new Set();
 const ids=g.index.array;
 for(let i=0;i<ids.length;i+=3)for(let j=0;j<3;j++){
  const a=ids[i+j],b=ids[i+(j+1)%3],key=Math.min(a,b)*p.count+Math.max(a,b);
  if(edges.has(key))edges.get(key).count++;else edges.set(key,{a,b,count:1,cost:Vector3.DistanceSquared(points[a],points[b])*(1-Vector3.Dot(normals[a],normals[b])+1e-6)});
 }
 for(const {a,b,count} of edges.values())if(count===1){boundary.add(a);boundary.add(b);}
 const map=new Map();
 for(const {a,b} of [...edges.values()].sort((a,b)=>a.cost-b.cost)){
  if(boundary.has(a)||boundary.has(b))continue;
  map.set(a,b);boundary.add(a);boundary.add(b);
  if(map.size===24)break;
 }
 const out=[];
 for(let i=0;i<ids.length;i+=3){
  const a=map.get(ids[i])??ids[i],b=map.get(ids[i+1])??ids[i+1],c=map.get(ids[i+2])??ids[i+2];
  if(a!==b&&a!==c&&b!==c)out.push(a,b,c);
 }
 g.index=new FlightStream(Uint32Array.from(out),1);
 return g;
}

// Millimetre-sized faces need a relative degeneracy test. Project onto the
// supporting plane inside the triangle, or its closest edge outside.
export function projectDetail(point,a,b,c,target){
 const ab=b.subtract(a),ac=c.subtract(a),ap=point.subtract(a);
 const uu=ab.dot(ab),uv=ab.dot(ac),vv=ac.dot(ac),wu=ap.dot(ab),wv=ap.dot(ac);
 const det=uu*vv-uv*uv;
 if(det>Number.EPSILON*uu*vv){
  const u=(wu*vv-wv*uv)/det,v=(wv*uu-wu*uv)/det;
  if(u>=0&&v>=0&&u+v<=1){
   target.copyFrom(a).addInPlace(ab.scale(u)).addInPlace(ac.scale(v));
   return Vector3.DistanceSquared(point,target);
  }
 }
 let best=Infinity;
 for(const [start,end]of [[a,b],[a,c],[b,c]]){
  const axis=end.subtract(start);
  const t=Math.min(1,Math.max(0,axis.dot(point.subtract(start))/(axis.lengthSquared()||1)));
  const hit=start.add(axis.scale(t)),d=Vector3.DistanceSquared(point,hit);
  if(d<best){best=d;target.copyFrom(hit);}
 }
 return best;
}
