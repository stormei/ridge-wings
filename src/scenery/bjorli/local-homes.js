import survey from './village-survey.json' with {type:'json'};
import kinds from './m24-kinds.json' with {type:'json'};
import {norwegianStyle} from '../norwegian-architecture.js';
import {BJORLI_VEGETATION_EXCLUSIONS} from './bjorli-vegetation-exclusions.js';

// The original local extract stores oriented rectangles and total heights.
// Existing M12/M13 joinery, contact meshes and GLB facilities stay local.
export const retainsJoinery=([x,z])=>Math.hypot(x,z)<=1550;

export function localPaint(surveyed=false){
 const result=new Map();
 BJORLI_VEGETATION_EXCLUSIONS.structures.forEach((s,i)=>{
  if(!retainsJoinery(s))return;
  const finish=norwegianStyle({id:'ENLB-'+i,kind:kinds[i]});
  const fit=surveyed&&survey[i]?.[0];
  if(fit){
   const [peak,rise,axis]=fit;
   finish.profile={rise,eave:peak-rise,turn:axis?0:Math.PI/2};
  }
  result.set(s,finish);
 });
 return result;
}

export function localHomes(span,surveyed=false){
 const groups=new Map();
 BJORLI_VEGETATION_EXCLUSIONS.structures.forEach(([x,z,w,d,angle,h],i)=>{
  if(retainsJoinery([x,z]))return;
  const c=Math.cos(angle),s=Math.sin(angle);
  const p=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
   [x+u*w*c/2-v*d*s/2,z+u*w*s/2+v*d*c/2]);
  const id=Math.floor(x/span)+'_'+Math.floor(z/span);
  if(!groups.has(id))groups.set(id,[]);
  const [fit,outline]=(surveyed&&survey[i])||[];
  const b={p:outline??p,id:'ENLB-'+i,h,kind:kinds[i]||'yes',estimated:false,roof:w*d>550?'flat':'gabled'};
  if(surveyed&&b.kind==='cabin')b.porch=true;
  if(fit){
   const [peak,rise,axis]=fit;
   // The regional wall skirt starts 30 cm below the terrain.
   Object.assign(b,{h:peak+.3,roof:'gabled',roofHeight:rise,roofAxis:axis?[-s,c]:[c,s]});
  }
  groups.get(id).push(b);
 });
 return groups;
}
