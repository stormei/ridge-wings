// The first wide valley layer covers what the pilot sees on a high start.
// Keep the z18 geometry. It borrows a crop of z16 until its own tiles arrive.
export function valleyStart(agl,enabled=true){
 return enabled&&Number.isFinite(agl)&&agl>=550;
}
export function departureRings(rings,wide=false){
 return rings.filter(r=>r.zoom===18||r.zoom===16||r.zoom===12||(wide&&r.zoom===15));
}

// A z18 tile covers one quarter of a z16 tile on each axis. Copy the
// native pixels, without inflating them to 256 or storing under a z18 key.
export function valleyCrop(x,y){
 return {col:Math.floor(x/4),row:Math.floor(y/4),left:(x&3)*64,top:(y&3)*64};
}

// Estimate the footprint of a z17 texel directly below the glider in
// render pixels. Promote the native near layer as its parent approaches
// one pixel per texel. Keep both loading lanes and all horizon geometry.
export function nearImageryPriority({agl,latitude,focalPixels,previous}){
 const texel=360*111320*Math.cos(latitude*Math.PI/180)/(256*2**17);
 const pixels=texel*focalPixels/Math.max(1,agl);
 if(!Number.isFinite(pixels)||pixels<=0)return agl<550;
 return pixels>=(previous ? .75 : .95);
}

// The close and wide lanes run independently. A provisional near grid is
// resident for physics but still needs native imagery. Never block a low
// approach on a background refresh or wait for the entire valley to arrive.
export function refinementRings(rings,now,low=false){
 const due=rings.filter(r=>!r.loading&&(!r.lastCheck||now-r.lastCheck>=r.checkMs));
 const jobs=due.filter(r=>r.mesh&&!r.preview);
 const near=rings.find(r=>r.zoom===18);
 const preview=near?.preview;
 const lanes=preview?[[18,17,15],[14,13]]:[[17,15],[14,13]];
 for(const lane of lanes){
  if(rings.some(r=>lane.includes(r.zoom)&&r.loading&&(!r.mesh||r.preview)))continue;
  const missing=lane.map(z=>due.find(r=>r.zoom===z&&(!r.mesh||r.preview))).find(Boolean);
  if(missing)jobs.push(missing);
 }
 for(const ring of departureRings(due))if(!ring.mesh&&!jobs.includes(ring))jobs.push(ring);
 if(low)jobs.sort((a,b)=>b.zoom-a.zoom);
 return jobs;
}

// Share the live near and wide lanes during shader preparation. Stop
// requesting at the deadline. A late job keeps its normal generation and
// publication guards, so leaving the briefing does not strand a ring.
export async function primeDeparture(rings,load,stopped,limit=2000){
 const seen=new Set(),start=performance.now();
 let alarm,expired=false;
 const stats={requested:[],resident:[],elapsedMs:0,timedOut:false};
 async function fill(){
  while(!expired&&!stopped()){
   const jobs=refinementRings(rings,performance.now(),true)
    .filter(r=>!seen.has(r)&&(!r.mesh||r.preview));
   if(!jobs.length)return;
   await Promise.all(jobs.map(async r=>{
    seen.add(r);
    stats.requested.push(r.zoom);
    await load(r);
    if(!expired&&r.mesh&&!r.preview)stats.resident.push(r.zoom);
   }));
  }
 }
 try{
  await Promise.race([fill(),new Promise(resolve=>{
   alarm=setTimeout(()=>{stats.timedOut=true;resolve();},limit);
  })]);
 }finally{
  expired=true;
  clearTimeout(alarm);
  stats.elapsedMs=performance.now()-start;
 }
 return stats;
}

// Only drop the Terrarium request when the entire tile is covered by the
// resident DTM. Outside and straddling tiles still supply real elevations.
export function withinLocalDtm(airport,north,west,south,east,extent){
 const lonScale=111320*Math.cos(airport.lat*Math.PI/180);
 return Math.max(Math.abs(north-airport.lat)*111320,Math.abs(south-airport.lat)*111320,
  Math.abs(west-airport.lon)*lonScale,Math.abs(east-airport.lon)*lonScale)<=extent;
}

// Draw the correct sub-rectangle of an available coarser tile. Keep these
// pixels out of the native-resolution cache and retry on a later refresh.
export function parentImagery(context,load,...args){
 return withParentImagery(context,async(z,x,y,draw)=>draw(await load(z,x,y)),...args);
}

export async function withParentImagery(context,withImage,zoom,x,y,left,top,size=256,firstDepth=1){
 for(let depth=firstDepth;depth<=3;depth++){
  const scale=2**depth,px=Math.floor(x/scale),py=Math.floor(y/scale);
  let drawing=false;
  try{
   return await withImage(zoom-depth,px,py,image=>{
    drawing=true;
    const w=image.width/scale,h=image.height/scale;
    context.drawImage(image,(x-px*scale)*w,(y-py*scale)*h,w,h,left,top,size,size);
   });
  }catch(error){
   if(drawing||error.name==='AbortError'||depth===3)throw error;
  }
 }
}
