import {crowns} from './vegetation-wasm.js';
import {TILE,STRIDE} from './habitat.js';

// Store a height-weighted crown footprint in the spare alpha channel of the
// periodic relief texture. RGB keeps its original UVs. Alpha is sampled in
// world space, with a separate, non-repeating window around the aircraft.
const MAX_HEIGHT=32;
export function rasterCrownTile(data,width,maxRank=1,height=1){
 const native=crowns(data,width,maxRank,height,TILE);
 if(native)return native;
 const cells=new Uint8Array(width*width),scale=width/TILE;
 for(let i=0;i<data.length;i+=STRIDE){
  if(data[i+11]>maxRank)break; // streamed tiles are ordered by ascending rank
  if(data[i+6]>=6)continue;
  const x=(data[i]-Math.floor(data[i]/TILE)*TILE)*scale-.5;
  const z=(data[i+2]-Math.floor(data[i+2]/TILE)*TILE)*scale-.5;
  const h=Math.min(255,Math.round(data[i+3]*height*255/MAX_HEIGHT));
  // Give a sub-texel tree a filtered footprint. A short neighbour should
  // never erase a taller crown. Each tile is rebuilt from its own stems.
  const radius=Math.max(.78,.48*data[i+4]*scale+.48);
  for(let j=Math.max(0,Math.ceil(z-radius));j<=Math.min(width-1,z+radius);j++){
   for(let k=Math.max(0,Math.ceil(x-radius));k<=Math.min(width-1,x+radius);k++){
    const r2=((j-z)**2+(k-x)**2)/(radius*radius);
    const p=j*width+k;
    if(r2<1)cells[p]=Math.max(cells[p],h*(1-.6*r2));
   }
  }
 }
 return cells;
}

export function createCanopyField(map){
 const {width:size,data}=map.image;
 const field={map,x:0,z:0,scale:0,power:0,pending:false,updates:0,cells:0};
 // Cache by immutable stem buffer. A terrain height refresh can move a root
 // vertically without changing the relative crown heights or plan view.
 const tiles=new WeakMap();
 let next=0,job=null,previous=[],lastWidth=0,finished=-1;
 function* gather({x,y=0,z},width,lookup,density,halfDensity,height,revision){
  const count=size/width,ox=Math.floor(x/TILE)-count/2,oz=Math.floor(z/TILE)-count/2;
  const pending=[];
  let changed=width!==lastWidth||ox*TILE!==field.x||oz*TILE!==field.z;
  for(let j=0;j<count;j++)for(let i=0;i<count;i++){
   const source=lookup(ox+i,oz+j),stems=source?.data;
   let tile=stems?.length?tiles.get(stems):null;
   if(stems?.length){
    // Match the draw pass's distance thinning at the tile centre. Quantize
    // retention so small camera movements don't invalidate every footprint.
    const dx=(ox+i+.5)*TILE-x,dz=(oz+j+.5)*TILE-z,dy=(source.altitude??y)-y;
    const r=Math.max(0,Math.sqrt(dx*dx+dz*dz+dy*dy)-55)/halfDensity;
    const rank=Math.min(stems.at(-1),Math.max(1,Math.round(8*density/(1+r*r*r)))/8);
    if(tile?.width!==width||tile.rank!==rank||tile.height!==height){
     tile={width,rank,height,cells:rasterCrownTile(stems,width,rank,height)};
     tiles.set(stems,tile);
     yield;
    }
   }
   if(tile!==previous[pending.length])changed=true;
   pending.push(tile);
  }
  finished=revision;
  if(!changed)return;
  let cells=0;
  for(let i=0;i<pending.length;i++){
   const a=pending[i]?.cells,offset=i%count*width+Math.floor(i/count)*width*size;
   if(a)cells++;
   if(width===lastWidth&&pending[i]===previous[i])continue;
   for(let j=0;j<width;j++)for(let k=0;k<width;k++){
    data[(offset+j*size+k)*4+3]=a?a[j*width+k]:0;
   }
  }
  // Publish texels and coordinates together, never half a shifted atlas.
  previous=pending;lastWidth=width;
  field.x=ox*TILE;field.z=oz*TILE;field.scale=1/(count*TILE);
  field.cells=cells;field.updates++;map.needsUpdate=true;
 }
 field.update=(now,eye,near,lookup,power,{density=1,halfDensity=Infinity,height=1,revision=0}={})=>{
  if(!power||!density){field.clear();return;}
  // A new plan can span frames before its ground classification arrives.
  const width=near==null?lastWidth:near?64:32;
  field.power=finished<0?0:power;
  field.pending=!!job||finished!==revision;
  if(!width||now<next)return;
  job??=gather(eye,width,lookup,density,halfDensity,height,revision);
  const end=performance.now()+.45;
  do{
   if(job.next().done){next=now+720;job=null;break;}
  }while(performance.now()<end);
  field.pending=!!job||finished!==revision;
  if(finished>=0)field.power=power;
 };
 field.clear=()=>{job=null;next=0;finished=-1;field.power=0;field.pending=false;};
 return field;
}
