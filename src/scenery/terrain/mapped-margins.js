import {BJORLI_VEGETATION_EXCLUSIONS} from '../bjorli/bjorli-vegetation-exclusions.js';
import {isBjorliRunwayRoute} from '../bjorli/bjorli-airfield-surfaces.js';
import {VAGA_SCENERY_DATA} from '../vaga-scenery-data.js';
import {riverBanks} from '../bjorli/m16-banks.js';
import {LESJASKOGSVATNET_WATER} from '../bjorli/bjorli-water-data.js';

// Partition once by the segment bounds. Adjacent buckets share the
// same record so a long segment is only sent once per grid.
const surveys=new Map(),cell=512;
const key=(i,j)=>i+j*65536;
function survey(enlb,landform){
 const id=Number(enlb)+2*Number(landform);
 if(surveys.has(id))return surveys.get(id);
 const bins=new Map();
 function add(x,z,u,v,r){
  const span=[x,z,u,v,r];
  const left=Math.floor(Math.min(x,u)/cell),right=Math.floor(Math.max(x,u)/cell);
  const top=Math.floor(Math.min(z,v)/cell),bottom=Math.floor(Math.max(z,v)/cell);
  for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
   const id=key(i,j);
   if(!bins.has(id))bins.set(id,[]);
   bins.get(id).push(span);
  }
 }
 const data=enlb?BJORLI_VEGETATION_EXCLUSIONS:VAGA_SCENERY_DATA;
 // Reuse surveyed building clearances as point spans in the access mask.
 // A large barn can extend into the grid even when its centre is outside.
 let pad=30;
 if(landform)for(const [x,z,r] of data.buildings){
  add(x,z,x,z,-r);
  pad=Math.max(pad,r+12);
 }
 for(const route of data.roads){
  const [x,z,u,v,width,track]=route;
  if(width<2||enlb&&isBjorliRunwayRoute(route))continue;
  // A negative radius protects a drive or path from a neighbouring
  // trench without generating a drainage channel of its own.
  if(track||width<4){add(x,z,u,v,-width*.5);continue;}
  // ENLB exclusions include roadside clearance. Match the rendered
  // primary carriageway and secondary road widths instead.
  const paved=enlb?(width===11?8:width===5?4.5:width):width;
  add(x,z,u,v,paved*.5);
 }
 if(enlb)for(const water of [riverBanks,LESJASKOGSVATNET_WATER]){
  for(const polygon of water)for(const ring of [polygon.outer,...polygon.holes]){
   let [x,z]=ring.at(-1);
   for(const [u,v] of ring){add(x,z,u,v,0);x=u;z=v;}
  }
 }
 const index={bins,pad};
 surveys.set(id,index);
 return index;
}

// Keep the vector surveys in the main bundle. Only send nearby spans to
// the morph worker in the same departure coordinates as the moving grid.
export function mappedMargins(strips,positions,landform=false){
 const spans=[];
 for(const site of strips){
  if(!site.enlb&&!site.vaga)continue;
  const {bins,pad}=survey(site.enlb,landform),seen=new Set();
  const x0=positions[0]-pad,x1=positions.at(-3)+pad,z0=positions[2]-pad,z1=positions.at(-1)+pad;
  const left=(x0-site.x)/site.sx,right=(x1-site.x)/site.sx,top=z0-site.z,bottom=z1-site.z;
  for(let j=Math.floor(top/cell);j<=Math.floor(bottom/cell);j++){
   for(let i=Math.floor(left/cell);i<=Math.floor(right/cell);i++){
    for(const span of bins.get(key(i,j))??[]){
     if(seen.has(span))continue;
     seen.add(span);
     const [x,z,u,v,r]=span;
     if(Math.max(x,u)<left||Math.min(x,u)>right||Math.max(z,v)<top||Math.min(z,v)>bottom)continue;
     spans.push(site.x+x*site.sx,site.z+z,site.x+u*site.sx,site.z+v,r);
    }
   }
  }
 }
 return new Float32Array(spans);
}
