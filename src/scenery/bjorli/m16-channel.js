import {riverBanks} from './m16-banks.js';
import {riverProfile} from './m16-profile.js';
import {BJORLI_RUNWAY as strip} from './bjorli-airfield-layout.js';
import {isBjorliApronArea} from './bjorli-apron-height.js';

// Each row supplies exact even/odd crossings. Only edges within the
// optical shelf radius can affect the capped signed distance.
const reach=14,rows=new Map(),bins=new Map();
function add(map,key,edge){
 if(!map.has(key))map.set(key,[]);
 map.get(key).push(edge);
}
for(const polygon of riverBanks)for(const ring of [polygon.outer,...polygon.holes]){
 let [ax,az]=ring.at(-1);
 for(const [x,z] of ring){
  const dx=x-ax,dz=z-az;
  if(!dx&&!dz)continue;
  const edge={ax,az,dx,dz,z,inv:1/(dx*dx+dz*dz)};
  const lo=Math.min(z,az),hi=Math.max(z,az);
  for(let j=Math.floor(lo/8);j<=Math.floor(hi/8);j++)add(rows,j,edge);
  for(let j=Math.floor((lo-reach)/32);j<=Math.floor((hi+reach)/32);j++)
   for(let i=Math.floor((Math.min(x,ax)-reach)/32);i<=Math.floor((Math.max(x,ax)+reach)/32);i++)
    add(bins,i+j*1024,edge);
  ax=x;az=z;
 }
}
const h=strip.headingDeg*Math.PI/180,s=Math.sin(h),c=Math.cos(h);
export function channelAt(x,z){
 const profile=riverProfile(x,z,true);
 if(!profile)return null;
 const a=x-strip.centerX,b=z-strip.centerZ;
 if((Math.abs(a*s-b*c)<strip.lengthM/2+15&&Math.abs(a*c+b*s)<strip.widthM/2+18)||isBjorliApronArea(x,z))return null;
 let wet=false,best=reach*reach;
 const row=rows.get(Math.floor(z/8));
 if(row)for(const e of row){
  if((e.az>z)!==(e.z>z)&&x<e.ax+(z-e.az)*e.dx/e.dz)wet=!wet;
 }
 const list=bins.get(Math.floor(x/32)+Math.floor(z/32)*1024);
 if(list)for(const e of list){
  const u=x-e.ax,v=z-e.az,t=Math.max(0,Math.min(1,(u*e.dx+v*e.dz)*e.inv));
  best=Math.min(best,(u-t*e.dx)**2+(v-t*e.dz)**2);
 }
 profile.bank=(wet?1:-1)*Math.sqrt(best);
 return profile;
}

// Renderer only. Keep lake precedence in both callers. Below the mapped
// shoreline the same longitudinal profile drives the bed and surface.
export function carveRiver(x,z,height,origin){
 const p=channelAt(x,z);
 if(!p||p.bank<=-9)return height;
 const bed=p.level-origin-.32-Math.min(2.25,Math.max(0,p.bank)*.23);
 // Keep the submerged profile fixed. Vary the dry slope over several
 // scales so that low gravel fans alternate with steep eroded cuts.
 const fan=Math.sin(.041*x+.067*z)+.62*Math.sin(.194*x-.127*z)+.19*Math.sin(.82*x+.31*z);
 const width=6.48+1.36*fan;
 if(p.bank<=-width)return height;
 const t=Math.min(1,1+p.bank/width);
 // The connected N50 polygon includes tributaries with independent
 // elevations. Fade out the main stem fit across the corridor margin.
 const w=Math.min(1,(96-p.distance)/36);
 const change=bed-height;
 const limit=3+Math.max(0,35-p.distance)*.5;
 return height+Math.max(-limit,Math.min(limit,change))*t*t*(3-2*t)*w*w*(3-2*w);
}
