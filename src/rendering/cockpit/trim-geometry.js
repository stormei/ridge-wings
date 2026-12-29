import {FlightGeometry,FlightStream} from '../../aircraft/flight-geometry.js';
import {FlightPart} from '../../aircraft/flight-part.js';
import {FlightMaterial} from '../../aircraft/gltf-materials.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';

export function trimPart(parent,name,geometry,hex,options){
 const color=Color3.FromInts(hex>>16,hex>>8&255,hex&255).toLinearSpace(true);
 const mesh=new FlightPart(parent.node.getScene(),name,geometry,new FlightMaterial({color,...options}));
 mesh.receiveShadow=true;
 mesh.userData.foregroundCastsShadow=true;
 mesh.layers.mask=parent.layers.mask;
 parent.attach(mesh);
 return mesh;
}

export function aircraftTransform(object,root){
 const m=Matrix.Identity();
 for(let node=object;node!==root;node=node.parent){
  const local=node.local??Matrix.FromArray(node.matrix.elements);
  m.multiplyToRef(local,m);
 }
 return m;
}

export function trimGeometry(positions,normals,uvs,indices){
 const fields={position:new FlightStream(Float32Array.from(positions),3),normal:new FlightStream(Float32Array.from(normals),3)};
 if(uvs?.length)fields.uv=new FlightStream(Float32Array.from(uvs),2);
 const Index=positions.length>65535*3?Uint32Array:Uint16Array;
 return new FlightGeometry(fields,new FlightStream(Index.from(indices),1));
}

export class TrimBatch {
 positions=[];
 normals=[];
 indices=[];
 append(g,transform){
  const p=g.attributes.position,n=g.attributes.normal,offset=this.positions.length/3;
  const point=new Vector3(),normalMatrix=Matrix.Identity();
  transform.toNormalMatrix(normalMatrix);
  for(let i=0;i<p.count;i++){
   Vector3.TransformCoordinatesFromFloatsToRef(p.getX(i),p.getY(i),p.getZ(i),transform,point);
   this.positions.push(point.x,point.y,point.z);
   Vector3.TransformNormalFromFloatsToRef(n.getX(i),n.getY(i),n.getZ(i),normalMatrix,point);
   point.normalize();
   this.normals.push(point.x,point.y,point.z);
  }
  for(const index of g.index.array)this.indices.push(index+offset);
 }
 geometry(){return trimGeometry(this.positions,this.normals,null,this.indices);}
}
