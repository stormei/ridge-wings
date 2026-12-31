// Offline, derived from the existing OSM ENLB, M25 and village survey packs.
// Red = gravel, green = grass, blue = contact shade, alpha = planting margin.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {gunzipSync,deflateSync} from 'node:zlib';
import {BJORLI_VEGETATION_EXCLUSIONS as map} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
import kinds from '../src/scenery/bjorli/m24-kinds.json' with {type:'json'};
import {BJORLI_RUNWAY as runway} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {isBjorliApronArea} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {isBjorliRunwayRoute} from '../src/scenery/bjorli/bjorli-airfield-surfaces.js';
import {channelAt} from '../src/scenery/bjorli/m16-channel.js';
import {pageSize,pitch,columns,atlasSize,reserve} from '../src/scenery/bjorli/yard-map.js';
import {norwegianStyle} from '../src/scenery/norwegian-architecture.js';
import {createVegetationExclusionIndex} from '../src/scenery/vegetation/habitat.js';
import {stationHouse,mountainHotel} from '../src/scenery/bjorli/village-models.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

const bytes=new Uint8Array(4*atlasSize**2);
let pages=0;
const h=runway.headingDeg*Math.PI/180,s=Math.sin(h),c=Math.cos(h);
function protectedArea(x,z){
 const dx=x-runway.centerX,dz=z-runway.centerZ;
 return (Math.abs(dx*s-dz*c)<495&&Math.abs(dx*c+dz*s)<49)||
  isBjorliApronArea(x,z)||Math.hypot(x-240,z-235)<91;
}
const clamp=t=>Math.max(0,Math.min(1,t));
function pixel(x,z){
 const i=Math.floor(x/pageSize),j=Math.floor(z/pageSize);
 const p=4*((j+40)*atlasSize+i+40);
 if(!bytes[p]&&!bytes[p+1]){
  pages++;
  if(pages%columns===columns-reserve&&Math.floor(pages/columns)>=columns-reserve)pages+=reserve;
  if(pages>=columns**2)throw Error('Increase yard atlas size');
  bytes[p]=pages%columns;bytes[p+1]=Math.floor(pages/columns);
 }
 return 4*((bytes[p+1]*pitch+1+z-j*pageSize)*atlasSize+bytes[p]*pitch+1+x-i*pageSize);
}
function stamp(cx,cz,width,depth,angle,margin,draw){
 const ca=Math.cos(angle),sa=Math.sin(angle);
 const a=Math.abs(width*ca/2)+Math.abs(depth*sa/2)+margin;
 const b=Math.abs(width*sa/2)+Math.abs(depth*ca/2)+margin;
 for(let z=Math.max(-5000,Math.floor(cz-b));z<Math.min(5000,cz+b);z++){
  for(let x=Math.max(-5000,Math.floor(cx-a));x<Math.min(5000,cx+a);x++){
   const dx=x+.5-cx,dz=z+.5-cz;
   const u=dx*ca+dz*sa,v=dz*ca-dx*sa;
   const d=Math.hypot(Math.max(0,Math.abs(u)-width*.5),Math.max(0,Math.abs(v)-depth*.5));
   if(d>margin||protectedArea(x,z))continue;
   draw(pixel(x,z),d,u,v,x,z);
  }
 }
}
function add(k,ch,value){bytes[k+ch]=Math.max(bytes[k+ch],Math.round(255*clamp(value)));}
const roads=[],wings=[];
for(let i=-3;i<3;i++)for(let j=-3;j<3;j++){
 const file='public/scenery/m25/'+i+'_'+j+'.json.gz';
 if(!existsSync(file))continue;
 for(const road of JSON.parse(gunzipSync(readFileSync(file))).roads){
  const [x,z,u,v,width,style]=road;
  if(road[11]||isBjorliRunwayRoute(road))continue;
  const dx=u-x,dz=v-z,len=Math.hypot(dx,dz);
  if(len<.1)continue;
  roads.push({x,z,dx,dz,len,width,style});
  stamp(x+dx/2,z+dz/2,len,width,Math.atan2(dz,dx),6,(k,d)=>{
   const shoulder=width<4?.98:width<6?1.35:1.85;
   add(k,0,.91*clamp(1-d/shoulder));
   add(k,1,.86*clamp(1-d/5.8));
   add(k,3,.52*clamp((d-1.8)/1.8)*clamp((6-d)/2));
  });
 }
}
const houses=map.structures.map(([x,z,w,d,a],i)=>({
 x,z,w,d,a,i,type:norwegianStyle({kind:kinds[i],id:'ENLB-'+i}).wallType
})).filter(b=>Math.max(Math.abs(b.x),Math.abs(b.z))<=5000);
let drives=0,curved=0,planted=0;
function connect(b){
 const {x,z,w,d,a,type}=b;
 const ca=Math.cos(a),sa=Math.sin(a),farm=type===3;
 let best,limit=36+Math.hypot(w,d)/2;
 for(const r of roads){
  const t=clamp(((x-r.x)*r.dx+(z-r.z)*r.dz)/(r.len*r.len));
  const u=r.x+t*r.dx,v=r.z+t*r.dz;
  const dist=Math.hypot(x-u,z-v);
  if(dist>=limit)continue;
  best={u,v,r};limit=dist;
 }
 if(!best)return;
 const {u,v,r}=best;
 const dx=(u-x)/limit,dz=(v-z)/limit;
 const wall=Math.min(w*.5/Math.abs(dx*ca+dz*sa),d*.5/Math.abs(dz*ca-dx*sa));
 const gap=limit-wall-r.width/2;
 if(!(gap>=0&&gap<(farm?33:type===2?25:27)))return;
 const start=wall+.2,scale=farm?2.4:1.53;
 // Reject a link across another building, the protected strip or the Rauma.
 const nearby=houses.filter(o=>o!==b&&Math.abs(o.x-x)<limit+o.w+o.d&&Math.abs(o.z-z)<limit+o.w+o.d);
 const run=limit-start;
 if(run<=0)return;
 // Ease the tyre paths sideways on long approaches. The bend and its
 // derivative vanish at both ends. Retry straight if clearance is tight.
 const bow=Math.sin(b.i*2.36)*Math.min(2.6,Math.max(0,gap-5)*.16);
 const lateral=(t,bend)=>bend*(4*t*(1-t))**2;
 function clearLink(bend){
  for(let k=0,n=Math.ceil(run*1.25);k<=n;k++){
   const t=k/n,shift=lateral(t,bend),s=start+t*run;
   const px=x+dx*s-dz*shift,pz=z+dz*s+dx*shift;
   if(protectedArea(px,pz)||channelAt(px,pz)?.bank>0)return false;
   for(const o of nearby){
    const l=px-o.x,q=pz-o.z,co=Math.cos(o.a),so=Math.sin(o.a);
    if(Math.abs(l*co+q*so)<o.w/2+scale&&Math.abs(q*co-l*so)<o.d/2+scale)return false;
   }
  }
  return true;
 }
 let bend=bow;
 if(!clearLink(bend)){
  if(!bend||!clearLink(0))return;
  bend=0;
 }
 if(Math.abs(bend)>.4)curved++;
 const xx=x+dx*start,zz=z+dz*start;
 const farmTrack=farm||type===2;
 stamp((xx+u)/2,(zz+v)/2,run,scale*2,Math.atan2(dz,dx),Math.abs(bend)+3,(k,d,l,t)=>{
  const s=l+run/2;
  if(s<0||s>run)return;
  const across=Math.abs(t-lateral(s/run,bend));
  const flare=clamp(1-(run-s-r.width/2)/4.1)**2;
  const edge=scale+1.65*flare+.16*Math.sin(s*1.2+b.i);
  const tyre=clamp(1-Math.abs(across-(farm?1.06:.82))/.69);
  const ridge=(farmTrack?.41:.61)+.35*tyre+.26*flare;
  add(k,0,clamp((edge+.63-across)/1.15)*ridge);
 });
 // Keep the parking area parallel to the nearest wall.
 const along=Math.abs(dx*ca+dz*sa)*d>Math.abs(dz*ca-dx*sa)*w;
 stamp(xx+dx*1.7,zz+dz*1.7,farm?9:5.4,farm?6:3.7,a+(along?Math.PI/2:0),1.25,
  (k,d,l,t)=>add(k,0,(.83+.095*Math.sin(l*2.7+t*.45+b.i))*(1-d/1.25)));
 drives++;
}
for(const b of houses){
 if(protectedArea(b.x,b.z))continue;
 const {x,z,w,d,a,i,type}=b;
 const farm=type===3,cabin=type===2;
 const radius=(farm?12:cabin?8:10)+i%6;
 if(i!==0&&i!==206)connect(b);
 stamp(x,z,w,d,a,radius,(k,gap,u,v)=>{
  const rim=gap/radius;
  const offset=.09*Math.sin(.62*u+i)+.07*Math.cos(.41*v);
  add(k,1,(cabin?.81:.98)*clamp((1-rim+offset)*1.9));
  if(farm)add(k,0,.64*clamp(1-gap/5));
  else add(k,0,.74*clamp(1-gap/1.7));
  if(i!==0&&i!==206)add(k,2,1-gap/2.3);
  if(i===0||i===206)return;
  const edge=clamp(1-Math.abs(rim+offset-.68)*3.8);
  add(k,3,edge*clamp(.62+.42*Math.sin(u*.44-v*.39+i)));
 });
 planted++;
}
// Both landmarks use the actual wing outlines and photo-guided forecourts.
for(const [make,x,z,a] of [[stationHouse,-2271.8,-2624.1,.766],[mountainHotel,-1511.4,-1903.6,-2.082]]){
 const contacts=[],empty=()=>{};
 make({box:empty,triangle:empty,beam:empty,contacts},new Vector3(x,0,z));
 wings.push(...contacts);
 for(const wing of contacts)stamp(wing.x,wing.z,wing.width-3.8,wing.depth-3.8,-wing.angle,2.8,(k,d)=>add(k,2,1-d/2.8));
 function patch(u,v,w,d,fade,channel){
  stamp(x+u*Math.cos(a)-v*Math.sin(a),z+u*Math.sin(a)+v*Math.cos(a),w,d,a,fade,
   (k,t)=>add(k,channel,1-t/fade));
 }
 const station=make===stationHouse;
 if(station){
  patch(0,9,27,6,2,0);patch(16,3,5,9,3,1);patch(16,3,4,6,2,3);patch(-11,4,11,6,3,1);patch(-11,4,8,2,2,3);
  patch(2,-9,32,6,3,0);
  patch(-26,3,20,9,5,1);patch(-22,4,6,3,2,3);
  patch(29,3,19,8,5,1);patch(24,5,7,3,2,3);
 }else{
  patch(0,-32,64,26,7,1);patch(-3,-30,24,12,3,0);patch(-21,-37,20,7,4,0);
  patch(17,-24,16,4,4,3);patch(28,-30,5,8,4,3);
  patch(14,-33,30,2,3,1);
  patch(17,-14,22,3,3,0);patch(14,-18,18,3,2,1);
  patch(-24,-36,15,5,3,1);patch(9,-33,7,5,2,1);
  patch(23,-33,12,8,4,3);patch(-32,-34,7,12,5,3);
  patch(-13,-29,5,7,2,3);patch(-32,-34,12,16,5,1);
 }
}
// Forest clearances include broad circular buffers around structures.
// Only grant a garden exception in cells clear of actual walls, road
// shoulders, paths, rail corridors and the mapped wet channel.
const roadKeys=new Set(map.roads.map(row=>row.slice(0,4).join(',')));
// The settlement road pack omits some local footpaths and service roads.
const occupied=createVegetationExclusionIndex({polygons:map.polygons,
 segments:[...map.segments.filter(row=>!roadKeys.has(row.slice(0,4).join(','))),
  ...map.roads.map(([x,z,u,v,width])=>[x,z,u,v,width*.5+1.7])]});
