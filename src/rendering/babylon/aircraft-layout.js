import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {CreatePlaneVertexData} from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import {CreateCylinderVertexData} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {CreateSphereVertexData} from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import {CreateTorusVertexData} from '@babylonjs/core/Meshes/Builders/torusBuilder.js';
import {CreateCapsuleVertexData} from '@babylonjs/core/Meshes/Builders/capsuleBuilder.js';
import {flightGeometryFromVertexData as geometry} from '../../aircraft/flight-geometry.js';
import {FlightPart} from '../../aircraft/flight-part.js';

export const boxStream=(width,height,depth)=>geometry(CreateBoxVertexData({width,height,depth}));
export const buttonStream=()=>geometry(CreateCylinderVertexData({diameter:.0042,height:.0014,tessellation:16}));
export const bodyStream=()=>geometry(CreateCapsuleVertexData({radius:.34,height:6.48,capSubdivisions:10,tessellation:20}));
export const canopyStream=()=>geometry(CreateSphereVertexData({diameter:.76,segments:10}));
export const wheelStream=()=>geometry(CreateTorusVertexData({diameter:.46,thickness:.15,tessellation:20}));
export function panelStream(width,height){
 // Plane builder faces -Z. The display faces the cockpit at +Z.
 const data=CreatePlaneVertexData({width,height});
 data.transform(Matrix.RotationY(Math.PI));
 for(let i=0;i<data.uvs.length;i+=2)data.uvs[i]=1-data.uvs[i];
 return geometry(data);
}

export function aircraftBounds(root){
 root.updateWorldMatrix(true,true);
 const min=Vector3.One().scaleInPlace(Infinity),max=min.negate(),point=new Vector3();
 root.traverse(part=>{
  if(!part.geometry)return;
  const shape=part.geometry;
  if(!shape.boundingBox)shape.computeBoundingBox();
  const {min:a,max:b}=shape.boundingBox;
  for(let i=0;i<8;i++){
   Vector3.TransformCoordinatesFromFloatsToRef(i&1?a.x:b.x,i&2?a.y:b.y,i&4?a.z:b.z,part.node.getWorldMatrix(),point);
   min.minimizeInPlace(point);
   max.maximizeInPlace(point);
  }
 });
 return {min,max,center:min.add(max).scaleInPlace(.5),size:max.subtract(min)};
}

export function mountCompass(mount,card){
 const pivot=new FlightPart(mount.node.getScene(),'FGI_COMPASS_SUSPENSION');
 pivot.position.z=-.027147;
 mount.attach(pivot);
 pivot.updateWorldMatrix(true,false);
 card.updateWorldMatrix(true,false);
 const local=card.node.getWorldMatrix().multiply(Matrix.Invert(pivot.node.getWorldMatrix()));
 pivot.attach(card);
 local.decompose(card.scale,card.quaternion,card.position);
 return pivot;
}

export function projectPartPoint(part,point,camera){
 part.updateWorldMatrix(true,false);
 Vector3.TransformCoordinatesToRef(point,part.node.getWorldMatrix(),point);
 Vector3.TransformCoordinatesToRef(point,camera.view,point);
 return Vector3.TransformCoordinatesToRef(point,camera.projection,point);
}
