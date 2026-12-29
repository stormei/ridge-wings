import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {extractMinAndMax} from '@babylonjs/core/Maths/math.functions.js';

// Packed source data are retained for wing deformation, cockpit picking and the
// renderer's direct Babylon vertex uploads. Normalize only CPU scalar reads.
export class FlightStream {
 version=0;
 constructor(array,itemSize,normalized=false){
  this.array=array;this.itemSize=itemSize;this.count=array.length/itemSize;this.normalized=normalized;
  this.divisor=normalized?(array instanceof Uint8Array?255:array instanceof Uint16Array?65535:
   array instanceof Int8Array?127:array instanceof Int16Array?32767:1):1;
 }
 getComponent(i,k){
  const raw=this.array[i*this.itemSize+k];
  return this.normalized?Math.max(-1,raw/this.divisor):raw;
 }
 getX(i){return this.getComponent(i,0);}
 getY(i){return this.getComponent(i,1);}
 getZ(i){return this.getComponent(i,2);}
 getW(i){return this.getComponent(i,3);}
 setX(i,x){this.array[i*this.itemSize]=this.normalized?Math.round(x*this.divisor):x;}
 setZ(i,z){this.array[i*this.itemSize+2]=this.normalized?Math.round(z*this.divisor):z;}
 setY(i,y){this.array[i*this.itemSize+1]=this.normalized?Math.round(y*this.divisor):y;}
 setXYZ(i,x,y,z){
  const j=i*this.itemSize;
  if(this.normalized){
   this.array[j]=Math.round(x*this.divisor);this.array[j+1]=Math.round(y*this.divisor);this.array[j+2]=Math.round(z*this.divisor);
  }else{this.array[j]=x;this.array[j+1]=y;this.array[j+2]=z;}
 }
 set needsUpdate(v){if(v)this.version++;}
}

export class FlightGeometry {
 drawRange={start:0,count:Infinity};
 groups=[];
 morphAttributes={};
 morphTargetsRelative=true;
 constructor(attributes,index,userData={}){
  this.attributes=attributes;this.index=index;this.userData=userData;
 }
 setAttribute(key,stream){this.attributes[key]=stream;}
 deleteAttribute(key){delete this.attributes[key];}
 getAttribute(key){return this.attributes[key];}
 clone(){
  const fields={};
  for(const [name,a] of Object.entries(this.attributes))fields[name]=new FlightStream(a.array.slice(),a.itemSize,a.normalized);
  const g=new FlightGeometry(fields,this.index,{...this.userData});
  g.morphAttributes=this.morphAttributes;
  return g;
 }
 computeBoundingBox(){
  const p=this.attributes.position;
  const {minimum:min,maximum:max}=extractMinAndMax(p.array,0,p.count);
  this.boundingBox={min,max};
 }
 computeBoundingSphere(){
  this.computeBoundingBox();
  const {min,max}=this.boundingBox,center=min.add(max).scaleInPlace(.5);
  const p=this.attributes.position,point=new Vector3();
  let radius2=0;
  for(let i=0;i<p.count;i++){
   Vector3.FromArrayToRef(p.array,i*3,point);
   radius2=Math.max(radius2,Vector3.DistanceSquared(center,point));
  }
  this.boundingSphere={center,radius:Math.sqrt(radius2)};
 }
 dispose(){this.attributes={};this.index=null;this.morphAttributes={};}
}

// Babylon primitive builders use clockwise triangles. The right-handed
// aircraft submission uses the counter-clockwise glTF convention.
export function flightGeometryFromVertexData({positions,normals,uvs,indices}){
 const attributes={position:new FlightStream(Float32Array.from(positions),3)};
 if(normals)attributes.normal=new FlightStream(Float32Array.from(normals),3);
 if(uvs)attributes.uv=new FlightStream(Float32Array.from(uvs),2);
 const I=positions.length>65535*3?Uint32Array:Uint16Array;
 const order=I.from(indices);
 for(let i=0;i<order.length;i+=3){
  const b=order[i+1];order[i+1]=order[i+2];order[i+2]=b;
 }
 return new FlightGeometry(attributes,new FlightStream(order,1));
}
