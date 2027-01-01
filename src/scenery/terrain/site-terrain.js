import {createSwissTerrain} from '../swiss-scenery.js';
import {createAlpineDetail} from './alpine-detail.js';
import {createTrollDetail} from './troll-detail.js';
import {carveRiver} from '../bjorli/m16-channel.js';
import {BJORLI_RUNWAY} from '../bjorli/bjorli-airfield-layout.js';
import {siteFrame} from './scenery-regions.js';
import {loadBjorliDtm10,sampleBjorliDtm10} from '../bjorli/bjorli-dtm10.js';
import {loadBjorliDtm1,sampleBjorliDtm1} from '../bjorli/bjorli-dtm1.js';
import {bjorliApronTerrainHeight} from '../bjorli/bjorli-apron-height.js';
import {loadMoldeDtm,sampleMoldeDtm} from '../molde/molde-terrain-detail.js';
import {createNorwayTerrain} from './norway-terrain.js';

const clamp=v=>Math.max(0,Math.min(1,v));
export function gradeStrip(site,x,z,height){
 const angle=site.headingDeg*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle);
 const blend=clamp((90-Math.abs(x*c+z*s))/35)*clamp((site.runwayM/2+90-Math.abs(x*s-z*c))/55);
 const graded=height*(1-blend);
 return site.icao==='ENLB'?bjorliApronTerrainHeight(x,z,graded):graded;
}

// Apply local surveys to both worker and main-thread meshes before their
// normals, geomorph targets, tree contacts and collision samples are built.
export function useMappedRiver(search){
 const params=new URLSearchParams(search);
 return !['terrainstream','scenery12','scenery13','scenery14','scenery15','scenery16'].some(key=>params.get(key)==='0');
}

export function createSiteTerrain(origin,sites){
 const river=useMappedRiver(globalThis.location?.search);
 function surface(site,x,z,h){
  const y=gradeStrip(site,x,z,h);
  return river&&site.icao==='ENLB'?carveRiver(x,z,y,site.elevationM):y;
 }
 const regions=Object.entries(sites).filter(([,s])=>s.icao!==origin.icao).map(([id,site])=>{
  const frame=siteFrame(origin,site),terrain=createNorwayTerrain(id);
  const radius=id==='bjorli'?8000:id==='molde'||terrain?12000:site.runwayM/2+160;
  return {id,frame,site,radius,terrain};
 });
 const params=new URLSearchParams(globalThis.location?.search);
 const cliffs=sites.bjorli&&origin.icao!=='ENLB'&&params.get('scenery20')!=='0'
  ?createTrollDetail(undefined,params.get('landmarks')!=='0'):null;
 const alpine=cliffs&&params.get('scenery21')!=='0'?createAlpineDetail():null;
 const swiss=sites.schanis&&origin.icao!=='LSZX'?createSwissTerrain():null;
 async function prepare(lon0,lon1,lat0,lat1,lod){
  const active=regions.filter(({site,radius})=>{
   const d=radius/111320,w=d/Math.cos(site.lat*Math.PI/180);
   return site.lon+w>=lon0&&site.lon-w<=lon1&&site.lat+d>=lat1&&site.lat-d<=lat0;
  });
  const jobs=active.map(async r=>{
   if(!r.ready){
    const work=r.id==='bjorli'?Promise.all([loadBjorliDtm10(),loadBjorliDtm1()]):
     r.id==='molde'?loadMoldeDtm():r.terrain?.init().then(()=>r.terrain.ensure(0,0));
    r.ready=Promise.resolve(work).catch(error=>{
     r.ready=null;
     console.warn('Local terrain unavailable',r.id,error);
    });
   }
   await r.ready;
  });
  if(lod&&lon0<11&&lon1>6&&lat0>61&&lat1<64){
   jobs.push(cliffs?.ensure(lat0,lon0,lat1,lon1),alpine?.ensure(lod,lon0,lon1,lat0,lat1));
  }
  if(swiss&&lod&&lon0<9.8&&lon1>5.9&&lat0>45.8&&lat1<47.8){
   jobs.push(swiss.ensure(lat0,lon0,lat1,lon1,lod.heightZoom).catch(error=>console.warn('Swiss elevation unavailable',error)));
  }
  await Promise.all(jobs);
  return active;
 }
 function apply(active,positions,baseHeights,lift,water){
  for(const {frame,site,id,radius,terrain} of active){
   for(let i=0,j=0;i<positions.length;i+=3,j++){
    const x=(positions[i]-frame.x)/frame.sx,z=positions[i+2]-frame.z;
    const d=Math.max(Math.abs(x),Math.abs(z));
    if(d>=radius)continue;
    // Preserve the submerged lake bed prepared by the terrain pass.
    if(water?.level(positions[i],positions[i+2])!=null)continue;
    const base=positions[i+1]+origin.elevationM-lift;
    let h=base;
    if(id==='bjorli')h=sampleBjorliDtm1(x,z,sampleBjorliDtm10(x,z)??base);
    else if(id==='molde')h=sampleMoldeDtm(site.lat-z/111320,site.lon+x/(111320*Math.cos(site.lat*Math.PI/180)),base);
    else if(terrain?.ready)h=terrain.sample(x,z,base);
    const edge=clamp((radius-d)/400);
    const local=base+(h-base)*edge-site.elevationM;
    positions[i+1]=baseHeights[j]=frame.y+surface(site,x,z,local)+lift;
   }
  }
 }
 const enlb=regions.find(r=>r.id==='bjorli')?.frame;
 // Project the painted axis and the cutout together. The east scale
 // varies with the origin latitude, especially on long north/south legs.
 let runway;
 if(enlb){
  const a=BJORLI_RUNWAY.headingDeg*Math.PI/180;
  const dx=Math.sin(a)*enlb.sx,north=Math.cos(a),length=Math.hypot(dx,north);
  runway={centerX:enlb.x+BJORLI_RUNWAY.centerX*enlb.sx,centerZ:enlb.z+BJORLI_RUNWAY.centerZ,
   headingDeg:Math.atan2(dx,north)*180/Math.PI,lengthM:BJORLI_RUNWAY.lengthM*length,widthM:BJORLI_RUNWAY.widthM*enlb.sx/length};
 }
 function localHeight(x,z){
  if(!enlb||Math.abs(x-enlb.x)>8000*enlb.sx||Math.abs(z-enlb.z)>8000)return null;
  const east=(x-enlb.x)/enlb.sx,south=z-enlb.z;
  const h=sampleBjorliDtm10(east,south);
  if(h===null)return null;
  return enlb.y+surface(sites.bjorli,east,south,sampleBjorliDtm1(east,south,h)-sites.bjorli.elevationM);
 }
 function nearSite(x,z,pad=0){
  return regions.some(({frame,radius})=>Math.abs(x-frame.x)<=radius*frame.sx+pad&&Math.abs(z-frame.z)<=radius+pad);
 }
 // Regional survey grids are visual refinements, separate from contact data.
 function visual(lat,lon,x,z,h,lod,pitch){
  if(swiss?.count&&lat>=45.8&&lat<=47.8&&lon>=5.9&&lon<=9.8)h=swiss.sample(lat,lon,h);
  if(alpine?.stats.resident)h=alpine.sample((x-enlb.x)/enlb.sx,z-enlb.z,h,lod);
  return cliffs?.detail?cliffs.sample(lat,lon,h,pitch):h;
 }
 function dispose(){cliffs?.dispose();alpine?.dispose();}
 return {prepare,apply,runway,localHeight,nearSite,visual,dispose};
}
