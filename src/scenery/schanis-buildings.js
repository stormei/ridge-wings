import * as THREE from 'three';
import data from '../../public/scenery/schanis/buildings.json' with {type:'json'};

const PALE_WALLS=[0xd9d6ca,0xe5e1d7,0xc9cec9,0xd8c9b5,0xb7bebd,0xe5d9c2];
const DARK_ROOFS=[0x575c5e,0x696862,0x77675e,0x665d58,0x945b4d,0x777e7d,0x4f5658,0x77736d];
const AIRFIELD={
  204417174:[0xe2dfd4,0x9b9e99],
  204417175:[0xc6c9c6,0xb1b5b3],
  204417201:[0xd9d9d1,0x999f9f],
  258359138:[0xd4d1c7,0x888c8b],
  258359163:[0xd4d1c7,0x888c8b],
};
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

export function createSchanisBuildings({scene,sampleHeight,isReady,onCounts}){
 const root=new THREE.Group();root.name='SCHANIS_BUILDINGS';scene.add(root);
 let built=false,disposed=false,mesh=null;
 const positions=[],colors=[],normals=[];
 const colorCache=new Map();
 function color(value){let result=colorCache.get(value);if(!result){result=new THREE.Color(value);colorCache.set(value,result)}return result}
 function triangle(a,b,c,tint){
  const ab=new THREE.Vector3().subVectors(b,a),ac=new THREE.Vector3().subVectors(c,a),normal=ab.cross(ac).normalize(),rgb=color(tint);
  for(const p of[a,b,c]){positions.push(p.x,p.y,p.z);normals.push(normal.x,normal.y,normal.z);colors.push(rgb.r,rgb.g,rgb.b)}
 }
 function roofQuad(a,b,c,d,tint){triangle(a,b,c,tint);triangle(a,c,d,tint)}
 function addBuilding([id,kind,height,ring]){
  if(ring.length<3)return;
  const polygon=ring.map(([x,z])=>new THREE.Vector2(x,z));
  const area=polygon.reduce((sum,p,i)=>{const q=polygon[(i+1)%polygon.length];return sum+p.x*q.y-q.x*p.y},0)*.5;
  if(Math.abs(area)<10)return;
  const x=ring.reduce((sum,p)=>sum+p[0],0)/ring.length,z=ring.reduce((sum,p)=>sum+p[1],0)/ring.length;
  const terrain=ring.map(([px,pz])=>sampleHeight(px,pz));
  if(terrain.some(value=>!Number.isFinite(value)))return;
  const base=terrain.reduce((sum,value)=>sum+value,0)/terrain.length;
  const bottom=Math.min(...terrain)-1.2;
  const isAirfield=Object.hasOwn(AIRFIELD,id);
  const wall=AIRFIELD[id]?.[0]??PALE_WALLS[Math.abs(id)%PALE_WALLS.length];
  const roof=AIRFIELD[id]?.[1]??DARK_ROOFS[Math.abs(Math.floor(id/7))%DARK_ROOFS.length];
  const edge0=polygon[0].distanceTo(polygon[1]),edge1=ring.length===4?polygon[1].distanceTo(polygon[2]):0;
  const rectangular=ring.length===4&&Math.min(edge0,edge1)>3&&Math.abs(polygon[1].clone().sub(polygon[0]).dot(polygon[2].clone().sub(polygon[1]))/(edge0*edge1))<.2;
  const rise=rectangular&&!isAirfield&&kind!=='garage'&&kind!=='garages'&&kind!=='shed'
   ?clamp(Math.min(edge0,edge1)*.19,.8,3.3):0;
  const eave=Math.max(Math.max(...terrain)+1,base+height-rise);
  const top=polygon.map(p=>new THREE.Vector3(p.x,eave,p.y));
  for(let i=0;i<ring.length;i++){
   const j=(i+1)%ring.length,a=new THREE.Vector3(top[i].x,bottom,top[i].z),b=new THREE.Vector3(top[j].x,bottom,top[j].z);
   if(area>0)roofQuad(a,b,top[j],top[i],wall);else roofQuad(b,a,top[i],top[j],wall);
  }
  if(rise){
   const shortFirst=edge0<edge1;
   const r0=shortFirst?top[0].clone().add(top[1]).multiplyScalar(.5):top[1].clone().add(top[2]).multiplyScalar(.5);
   const r1=shortFirst?top[2].clone().add(top[3]).multiplyScalar(.5):top[3].clone().add(top[0]).multiplyScalar(.5);
   r0.y+=rise;r1.y+=rise;
   const faces=shortFirst?[[top[1],top[2],r1,r0],[top[3],top[0],r0,r1]]:[[top[0],top[1],r0,r1],[top[2],top[3],r1,r0]];
   for(const [a,b,c,d] of faces){const n=b.clone().sub(a).cross(c.clone().sub(a));if(n.y<0)roofQuad(a,d,c,b,roof);else roofQuad(a,b,c,d,roof)}
   const gables=shortFirst?[[top[0],top[1],r0],[top[2],top[3],r1]]:[[top[1],top[2],r0],[top[3],top[0],r1]];
   for(const [a,b,c] of gables){if(area>0)triangle(a,b,c,wall);else triangle(b,a,c,wall)}
  }else{
   const triangles=THREE.ShapeUtils.triangulateShape(polygon,[]);
   for(const [i,j,k] of triangles){const a=top[i],b=top[j],c=top[k],normal=b.clone().sub(a).cross(c.clone().sub(a));if(normal.y<0)triangle(a,c,b,roof);else triangle(a,b,c,roof)}
  }
 }
 function update(){
  if(built||disposed||!isReady())return;built=true;
  for(const building of data.buildings)addBuilding(building);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeBoundingSphere();
  mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91,metalness:0,side:THREE.FrontSide}));
  mesh.name='SCHANIS_OSM_BUILDING_MESH';mesh.receiveShadow=true;root.add(mesh);
  onCounts?.({buildings:data.buildings.length,roads:0,cars:0,visibleCars:0});
  positions.length=colors.length=normals.length=0;
 }
 function dispose(){disposed=true;scene.remove(root);mesh?.geometry.dispose();mesh?.material.dispose()}
 return {root,update,dispose};
}
