import {fractionalTile} from './terrain-grid-source.js';

const key=(z,x,y)=>z+'/'+x+'/'+y;
const source=(z,x,y)=>'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key(z,x,y)+'.png';
const inPack=(x,y)=>x>=517&&x<553&&y>=266&&y<302;

// Child endpoints align with the parent's 255 intervals, as in sampleElevationTiles.
export function expandRegionalHeight(parent,z,x,y){
 const scale=2**(z-10),ox=(x%scale)*255,oy=(y%scale)*255;
 const result=new Uint8ClampedArray(256*256*4);
 const value=i=>parent[i]*65536+parent[i+1]*256+parent[i+2];
 for(let j=0;j<256;j++){
  const v=(oy+j)/scale,b=Math.min(254,Math.floor(v)),t=v-b;
  for(let i=0;i<256;i++){
   const u=(ox+i)/scale,a=Math.min(254,Math.floor(u)),s=u-a;
   const p=(b*256+a)*4,d=(j*256+i)*4;
   const q=Math.round((value(p)*(1-s)+value(p+4)*s)*(1-t)+(value(p+1024)*(1-s)+value(p+1028)*s)*t);
   result[d]=q>>16;result[d+1]=(q>>8)&255;result[d+2]=q&255;result[d+3]=255;
  }
 }
 return result;
}

