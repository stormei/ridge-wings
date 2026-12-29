import {replacementIds} from '../bjorli/secondary-landmarks.js';
import {roadsEnabled} from '../norwegian-roads.js';
import {createTownTransport} from './andalsnes-transport.js';
import {createRivers} from '../water/river-water.js';
import {createTownBuildings,offset} from './andalsnes-buildings.js';
export {andalsnesGeometry} from './andalsnes-buildings.js';

export const ANDALSNES={lat:62.566,lon:7.69};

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
  cells=createTownBuildings(scene,site,sampleHeight,data.buildings,models);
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
