import {imageryFeatherWidth} from './terrain-imagery-feather.js';

const tile=256;

// Coordinates in the newly requested canvas. Positive dx means its first
// column used to be dx pixels into the old image, likewise for dy.
function overlap(size,dx,dy,mx=0,my=0){
 const width=size-Math.abs(dx)-2*mx,height=size-Math.abs(dy)-2*my;
 if(width<=0||height<=0)return null;
 return {x:Math.max(0,-dx)+mx,y:Math.max(0,-dy)+my,width,height,dx,dy};
}

export function planCoverShift(lod,startX,startY){
 const {count,fade,startX:oldX,startY:oldY,fallbackKeys,fallbackTiles=0}=lod;
 if(![count,startX,startY,oldX,oldY].every(Number.isInteger)||!Number.isFinite(fade))return null;
 // Only a recorded native key can safely distinguish a parent substitute
 // from the adjacent valid pixels. A legacy incomplete record needs a reload.
 if(fallbackTiles!==(fallbackKeys?.size??0))return null;
 const size=count*tile,dx=(startX-oldX)*tile,dy=(startY-oldY)*tile;
 if(!dx&&!dy&&!fallbackTiles)return null;
 const raw=overlap(size,dx,dy);
 if(!raw)return null;
 const reuse=(x,y)=>x*tile>=raw.x&&y*tile>=raw.y&&x*tile<raw.x+raw.width&&y*tile<raw.y+raw.height&&
  !fallbackKeys?.has((x+startX)+'/'+(y+startY));
 // The two edges perpendicular to motion have different feather weights.
 // A repair may also change the downsample near any edge. In that case
 // keep just the completely sharp interior and refresh the full perimeter.
 const edge=imageryFeatherWidth(size,fade);
 const keep=overlap(size,dx,dy,dx||fallbackTiles?edge:0,dy||fallbackTiles?edge:0);
 const patches=[];
 let repairs=0;
 if(keep){
  const {x,y,width,height}=keep;
  const add=(x,y,width,height)=>{if(width>0&&height>0)patches.push({x,y,width,height});};
  add(0,0,size,y);
  add(0,y+height,size,size-y-height);
  add(0,y,x,height);
  add(x+width,y,size-x-width,height);
  for(const key of fallbackKeys??[]){
   const [tx,ty]=key.split('/').map(Number);
   const left=(tx-startX)*tile,top=(ty-startY)*tile;
   if(left<0||top<0||left>=size||top>=size)continue;
   repairs++;
   const u=Math.max(left,x),v=Math.max(top,y);
   add(u,v,Math.min(left+tile,x+width)-u,Math.min(top+tile,y+height)-v);
  }
 }
 // For little overlap or many holes, one full feather is cheaper than
 // transferring a batch of small images. Raw tile reuse still applies.
 const changed=patches.reduce((n,r)=>n+r.width*r.height,0);
 const partial=keep&&patches.length<=8&&changed<size*size*.8;
 return {raw,reuse,repairs,keep:partial?keep:null,patches:partial?patches:null};
}

export function blitOverlap(context,image,{x,y,width,height,dx,dy}){
 context.drawImage(image,x+dx,y+dy,width,height,x,y,width,height);
}

// Only CPU mosaics can be lent to another job. Display canvases may still
// be referenced by WebGPU uploads and reflection passes on later frames.
export function createCoverPool(makeCanvas,stats,budget=48*1024*1024){
 const idle=new Map(),owned=new WeakSet();
 const bytes=size=>size*size*4;
 function evict(){
  const [size,canvas]=idle.entries().next().value;
  idle.delete(size);
  stats.pooledBytes-=bytes(size);
  canvas.width=canvas.height=0;
 }
 function shift(lod,startX,startY){
  const previous=lod.sourceCanvas,display=lod.mesh?.material?.map?.image,size=lod.count*tile;
  if(previous?.width!==size||previous.height!==size||display?.width!==size||display.height!==size)return null;
  const plan=planCoverShift(lod,startX,startY);
  if(!plan)return null;
  const source=idle.get(size)??makeCanvas(size,size);
  if(idle.delete(size)){stats.pooledBytes-=bytes(size);stats.canvasesReused++;}
  owned.add(previous);
  owned.add(source);
  // Keep the live source unchanged until the new grid and imagery both
  // succeed. A failed request may still have asynchronous decodes in flight.
  blitOverlap(source.getContext('2d',{willReadFrequently:true}),previous,plan.raw);
  return {...plan,source,display};
 }
 function release(canvas){
  const size=canvas.width;
  if(idle.get(size)===canvas)return;
  if(!owned.delete(canvas)||idle.has(size)||bytes(size)>budget){canvas.width=canvas.height=0;return;}
  while(stats.pooledBytes+bytes(size)>budget)evict();
  stats.pooledBytes+=bytes(size);
  idle.set(size,canvas);
 }
 return {shift,release,dispose(){while(idle.size)evict();}};
}
