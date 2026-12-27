import {replacementIds} from '../bjorli/secondary-landmarks.js';
import {roadsEnabled} from '../norwegian-roads.js';
import {norwegianGeometry,norwegianEnabled,norwegianMaterial} from '../norwegian-architecture.js';
import {createTownTransport} from './andalsnes-transport.js';
import {createRivers} from '../water/river-water.js';
import * as THREE from 'three';
import {createUrbanCells,urbanRoofColour,urbanSlateRoof} from '../molde/molde-urban.js';
import {buildUrbanGeometry} from '../urban-building-geometry.js';

export const ANDALSNES={lat:62.566,lon:7.69};
function offset(site,lon,lat){
 return {x:(lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),z:(site.lat-lat)*111320};
}

export function mappedRaumaReaches(banks,site){
 return banks.reaches.map((reach,index)=>({
   id:'rauma-'+index,mappedBanks:true,points:reach.map(([lon,lat,left,right,dx,dz])=>{
    const {x,z}=offset(site,lon,lat);return [x,z,left,right,dx,dz];
   })
  }));
}

// An inbound Arcus starts over the water with the town ahead on the right.
export function andalsnesArrival(site){
 return {...offset(site,7.673,62.572),y:450-site.elevationM,headingDeg:125};
}

export function andalsnesGeometry(b,site,height,models){
 const asset=models[b.id];
 if(!asset)return buildUrbanGeometry(b,site,height,urbanRoofColour(b),urbanSlateRoof(b));
 const lon=b.p.reduce((v,p)=>v+p[0],0)/b.p.length;
 const lat=b.p.reduce((v,p)=>v+p[1],0)/b.p.length;
 const origin=offset(site,lon,lat);
 const vertices=asset.v.map(([x,north,z])=>new THREE.Vector3(x,z,-north));
 const colors=asset.colors.map(hex=>new THREE.Color('#'+hex));
 const xyz=[],rgb=[];
 for(const [ia,ib,ic,material] of asset.tri){
  const a=vertices[ia],b=vertices[ib],c=vertices[ic];
  const normal=new THREE.Vector3().subVectors(b,a).cross(new THREE.Vector3().subVectors(c,a));
  // Blender panel windings vary between opposite sides of the envelope.
  const facing=Math.abs(normal.y)>.05*normal.length()?normal.y:normal.x*(a.x+b.x+c.x)+normal.z*(a.z+b.z+c.z);
  for(const p of facing<0?[a,c,b]:[a,b,c]){
   xyz.push(origin.x+p.x,height+p.y,origin.z+p.z);
   colors[material].toArray(rgb,rgb.length);
  }
 }
 const g=new THREE.BufferGeometry(),n=xyz.length/3;
 g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
 g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
 for(const [name,size] of [['uv',2],['roofDetail',3],['facadeDetail',4]]){
  g.setAttribute(name,new THREE.BufferAttribute(new Float32Array(n*size),size));
 }
 g.computeVertexNormals();return g;
}

export function createAndalsnesScenery(scene,site,sampleHeight,sunDirection,landmarks=false){
 const center=offset(site,ANDALSNES.lon,ANDALSNES.lat);
 let transport=null,water=null,cells=null,pending=false,nextAttempt=0,disposed=false;
 async function load(){
  const read=async file=>{
   const response=await fetch('/scenery/andalsnes/'+file);
   if(!response.ok)throw new Error(file+' '+response.status);
   return response.json();
  };
  const [data,models,banks,routes,cabin]=await Promise.all([read('buildings.json'),read('landmark-meshes.json'),read('rauma-river.json'),read('transport.json'),read('cabin.json')]);
  if(disposed)return;
  const rivers=mappedRaumaReaches(banks,site);
  if(site.icao==='ENLB'&&roadsEnabled()){
   routes.bridges=routes.bridges.filter(b=>['rail','footway','steps','path','via_ferrata'].includes(b.kind));
  }
  if(landmarks){
   data.buildings=data.buildings.filter(b=>!replacementIds.has(String(b.id))&&Number(b.id)!==1081234408);
   // Kartverket alpine grid under the three surveyed cable anchors.
   routes.gondolaGroundMsl=[2.4,590.6,686.3];
  }
  transport=createTownTransport(scene,site,sampleHeight,routes,cabin);
  water=createRivers({scene,rivers,sampleHeight,sunDirection,isReady:()=>true});
  const m24=site.icao==='ENLB'&&norwegianEnabled();
  cells=createUrbanCells(scene,site,sampleHeight,data.buildings,
      (b,site,height)=>m24&&!models[b.id]?norwegianGeometry(b,site,height):andalsnesGeometry(b,site,height,models),
   'Åndalsnes',undefined,m24?norwegianMaterial():undefined);
 }
 return {
  update(time,camera){
   if(disposed)return;
   const distance=Math.hypot(camera.x-center.x,camera.z-center.z);
   if(distance>15000){if(cells){cells.dispose();cells=null;water.dispose();water=null;transport.dispose();transport=null;}return;}
   if(cells){cells.update(time,camera);water.update(camera,time);transport.update(time);return;}
   if(!pending&&time>=nextAttempt){
    pending=true;nextAttempt=time+15;
    load().catch(error=>console.warn('Åndalsnes scenery unavailable',error)).finally(()=>{pending=false;});
   }
  },
  dispose(){disposed=true;cells?.dispose();transport?.dispose();water?.dispose();cells=null;water=null;}
 };
}
