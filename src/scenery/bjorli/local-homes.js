import kinds from './m24-kinds.json' with {type:'json'};
import {norwegianStyle} from '../norwegian-architecture.js';
import {BJORLI_VEGETATION_EXCLUSIONS} from './bjorli-vegetation-exclusions.js';

// The original local extract stores oriented rectangles and total heights.
// Existing M12/M13 joinery, contact meshes and GLB facilities stay local.
export const retainsJoinery=([x,z])=>Math.hypot(x,z)<=1550;

export function localPaint(){
 const result=new Map();
 BJORLI_VEGETATION_EXCLUSIONS.structures.forEach((s,i)=>{
  if(retainsJoinery(s))result.set(s,norwegianStyle({id:'ENLB-'+i,kind:kinds[i]}));
 });
 return result;
}

export function localHomes(span){
 const groups=new Map();
 BJORLI_VEGETATION_EXCLUSIONS.structures.forEach(([x,z,w,d,angle,h],i)=>{
  if(retainsJoinery([x,z]))return;
  const c=Math.cos(angle),s=Math.sin(angle);
  const p=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
   [x+u*w*c/2-v*d*s/2,z+u*w*s/2+v*d*c/2]);
  const id=Math.floor(x/span)+'_'+Math.floor(z/span);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push({p,id:'ENLB-'+i,h,kind:kinds[i]||'yes',estimated:false,roof:w*d>550?'flat':'gabled'});
 });
 return groups;
}
