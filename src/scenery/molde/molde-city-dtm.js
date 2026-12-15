// The two overlapping exports share their edge samples. Heights are metres MSL.
import UTIF from 'three/addons/libs/utif.module.js';
const base='https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer/exportImage';
const lat0=62.736,lon0=7.16,mLat=111320,mLon=mLat*Math.cos(lat0*Math.PI/180);
const span=1536,n=span+1,north=1100,west=-1280;
const grids=[null,null];
let pending;
export function decodeCityHeights(bytes,size=n){
 const [page]=UTIF.decode(bytes);
 if(!page||page.t256?.[0]!==size||page.t257?.[0]!==size||page.t258?.[0]!==32||page.t339?.[0]!==3||
    (page.t277?.[0]??1)!==1||(page.t317?.[0]??1)!==1||![1,5,32773].includes(page.t259?.[0]??1))throw Error('Unexpected terrain TIFF');
 UTIF.decodeImage(bytes,page);
 if(page.data?.length!==size*size*4)throw Error('Incomplete terrain raster');
 const view=new DataView(page.data.buffer,page.data.byteOffset,page.data.byteLength),dm=new Int16Array(size*size);
 let valid=0;
 for(let i=0;i<dm.length;i++){
   const h=view.getFloat32(i*4,page.isLE),ok=Number.isFinite(h)&&h>=-100&&h<=2000;
   dm[i]=ok?Math.round(h*10):-32768;if(ok)valid++;
 }
 if(!valid)throw Error('Empty terrain raster');
 return dm;
}
async function fetchHalf(half){
 const x=west+half*span;
 const bbox=[lon0+(x-.5)/mLon,lat0+(north-span-.5)/mLat,lon0+(x+span+.5)/mLon,lat0+(north+.5)/mLat];
 const q=new URLSearchParams({f:'image',bbox:bbox.join(','),bboxSR:'4326',imageSR:'4326',size:n+','+n,format:'tiff',pixelType:'F32',compression:'NONE',adjustAspectRatio:'false',interpolation:'RSP_BilinearInterpolation',renderingRule:'{"rasterFunction":"None"}'});
 const response=await fetch(base+'?'+q,{signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Terrain HTTP '+response.status);
 grids[half]=decodeCityHeights(await response.arrayBuffer());
}
export function loadCityDtm(){
 pending??=Promise.allSettled([fetchHalf(0),fetchHalf(1)]).then(()=>grids.filter(Boolean).length);
 return pending;
}
export function sampleCityDtm(lat,lon,fallback){
 const east=(lon-lon0)*mLon-west,v=north-(lat-lat0)*mLat;
 if(east<0||v<0||east>span*2||v>span)return fallback;
 const half=Math.min(1,Math.floor(east/span)),grid=grids[half];if(!grid)return fallback;
 const u=east-half*span,x=Math.min(span-1,Math.floor(u)),y=Math.min(span-1,Math.floor(v)),i=y*n+x;
 const a=grid[i],b=grid[i+1],c=grid[i+n],d=grid[i+n+1];
 if(Math.min(a,b,c,d)===-32768)return fallback;
 const fx=u-x,fy=v-y,h=((a+(b-a)*fx)*(1-fy)+(c+(d-c)*fx)*fy)*.1;
 const boundary=Math.min(east,2*span-east,v,span-v,grids[1-half]?Infinity:half?u:span-u);
 const weight=Math.min(1,Math.max(0,boundary/24));
 return Number.isFinite(fallback)?fallback+(h-fallback)*weight:h;
}
