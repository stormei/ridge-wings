import {CreateCylinderVertexData} from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js';
import {CreateSphereVertexData} from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import {CreateBoxVertexData} from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {attachGround,GroundPart,groundGeometry,groundStyle,plane} from '../scenery/airfield/ground.js';

// Saved elevation rows run north to south. The imagery pass later replaces
// only UVs when the map tiles have been composited.
export function replayTerrain({bounds,size,heights}){
 const {minX,maxX,minZ,maxZ}=bounds;
 const geometry=plane(maxX-minX,maxZ-minZ,size-1,positions=>{
  for(let i=0;i<heights.length;i++){
   const j=i*3;
   positions[j]+=(minX+maxX)/2;
   positions[j+2]=(minZ+maxZ)/2-positions[j+1];
   positions[j+1]=heights[i];
  }
 });
 geometry.dynamicFields=['uv'];
 geometry.computeVertexNormals();
 return new GroundPart(geometry,groundStyle({color:0x718464}));
}

export function replayMarkers(scene){
 const marker=attachGround(scene,new GroundPart()),coreMarker=attachGround(scene,new GroundPart());
 const white=groundStyle({unlit:true});
 const core=groundStyle({unlit:true,color:0xfff1ce,side:2,depthTest:false,depthWrite:false,transparent:true});
 const shape=({positions,indices},style)=>new GroundPart(groundGeometry(positions,{indices}),style);
 // The scenery layer draws counterclockwise triangles in a right-handed scene.
 const body=shape(CreateCylinderVertexData({height:42,diameterTop:0,diameterBottom:24,tessellation:8,sideOrientation:1}),white);
 body.rotation.x=-Math.PI/2;
 marker.add(body);
 marker.add(shape(CreateBoxVertexData({width:100,height:4,depth:13,sideOrientation:1}),white));
 const points=[],indices=[];
 for(let i=0;i<40;i++){
  const angle=i*Math.PI/20,a=2*i,b=(a+2)%80;
  for(const radius of [22,25])points.push(radius*Math.cos(angle),0,-radius*Math.sin(angle));
  indices.push(a,a+1,b,b,a+1,b+1);
 }
 const ring=new GroundPart(groundGeometry(points,{indices}),core);
 const dot=shape(CreateSphereVertexData({diameter:10,segments:6,sideOrientation:1}),core);
 ring.renderOrder=dot.renderOrder=6;
 coreMarker.add(ring);coreMarker.add(dot);
 marker.visible=coreMarker.visible=false;
 return {marker,coreMarker};
}

export function frameReplay(controls,camera,points,turn=false){
 const min=Vector3.One().scaleInPlace(Infinity),max=min.negate();
 for(const {x,y,z} of points){
  min.minimizeInPlaceFromFloats(x,y,z);
  max.maximizeInPlaceFromFloats(x,y,z);
 }
 const span=Math.max(max.x-min.x,max.z-min.z,turn?180:3000);
 controls.stop();
 const center=controls.target;
 Vector3.CenterToRef(min,max,center);
 camera.position.copyFrom(center);
 if(turn)camera.position.addInPlaceFromFloats(span*.15,span*1.5,span*.5);
 else camera.position.addInPlaceFromFloats(span*.5,span*.85,span*.8);
 controls.update();
}
