import {roofFrame} from './house-detail.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {groundStyle,linear} from '../airfield/ground.js';
import {attachBuilding} from '../buildings.js';
import {createGableRoof,buildingBox,finishBuildingWalls} from '../building-finish.js';
import {finishSettlement} from './bjorli-settlement.js';

function hash(value){const x=Math.sin(value*12.9898)*43758.5453;return x-Math.floor(x);}

export function mappedBuildings(root,name,structures,sampleHeight,paint,village){
 const count=structures.length,grounds=[];
 if(!count)return {grounds};
 const walls=village?[0x963b30,0xdfd6bf,0x74312a,0x80604a,0xbc9362]:[0xc8c1b0,0xa36252,0xd2c9b7,0xa9b0ab,0x827361];
 const roofs=village?[0x464342,0x585b5b,0x744336]:[0x66544a,0x545b60,0x875947];
 function make(suffix,g,style){
  const part=attachBuilding(root,name+suffix,g,style);
  part.instances={array:new Float32Array(count*16),colors:new Float32Array(count*4),version:0};
  part.count=count;
  return part;
 }
 const wall=make('_BUILDINGS',buildingBox(),finishBuildingWalls(groundStyle({roughness:.9,emissive:linear(0x171513),emissiveIntensity:.08})));
 // The local joinery mesh supplies the openings. Do not draw the
 // regional fallback window grid beneath it.
 if(village&&paint)wall.material.userData.mappedWalls=false;
 const roof=make('_ROOFS',createGableRoof(),groundStyle({roughness:.86}));
 roof.material.userData.roofSurface=true;
 if(village)finishSettlement(wall.material,roof.material,roof.geometry);
 const matrix=Matrix.Identity(),rotation=Quaternion.Identity(),position=Vector3.Zero(),scale=Vector3.One();
 function place(part,i,x,y,z,yaw,w,h,d,color){
  Quaternion.RotationYawPitchRollToRef(yaw,0,0,rotation);
  Matrix.ComposeToRef(scale.set(w,h,d),rotation,position.set(x,y,z),matrix);
  matrix.copyToArray(part.instances.array,i*16);
  linear(color).toArray(part.instances.colors,i*4);
  part.instances.colors[i*4+3]=1;
 }
 structures.forEach((spec,i)=>{
  const [x,z,w,d,angle,height]=spec,ground=sampleHeight(x,z),finish=paint?.get(spec);
  const {eave,rise,turn,length,span}=roofFrame(spec,finish);
  if(village)grounds.push({base:ground,eave,finish});
  place(wall,i,x,ground+eave*.5,z,-angle,w,eave,d,finish?.wall??walls[Math.floor(hash(x*.013+z*.007)*walls.length)]);
  place(roof,i,x,ground+eave,z,-angle+turn,span,rise,length,finish?.roof??roofs[Math.floor(hash(i*.83+x)*roofs.length)]);
 });
 return {grounds,hide(i){
  for(const part of [wall,roof]){
   Matrix.Scaling(0,0,0).copyToArray(part.instances.array,i*16);
   part.instances.version++;
  }
 }};
}
