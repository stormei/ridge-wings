import {createRapids} from '../bjorli/rapids-stream.js';
import {channelAt} from '../bjorli/m16-channel.js';
import {reachIds} from '../bjorli/m16-spine.js';
import {excluded as protectedGround} from '../bjorli/bjorli-river.js';
import {scenery17} from './scenery17.js';
import {nearWindow,shoreWindow} from './regional-shore.js';
import {BufferGeometry,BufferAttribute,Mesh,Group,Vector3,Box3} from 'three';
import {waterRuns} from '../bjorli/bjorli-water-runs.js';
import {createHydroStream} from './hydro-stream.js';
import {lakeLevel,insideChannel} from './hydro-tile.js';
import {riverGeometry,createRiverMaterial,fitWideChannel} from './river-water.js';
import {sampleLodSurfaceHeight} from '../terrain/terrain-clipmap.js';

const base='/scenery/m14/';
async function read(file,signal){
 const r=await fetch(base+file,{signal});
 if(!r.ok)throw Error(file+' HTTP '+r.status);
 return r;
}

// The local 4 m mask has better bank detail than an inferred stream width.
export function localChannelMask(){
 const wet=new Uint8Array(800*800);
 for(let i=0;i<waterRuns.length;i+=3){
  const row=800*waterRuns[i];
  wet.fill(1,row+waterRuns[i+1],row+waterRuns[i+2]);
 }
 return (x,z)=>Math.max(Math.abs(x),Math.abs(z))<1600&&
  wet[Math.floor((z+1600)/4)*800+Math.floor((x+1600)/4)]===1;
}

// A single isolated wet pixel has no M13 triangles. Require a wet
// 2x2 neighbourhood around at least one corner before yielding to M13.
export function localWaterPriority(wet,x,z){
 if(Math.max(Math.abs(x),Math.abs(z))>=1590)return false;
 if(protectedGround(x,z))return true;
 const u=Math.floor(x/4)*4+2,v=Math.floor(z/4)*4+2;
 if(protectedGround(u,v))return true;
 const occupied=(a,b)=>wet(a,b)&&!protectedGround(a,b);
 if(!occupied(u,v))return false;
 for(const dx of [-4,4])for(const dz of [-4,4]){
  if(occupied(u+dx,v)&&occupied(u,v+dz)&&occupied(u+dx,v+dz)&&
     !protectedGround(u+dx/2,v+dz/2))return true;
 }
 return false;
}

// Keep the regional strip out of the primary lake and the M13 channel.
export function trimChannel(geometry,exclude,feather=false){
 const position=geometry.attributes.position,indices=geometry.index.array;
 // Mark both rows of every removed quad. Shared edges then fade to
 // transparent over the neighbouring row. Isolated one-quad slivers
 // between two cuts vanish, while true reach ends stay connected.
 let ends;
 let end=0;
 for(let k=0;k<indices.length;k+=6){
  const i=indices[k];
  const x=(position.getX(i)+position.getX(i+1)+position.getX(i+2)+position.getX(i+3))*.25;
  const z=(position.getZ(i)+position.getZ(i+1)+position.getZ(i+2)+position.getZ(i+3))*.25;
  if(exclude(x,z)){
   if(feather){
    ends??=new Float32Array(position.count).fill(1);
    ends.fill(0,i,i+4);
   }
   continue;
  }
  indices.copyWithin(end,k,k+6);end+=6;
 }
 if(ends)geometry.setAttribute('reachEnd',new BufferAttribute(ends,1));
 geometry.setIndex(new BufferAttribute(indices.slice(0,end),1));
 return end;
}

