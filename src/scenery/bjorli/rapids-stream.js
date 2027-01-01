import {GroundPart,groundStyle} from '../airfield/ground.js';
import {riverStreams,releaseRiverPart} from '../water/river-streams.js';
import {riverSurface} from '../../rendering/babylon/bjorli-river.js';
import {rapidStone} from '../../rendering/babylon/rapid-stone.js';

function unpack(data){
 const {index,...fields}=data;
 const g=riverStreams(index,Object.entries(fields).map(([key,a])=>[key,a.array,a.size]));
 g.boundingSphere.radius+=1;
 return g;
}

export function createRapids(root,state,origin,regional=false){
 const surface=groundStyle(),stone=groundStyle();
 surface.transparent=true;surface.depthWrite=false;surface.side=2;
 surface.userData.createBabylonMaterial=scene=>riverSurface(scene,state,true,true,regional);
 stone.userData.createBabylonMaterial=scene=>rapidStone(scene,state);
 // The worker only creates waves on approach. Supply the real material
 // and stream layout during briefing without subdividing or drawing a reach.
 const warm=regional?null:new GroundPart(riverStreams([0,1,2],[
  ['position',[0,0,0,0,0,1,1,0,0],3],['uv',new Float32Array(6),2],
  ['flowDirection',new Float32Array(6),2],['riverSlope',new Float32Array(3),1],
  ['color',new Float32Array(12),4]
 ]),surface);
 if(warm){
  warm.visible=false;
  warm.userData.pipelineOnly=true;
  root.add(warm);
 }
 const active=new Map();
 let worker=null,request=null,failed=false;
 function show(entry,near){
  entry.base.visible=!near;
  for(const mesh of entry.meshes)mesh.visible=near;
 }
 function remove(entry){
  entry.base.visible=true;
  for(const mesh of entry.meshes){releaseRiverPart(mesh);}
 }
 function stop(e){
  failed=true;worker?.terminate();worker=null;request=null;
  for(const entry of active.values())remove(entry);
  active.clear();
  console.warn('River detail unavailable',e);
 }
 function receive({data}){
  const pending=request;request=null;
  if(data.error){stop(data.error);return;}
  if(!pending||pending.cancelled||data.id!==pending.id)return;
  const {id,base}=pending;
  const water=new GroundPart(unpack(data.water),surface);
  water.name='Standing waves '+id;water.renderOrder=base.renderOrder;
  const meshes=[water];
  if(data.stones){
   const rocks=new GroundPart(unpack(data.stones),stone);
   rocks.name='Exposed boulders '+id;
   meshes.push(rocks);
  }
  if(active.has(id))remove(active.get(id));
  for(const mesh of meshes)root.add(mesh);
  const entry={base,meshes,anchor:data.partial?pending.eye:null};
  active.set(id,entry);
  show(entry,base.userData.rapidReach.distanceToPoint(state.eye)<275);
 }
 return {
  update(panels,resident){
   if(failed)return;
   // Distance to the actual panel bounds includes altitude. Admit well before the
   // displacement range and retire behind a second threshold.
   let best=365,next;
   for(const [id,mesh] of resident){
    if(!mesh?.userData.rapidReach)continue;
    const d=mesh.userData.rapidReach.distanceToPoint(state.eye);
    const entry=active.get(id);
    if(d>535){
     if(entry){remove(entry);active.delete(id);}
     if(request?.id===id)request.cancelled=true;
    }else if(entry){
     // Both surfaces coincide beyond 265 m. Retain the worker output
     // but avoid drawing its subdivided triangles until the next approach.
     show(entry,d<(mesh.visible?275:295));
     // Refresh a moving window while the previous patch still covers the view.
     if(!request&&d<best&&entry.anchor&&Math.hypot(state.eye.x-entry.anchor.x,state.eye.y-entry.anchor.y,state.eye.z-entry.anchor.z)>105){
      best=d;next={id,base:mesh};
     }
    }else if(!request&&d<best){
     best=d;next={id,base:mesh};
    }
   }
   if(!next)return;
   try{
    if(!worker){
     worker=new Worker(new URL('./rapids-worker.js',import.meta.url),{type:'module'});
     worker.onmessage=receive;worker.onerror=stop;
    }
    request=next;
    const {attributes:{position,uv,flowDirection,riverSlope},index}=next.base.geometry;
    if(regional){
     const {channelWidth,reachEnd}=next.base.geometry.attributes;
     next.eye={x:state.eye.x,y:state.eye.y,z:state.eye.z};
     worker.postMessage({regional,eye:next.eye,id:next.id,origin,base:{attributes:{position,uv,flowDirection,riverSlope,channelWidth,reachEnd},index}});
     return;
    }
    const {x,z}=panels.get(next.id);
    worker.postMessage({id:next.id,x,z,origin,base:{attributes:{position,uv,flowDirection,riverSlope},index}});
   }catch(e){stop(e);}
  },
  replace(id,base){
   // Ring revisions often leave the fitted strip identical. Transfer the
   // active detail and in-flight job without flashing back to coarse water.
   const entry=active.get(id),pending=request?.id===id?request:null;
   const old=entry?.base??pending?.base;
   if(!old)return;
   const a=old.geometry,b=base.geometry;
   function same(u,v){
    if(!u||!v)return u===v;
    if(u.array.length!==v.array.length)return false;
    for(let i=0;i<u.array.length;i++)if(u.array[i]!==v.array[i])return false;
    return true;
   }
   if(!base.userData.rapidReach||!same(a.index,b.index)||
    !['position','riverSlope','reachEnd'].every(k=>same(a.attributes[k],b.attributes[k]))){
    this.release(id);return;
   }
   if(entry){base.visible=old.visible;entry.base=base;}
   if(pending)pending.base=base;
  },
  release(id){
   if(request?.id===id)request.cancelled=true;
   const entry=active.get(id);
   if(entry){remove(entry);active.delete(id);}
  },
  dispose(){
   worker?.terminate();request=null;
   for(const entry of active.values())remove(entry);
   if(warm)releaseRiverPart(warm);
   active.clear();surface.dispose();stone.dispose();
  }
 };
}
