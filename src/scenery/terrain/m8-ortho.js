// Local ENLB RGB is georeferenced in simulator metres (east, south).
// Preserve the stream's original XYZ keys and 256px tile budget. Composite
// at the tile decoder so the shared persistent cache stays provider-only.
const lat=62.235,lon=8.245278,metres=111320;
const eastScale=metres*Math.cos(lat*Math.PI/180);
const root='/terrain/m8/';
const tiles=/^https:\/\/server\.arcgisonline\.com\/ArcGIS\/rest\/services\/World_Imagery\/MapServer\/tile\/(16|17|18)\/(\d+)\/(\d+)\?blankTile=false$/;
const limit=4096;
export function orthoFootprint(url){
 const m=tiles.exec(url);
 if(!m)return;
 const n=2**Number(m[1]),y=Number(m[2]),x=Number(m[3]);
 const east=i=>(360*i/n-180-lon)*eastScale;
 const south=i=>(lat-Math.atan(Math.sinh(Math.PI*(1-2*i/n)))*180/Math.PI)*metres;
 return [east(x),south(y),east(x+1),south(y+1)];
}

export function orthoDimensions(manifest){
 const {version,site,source,epoch,licence,attribution,stepM,boundsEastSouthM:b,image}=manifest;
 if(version!==1||site!=='ENLB'||![source,licence,attribution].every(v=>typeof v==='string'&&v.trim())||
    !/^\d{4}(-\d{2}-\d{2})?$/.test(String(epoch))||!Number.isFinite(stepM)||stepM<=0||
    !Array.isArray(b)||b.length!==4||!b.every(Number.isFinite)||image!=='ortho.png')throw Error('Invalid ENLB orthophoto manifest');
 const w=(b[2]-b[0])/stepM,h=(b[3]-b[1])/stepM;
 if(![w,h].every(v=>Number.isInteger(v)&&v>0&&v<=limit))throw Error('ENLB orthophoto dimensions out of range');
 return [w,h];
}

// A truecolour PNG can still have a transparent colour key (tRNS).
// Inspect only the header chunks, never read back the full GPU bitmap.
export function opaquePng(bytes){
 if(bytes.byteLength<41)return false;
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(data.getUint32(0)!==0x89504e47||data.getUint32(4)!==0x0d0a1a0a||
    data.getUint32(8)!==13||data.getUint32(12)!==0x49484452||bytes[25]!==2)return false;
 for(let pos=33;pos+8<=bytes.length;pos+=12+data.getUint32(pos)){
  const type=data.getUint32(pos+4);
  if(type===0x74524e53)return false; // tRNS
  if(type===0x49444154)return true; // IDAT
 }
 return false;
}

function covered({manifest,opaque},[x,z,e,s]){
 if(!opaque)return false;
 const [w,n,right,bottom]=manifest.boundsEastSouthM;
 return x>=w+32&&z>=n+32&&e<=right-32&&s<=bottom-32;
}

async function readPack(signal){
 const response=await fetch(root+'ortho.json',{signal,cache:'no-cache'});
 if(!response.ok)throw Error('ENLB orthophoto manifest unavailable');
 const manifest=await response.json();
 const [w,h]=orthoDimensions(manifest);
 const photo=await fetch(root+manifest.image,{signal,cache:'no-cache'});
 if(!photo.ok)throw Error('ENLB orthophoto unavailable');
 const blob=await photo.blob();
 const opaque=opaquePng(new Uint8Array(await blob.slice(0,4096).arrayBuffer()));
 const image=await createImageBitmap(blob);
 if(signal.aborted||image.width!==w||image.height!==h){
  image.close();
  throw Error('ENLB orthophoto unavailable or misaligned');
 }
 return {manifest,image,opaque};
}

