import {bjorliDtm1Grid} from '../bjorli/bjorli-dtm1.js';
import {bjorliDtm10Grid} from '../bjorli/bjorli-dtm10.js';
import {bjorliSlopeSize,elevationNormalTexture} from './terrain-elevation-normals.js';
import {gridElevationTiles} from './terrain-grid-source.js';

// One worker per Bjorli flight. The first request runs after the local height
// fields load. Never transfer (detach) the rasters used for ground contact.
export function createTerrainGridWorker({airport,heightTileCache,hydro,trollDetail,alpineDetail,coast=false,carve=false,shelves=false,
 workerFactory=()=>new Worker(new URL('./terrain-grid-worker.js',import.meta.url),{type:'module'})}){
 const pending=new Map(),layouts=new Map();
 const stats={workerJobs:0,fallbackJobs:0,vertices:0,reusedVertices:0,reusedLayouts:0,tileBytes:0};
 let sentDetail=false;
 let maskVersion=0,worker=null,started=false,stopped=false,nextId=0;
 function fallback(){stats.fallbackJobs++;return null;}
 function stop(reason){
  if(reason)stats.failure=String(reason).slice(0,180);
  stopped=true;
  worker?.terminate();
  worker=null;
  for(const job of pending.values())job.resolve(fallback());
  pending.clear();
  layouts.clear();
 }
 function complete({data:{id,result,error}}){
  const job=pending.get(id);
  if(!job)return;
  if(error){stop(error);return;}
  try{
   const {layout,elevationNormals,...grid}=result;
   if(!layouts.has(job.segments))layouts.set(job.segments,layout);
   const normals=elevationNormals?elevationNormalTexture(elevationNormals):null;
   stats.workerJobs++;
   stats.vertices+=grid.baseHeights.length;
   stats.reusedVertices+=grid.reusedVertices;
   if(!layout)stats.reusedLayouts++;
   pending.delete(id);
   job.resolve({...grid,...layouts.get(job.segments),elevationNormals:normals});
  }catch(error){stop(error);}
 }
 async function build({lod,lon0,lon1,lat0,lat1,heading}){
  if(stopped||!airport.waterPolygons)return fallback();
  try{
   if(!worker){
    worker=workerFactory();
    if(!worker){stop();return fallback();}
    worker.onmessage=complete;
    worker.onerror=event=>{event.preventDefault?.();stop(event.message||'Terrain grid worker unavailable');};
    worker.onmessageerror=()=>stop('Invalid terrain grid worker response');
   }
   const {name,segments,heightZoom,lift}=lod;
   const normalSize=lod.normalSize??bjorliSlopeSize(name);
   const input={name,segments,heightZoom,lift,normalSize,lon0,lon1,lat0,lat1,heading,
    needLayout:!layouts.has(segments)};
   // The controller decodes once. Structured clone keeps the main-thread
   // fallback available without retransmitting survey pixels for every ring.
   if(!sentDetail&&trollDetail?.detail){
    input.troll=trollDetail.detail;
    sentDetail=true;
   }
   if(alpineDetail)input.alpine=alpineDetail.delta(lod);
   if(hydro&&hydro.version!==maskVersion){
    input.waterMasks=hydro.masks;
    maskVersion=hydro.version;
   }
   const dtm10=bjorliDtm10Grid();
   input.tiles=gridElevationTiles(heightTileCache,input,airport,dtm10);
   for(const pixels of input.tiles.values())stats.tileBytes+=pixels.byteLength;
   let setup;
   if(!started){
    const {lat,lon,elevationM,runwayM,waterElevationM,waterPolygons}=airport;
    setup={carve,shelves,coast,airport:{lat,lon,elevationM,runwayM,waterElevationM,waterPolygons},dtm10,dtm1:bjorliDtm1Grid()};
    started=true;
   }
   const id=++nextId;
   return new Promise(resolve=>{
    pending.set(id,{segments,resolve});
    try{worker.postMessage({id,setup,input});}catch(error){stop(error);}
   });
  }catch(error){stop(error);return fallback();}
 }
 return {build,stats,dispose:()=>stop()};
}
