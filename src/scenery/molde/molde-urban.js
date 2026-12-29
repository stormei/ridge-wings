import {BuildingBatch,alignBuildings,attachBuilding,retireBuilding,paint} from '../buildings.js';
import {groundStyle} from '../airfield/ground.js';
import data from '../../../public/scenery/molde/urban-buildings.json' with {type:'json'};
import airportAdditions from '../../../public/scenery/molde/airport-additions.json' with {type:'json'};
import {overlandGeometry} from '../terrain/overland-geometry.js';
import surfaceHeights from './molde-surface-heights.json' with {type:'json'};
import {buildUrbanGeometry} from '../urban-building-geometry.js';

const validColour=c=>typeof c==='string'&&(/^#[0-9a-f]{6}$/i.test(c)||['white','grey','gray','red','brown','black','beige'].includes(c));
export function urbanSlateRoof(b){
 if(!b.home||b.roof!=='gabled'||validColour(b.roofColour))return false;
 const c=urbanRoofColour(b); // Preserve red tile roofs and mapped colours.
 return c.r<c.g*1.08&&((Math.imul(b.id,2654435761)>>>0)%100)<45;
}
export function finishUrbanRoofs(material,roofLayers){
 material.userData.urban=true;
 material.userData.roofLayers=roofLayers?.layers;
 return material;
}
// Estimated roof colours only. Hash IDs so neighbouring sequential OSM IDs do
// not produce repeating stripes; the same building keeps its colour on reload.
export function urbanRoofColour(b){
 if(validColour(b.roofColour))return paint(b.roofColour);
 let hash=2166136261;
 for(const c of String(b.id))hash=Math.imul(hash^c.charCodeAt(0),16777619);
 hash^=hash>>>16;hash=Math.imul(hash,0x7feb352d);hash^=hash>>>15;
 const pick=(hash>>>0)%100,variant=((hash>>>8)>>>0)%3;
 const reds=[0x984b3b,0xa85a43,0x864437];
 const greys=[0x64696b,0x777b7c,0x858783];
 const charcoal=[0x34383b,0x414447,0x4c5052];
 // Warm tiles among homes; larger commercial roofs stay grey/charcoal.
 const palette=b.home&&pick<38?reds:pick<(b.home?75:70)?greys:charcoal;
 return paint(palette[variant]);
}

export function urbanGeometry(b,site,height=0,batch){
 const block=overlandGeometry(b.id,site,height,batch);
 if(block)return block;
 const measured=surfaceHeights[b.id];
 const building=b.estimated && measured ? {...b,h:measured,estimated:false} : b;
 return buildUrbanGeometry(building,site,height,urbanRoofColour(b),urbanSlateRoof(b),null,batch);
}

// Low-detail coverage is intentionally separate from the authored landmarks.
// One draw per spatial cell, bounded work per update and distance-based residency.
export function createMoldeUrban(scene,site,sampleHeight,roofLayers,preview){
 const airportIds=new Set(airportAdditions.buildings.map(b=>b.id));
 const buildings=data.buildings.filter(b=>!airportIds.has(b.id));
 if(!preview)return createUrbanCells(scene,site,sampleHeight,buildings,urbanGeometry,'Molde',roofLayers);
 const existingIds=new Set([...airportIds,...buildings.map(b=>b.id)]);
 buildings.push(...preview.buildings.filter(b=>!existingIds.has(b.id)));
 const geometry=(b,site,height,batch)=>b.observedRoof?
  preview.observedRoofGeometry(b,site,height,urbanRoofColour(b),batch):urbanGeometry(b,site,height,batch);
 return createUrbanCells(scene,site,sampleHeight,buildings,geometry,'Molde',roofLayers);
}

export function createUrbanCells(scene,site,sampleHeight,buildings,geometryForBuilding,name,roofLayers,overrideMaterial){
 const sx=111320*Math.cos(site.lat*Math.PI/180),cells=new Map();
 for(const b of buildings){
  const x=b.p.reduce((s,p)=>s+(p[0]-site.lon)*sx,0)/b.p.length,z=b.p.reduce((s,p)=>s+(site.lat-p[1])*111320,0)/b.p.length;
  const key=`${Math.floor(x/350)},${Math.floor(z/350)}`;
  if(!cells.has(key))cells.set(key,{x:Math.floor(x/350)*350+175,z:Math.floor(z/350)*350+175,items:[],mesh:null,next:0});
  cells.get(key).items.push({b,x,z,height:null});
 }
 const material=overrideMaterial??finishUrbanRoofs(groundStyle({vertexColors:true,roughness:.88,metalness:0}),roofLayers);let disposed=false;
 return {update(time,camera){
  if(disposed||!camera)return;
  let candidate=null,best=Infinity;
  for(const cell of cells.values()){
   const d=Math.hypot(cell.x-camera.x,cell.z-camera.z);
   if(d>8000){if(cell.mesh){retireBuilding(cell.mesh);cell.mesh=null;}continue;}
   if(cell.mesh){cell.mesh.visible=d<7000;cell.mesh.castShadow=d<1800;}
   if(d<7000&&time>=cell.next){const score=d+(cell.mesh?9000:0);if(score<best){best=score;candidate=cell;}}
  }
  if(!candidate)return;const cell=candidate;cell.next=time+20;
  let rebuild=!cell.mesh;
  for(const item of cell.items){
   const h=sampleHeight(item.x,item.z);
   if(!Number.isFinite(h))continue;
   if(item.height===null)rebuild=true;
   if(item.height===null||Math.abs(item.height-h)>.5)item.height=h;
  }
  if(!rebuild){
   alignBuildings(cell.mesh.geometry,cell.ranges,(_,__,range)=>range.item.height,.5);
   return;
  }
  const batch=new BuildingBatch();
  cell.ranges=[];
  for(const item of cell.items){
   if(item.height===null)continue;
   const start=batch.count;
   geometryForBuilding(item.b,site,item.height,batch);
   cell.ranges.push({item,h:item.height,start,end:batch.count});
  }
  if(!batch.count){cell.next=time+2;return;}
  if(cell.mesh)retireBuilding(cell.mesh);
  cell.mesh=attachBuilding(scene,name+' generic urban cell',batch.finish(),material);
  cell.mesh.castShadow=best<1800;
 },dispose(){
  disposed=true;
  for(const c of cells.values())if(c.mesh)retireBuilding(c.mesh);
  cells.clear();material.dispose();
 },count:buildings.length};
}
