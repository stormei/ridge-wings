import {bridgeEnds,replacementIds} from './bjorli/secondary-landmarks.js';
import {createGroundChangeTracker} from './bjorli/bjorli-ground-changes.js';
import {roadsEnabled,roadNetwork} from './norwegian-roads.js';
import {roadTraffic} from './road-traffic.js';
import {localHomes} from './bjorli/local-homes.js';
import {norwegianEnabled,norwegianMaterial,norwegianGeometry} from './norwegian-architecture.js';
// Camera-relative residency, ENLB east/south metres. A feature belongs to
// exactly one tile, even when its footprint crosses a grid line.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createVegetationExclusionIndex} from './vegetation/habitat.js';
import {sampleLodSurfaceHeight} from './terrain/terrain-clipmap.js';
import {createDrapedRoadGeometry} from './scenery-surfaces.js';
import {buildUrbanGeometry} from './urban-building-geometry.js';
import {roadCrossSection} from './bjorli/bjorli-settlement.js';
import {urbanRoofColour,urbanSlateRoof} from './molde/molde-urban.js';

const villageReplacements=new Set([
 'ENLB-0','231250601', // Bjorliheimen also appears in the regional tiles
 'ENLB-1','ENLB-1890', // YX shop and pumps
 'ENLB-1381','ENLB-1384', // chairlift stations
 'ENLB-206','ENLB-2','557722784','288308983','304575435'
]);
const span=2000;
const key=(x,z)=>x+'_'+z;
export function nearbyTiles(x,z,tiles){
 const ix=Math.floor(x/span),iz=Math.floor(z/span),list=[];
 for(let i=ix-2;i<=ix+2;i++)for(let j=iz-2;j<=iz+2;j++){
  const id=key(i,j);
  if(Object.hasOwn(tiles,id))list.push({id,d:Math.hypot((i+.5)*span-x,(j+.5)*span-z)});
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
 return {...data,mask,parts:[],ranges:[],meshes:[]};
}

// Reuse the urban generator's floor and bay coordinates. A shared linear
// mask provides window recesses and timber siding without extra meshes.
function facadeMask(){
 const size=128,bytes=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=Math.abs(x-63.5),v=Math.abs(y-63.5);
  const value=u<23&&v<29?(u>20||v>26||u<1?222:44):x%6===0?170:212;
  bytes.set([value,value,value,255],(y*size+x)*4);
 }
 const map=new THREE.DataTexture(bytes,size,size);
 map.name='Regional wall bays';
 map.wrapS=map.wrapT=THREE.RepeatWrapping;
 map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;
 map.magFilter=THREE.LinearFilter;map.needsUpdate=true;
 return map;
}

