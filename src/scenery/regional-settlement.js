import {createRoadside} from './roadside.js';
import {loadYards,yardEnabled} from './bjorli/yard-map.js';
import {yardEdges} from './bjorli/yard-edges.js';
import {replacementIds} from './bjorli/secondary-landmarks.js';
import {createGroundChangeTracker} from './bjorli/bjorli-ground-changes.js';
import {roadsEnabled} from './norwegian-roads.js';
import {roadTraffic} from './road-traffic.js';
import {localHomes} from './bjorli/local-homes.js';
// Camera-relative residency, ENLB east/south metres. A feature belongs to
// exactly one tile, even when its footprint crosses a grid line.
import {createRegionalRoads} from './regional-roads.js';
import {norwegianEnabled} from './norwegian-architecture.js';
import {regionalWalls,stageHouses} from './regional-buildings.js';
import {retireBuilding,BuildingBatch,alignBuildings} from './buildings.js';
import {createVegetationExclusionIndex} from './vegetation/habitat.js';
import {sampleLodSurfaceHeight} from './terrain/terrain-clipmap.js';

const villageReplacements=new Set([
 'ENLB-0','231250601', // Bjorliheimen also appears in the regional tiles
 'ENLB-1','ENLB-1890', // YX shop and pumps
 'ENLB-1381','ENLB-1384', // chairlift stations
 'ENLB-206','ENLB-2','557722784','288308983','304575435'
]);
const span=2000;
const key=(x,z)=>x+'_'+z;
export function nearbyTiles(x,z,tiles,lead){
 const ix=Math.floor(x/span),iz=Math.floor(z/span),list=[];
 for(let i=ix-2;i<=ix+2;i++)for(let j=iz-2;j<=iz+2;j++){
  const id=key(i,j);
  if(!Object.hasOwn(tiles,id))continue;
  const dx=(i+.5)*span-x,dz=(j+.5)*span-z;
  const d=Math.hypot(dx,dz);
  const priority=lead&&d>span?Math.max(span,d*.5+Math.hypot(dx-lead.x,dz-lead.z)*.5):d;
  list.push({id,d:priority});
 }
 return list.sort((a,b)=>a.d-b.d).map(t=>t.id);
}

