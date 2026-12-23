import {bjorliDtm10Grid} from '../../../../scenery/bjorli/bjorli-dtm10.js';
import {bjorliDtm1Grid} from '../../../../scenery/bjorli/bjorli-dtm1.js';
import {reliefPixels} from './relief.mjs';

// Native resolution sheets are prepared one at a time off the render thread.
// Only intersecting, already resident 10 m sheets can enter the detail cache.
export function terrainSheet(){
 const sheets=new Map();
 let worker,busy=false,failed=false,revision=0,style;
 function dispose(){
  worker?.terminate();worker=null;busy=false;
  for(const sheet of sheets.values())sheet.bitmap.close();
  sheets.clear();
 }
 function request(kind,key,source,x,z,settings){
  if(!source||busy||failed||sheets.has(key))return;
  try{
   worker??=new Worker(new URL('./terrain-sheet-worker.js',import.meta.url),{type:'module'});
   busy=true;
   worker.onerror=worker.onmessageerror=()=>{failed=true;dispose();revision++;};
   worker.onmessage=({data:bitmap})=>{
    sheets.set(key,{kind,bitmap,x,z});
    busy=false;revision++;
   };
   worker.postMessage({kind,source,x,z,settings});
  }catch{failed=true;dispose();revision++;}
 }
 function update(span,x,z,s){
  const {palette,shadows,offset,water,terrain}=s;
  const settings={palette,shadows,offset,water,terrain};
  const key=[palette,shadows,offset,water].join();
  if(style!==key){dispose();style=key;revision++;}
  if(!terrain||failed)return revision;
  const {regional,local}=s.provider;
  request('overview','overview',regional?.bytes,0,0,settings);
  const extent=Math.max(Math.abs(x),Math.abs(z))-span/2;
  if(local&&extent<8000){
   const survey=bjorliDtm10Grid();
   request('survey','survey',survey,0,0,settings);
   const patch=bjorliDtm1Grid();
   if(extent<1000&&span<6400&&patch)request('airfield','airfield',patch,0,0,settings);
  }
  // Keep at most the same twelve tiles as the scenery cache. Drop a
  // retired sheet immediately and use the regional overview underneath.
  const detail=regional?.detail;
  if(detail){
   for(const [id,sheet] of sheets){
    if(sheet.kind==='detail'&&!detail.resident((sheet.x-4000)/8000,(sheet.z-4000)/8000)){
     sheet.bitmap.close();sheets.delete(id);revision++;
    }
   }
   if(span<64000&&!busy){
    const cx=Math.floor(x/8000),cz=Math.floor(z/8000);
    const radius=Math.ceil(span/16000);
    for(let r=0;r<=radius&&!busy;r++)for(let i=-r;i<=r&&!busy;i++)for(let j=-r;j<=r&&!busy;j++){
     if(Math.max(Math.abs(i),Math.abs(j))!==r)continue;
     const ix=cx+i,iz=cz+j,u=ix*8000+4000,v=iz*8000+4000;
     if(Math.max(Math.abs(x-u),Math.abs(z-v))>=4000+span/2)continue;
     request('detail',ix+','+iz,detail.resident(ix,iz),u,v,settings);
    }
   }
  }
  return revision;
 }
 function paint(ctx,span,x,z,s){
  const size=ctx.canvas.width,k=size/span;
  if(!s.terrain){ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);return}
  const outside=Math.max(Math.abs(x),Math.abs(z))+span/2>8000;
  if((outside&&!sheets.has('overview'))||(!outside&&!sheets.has('survey'))){
   // A bounded preview also handles disabled workers and missing packs.
   const grid=document.createElement('canvas');
   grid.width=grid.height=96;
   const pixels=reliefPixels(96,span,x,z,s.provider.height,s);
   grid.getContext('2d').putImageData(new ImageData(pixels,96),0,0);
   ctx.drawImage(grid,0,0,size,size);
  }else if(outside){
   ctx.fillStyle='#bfc5c9';ctx.fillRect(0,0,size,size);
   ctx.beginPath();
   for(let u=0;u<2*size;u+=14){ctx.moveTo(0,u);ctx.lineTo(u,0)}
   ctx.strokeStyle='#a5abaf';ctx.lineWidth=1.5;ctx.stroke();
  }
  function draw(sheet,extent){
   if(!sheet)return;
   const {bitmap,x:u,z:v}=sheet;
   const left=Math.max(u-extent,x-span/2),right=Math.min(u+extent,x+span/2);
   const top=Math.max(v-extent,z-span/2),bottom=Math.min(v+extent,z+span/2);
   if(left>=right||top>=bottom)return;
   const w=right-left,h=bottom-top,r=bitmap.width/(2*extent);
   ctx.drawImage(bitmap,(left-u+extent)*r,(top-v+extent)*r,w*r,h*r,size/2+(left-x)*k,size/2+(top-z)*k,w*k,h*k);
  }
  draw(sheets.get('overview'),112000);
  if(span<64000)for(const sheet of sheets.values())if(sheet.kind==='detail')draw(sheet,4000);
  draw(sheets.get('survey'),8000);
  if(k>.1)draw(sheets.get('airfield'),1000);
 }
 return {paint,update,dispose};
}
