import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Read the actual shell, in aircraft coordinates. Never relocate the authored
// eye or reshape the canopy merely to make a reflection more conspicuous.
export function auditCanopyShell(mesh,aircraft,eye){
 aircraft.updateWorldMatrix(true,true);
 const transform=aircraft.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
 const normalMatrix=new THREE.Matrix3().getNormalMatrix(transform);
 const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;
 const bounds=new THREE.Box3(),point=new THREE.Vector3(),normal=new THREE.Vector3();
 let inward=0,outward=0,minDistance=Infinity;
 for(let i=0;i<p.count;i++){
  point.fromBufferAttribute(p,i).applyMatrix4(transform);bounds.expandByPoint(point);
  minDistance=Math.min(minDistance,point.distanceTo(eye));
  normal.fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();
  if(normal.dot(new THREE.Vector3().subVectors(eye,point))>=0)inward++;else outward++;
 }
 return {eyeInsideBounds:bounds.containsPoint(eye),inwardFraction:inward/(inward+outward),minVertexDistance:minDistance,bounds};
}

// Millimetre rubber seal along genuine open lower shell edges, not UV seams
// or a screen-space vignette. All segments share one mesh/material/draw.
export function createCanopyLowerSeal(mesh,aircraft,eye){
 aircraft.updateWorldMatrix(true,true);
 const transform=aircraft.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
 const g=mesh.geometry,p=g.attributes.position,index=g.index;
 const edges=new Map(),points=new Map(),key=v=>v.toArray().map(x=>Math.round(x*1e5)).join(',');
 for(let i=0;i<(index?.count??p.count);i+=3){
  const vertices=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,index?index.getX(i+j):i+j).applyMatrix4(transform));
  for(let j=0;j<3;j++){
   const a=vertices[j],b=vertices[(j+1)%3],ka=key(a),kb=key(b),id=[ka,kb].sort().join('|');
   points.set(ka,a);points.set(kb,b);const edge=edges.get(id)??{a:ka,b:kb,count:0};edge.count++;edges.set(id,edge);
  }
 }
 const parts=[],up=new THREE.Vector3(0,1,0);
 const addSegment=(a,b)=>{
  const length=a.distanceTo(b);
  if(Math.max(a.y,b.y)>eye.y-.06||length<.0001||length>.35)return;
  const cylinder=new THREE.CylinderGeometry(.0016,.0016,length,6,1,false);
  cylinder.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,new THREE.Vector3().subVectors(b,a).normalize()));
  cylinder.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);parts.push(cylinder);
 };
 for(const edge of edges.values()){
  if(edge.count!==1)continue;
  addSegment(points.get(edge.a),points.get(edge.b));
 }
 // The LS8 import has a closed thin wall. Its sharp wall/rim junction is
 // the gasket path; a smooth optical wall must never become a wireframe.
 if(!parts.length){
  const crease=new THREE.EdgesGeometry(g,70),positions=crease.attributes.position;
  for(let i=0;i<positions.count;i+=2)addSegment(
   new THREE.Vector3().fromBufferAttribute(positions,i).applyMatrix4(transform),
   new THREE.Vector3().fromBufferAttribute(positions,i+1).applyMatrix4(transform));
  crease.dispose();
 }
 if(!parts.length)return null;
 const geometry=mergeGeometries(parts);parts.forEach(g=>g.dispose());
 const material=new THREE.MeshStandardMaterial({color:0x242320,roughness:.78,metalness:0});
 const seal=new THREE.Mesh(geometry,material);seal.name='LS8_Canopy_LowerSeal';seal.receiveShadow=true;
 seal.userData.foregroundCastsShadow=true;aircraft.add(seal);return seal;
}
