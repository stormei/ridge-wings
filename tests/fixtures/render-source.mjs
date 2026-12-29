import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {FlightPart} from '../../src/aircraft/flight-part.js';
import {FlightMaterial} from '../../src/aircraft/gltf-materials.js';
import {boxStream,panelStream} from '../../src/rendering/babylon/aircraft-layout.js';
import {PilotCamera} from '../../src/rendering/babylon/flight-world.js';
import {linearSwatch} from '../../src/rendering/clouds/sky-colour.js';

// CPU sources have their own transform hierarchy, independent of the
// renderer's shifted scene and its resource lifetime.
let graph;
export function sourceScene(){
 if(!graph){
  graph=new Scene(new NullEngine({useHighPrecisionMatrix:true}));
  graph.useRightHandedSystem=true;
 }
 return graph;
}
export function branch(){return new FlightPart(sourceScene(),'branch');}
export function surface(options={}){
 const m=new FlightMaterial(options);
 for(const k of ['color','emissive','specularColor'])if(typeof m[k]==='number')m[k]=linearSwatch(m[k]);
 return m;
}
export function part(geometry=box(),material=surface()){
 return new FlightPart(sourceScene(),'part',geometry,material);
}
export function box(x=1,y=1,z=1){return boxStream(x,y,z);}
export function panel(width=1,height=1){return panelStream(width,height);}
export function xyz(node,x,y,z){
 node.quaternion.copyFrom(Quaternion.RotationAxis(Vector3.Right(),x));
 node.quaternion.multiplyInPlace(Quaternion.RotationAxis(Vector3.Up(),y));
 node.quaternion.multiplyInPlace(Quaternion.RotationAxis(Vector3.Forward(),z));
}
export function ortho(left,right,top,bottom,near,far){
 const camera=new PilotCamera(50,1,near,far);
 Object.assign(camera,{left,right,top,bottom,orthographic:true});
 camera.updateProjectionMatrix=()=>{
  Matrix.OrthoOffCenterRHToRef(left,right,bottom,top,near,far,camera.projection);
  camera.projection.invertToRef(camera.inverseProjection);
 };
 camera.updateProjectionMatrix();
 return camera;
}
export const {DOUBLESIDE,FRONTSIDE,BACKSIDE}=Mesh;
import {AircraftMap} from '../../src/aircraft/gltf-materials.js';
import {FlightStream,FlightGeometry} from '../../src/aircraft/flight-geometry.js';
export {Vector3,Matrix,FlightStream,FlightGeometry,Quaternion};
export {Color3} from '@babylonjs/core/Maths/math.color.js';
export function imageMap(image={width:1,height:1}){return new AircraftMap(image);}
export function viewOffset(camera,w,h,x,y,width,height){
 camera.aspect=w/h;
 camera.updateProjectionMatrix();
 const m=camera.projection.m;
 m[0]*=w/width;m[5]*=h/height;
 m[8]=(2*x+width-w)/width;m[9]=(h-2*y-height)/height;
 camera.projection.markAsUpdated();
 camera.projection.invertToRef(camera.inverseProjection);
}
export function project(point,camera){
 return Vector3.TransformCoordinates(point,camera.view.multiply(camera.projection));
}
export const shaderHooks=['map_fragment','beginnormal_vertex','lights_physical_fragment','common','begin_vertex','project_vertex','worldpos_vertex','uv_vertex','color_fragment','roughnessmap_fragment','metalnessmap_fragment','normal_fragment_maps','aomap_fragment','lights_fragment_end','opaque_fragment','output_fragment'].map(key=>'#include <'+key+'>').join('\n');
import {CreateGroundVertexData} from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import {flightGeometryFromVertexData} from '../../src/aircraft/flight-geometry.js';
import {ViewFrustum} from '../../src/rendering/babylon/view-frustum.js';
export function grid(size,n){
 const data=CreateGroundVertexData({width:size,height:size,subdivisions:n});
 data.transform(Matrix.RotationX(Math.PI));
 return flightGeometryFromVertexData(data);
}
export function expanded(g){
 const attributes={};
 for(const [key,a] of Object.entries(g.attributes)){
  const out=new a.array.constructor(g.index.count*a.itemSize);
  g.index.array.forEach((index,i)=>out.set(a.array.subarray(index*a.itemSize,(index+1)*a.itemSize),i*a.itemSize));
  attributes[key]=new FlightStream(out,a.itemSize,a.normalized);
 }
 return new FlightGeometry(attributes,null);
}
export function frustum(projection){
 const result=new ViewFrustum();
 result.update({view:Matrix.Identity(),projection});
 return result;
}
export function angle(a,b){return 2*Math.acos(Math.min(1,Math.abs(Quaternion.Dot(a,b))));}
export const sphere=(center,radius)=>({center,radius});