export function createRegionalElevation({airport,cache,imageData,loadTerrainTile}){
 const eastScale=111320*Math.cos(airport.lat*Math.PI/180);
 const fixed=new Set(),moving=new Map(),pending=new Map();
 const counts={forecastLoads:0,forecastHits:0,forecastFailures:0,nhm:0,expanded:0,packMisses:0,failed:0,evicted:0};
 let active=false,disposed=false,busy=null,queued=null,last='';
 async function base(x,y){
  if(inPack(x,y)){
   try{
    const data=await imageData('/terrain/bjorli-regional/'+x+'-'+y+'.png');
    // RGB white is reserved for void. The pack normally contains none.
    let fill;
    for(let p=0;p<data.length;p+=4)if(data[p]===255){
     fill??=await imageData(source(10,x,y));
     data.set(fill.subarray(p,p+4),p);
    }
    counts.nhm++;
    return data;
   }catch{counts.packMisses++;}
  }
  return imageData(source(10,x,y));
 }
 // Stage only the next local horizon strip in a private buffer. Publishing
 // predicted heights to the contact/relief cache would alter flight queries.
 const forecast=new Map();
 let target=new Map(),warming=false;
 async function warm(){
  if(warming)return;
  warming=true;
  try{
   for(const tried=new Set();!disposed;){
    const next=[...target].find(([id])=>!tried.has(id)&&!forecast.has(id)&&!cache.has(id));
    if(!next)break;
    const [id,[tx,ty]]=next;
    tried.add(id);
    try{
     const pixels=await parent(tx,ty);
     if(!disposed&&target.has(id)&&!cache.has(id)){forecast.set(id,pixels);counts.forecastLoads++;}
    }catch{counts.forecastFailures++;} // Demand will retry.
   }
  }finally{warming=false;}
 }
 function predict(x,z,vx,vz){
  target=new Map();
  if(Number.isFinite(vx)&&Number.isFinite(vz)&&Math.hypot(vx,vz)>=3){
   const at=t=>fractionalTile(airport.lat-(z+t*vz)/111320,airport.lon+(x+t*vx)/eastScale,10);
   const here=at(0),ahead=at(120),cx=Math.floor(here.x),cy=Math.floor(here.y);
   // Even at accelerated time, advance by at most one row and one column.
   const dx=Math.sign(Math.floor(ahead.x)-cx),dy=Math.sign(Math.floor(ahead.y)-cy);
   if(dx||dy)for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
    const tx=cx+dx+i,ty=cy+dy+j,id=key(10,tx,ty);
    if(Math.abs(tx-cx)<=5&&Math.abs(ty-cy)<=5)continue;
    if(inPack(tx,ty)&&!cache.has(id))target.set(id,[tx,ty]);
   }
  }
  for(const id of forecast.keys())if(!target.has(id))forecast.delete(id);
  if(target.size)void warm();
 }
 function parent(x,y){
  const id=key(10,x,y);
  if(cache.has(id))return Promise.resolve(cache.get(id));
  if(forecast.has(id)){counts.forecastHits++;return Promise.resolve(forecast.get(id));}
  if(!pending.has(id))pending.set(id,base(x,y).finally(()=>pending.delete(id)));
  return pending.get(id);
 }
 async function read(z,x,y){
  if(z===10)return parent(x,y);
  try{return await imageData(source(z,x,y));}
  catch(error){
   const scale=2**(z-10),tx=Math.floor(x/scale),ty=Math.floor(y/scale);
   if(!inPack(tx,ty))throw error;
   const data=await parent(tx,ty);
   counts.expanded++;
   return expandRegionalHeight(data,z,x,y);
  }
 }
 function retire(id,mesh){
  mesh?.removeFromParent();
  mesh?.geometry.dispose(); // All horizon meshes share one material.
  cache.delete(id);
  moving.delete(id);
  counts.evicted++;
 }
 async function refresh(x,z){
  const lat=airport.lat-z/111320,lon=airport.lon+x/eastScale;
  const f=fractionalTile(lat,lon,11),cx=Math.floor(f.x),cy=Math.floor(f.y);
  const anchor=cx+'/'+cy;
  if(anchor===last)return;
  const desired=new Set(),jobs=[];
  // z11 supplies atmospheric relief and default terrain queries. The z10
  // window encloses the 80 km camera far plane at Bjorli +/- 200 km.
  for(const [zoom,radius] of [[11,2],[10,5]]){
   const scale=2**(11-zoom);
   for(let i=-radius;i<=radius;i++)for(let j=-radius;j<=radius;j++){
    const tx=Math.floor(cx/scale)+i,ty=Math.floor(cy/scale)+j,id=key(zoom,tx,ty);
    if(fixed.has(id))continue;
    if(zoom===10&&[0,1].every(a=>[0,1].every(b=>fixed.has(key(11,2*tx+a,2*ty+b)))))continue;
    desired.add(id);
    if(!moving.has(id))jobs.push({id,tx,ty,zoom,d:Math.hypot(i,j)*scale});
   }
  }
  // Reserve a second window during handoff. A failed replacement keeps the
  // previous horizon until retry, bounded even after repeated camera jumps.
  const overflow=moving.size+jobs.length-292;
  if(overflow>0){
   let n=0;
   for(const [id,mesh] of moving)if(!desired.has(id)){
    retire(id,mesh);
    if(++n>=overflow)break;
   }
  }
  jobs.sort((a,b)=>a.d-b.d);
  let complete=true;
  async function pump(){
   while(!disposed&&!queued&&jobs.length){
    const {id,tx,ty,zoom}=jobs.shift();
    try{
     let mesh=null;
     if(zoom===10)mesh=await loadTerrainTile(tx,ty,10,72,null);
     else cache.set(id,await read(11,tx,ty));
     if(disposed)retire(id,mesh);
     else moving.set(id,mesh);
    }catch{complete=false;counts.failed++;}
   }
  }
  last='';
  await Promise.all([pump(),pump(),pump()]);
  if(complete&&!jobs.length){
   for(const [id,mesh] of moving)if(!desired.has(id))retire(id,mesh);
   last=anchor;
  }
 }
 return {
  read,
  start(){
   if(active||disposed)return;
   for(const id of cache.keys())if(id.startsWith('10/')||id.startsWith('11/'))fixed.add(id);
   active=true;
  },
  update(x,z,vx=0,vz=0){
   if(!active||disposed||!Number.isFinite(x)||!Number.isFinite(z))return;
   queued=[x,z,vx,vz];
   if(!busy)busy=(async()=>{
    while(queued&&!disposed){
     const next=queued;queued=null;
     await refresh(...next);
     if(!disposed&&!queued&&last)predict(...next);
    }
   })().finally(()=>{busy=null;});
   return busy;
  },
  get stats(){return {...counts,forecast:forecast.size,warming,moving:moving.size,departure:fixed.size,busy:!!busy,anchor:last};},
  dispose(){disposed=true;queued=null;target.clear();forecast.clear();for(const [id,mesh] of moving)retire(id,mesh);}
 };
}