// ELVIS rows are paired left/right and ordered downstream. Retain the
// final current over mapped sea for up to one channel width. Do not snap
// inland vertices to sea level or overwrite a trimmed lake/river joint.
export function fadeEstuary(geometry,coast,origin){
 const {position,uv,channelWidth}=geometry.attributes;
 let opacity=geometry.attributes.reachEnd,start=null,mouth=null;
 let land=false;
 for(let i=0;i<position.count;i+=2){
  const x=(position.getX(i)+position.getX(i+1))*.5;
  const z=(position.getZ(i)+position.getZ(i+1))*.5;
  if(!coast.isSea(x,z)){start=null;land=true;continue;}
  const station=uv.getY(i);
  start??=station;
  const width=Math.max(12,Math.min(60,channelWidth.getX(i)));
  if(!mouth&&land&&channelWidth.getX(i)>=10){
   // Average over the downstream bend, not just the final 6 m segment.
   const end=Math.min(position.count-2,i+36);
   const dx=(position.getX(end)+position.getX(end+1))*.5-x;
   const dz=(position.getZ(end)+position.getZ(end+1))*.5-z;
   const length=Math.hypot(dx,dz);
   if(length>=12)mouth={x,z,dx:width*dx/length,dz:width*dz/length,width};
  }
  const t=Math.min(1,(station-start)/width);
  if(!opacity){
   opacity=new BufferAttribute(new Float32Array(position.count).fill(1),1);
   geometry.setAttribute('reachEnd',opacity);
  }
  for(const j of [i,i+1]){
   opacity.setX(j,Math.min(opacity.getX(j),1-t));
   position.setY(j,.04-origin+.08*(1-t));
  }
 }
 if(opacity)geometry.computeBoundingSphere();
 return mouth;
}

// Large meanders can surround the eye while the channel itself is far
// away. Rank actual segments and reserve distance for broad valley rivers.
export function channelPriority(r,x,z){
 let nearest=Infinity;
 for(let i=1;i<r.points.length;i++){
  const [a,b]=r.points[i-1],[u,v]=r.points[i];
  const dx=u-a,dz=v-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
  nearest=Math.min(nearest,(a+t*dx-x)**2+(b+t*dz-z)**2);
 }
 if(nearest>=6000**2)return Infinity;
 return nearest/Math.max(1,Math.min(16,r.width/3));
}

// Only indexed, wet cross sections can admit a detail job.
export function rapidBounds(g,origin){
 const indices=g.index.array;
 if(!indices.length)return null;
 const {position,riverSlope,channelWidth,reachEnd}=g.attributes;
 const cells=indices[2]-indices[0]-1;
 const bounds=new Box3(),point=new Vector3(),parts=[];
 let last=-1,part;
 for(let i=0;i<indices.length;i+=6*cells){
  for(let k=0;k<=2;k+=2){
   const j=indices[i+k];
   if(j===last)continue;
   last=j;
   const mid=j+Math.floor(cells/2);
   if(riverSlope.array[j]<=.012||channelWidth.array[j]<1.6||reachEnd?.array[mid]<=0)continue;
   point.fromBufferAttribute(position,mid);
   if(point.y+origin<=.2||point.x**2+point.z**2>105000**2)continue;
   if(!part||j-part.start>24*(cells+1)){
    part={start:j,box:new Box3()};parts.push(part);
   }
   part.box.expandByPoint(point.fromBufferAttribute(position,j));
   part.box.expandByPoint(point.fromBufferAttribute(position,j+cells));
   bounds.expandByPoint(point.fromBufferAttribute(position,j));
   bounds.expandByPoint(point.fromBufferAttribute(position,j+cells));
  }
 }
 if(bounds.isEmpty())return null;
 if(parts.length===1)return bounds;
 return {distanceToPoint(eye){
  const d=bounds.distanceToPoint(eye);
  if(d>535)return d;
  let best=Infinity;
  for(const {box} of parts)best=Math.min(best,box.distanceToPoint(eye));
  return best;
 }};
}

