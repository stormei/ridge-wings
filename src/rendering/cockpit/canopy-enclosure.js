import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {CreateCylinderVertexData} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {flightGeometryFromVertexData} from '../../aircraft/flight-geometry.js';
import {aircraftTransform,trimPart,TrimBatch} from './trim-geometry.js';

// Read the actual shell in aircraft coordinates, retaining the original eye.
export function auditCanopyShell(mesh,aircraft,eye){
 aircraft.updateWorldMatrix(true,true);
 const transform=aircraftTransform(mesh,aircraft),normalMatrix=Matrix.Identity();
 transform.toNormalMatrix(normalMatrix);
 const {position:p,normal:n}=mesh.geometry.attributes;
 const min=new Vector3(Infinity,Infinity,Infinity),max=min.negate();
 const point=new Vector3(),normal=new Vector3(),toEye=new Vector3();
 let inward=0,outward=0,minDistance=Infinity;
 for(let i=0;i<p.count;i++){
  Vector3.TransformCoordinatesFromFloatsToRef(p.getX(i),p.getY(i),p.getZ(i),transform,point);
  min.minimizeInPlace(point);max.maximizeInPlace(point);
  toEye.set(eye.x-point.x,eye.y-point.y,eye.z-point.z);
  minDistance=Math.min(minDistance,toEye.length());
  Vector3.TransformNormalFromFloatsToRef(n.getX(i),n.getY(i),n.getZ(i),normalMatrix,normal);
  if(normal.dot(toEye)>=0)inward++;else outward++;
 }
 const eyeInsideBounds=['x','y','z'].every(k=>eye[k]>=min[k]&&eye[k]<=max[k]);
 return {eyeInsideBounds,inwardFraction:inward/(inward+outward),minVertexDistance:minDistance,bounds:{min,max}};
}

// Weld positions across UV seams. Prefer open lower boundaries. A closed
// thin shell instead exposes a sharp junction between its wall and rim.
export function createCanopyLowerSeal(mesh,aircraft,eye){
 aircraft.updateWorldMatrix(true,true);
 const transform=aircraftTransform(mesh,aircraft);
 const g=mesh.geometry,p=g.attributes.position,index=g.index;
 const edges=new Map(),key=v=>v.asArray().map(x=>Math.round(x*1e5)).join(',');
 const threshold=Math.cos(70*Math.PI/180);
 for(let i=0;i<(index?.count??p.count);i+=3){
  const vertices=[0,1,2].map(j=>{
   const k=index?index.getX(i+j):i+j;
   return Vector3.TransformCoordinates(new Vector3(p.getX(k),p.getY(k),p.getZ(k)),transform);
  });
  const [a,b,c]=vertices,normal=Vector3.Cross(b.subtract(a),c.subtract(a));
  if(!normal.lengthSquared())continue;
  normal.normalize();
  for(let j=0;j<3;j++){
   const start=vertices[j],end=vertices[(j+1)%3],id=[key(start),key(end)].sort().join('|');
   const edge=edges.get(id);
   if(!edge)edges.set(id,{start,end,normal,open:true});
   else{edge.open=false;edge.creased||=edge.normal.dot(normal)<=threshold;}
  }
 }
 const batch=new TrimBatch(),up=Vector3.Up();
 const cylinder=flightGeometryFromVertexData(CreateCylinderVertexData({diameter:.0032,height:1,tessellation:6}));
 for(const mode of ['open','creased']){
  for(const edge of edges.values()){
   if(!edge[mode])continue;
   const {start,end}=edge,axis=end.subtract(start),length=axis.length();
   if(Math.max(start.y,end.y)>eye.y-.06||length<.0001||length>.35)continue;
   const rotation=Quaternion.Identity();
   Quaternion.FromUnitVectorsToRef(up,axis.normalize(),rotation);
   batch.append(cylinder,Matrix.Compose(new Vector3(1,length,1),rotation,Vector3.Center(start,end)));
  }
  if(batch.indices.length)break;
 }
 cylinder.dispose();
 if(!batch.indices.length)return null;
 return trimPart(aircraft,'LS8_Canopy_LowerSeal',batch.geometry(),0x242320,{roughness:.78});
}