export function createRegionalSettlement({scene,landmarks=false,includeLocal=false,site,rings,revision,onChange,onStats,modernRoads=includeLocal&&roadsEnabled(),load=read.bind(null,modernRoads?'/scenery/m25/':'/scenery/m23/')}){
 const group=new THREE.Group();
 group.name='ENLB_REGIONAL_SETTLEMENT';
 scene.add(group);
 const m24=norwegianEnabled();
 const locals=m24&&includeLocal?localHomes(span,true):new Map();
 const walls=m24?norwegianMaterial():new THREE.MeshStandardMaterial({vertexColors:true,color:0xbab4ad,roughness:.9,map:facadeMask()});
 const traffic=modernRoads?roadTraffic(scene):null;
 const concrete=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82});
 const asphalt=modernRoads?new THREE.MeshStandardMaterial({roughness:.94,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}):new THREE.MeshStandardMaterial({color:0x97938a,map:roadCrossSection(),roughness:.97,transparent:true,
  depthWrite:false,opacity:.69,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-3});
 if(modernRoads)asphalt.userData.norwegianRoads=true;
 else asphalt.customProgramCacheKey=()=> 'regional-road-feather-v1';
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
 function add(tile,geometry,material,name){
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;mesh.receiveShadow=true;
  mesh.castShadow=material===walls;
  geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);tile.meshes.push(mesh);
  return mesh;
 }
 function align(tile,version){
  const {street,houses,ranges}=tile;
  if(tile.network){
   if(tile.roadRevision!==version)tile.network.align(height);
   tile.roadRevision=version;
  }
  else if(street){
   const g=street.geometry,p=g.attributes.position;
   let changed=false;
   for(let i=0;i<p.count;i++){
    const h=height(p.getX(i),p.getZ(i));
    if(h===null)continue;
    const y=Math.fround(h+.18);
    if(y!==p.getY(i)){p.setY(i,y);changed=true;}
   }
   if(changed){p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();}
  }
  if(houses){
   const g=houses.geometry,p=g.attributes.position;
   let changed=false;
   for(const range of ranges){
    const h=height(range.x,range.z);
    if(h===null||Math.abs(h-range.h)<.08)continue;
    for(let i=range.start;i<range.end;i++)p.setY(i,p.getY(i)+h-range.h);
    range.h=h;changed=true;
   }
   if(changed){p.needsUpdate=true;g.computeBoundingSphere();}
  }
  tile.version=version;
 }
 function build(tile,version){
  if(modernRoads&&tile.roads.length&&!tile.street){
   const network=tile.network=roadNetwork(tile.roads,landmarks?bridgeEnds:null);
   network.align(height);tile.roadRevision=version;
   tile.street=add(tile,network.surface,asphalt,'REGIONAL_ROADS');
   if(network.structures)add(tile,network.structures,concrete,'REGIONAL_BRIDGES');
  }else if(tile.roads.length&&!tile.street){
   // U selects the Bjorli profile, V goes across the carriageway.
   const g=createDrapedRoadGeometry(tile.roads,(x,z)=>height(x,z)??0,6,
    (width,dirt)=>dirt ? .83 : width>=7 ? .16 : .5);
   g.deleteAttribute('color');
   tile.street=add(tile,g,asphalt,'REGIONAL_ROADS');
  }
  // Stage dense villages in small batches, then draw one mesh per tile.
  const end=Math.min(tile.buildings.length,tile.parts.length+24);
  while(tile.parts.length<end){
   const b=tile.buildings[tile.parts.length],h=height(b.x,b.z)??0;
   const g=m24?norwegianGeometry(b,site,h):buildUrbanGeometry(b,site,h,urbanRoofColour(b),urbanSlateRoof(b));
   if(!m24){
    // Extend the bottom edge below sloped lots without tilting the roof.
    const {position:p,uv,facadeDetail:face}=g.attributes;
    for(let i=0;i<p.count;i++){
     const wall=face.getZ(i)===1||face.getZ(i)===3;
     uv.setXY(i,wall?face.getX(i):.1,wall?face.getY(i):.1);
     if(Math.abs(p.getY(i)-(h-.3))<.001)p.setY(i,h-2.5);
    }
    g.deleteAttribute('roofDetail');g.deleteAttribute('facadeDetail');
   }
   const start=tile.ranges.at(-1)?.end??0;
   tile.ranges.push({x:b.x,z:b.z,h,start,end:start+g.attributes.position.count});
   tile.parts.push(g);
  }
  if(end!==tile.buildings.length)return;
  if(end){
   tile.houses=add(tile,mergeGeometries(tile.parts),walls,'REGIONAL_BUILDINGS');
   tile.parts.forEach(g=>g.dispose());tile.parts=[];
   group.userData.sceneryShadowRevision=++serial;
  }
  if(modernRoads){
   // Use the actual sampled extent, including distant bridge endpoints.
   const bounds=tile.bounds=new THREE.Box3();
   const point=new THREE.Vector3();
   if(tile.street)bounds.setFromBufferAttribute(tile.street.geometry.attributes.position);
   for(const road of tile.roads){
    const deck=road[11];
    if(deck){
     bounds.expandByPoint(point.set(deck[0],0,deck[1]));
     bounds.expandByPoint(point.set(deck[2],0,deck[3]));
    }
   }
   for(const {x,z} of tile.ranges)bounds.expandByPoint(point.set(x,0,z));
   bounds.expandByScalar(2);
  }
  tile.built=true;
  align(tile,version);
  report();
 }
 function drop(tile){
  masks.delete(tile.maskKey);
  tile.parts.forEach(g=>g.dispose());
  for(const mesh of tile.meshes){group.remove(mesh);mesh.geometry.dispose();}
  if(tile.houses)group.userData.sceneryShadowRevision=++serial;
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
 function update(viewer){
  const {x,z}=viewer;
  if(disposed)return;
  const now=performance.now();
  if(!index){
   if(!pending.size&&!(retry.get('')>now))void request('');
   return;
  }
  const next=key(Math.floor(x/span),Math.floor(z/span));
  if(next!==cell){
   cell=next;wanted=nearbyTiles(x,z,index);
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
   build(tile,version);return;
  }
  for(const [id,tile] of resident)if(tile.version!==version&&tile.built){
   align(tile,version);
   // Refresh older entries first even during continual morph revisions.
   resident.delete(id);resident.set(id,tile);
   break;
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
  resident.clear();group.removeFromParent();
  traffic?.dispose();
  for(const material of [walls,asphalt,concrete]){material.map?.dispose();material.dispose();}
 }
 return {update,isExcluded,dispose,modernRoads,localHomes:locals.size>0};
}