export function createRegionalHydro({scene,scenery26=false,coast=null,mappedRiver=false,lakeMaterial,sunDirection,origin,rings,revision,sampleHeight,primary,localChannels,onMaskReady}){
 const nearWet=localChannelMask();
 const missed=new Set();
 const localWet=(x,z)=>{
  const id=Math.floor(x/20000)+'_'+Math.floor(z/20000);
  if(!tiles.has(id)&&missed.size<18)missed.add(id);
  return (mappedRiver?channelAt(x,z)?.bank>=0:nearWet(x,z))||insideChannel(tiles,x,z);
 };
 const root=new Group(),masks=new Map(),lakes=new Map(),channels=new Map(),tiles=new Map(),jobs=new Map();
 root.name='Norwegian inland waters';scene.add(root);
 const riverMaterial=createRiverMaterial(sunDirection);
 riverMaterial.userData.elvis=true;
 const shoreEnabled=new URLSearchParams(globalThis.location?.search).get('scenery15')!=='0';
 const detailEnabled=shoreEnabled&&scenery17()&&!!sampleHeight;
 const state={current:true,reflected:false,sunDirection,eye:new Vector3(),time:0};
 const rapids=scenery26&&detailEnabled&&typeof Worker!=='undefined'&&new URLSearchParams(globalThis.location?.search).get('rapids')!=='0'
  ?createRapids(root,state,origin,true):null;
 let shoreKey='',shorePending=false,lastX=Infinity,lastZ=Infinity;
 const controller=new AbortController();
 let worker,stream,stopped=false,sequence=0,version=0,next=0,lastRevision='',candidate=[],position={x:0,z:0};
 const stats={version,skipped:0,lakes:0,channels:0,shoreUpdates:0,shoreFailures:0};
 function requestShore(viewer){
  if(!shoreEnabled||!worker||shorePending)return;
  const shore=shoreWindow(viewer,masks,detailEnabled?128:512);
  // Revisit the slope proxy when a newly streamed DEM replaces fallback heights.
  if(detailEnabled)shore.key+='@'+revision();
  if(shore.key===shoreKey)return;
  if(detailEnabled)shore.near=nearWindow(shore,lakes,sampleHeight);
  shorePending=true;
  worker.postMessage({id:'shore',shore});
 }
 function prepare(bytes,id){
  if(!worker){
   worker=new Worker(new URL('./hydro-worker.js',import.meta.url),{type:'module'});
   worker.onmessage=({data:{id,tile,error,shore}})=>{
    if(stopped)return;
    if(id==='shore'){
     shorePending=false;
     if(error){stats.shoreFailures++;return;}
     shoreKey=shore.key;
     lakeMaterial.userData.regionalShore={...shore,revision:++stats.shoreUpdates};
     return;
    }
    const job=jobs.get(id);jobs.delete(id);
    if(error)job.reject(Error(error));else job.resolve(tile);
   };
   worker.onerror=worker.onmessageerror=()=>{
    worker.terminate();worker=null;shorePending=false;
    for(const job of jobs.values())job.reject(Error('Hydrography worker failed'));
    jobs.clear();
   };
  }
  return new Promise((resolve,reject)=>{
   jobs.set(id,{resolve,reject});worker.postMessage({id,bytes,span:20000,detailEnabled,scenery26},[bytes]);
  });
 }
 function add(tile,id){
  const keys=[];
  for(const {key,positions,indices} of tile.meshes){
   keys.push(key);
   if(lakes.has(key)){lakes.get(key).refs++;continue;}
   const geo=new BufferGeometry();
   geo.setAttribute('position',new BufferAttribute(positions,3));
   geo.setIndex(new BufferAttribute(indices,1));
   const mesh=new Mesh(geo,lakeMaterial);
   mesh.position.y=-origin;mesh.name=key;root.add(mesh);
   lakes.set(key,{mesh,refs:1});
  }
  tile.meshes=keys;tiles.set(id,tile);masks.set(id,tile.mask);
  if(missed.delete(id))onMaskReady?.();
  stats.skipped+=tile.skipped;stats.lakes+=tile.lakeCount;stats.version=++version;
 }
 function release(mesh){mesh.removeFromParent();mesh.geometry.dispose();}
 function remove(tile,id){
  for(const key of tile.meshes){
   const entry=lakes.get(key);
   if(!--entry.refs){release(entry.mesh);lakes.delete(key);}
  }
  stats.skipped-=tile.skipped;stats.lakes-=tile.lakeCount;
  masks.delete(id);tiles.delete(id);stats.version=++version;
 }
 async function start(){
  try{
   const manifest=await (await read('manifest.json',controller.signal)).json();
   if(stopped)return;
   if(manifest.span!==20000)throw Error('Unexpected hydrography grid');
   stream=createHydroStream({manifest,load:async(id,signal)=>(await read(id+'.json.gz',signal)).arrayBuffer(),
    prepare,onAdd:add,onRemove:remove});
   stream.update(position);
  }catch(e){if(!stopped){stats.error=String(e);console.warn('Regional water unavailable',e);}}
 }
 function ground(x,z){
  for(const ring of rings){
   if(!ring.mesh?.visible)continue;
   const y=sampleLodSurfaceHeight(ring,x,z);
   if(Number.isFinite(y))return y;
  }
  return sampleHeight(x,z);
 }
 function select({x,z}){
  const near=new Map();
  for(const tile of tiles.values())for(const r of tile.reaches){
   if(mappedRiver&&reachIds.includes(r.id))continue;
   const dx=Math.max(r.minX-x,0,x-r.maxX),dz=Math.max(r.minZ-z,0,z-r.maxZ);
   const d=dx*dx+dz*dz;
   if(d>=6000**2||near.has(r.id))continue;
   const score=scenery26?channelPriority(r,x,z):d;
   if(Number.isFinite(score))near.set(r.id,{r,d:score});
  }
  // Spend a fixed number of draw calls on the closest reaches. Prepare
  // replacements one at a time, retaining old geometry during a ring shift.
  const active=[...near.values()].filter(({r})=>shoreEnabled||!localChannels||
   Math.max(-r.minX,r.maxX,-r.minZ,r.maxZ)>1500).sort((a,b)=>a.d-b.d).slice(0,96);
  const ids=new Set(active.map(({r})=>r.id));
  for(const [id,mesh] of channels)if(!ids.has(id)){rapids?.release(id);release(mesh);channels.delete(id);}
  if(coast)coast.mouths=Array.from(channels.values(),m=>m.userData.mouth).filter(Boolean)
   .sort((a,b)=>b.width-a.width).slice(0,4);
  lastRevision=version+":"+revision()+":"+(coast?.revision??0);
  candidate=active.filter(({r})=>channels.get(r.id)?.userData.revision!==lastRevision);
  // A new terrain revision can arrive before 96 frames have elapsed.
  // Build missing strips first, then refresh oldest first to avoid starvation.
  candidate.sort((a,b)=>(channels.get(a.r.id)?.userData.built??0)-(channels.get(b.r.id)?.userData.built??0));
 }
 function update(viewer,time){
  if(stopped||!stream)return;
  riverMaterial.uniforms.time.value=time;
  if(rapids){
   state.eye.copy(viewer);state.time=time;
   rapids.update(null,channels);
  }
  if(time>=next||scenery26&&Math.hypot(viewer.x-lastX,viewer.z-lastZ)>6000){
   lastX=viewer.x;lastZ=viewer.z;
   next=time+1;requestShore(viewer);select(viewer);Object.assign(stats,stream.stats,{channels:channels.size});
  }
  if(candidate.length){
   const {r}=candidate.shift();
   const geometry=riverGeometry(r,ground,{elvis:shoreEnabled,fitBanks:scenery26});
   if(!geometry)return;
   trimChannel(geometry,(x,z)=>(mappedRiver?channelAt(x,z)?.bank>=0:localChannels&&(shoreEnabled?localWaterPriority(nearWet,x,z):Math.max(Math.abs(x),Math.abs(z))<1500))||
    primary?.(x,z)||lakeLevel(masks,x,z)!=null,shoreEnabled);
   const mouth=coast?.loaded.value&&shoreEnabled?fadeEstuary(geometry,coast,origin):null;
   const old=channels.get(r.id);
   const mesh=new Mesh(scenery26?fitWideChannel(geometry,ground,r.width):geometry,riverMaterial);
   if(rapids)mesh.userData.rapidReach=rapidBounds(mesh.geometry,origin);
   mesh.userData.mouth=mouth;
   mesh.visible=geometry.index.count>0;mesh.name='ELVIS '+r.id;mesh.renderOrder=3;mesh.userData.revision=lastRevision;mesh.userData.built=++sequence;
   if(old){rapids?.replace(r.id,mesh);release(old);}
   root.add(mesh);channels.set(r.id,mesh);
  }
 }
 start();
 return {stats,update,masks,tiles,localWet,get version(){return version;},
  get waiting(){return stream?.stats.waiting??0;},
  predict(p){position=p;stream?.update(p);},
  footprint(bounds){
   if(!bounds)return '';
   let key='';
   for(let i=Math.floor(bounds.minX/20000);i<=Math.floor(bounds.maxX/20000);i++)
    for(let j=Math.floor(bounds.minZ/20000);j<=Math.floor(bounds.maxZ/20000);j++)
     if(masks.has(i+'_'+j))key+=i+'_'+j+' ';
   return key;
  },
  level:(x,z)=>lakeLevel(masks,x,z),
  dispose(){
   if(shoreEnabled)delete lakeMaterial.userData.regionalShore;
   stopped=true;controller.abort();stream?.dispose();worker?.terminate();
   for(const job of jobs.values())job.reject(Error('Disposed'));
   rapids?.dispose();jobs.clear();for(const mesh of channels.values())release(mesh);
   channels.clear();riverMaterial.dispose();root.removeFromParent();
  }};
}