// Both adjacent tiles evaluate the same metric edge. Map the entire source
// in one transform, relying on canvas clipping for partial coverage.
export function drawOrtho(canvas,base,{image,manifest},footprint){
 const [x,z,e,s]=footprint,[west,north,east,south]=manifest.boundsEastSouthM;
 if(x>=east||z>=south||e<=west||s<=north)return base;
 const c=canvas.getContext('2d');
 const u=m=>(m-x)*256/(e-x),v=m=>(m-z)*256/(s-z);
 const x0=u(west),z0=v(north),x1=u(east),z1=v(south);
 // Request mip-aware filtering when a coarser ring spans several survey
 // pixels per sample. Keep the native tile's filter narrow for sharp detail.
 c.imageSmoothingQuality=e-x>384*manifest.stepM?'medium':'low';
 c.globalCompositeOperation='copy';
 c.drawImage(image,x0,z0,x1-x0,z1-z0);
 // The outer band fades over 32 m, including corners. Keep source nodata
 // transparent so the existing aerial remains visible through survey holes.
 c.globalCompositeOperation='destination-in';
 const fade=Math.min(32,(east-west)/2,(south-north)/2);
 for(const [a,b,horizontal] of [[x0,u(west+fade),true],[x1,u(east-fade),true],
                                [z0,v(north+fade),false],[z1,v(south-fade),false]]){
  if(Math.max(a,b)<=0||Math.min(a,b)>=256)continue;
  const g=horizontal?c.createLinearGradient(a,0,b,0):c.createLinearGradient(0,a,0,b);
  g.addColorStop(0,'transparent');
  g.addColorStop(1,'black');
  c.fillStyle=g;
  c.fillRect(0,0,256,256);
 }
 if(base){
  c.globalCompositeOperation='destination-over';
  c.drawImage(base,0,0,256,256);
 }
 return canvas.transferToImageBitmap();
}

export function createM8Ortho(provider,read=readPack){
 const stats={state:'idle',tiles:0,localOnly:0,bytes:0};
 const controller=new AbortController();
 let request,canvas,pack;
 async function open(){
  stats.state='loading';
  try{
   pack=await read(AbortSignal.any([controller.signal,AbortSignal.timeout(6000)]));
   if(controller.signal.aborted){pack.image.close();return;}
   canvas=new OffscreenCanvas(256,256);
   const {manifest:{source,epoch,licence,attribution,stepM},image}=pack;
   Object.assign(stats,{state:'ready',source,epoch,licence,attribution,stepM,bytes:image.width*image.height*4});
   return pack;
  }catch(error){
   pack?.image.close();
   if(!controller.signal.aborted)Object.assign(stats,{state:'fallback',reason:error.message});
  }
 }
 async function load(url,signal,speculative){
  const footprint=orthoFootprint(url);
  if(!footprint||controller.signal.aborted)return provider(url,signal,speculative);
  // Run the exact same compositor in the existing decoding worker when
  // available, so no provider tile has to cross the thread boundary twice.
  if(provider.withOrtho)return provider.withOrtho(url,signal,speculative,stats);
  request??=open();
  const source=await request;
  signal.throwIfAborted();
  if(source&&!controller.signal.aborted&&covered(source,footprint)){
   try{
    const result=drawOrtho(canvas,null,source,footprint);
    stats.tiles++;stats.localOnly++;
    return result;
   }catch(error){
    stats.reason=error.message;
    return provider(url,signal,speculative);
   }
  }
  const base=await provider(url,signal,speculative);
  if(!base)return base;
  if(signal.aborted){base.close?.();signal.throwIfAborted();}
  if(!source||controller.signal.aborted)return base;
  try{
   const result=drawOrtho(canvas,base,source,footprint);
   if(result!==base){stats.tiles++;base.close?.();}
   return result;
  }catch(error){
   stats.reason=error.message;
   return base;
  }
 }
 return {load,stats,dispose(){
  controller.abort();
  pack?.image.close();
  canvas=null;
  stats.state='disposed';stats.bytes=0;
 }};
}
