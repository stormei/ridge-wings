// Existing Kartverket flight-film rasters, EPSG:4326, north first.
// Bounds, encoding and attribution in public/terrain/trollveggen/source.txt.
// These elevations are visual only. Do not publish to the contact DEM cache.
import {railwayBed} from '../bjorli/kylling-track.js';
import surveys from './bjorli-surveys.json' with {type:'json'};
import secondary from './secondary-surveys.json' with {type:'json'};

// Bucket small sheets once in both the worker and the main thread.
const buckets=new Map(),sheets=Object.values(secondary);
const cell=(x,z)=>x+z*65536;
for(const a of sheets){
 for(let x=Math.floor(a.west*40);x<=a.east*40;x++)
  for(let z=Math.floor(a.south*80);z<=a.north*80;z++){
   const key=cell(x,z);
   if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push(a);
  }
}
const valley={west:7.709,east:7.835,south:62.480,north:62.536,width:840,height:800,fade:220};
const crest={west:7.700,east:7.744,south:62.473,north:62.494,width:2200,height:2300,fade:120};
const localEastScale=111320*Math.cos(62.235*Math.PI/180);
const eastScale=111320*Math.cos(62.5*Math.PI/180);

function sample(a,data,lat,lon,fallback){
 if(!data||lon<=a.west||lon>=a.east||lat<=a.south||lat>=a.north)return fallback;
 const x=Math.max(0,Math.min(a.width-1,(lon-a.west)*a.width/(a.east-a.west)-.5));
 const y=Math.max(0,Math.min(a.height-1,(a.north-lat)*a.height/(a.north-a.south)-.5));
 const i=Math.min(a.width-2,Math.floor(x)),j=Math.min(a.height-2,Math.floor(y));
 const u=x-i,v=y-j,p=(a.offset??0)+j*a.width+i,q=p+a.width;
 const h=.1*((1-v)*((1-u)*data[p]+u*data[p+1])+v*((1-u)*data[q]+u*data[q+1]));
 const margin=Math.min(Math.min(lon-a.west,a.east-lon)*eastScale,Math.min(lat-a.south,a.north-lat)*111320);
 const t=Math.min(1,margin/a.fade);
 return fallback+(h-fallback)*t*t*(3-2*t);
}

export function sampleTrollDetail(detail,lat,lon,fallback,pitch=0){
 if(!detail)return fallback;
 if(detail.secondary){
  const local=buckets.get(cell(Math.floor(lon*40),Math.floor(lat*80)));
  if(local)for(const a of local)fallback=sample(a,detail.secondary,lat,lon,fallback);
 }
 // The older crest survey remains the most detailed source on Trollveggen.
 if(detail.bridge&&lat>surveys.bridge.south&&lat<surveys.bridge.north&&lon>surveys.bridge.west&&lon<surveys.bridge.east){
  const h=sample(surveys.bridge,detail.bridge,lat,lon,fallback);
  return railwayBed((lon-8.245278)*localEastScale,(62.235-lat)*111320,h);
 }
 if(detail.mardal&&lat>surveys.mardal.south&&lat<surveys.mardal.north)return sample(surveys.mardal,detail.mardal,lat,lon,fallback);
 if(detail.sletta&&lat>surveys.sletta.south&&lat<surveys.sletta.north)return sample(surveys.sletta,detail.sletta,lat,lon,fallback);
 if(detail.rana&&lat>surveys.rana.south&&lat<surveys.rana.north)return sample(surveys.rana,detail.rana,lat,lon,fallback);
 let base=sample(valley,detail.valley,lat,lon,fallback);
 if(detail.wall)base=sample(surveys.wall,detail.wall,lat,lon,base);
 if(detail.horn)base=sample(surveys.horn,detail.horn,lat,lon,base);
 const center=sample(crest,detail.crest,lat,lon,base);
 // A single metre-wide tooth can span an entire coarse mesh cell.
 // Filter only inside the crest sheet, retaining its exact outer boundary.
 if(!detail.crest||pitch<=1.1||lat<=crest.south||lat>=crest.north||lon<=crest.west||lon>=crest.east)return center;
 const radius=Math.min(24,pitch*.72,(lat-crest.south)*111320,(crest.north-lat)*111320,
  (lon-crest.west)*eastScale,(crest.east-lon)*eastScale);
 let sum=0;
 for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
  const h=x||y?sample(crest,detail.crest,lat+y*radius/111320,lon+x*radius/eastScale,base):center;
  sum+=h*(x?1:2)*(y?1:2);
 }
 return sum/16;
}

async function decode(name,signal){
 const high=name==='crest';
 const response=await fetch((surveys[name]||name==='secondary')?'/terrain/bjorli-'+name+'.u16':'/terrain/trollveggen/'+(high?'crest-dtm.png':'valley-dtm.u16'),{signal});
 if(!response.ok)throw Error('HTTP '+response.status);
 if(!high){
  const bytes=new DataView(await response.arrayBuffer());
  const count=name==='secondary'?sheets.reduce((n,a)=>n+a.width*a.height,0):(surveys[name]??valley).width*(surveys[name]??valley).height;
  if(bytes.byteLength!==2*count)throw Error('Invalid valley DTM size');
  const data=new Uint16Array(bytes.byteLength/2);
  for(let i=0;i<data.length;i++)data[i]=bytes.getUint16(2*i,true);
  return data;
 }
 const image=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'});
 try{
  signal.throwIfAborted();
  const {width,height}=crest;
  if(image.width!==width||image.height!==height)throw Error('Invalid crest DTM size');
  const ctx=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0);
  const rgba=ctx.getImageData(0,0,width,height).data;
  const data=new Uint16Array(width*height);
  for(let i=0;i<data.length;i++)data[i]=rgba[4*i]*256+rgba[4*i+1];
  return data;
 }finally{image.close();}
}

// A single immutable set for the flight. Wait only on rings touching the
// survey, publishing all at once to avoid seams between overlapping LODs.
// Keep successful data until disposal so repeated crossings need no reload.
export function createTrollDetail(load=decode,includeLandmarks=false){
 const controller=new AbortController();
 const names=includeLandmarks?['valley','crest',...Object.keys(surveys),'secondary']:['valley','crest'];
 let pending,detail=null;
 const stats={loads:0,failed:0,bytes:0};
 async function read(name){
  stats.loads++;
  try{
   const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]);
   return await load(name,signal);
  }catch(error){
   if(!controller.signal.aborted){
    stats.failed++;
    console.warn('Trollveggen '+name+' DTM unavailable, using underlying elevation',error);
   }
   return null;
  }
 }
 return {stats,get detail(){return detail;},
  ensure(north,west,south,east){
   const touches=a=>north>a.south&&south<a.north&&west<a.east&&east>a.west;
   if(controller.signal.aborted||(!touches(crest)&&!touches(valley)&&!(includeLandmarks&&(Object.values(surveys).some(touches)||sheets.some(touches)))))return;
   return pending??=Promise.all(names.map(read)).then(layers=>{
    if(controller.signal.aborted)return;
    detail=Object.fromEntries(names.map((name,i)=>[name,layers[i]]));
    stats.bytes=layers.reduce((sum,layer)=>sum+(layer?.byteLength??0),0);
   });
  },
  sample(lat,lon,h,pitch){return sampleTrollDetail(detail,lat,lon,h,pitch);},
  dispose(){controller.abort();detail=null;stats.bytes=0;}
 };
}
