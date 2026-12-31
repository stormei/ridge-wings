import {Vector3,Matrix,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {groundStyle,linear,GroundPart} from '../airfield/ground.js';
import {transportRoot,instances,place as writeInstance,publish} from '../transport.js';
import {buildingBox} from '../building-finish.js';
import {villageDepth} from './bjorli-village-depth.js';
import {roadCrossSection,createVillageRoads,roadConformance} from './bjorli-roads.js';
import {villageFacades} from './bjorli-settlement.js';
import {createDrapedRoadGeometry} from '../scenery-surfaces.js';
import {mappedBuildings} from './mapped-buildings.js';
import {registerBuilding} from '../buildings.js';
import {BJORLI_VEGETATION_EXCLUSIONS as BJORLI_DATA} from './bjorli-vegetation-exclusions.js';

const MAX_TRAFFIC=96;
const TRAFFIC_VISIBILITY_M=4500;

function hash(value){const x=Math.sin(value*12.9898)*43758.5453;return x-Math.floor(x)}
export function createMappedScenery({scene,paint,data=BJORLI_DATA,name='MAPPED',sampleHeight,isReady,onCounts,terrainRings,getTerrainRevision}){
 const DATA=data;
 const village=name==='BJORLI'&&new URLSearchParams(globalThis.location?.search).get('scenery12')!=='0';
 const depth=village&&!!terrainRings&&new URLSearchParams(globalThis.location?.search).get('scenery13')!=='0';
 let joinery,alignRoads,extras=[];
 const root=transportRoot(name+'_VECTOR_SCENERY',scene);
 let built=false,disposed=false,lastTrafficUpdate=-Infinity,lastVisibleCars=-1,buildings;
 root.userData.sceneryShadowRevision=0;
 const roadMaterial=groundStyle({vertexColors:true,roughness:.96,metalness:0,transparent:true,opacity:.68,
  depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3});
 roadMaterial.userData.roadFeather=true;
 const roads=new GroundPart(null,roadMaterial);
 roads.name=name+'_ROADS';roads.visible=DATA.roads.length>0;roads.receiveShadow=true;roads.renderOrder=-1;
 root.add(roads);
 const trafficRoutes=DATA.roads.filter(([x0,z0,x1,z1,width,unpaved])=>!unpaved&&width>=5&&Math.hypot(x1-x0,z1-z0)>=80&&Math.hypot((x0+x1)*.5,(z0+z1)*.5)<7000).sort((a,b)=>hash(a[0]*.031+a[1]*.017)-hash(b[0]*.031+b[1]*.017)).slice(0,MAX_TRAFFIC).map((route,index)=>{const[x0,z0,x1,z1,width]=route,dx=x1-x0,dz=z1-z0,length=Math.hypot(dx,dz),direction=hash(index*5.17+x0)>.5?1:-1,lane=Math.min(1.65,width*.22)*direction;return{x0,z0,x1,z1,length,angle:-Math.atan2(dz,dx),laneX:-dz/length*lane,laneZ:dx/length*lane,speed:(width>=6?10.5:7)+hash(index*2.91+z0)*(width>=6?5:4),phase:hash(index*7.73+x1),y0:0,y1:0}});
 const box=buildingBox();
 const carBodies=instances(root,name+'_MOVING_CARS',box,groundStyle({roughness:.44,metalness:.12,
  emissive:linear(0x333333),emissiveIntensity:.16}),MAX_TRAFFIC,true);
 const carCabins=instances(root,name+'_CAR_CABINS',box,groundStyle({color:0x26343c,roughness:.28,metalness:.08,
  emissive:linear(0x15232a),emissiveIntensity:.18}),MAX_TRAFFIC);
 carBodies.receiveShadow=carCabins.receiveShadow=true;
 const matrix=Matrix.Identity(),position=new Vector3(),rotation=Quaternion.Identity(),scale=new Vector3();
 const carColors=[0xe53b32,0xf1f2ed,0x3979bd,0xe1b530,0xe7772e,0x62a06b].map(linear);
 if(village)roadMaterial.map=roadCrossSection();
 function build(){
  if(built||disposed||!isReady())return;built=true;
  root.userData.sceneryShadowRevision++;
  buildings=mappedBuildings(root,name,DATA.structures,sampleHeight,paint,village);
  const {grounds}=buildings;
  roads.geometry=village?createVillageRoads(DATA.roads,sampleHeight):createDrapedRoadGeometry(DATA.roads,sampleHeight);
  if(village){
   joinery=villageFacades(DATA.structures,grounds);
   if(joinery)registerBuilding(root,joinery);
   if(depth){
    roadMaterial.opacity=.86;
    roadMaterial.color=linear(0xc3c2be);
    if(getTerrainRevision)alignRoads=roadConformance(roads.geometry,terrainRings);
    extras=villageDepth(DATA,sampleHeight,paint);
    for(const mesh of extras)registerBuilding(root,mesh);
   }
  }
  for(const route of trafficRoutes){route.y0=sampleHeight(route.x0,route.z0);route.y1=sampleHeight(route.x1,route.z1)}
  onCounts?.({buildings:DATA.structures.length,roads:DATA.roads.length,cars:trafficRoutes.length,visibleCars:0});
 }
 function updateTraffic(viewer,timeSeconds){
  // Thirty updates per second are visually continuous for road vehicles and
  // avoid uploading two instance buffers on every high-refresh display frame.
  if(timeSeconds-lastTrafficUpdate<1/30)return;lastTrafficUpdate=timeSeconds;
  if(!built)return;let visible=0;
  for(let i=0;i<trafficRoutes.length;i++){
   const route=trafficRoutes[i],travel=(route.phase+timeSeconds*route.speed/(route.length*2))%1;
   const t=travel<.5?travel*2:2-travel*2;
   const x=Lerp(route.x0,route.x1,t)+route.laneX,z=Lerp(route.z0,route.z1,t)+route.laneZ;
   if(viewer&&Math.hypot(x-viewer.x,z-viewer.z)>TRAFFIC_VISIBILITY_M)continue;
   const y=Lerp(route.y0,route.y1,t);
   Quaternion.RotationYawPitchRollToRef(route.angle+(travel>=.5?Math.PI:0),0,0,rotation);
   Matrix.ComposeToRef(scale.set(7.15,1.85,2.72),rotation,position.set(x,y+1.15,z),matrix);
   writeInstance(carBodies,visible,matrix,carColors[i%carColors.length]);
   Matrix.ComposeToRef(scale.set(3.65,1.1,2.32),rotation,position.set(x,y+2.22,z),matrix);
   writeInstance(carCabins,visible++,matrix);
  }
  publish(carBodies,visible);publish(carCabins,visible);
  if(visible!==lastVisibleCars){lastVisibleCars=visible;onCounts?.({buildings:DATA.structures.length,roads:DATA.roads.length,cars:trafficRoutes.length,visibleCars:visible})}
 }
 function update(viewer,timeSeconds=performance.now()*.001){
  if(disposed)return;
  build();
  alignRoads?.(getTerrainRevision());
  updateTraffic(viewer,timeSeconds);
 }
 function dispose(){
  if(disposed)return;
  disposed=true;
  root.dispose();
  for(const part of [...root.buildingParts??[]]){
   part.geometry.dispose();part.dispose();
  }
 }
 function replaceStructure(x,z){
  if(!built)return;
  const index=DATA.structures.findIndex(s=>Math.hypot(s[0]-x,s[1]-z)<1);
  if(index<0)return;
  root.userData.sceneryShadowRevision++;
  buildings.hide(index);
 }
 return{root,update,dispose,replaceStructure};
}
