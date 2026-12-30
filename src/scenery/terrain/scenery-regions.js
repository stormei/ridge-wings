// The simulator uses metres east/south in a plane fixed at the departure.
// Each authored site uses that same projection at its own latitude.
const scale=lat=>111320*Math.cos(lat*Math.PI/180);
export function siteFrame(origin,site){
 const x=(site.lon-origin.lon)*scale(origin.lat),z=(origin.lat-site.lat)*111320;
 const y=site.elevationM-origin.elevationM,sx=scale(origin.lat)/scale(site.lat);
 return {x,y,z,sx,
  local(point,out){
   out.x=(point.x-x)/sx;out.z=point.z-z;out.y=point.y-y;
   return out;
  },
  bounds(b){return {minX:(b.minX-x)/sx,maxX:(b.maxX-x)/sx,minZ:b.minZ-z,maxZ:b.maxZ-z};}
 };
}

// Retain the actual terrain buffers and their version stamps. The terrain
// sampler interpolates only Y, so local views need no copied vertex arrays.
export function localRings(frame,rings){
 return rings.map(source=>{
  let current,view;
  return {
   get zoom(){return source.zoom;},get name(){return source.name;},
   get key(){return source.key;},get segments(){return source.segments;},
   get mesh(){return source.mesh;},heightOffset:frame.y,
   get bounds(){
    if(source.bounds!==current){current=source.bounds;view=current&&frame.bounds(current);}
    return view;
   }
  };
 });
}

export function coverage(rings,x,z){
 for(const r of rings){
  const b=r.bounds;
  if(r.mesh?.visible&&b&&x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ)return r.zoom;
 }
 return 0;
}

// Load ahead of visibility, keep a wider retirement radius to avoid
// rebuilding on every orbit. No pending load may attach after departure.
export function createSceneryRegions({origin,sites,rings,load,report=()=>{},warn=console.warn}){
 const records=Object.entries(sites).filter(([,site])=>site.icao!==origin.icao).map(([id,site])=>{
  const frame=siteFrame(origin,site);
  return {id,site,frame,rings:localRings(frame,rings),eye:{},phase:'away',retry:0,serial:0};
 });
 function publish(r,phase){
  if(phase!==r.phase){r.phase=phase;report(r.id,phase);}
 }
 function retire(r){
  r.serial++;
  r.controller?.abort();r.controller=null;
  r.instance?.dispose();r.instance=null;
  publish(r,'away');
 }
 function update(position,now,dt,world){
  for(const r of records){
   const {frame,eye}=r;
   frame.local(position,eye);
   const distance=Math.hypot(eye.x,eye.z);
   if(distance>18000){
    if(r.phase!=='away')retire(r);
    continue;
   }
   const lead=world&&!world.pressure&&world.track.far;
   const approaching=lead&&Math.hypot(eye.x+lead.x/frame.sx,eye.z+lead.z)<14000;
   if(r.phase==='away'&&(distance<14000||approaching)&&now>=r.retry){
    const ticket=++r.serial;
    r.controller=new AbortController();
    publish(r,'loading');
    load(r,r.controller.signal).then(instance=>{
     if(ticket!==r.serial){instance.dispose();return;}
     r.instance=instance;publish(r,'resident');
    }).catch(error=>{
     if(ticket!==r.serial)return;
     r.retry=now+15000;retire(r);warn('Scenery load failed',r.id,error);
    });
   }
   if(!r.instance)continue;
   const zoom=coverage(rings,frame.x,frame.z);
   const active=distance<11000&&zoom>=12;
   const detail=active&&distance<5000&&zoom>=14;
   publish(r,detail?'detail':active?'visible':'resident');
   r.instance.update(eye,now,dt,active,detail);
  }
 }
 return {update,dispose(){for(const r of records)retire(r);}};
}
