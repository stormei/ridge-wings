import {retainsJoinery,localPaint} from './local-homes.js';
import {villageDepth,roadConformance} from './bjorli-village-depth.js';
import {createRauma} from './m16-surface.js';
import {createBjorliRiver} from './bjorli-river.js';
import {finishSettlement,createVillageRoads,villageFacades} from './bjorli-settlement.js';
import {isBjorliApronArea,isBjorliRunwayRoute} from './bjorli-airfield-surfaces.js';
import {createBjorliAirfield} from './bjorli-airfield.js';
import * as THREE from 'three';
import {createDrapedRoadGeometry} from '../scenery-surfaces.js';
import {createGableRoof,buildingProfile,finishBuildingWalls} from '../building-finish.js';
import {BJORLI_VEGETATION_EXCLUSIONS as BJORLI_DATA} from './bjorli-vegetation-exclusions.js';

export {createLandCoverIndex, bjorliLandClassAt} from './bjorli-land-cover.js';

const MAX_TRAFFIC=96;
const TRAFFIC_VISIBILITY_M=4500;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

function hash(value){const x=Math.sin(value*12.9898)*43758.5453;return x-Math.floor(x)}
export function createMappedScenery({scene,paint,data=BJORLI_DATA,name='MAPPED',sampleHeight,isReady,onCounts,terrainRings,getTerrainRevision}){
 const DATA=data;
 const village=name==='BJORLI'&&new URLSearchParams(globalThis.location?.search).get('scenery12')!=='0';
 const depth=village&&!!terrainRings&&new URLSearchParams(globalThis.location?.search).get('scenery13')!=='0';
 let joinery,alignRoads,extras=[];
 const root=new THREE.Group();root.name=`${name}_VECTOR_SCENERY`;scene.add(root);let built=false,disposed=false,lastTrafficUpdate=-Infinity,lastVisibleCars=-1;
 const buildingGeometry=new THREE.BoxGeometry(1,1,1),buildingMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,metalness:0,emissive:0x171513,emissiveIntensity:.08});
 finishBuildingWalls(buildingMaterial);
 const roofGeometry=createGableRoof(),roofMaterial=new THREE.MeshStandardMaterial({roughness:.86,metalness:0});
 const buildings=new THREE.InstancedMesh(buildingGeometry,buildingMaterial,DATA.structures.length),roofs=new THREE.InstancedMesh(roofGeometry,roofMaterial,DATA.structures.length);buildings.name=`${name}_BUILDINGS`;roofs.name=`${name}_ROOFS`;buildings.receiveShadow=roofs.receiveShadow=true;root.add(buildings,roofs);
 root.userData.sceneryShadowRevision=0;
 buildings.castShadow=roofs.castShadow=true;
 const roadGeometry=new THREE.BufferGeometry();const roadMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.96,metalness:0,transparent:true,opacity:.68,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3});roadMaterial.onBeforeCompile=shader=>{shader.vertexShader=`varying vec2 vRoadUv;\n${shader.vertexShader}`.replace('#include <uv_vertex>',`#include <uv_vertex>\n vRoadUv=uv;`);shader.fragmentShader=`varying vec2 vRoadUv;\n${shader.fragmentShader}`.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>\n float roadEdge=smoothstep(0.0,.16,vRoadUv.y)*(1.0-smoothstep(.84,1.0,vRoadUv.y));\n diffuseColor.a*=roadEdge*(1.0-smoothstep(1800.0,4500.0,vViewPosition.z));`)};roadMaterial.customProgramCacheKey=()=>`${name.toLowerCase()}-road-feather-v1`;const roads=new THREE.Mesh(roadGeometry,roadMaterial);roads.name=`${name}_ROADS`;roads.visible=DATA.roads.length>0;roads.receiveShadow=true;roads.renderOrder=-1;root.add(roads);
 const trafficRoutes=DATA.roads.filter(([x0,z0,x1,z1,width,unpaved])=>!unpaved&&width>=5&&Math.hypot(x1-x0,z1-z0)>=80&&Math.hypot((x0+x1)*.5,(z0+z1)*.5)<7000).sort((a,b)=>hash(a[0]*.031+a[1]*.017)-hash(b[0]*.031+b[1]*.017)).slice(0,MAX_TRAFFIC).map((route,index)=>{const[x0,z0,x1,z1,width]=route,dx=x1-x0,dz=z1-z0,length=Math.hypot(dx,dz),direction=hash(index*5.17+x0)>.5?1:-1,lane=Math.min(1.65,width*.22)*direction;return{x0,z0,x1,z1,length,angle:-Math.atan2(dz,dx),laneX:-dz/length*lane,laneZ:dx/length*lane,speed:(width>=6?10.5:7)+hash(index*2.91+z0)*(width>=6?5:4),phase:hash(index*7.73+x1),y0:0,y1:0}});
 const carGeometry=new THREE.BoxGeometry(1,1,1),carMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.44,metalness:.12,emissive:0x333333,emissiveIntensity:.16}),carBodies=new THREE.InstancedMesh(carGeometry,carMaterial,MAX_TRAFFIC);carBodies.name=`${name}_MOVING_CARS`;carBodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);carBodies.frustumCulled=false;carBodies.receiveShadow=true;
 const cabinGeometry=new THREE.BoxGeometry(1,1,1),cabinMaterial=new THREE.MeshStandardMaterial({color:0x26343c,roughness:.28,metalness:.08,emissive:0x15232a,emissiveIntensity:.18}),carCabins=new THREE.InstancedMesh(cabinGeometry,cabinMaterial,MAX_TRAFFIC);carCabins.name=`${name}_CAR_CABINS`;carCabins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);carCabins.frustumCulled=false;carCabins.receiveShadow=true;root.add(carBodies,carCabins);
 const carUp=new THREE.Vector3(0,1,0),matrix=new THREE.Matrix4(),position=new THREE.Vector3(),quaternion=new THREE.Quaternion(),scale=new THREE.Vector3(),wallColors=[new THREE.Color(0xc8c1b0),new THREE.Color(0xa36252),new THREE.Color(0xd2c9b7),new THREE.Color(0xa9b0ab),new THREE.Color(0x827361)],roofColors=[new THREE.Color(0x66544a),new THREE.Color(0x545b60),new THREE.Color(0x875947)];
 const carColors=[new THREE.Color(0xe53b32),new THREE.Color(0xf1f2ed),new THREE.Color(0x3979bd),new THREE.Color(0xe1b530),new THREE.Color(0xe7772e),new THREE.Color(0x62a06b)];
 if(village){
  finishSettlement(buildingMaterial,roofMaterial,roofGeometry,roadMaterial);
  [0x963b30,0xdfd6bf,0x74312a,0x80604a,0xbc9362].forEach((color,i)=>wallColors[i].setHex(color));
  [0x464342,0x585b5b,0x744336].forEach((color,i)=>roofColors[i].setHex(color));
 }
 function build(){
  if(built||disposed||!isReady())return;built=true;
  root.userData.sceneryShadowRevision++;
  const grounds=[];
  for(let i=0;i<DATA.structures.length;i++){const[x,z,width,depth,angle,height]=DATA.structures[i],ground=sampleHeight(x,z),variation=hash(x*.013+z*.007);
   const finish=paint?.get(DATA.structures[i]);
   const profile=finish?.profile??buildingProfile(width,depth,height);
   if(village)grounds.push({base:ground,eave:profile.eave});
   position.set(x,ground+profile.eave*.5,z);quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),-angle);scale.set(width,profile.eave,depth);matrix.compose(position,quaternion,scale);buildings.setMatrixAt(i,matrix);buildings.setColorAt(i,finish?.wall?new THREE.Color(finish.wall):wallColors[Math.floor(variation*wallColors.length)]);position.y=ground+profile.eave;quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),-angle+profile.turn);scale.set((profile.turn?depth:width)+.4,profile.rise,(profile.turn?width:depth)+.4);matrix.compose(position,quaternion,scale);roofs.setMatrixAt(i,matrix);roofs.setColorAt(i,finish?.roof?new THREE.Color(finish.roof):roofColors[Math.floor(hash(i*.83+x)*roofColors.length)])}
  roads.geometry.dispose();
  roads.geometry=village?createVillageRoads(DATA.roads,sampleHeight):createDrapedRoadGeometry(DATA.roads,sampleHeight);
  if(village){
   joinery=villageFacades(DATA.structures,grounds);
   if(joinery)root.add(joinery);
   if(depth){
    roadMaterial.opacity=.86;
    roadMaterial.color.setHex(0xc3c2be);
    if(getTerrainRevision)alignRoads=roadConformance(roads.geometry,terrainRings);
    extras=villageDepth(DATA,sampleHeight);
    for(const mesh of extras)root.add(mesh);
   }
  }
  for(const route of trafficRoutes){route.y0=sampleHeight(route.x0,route.z0);route.y1=sampleHeight(route.x1,route.z1)}
  for(const mesh of[buildings,roofs]){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;mesh.computeBoundingSphere()}
  onCounts?.({buildings:DATA.structures.length,roads:DATA.roads.length,cars:trafficRoutes.length,visibleCars:0});
 }
 function updateTraffic(viewer,timeSeconds){
  // Thirty updates per second are visually continuous for road vehicles and
  // avoid uploading two instance buffers on every high-refresh display frame.
  if(timeSeconds-lastTrafficUpdate<1/30)return;lastTrafficUpdate=timeSeconds;
  if(!built)return;let visible=0;
  for(let i=0;i<trafficRoutes.length;i++){const route=trafficRoutes[i],travel=(route.phase+timeSeconds*route.speed/(route.length*2))%1,t=travel<.5?travel*2:2-travel*2,x=THREE.MathUtils.lerp(route.x0,route.x1,t)+route.laneX,z=THREE.MathUtils.lerp(route.z0,route.z1,t)+route.laneZ;if(viewer&&Math.hypot(x-viewer.x,z-viewer.z)>TRAFFIC_VISIBILITY_M)continue;const y=THREE.MathUtils.lerp(route.y0,route.y1,t);position.set(x,y+1.15,z);quaternion.setFromAxisAngle(carUp,route.angle+(travel>=.5?Math.PI:0));scale.set(7.15,1.85,2.72);matrix.compose(position,quaternion,scale);carBodies.setMatrixAt(visible,matrix);carBodies.setColorAt(visible,carColors[i%carColors.length]);position.y=y+2.22;scale.set(3.65,1.1,2.32);matrix.compose(position,quaternion,scale);carCabins.setMatrixAt(visible,matrix);visible++}
  carBodies.count=carCabins.count=visible;for(const mesh of[carBodies,carCabins]){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true}
  if(visible!==lastVisibleCars){lastVisibleCars=visible;onCounts?.({buildings:DATA.structures.length,roads:DATA.roads.length,cars:trafficRoutes.length,visibleCars:visible})}
 }
 function update(viewer,timeSeconds=performance.now()*.001){build();alignRoads?.(getTerrainRevision());updateTraffic(viewer,timeSeconds)}
 function dispose(){
  disposed=true;
  scene.remove(root);
  for(const mesh of [buildings,roofs,roads,carBodies,carCabins,joinery,...extras]){
   if(!mesh)continue;
   mesh.geometry.dispose();
   mesh.material.map?.dispose();
   mesh.material.dispose();
  }
 }
 function replaceStructure(x,z){
  if(!built)return;
  const index=DATA.structures.findIndex(s=>Math.hypot(s[0]-x,s[1]-z)<1);
  if(index<0)return;
  const hidden=new THREE.Matrix4().makeScale(0,0,0);
  root.userData.sceneryShadowRevision++;
  for(const mesh of [buildings,roofs]){mesh.setMatrixAt(index,hidden);mesh.instanceMatrix.needsUpdate=true;}
 }
 return{root,update,dispose,replaceStructure};
}
export function createBjorliScenery(options){
 // Existing road overlays must stop at the authored pavement, including when
 // the coarse terrain arrives before the final graded surface.
 const roads=options.modernRoads?[]:BJORLI_DATA.roads.flatMap(route=>{
  if(isBjorliRunwayRoute(route))return [];
  const [x0,z0,x1,z1,width,unpaved]=route,dx=x1-x0,dz=z1-z0,length2=dx*dx+dz*dz;
  const t=length2?Math.max(0,Math.min(1,((245-x0)*dx+(235-z0)*dz)/length2)):0;
  if(Math.hypot(x0+t*dx-245,z0+t*dz-235)>150)return [route];
  const count=Math.max(1,Math.ceil(Math.sqrt(length2)/4)),parts=[];
  for(let i=0;i<count;i++){const a=i/count,b=(i+1)/count;if(isBjorliApronArea(x0+(a+b)*.5*dx,z0+(a+b)*.5*dz))continue;parts.push([x0+a*dx,z0+a*dz,x0+b*dx,z0+b*dz,width,unpaved]);}
  return parts;
 });
 const structures=options.localHomes?BJORLI_DATA.structures.filter(retainsJoinery):BJORLI_DATA.structures;
 const mapped=createMappedScenery({...options,paint:options.localHomes?localPaint(true):null,data:{...BJORLI_DATA,structures,roads},name:'BJORLI'});
 const river=(options.mappedRiver?createRauma:createBjorliRiver)({...options,root:mapped.root});
 const detail=createBjorliAirfield({...options,onReplace:mapped.replaceStructure});
 return {root:mapped.root,airfield:detail.root,prepareApron:detail.prepareApron,prepareAirfield:detail.update,ready:detail.ready,status:detail.status,setVisible(value){mapped.root.visible=value;detail.setVisible(value);},update(viewer,time){mapped.update(viewer,time);river?.update(viewer,time);detail.update(viewer,time);},dispose(){river?.dispose();detail.dispose();mapped.dispose();}};
}