async function read(root,file,signal){
 const response=await fetch(root+file,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
 if(!response.ok)throw Error('HTTP '+response.status);
 const bytes=new Uint8Array(await response.arrayBuffer());
 // Some static hosts already decompress .gz files during transfer.
 if(bytes[0]!==31||bytes[1]!==139)return JSON.parse(new TextDecoder().decode(bytes));
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

function prepare(data,site){
 const sx=111320*Math.cos(site.lat*Math.PI/180);
 const mask=createVegetationExclusionIndex({polygons:data.buildings.map(b=>b.p),
  segments:data.roads.map(([x,z,u,v,w])=>[x,z,u,v,w/2+1.5])});
 for(const b of data.buildings){
  const points=b.p;
  b.x=points.reduce((s,p)=>s+p[0],0)/points.length;
  b.z=points.reduce((s,p)=>s+p[1],0)/points.length;
  b.p=points.map(([x,z])=>[site.lon+x/sx,site.lat-z/111320]);
 }
 return {...data,mask,batch:new BuildingBatch(),ranges:[],meshes:[]};
}

export function createRegionalSettlement({scene,gravel,landmarks=false,includeLocal=false,site,rings,revision,onChange,onStats,modernRoads=includeLocal&&roadsEnabled(),load=read.bind(null,modernRoads?'/scenery/m25/':'/scenery/m23/')}){
 const roads=createRegionalRoads(scene,modernRoads,landmarks,height);
 const {group}=roads;
 const roadside=modernRoads?createRoadside(group,height,isExcluded,gravel):null;
 group.userData.sceneryShadowRevision=0;
 const m24=norwegianEnabled();
 const locals=m24&&includeLocal?localHomes(span,true):new Map();
 const yards=includeLocal&&modernRoads&&m24&&yardEnabled&&typeof window!=='undefined'?loadYards():null;
 const walls=regionalWalls(m24);
 const traffic=modernRoads?roadTraffic(scene):null;
 const resident=new Map(),pending=new Map(),retry=new Map();
 // Numeric keys avoid allocating strings in the vegetation candidate loop.
 const masks=new Map();
 const stats={loads:0,failed:0,evicted:0,skippedAlignments:0};
 const changedArea=createGroundChangeTracker(rings);
 let priorRevision;
 let remote,index,wanted=[],cell,disposed=false,dirty=false,serial=0;
 function height(x,z){
  for(const ring of rings){
   if(!ring.mesh?.visible)continue;
   const h=sampleLodSurfaceHeight(ring,x,z);
   if(Number.isFinite(h))return h;
  }
  return null;
 }
 function align(tile,version){
  roads.align(tile,version);
  if(tile.edges&&alignBuildings(tile.edges.geometry,tile.edges.ranges,height,.07))
   group.userData.sceneryShadowRevision=++serial;
  if(tile.houses&&alignBuildings(tile.houses.geometry,tile.ranges,height,.08))
   group.userData.sceneryShadowRevision=++serial;
  tile.version=version;
 }
 function build(tile,version){
  roads.build(tile,version);
  if(!stageHouses(tile,group,site,height,walls))return;
  if(tile.houses)group.userData.sceneryShadowRevision=++serial;
  if(modernRoads){
   if(tile.yardData){
    tile.edges=yardEdges(tile.yardData,tile.id,height,span);
    if(tile.edges){
     roads.addYard(tile,tile.edges.geometry);
     group.userData.sceneryShadowRevision=++serial;
    }
    tile.yardData=null;
   }
   const min={x:Infinity,z:Infinity},max={x:-Infinity,z:-Infinity};
   function include(x,z){
    min.x=Math.min(min.x,x-2);min.z=Math.min(min.z,z-2);
    max.x=Math.max(max.x,x+2);max.z=Math.max(max.z,z+2);
   }
   const p=tile.street?.geometry.attributes.position;
   for(let i=0;i<p?.count;i++)include(p.getX(i),p.getZ(i));
   for(const road of tile.roads){
    const deck=road[11];
    if(deck){include(deck[0],deck[1]);include(deck[2],deck[3]);}
   }
   for(const {x,z} of tile.ranges)include(x,z);
   for(const {x,z} of tile.edges?.ranges??[]){include(x-10,z-10);include(x+10,z+10);}
   tile.bounds={min,max};
  }
  tile.built=true;
  align(tile,version);
  report();
 }
 function drop(tile){
  masks.delete(tile.maskKey);
  if(tile.houses)retireBuilding(tile.houses);
  roads.drop(tile);
  if(tile.houses||tile.edges)group.userData.sceneryShadowRevision=++serial;
  stats.evicted++;
 }
 function report(){
  if(!onStats||disposed)return;
  let buildings=0,roads=0,ready=0,bridgeSegments=0;
  for(const t of resident.values()){
   if(t.built)ready++;
   bridgeSegments+=t.network?.bridges??0;
   if(t.houses)buildings+=t.buildings.length;
   if(t.street)roads+=t.roads.length;
  }
  onStats({...stats,bridgeSegments,buildings,roads,ready,resident:resident.size,pending:pending.size,wanted:wanted.length});
 }
 async function request(id){
  const controller=new AbortController();
  pending.set(id,controller);
  try{
   const data=id&&!Object.hasOwn(remote,id)?{roads:[],buildings:[]}:
    await load(id?id+'.json.gz':'manifest.json',controller.signal);
   if(controller.signal.aborted||disposed)return;
   if(!id){
    remote=data.tiles;
    index={...remote};
    for(const k of locals.keys())index[k]??={};
   }
   else if(wanted.includes(id)){
    // prepare converts the footprint to degrees. Never mutate the cached
    // local rectangles, which must survive an eviction and a return flight.
    if(locals.has(id))data.buildings.push(...locals.get(id).map(b=>({...b})));
    if(landmarks)data.buildings=data.buildings.filter(b=>!replacementIds.has(String(b.id))&&!villageReplacements.has(String(b.id)));
    const tile=prepare(data,site);
    const [i,j]=id.split('_').map(Number);
    if(yards&&i>=-3&&i<=2&&j>=-3&&j<=2){
     tile.id=id;tile.yardData=await yards;
     if(controller.signal.aborted||disposed||!wanted.includes(id))return;
    }
    tile.maskKey=i+j*65536;
    masks.set(tile.maskKey,tile.mask);
    resident.set(id,tile);stats.loads++;dirty=true;
   }
   retry.delete(id);
  }catch(error){
   if(!controller.signal.aborted){
    stats.failed++;retry.set(id,performance.now()+5000);
    console.warn('Regional scenery unavailable',id,error);
   }
  }finally{pending.delete(id);report();}
 }
 let lastReport=0;
 function update(viewer,world,sx=1){
  const {x,z}=viewer;
  if(disposed)return;
  const now=performance.now();
  if(!index){
   if(!pending.size&&!(retry.get('')>now))void request('');
   return;
  }
  const next=key(Math.floor(x/span),Math.floor(z/span));
  if(next!==cell){
   const lead=world?.track.near;
   cell=next;wanted=nearbyTiles(x,z,index,lead&&{x:lead.x/sx,z:lead.z});
   for(const [id,c] of pending)if(!wanted.includes(id))c.abort();
   for(const [id,tile] of resident)if(!wanted.includes(id)){
    drop(tile);resident.delete(id);
   }
   report();
  }
  for(const id of wanted){
   if(pending.size>=3)break;
   if(!resident.has(id)&&!pending.has(id)&&!(retry.get(id)>now))void request(id);
  }
  if(traffic){
   stats.cars=traffic.update(resident.values(),viewer,now*.001);
   if(now-lastReport>500){lastReport=now;report();}
  }
  if(dirty&&!pending.size){dirty=false;onChange?.();}
  if(!resident.size||height(x,z)===null)return;
  const version=revision();
  if(modernRoads&&version!==priorRevision){
   const affected=changedArea();
   for(const tile of resident.values()){
    if(!tile.built||tile.version!==priorRevision)continue;
    const {min,max}=tile.bounds;
    if(affected(min.x,min.z,max.x,max.z))continue;
    tile.version=tile.roadRevision=version;
    stats.skippedAlignments++;
   }
   priorRevision=version;
  }
  // After a camera jump, wait for a ring covering the new cell.
  for(const id of wanted){
   const tile=resident.get(id);
   if(!tile||tile.built)continue;
   const [i,j]=id.split('_').map(Number);
   if(height(i*span-100,j*span-100)===null||height((i+1)*span+100,(j+1)*span+100)===null)continue;
   if(world)world.run('settlement',()=>build(tile,version),Math.hypot((i+.5)*span-x,(j+.5)*span-z)<span);
   else build(tile,version);
   return;
  }
  for(const [id,tile] of resident)if(tile.version!==version&&tile.built){
   align(tile,version);
   // Refresh older entries first even during continual morph revisions.
   resident.delete(id);resident.set(id,tile);
   return;
  }
  if(roadside){
   const near=rings.find(r=>r.name==='near');
   roadside.update(resident.values(),viewer,(near?.mesh?.geometry?.attributes?.position?.version??0)+'/'+stats.loads+'/'+stats.evicted);
  }
 }
 function isExcluded(x,z){
  const i=Math.floor(x/span),j=Math.floor(z/span);
  if(masks.get(i+j*65536)?.(x,z))return true;
  // Test adjoining owners only near a tile boundary.
  const edge=250;
  const dx=x-i*span,dz=z-j*span;
  if(dx>edge&&dx<span-edge&&dz>edge&&dz<span-edge)return false;
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)
   if(masks.get(a+b*65536)?.(x,z))return true;
  return false;
 }
 function dispose(){
  disposed=true;
  for(const c of pending.values())c.abort();
  for(const tile of resident.values())drop(tile);
  resident.clear();roadside?.dispose();roads.dispose();
  traffic?.dispose();
  walls.map?.dispose();walls.dispose();
 }
 return {update,isExcluded,dispose,modernRoads,localHomes:locals.size>0};
}