const clear=k=>{bytes[k+3]=0;};
for(const b of houses)if(b.i!==0&&b.i!==206)stamp(b.x,b.z,b.w,b.d,b.a,3.25,clear);
for(const b of wings)stamp(b.x,b.z,b.width,b.depth,-b.angle,1.7,clear);
for(const r of roads)stamp(r.x+r.dx/2,r.z+r.dz/2,r.len,r.width,Math.atan2(r.dz,r.dx),2.35,clear);
for(let j=0;j<80;j++)for(let i=0;i<80;i++){
 const entry=4*(j*atlasSize+i),a=bytes[entry],b=bytes[entry+1];
 if(!a&&!b)continue;
 for(let v=0;v<pageSize;v++)for(let u=0;u<pageSize;u++){
  const k=4*((b*pitch+1+v)*atlasSize+a*pitch+1+u);
  if(!bytes[k+3])continue;
  const x=(i-40)*pageSize+u+.5,z=(j-40)*pageSize+v+.5;
  if(bytes[k]>40||bytes[k+2]>16||occupied(x,z)||channelAt(x,z)?.bank>0)clear(k);
 }
}
// Duplicate neighboring coverage for bilinear filtering at every page edge.
for(let j=0;j<80;j++)for(let i=0;i<80;i++){
 const entry=4*(j*atlasSize+i),a=bytes[entry],b=bytes[entry+1];
 if(!a&&!b)continue;
 for(let k=0;k<pitch;k++)for(const [u,v] of [[0,k],[pitch-1,k],[k,0],[k,pitch-1]]){
  const x=i*pageSize+u-1,z=j*pageSize+v-1;
  if(x<0||z<0||x>=80*pageSize||z>=80*pageSize)continue;
  const src=4*(Math.floor(z/pageSize)*atlasSize+Math.floor(x/pageSize));
  if(!bytes[src]&&!bytes[src+1])continue;
  const from=4*((bytes[src+1]*pitch+1+z%pageSize)*atlasSize+bytes[src]*pitch+1+x%pageSize);
  bytes.copyWithin(4*((b*pitch+v)*atlasSize+a*pitch+u),from,from+4);
 }
}
const packed=deflateSync(bytes,{level:9});
writeFileSync('public/terrain/bjorli-yards.bin',packed);
console.log({footprints:houses.length,planted,drives,curved,pages,bytes:packed.length});
