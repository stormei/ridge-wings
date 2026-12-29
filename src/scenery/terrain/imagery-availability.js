// ArcGIS tilemap returns a row-major mask. Ask once per aligned block and
// only bypass the network for an explicit zero. A cache hit takes precedence.
export function createImageryAvailability(request=fetch){
 const blocks=new Map(),side=16;
 const stats={blocks:0,unknown:0,absent:0};
 async function read(path,left,top){
  stats.blocks++;
  try{
   const response=await request(path,{signal:AbortSignal.timeout(1500),credentials:'omit'});
   if(response.ok){
    const {valid,location:l,data}=await response.json();
    if(valid===true&&l?.left===left&&l.top===top&&l.height===side&&l.width===side&&
       Array.isArray(data)&&data.length===side*side)return data;
   }
  }catch{} // An unavailable or adjusted mask is never evidence of missing imagery.
  stats.unknown++;
 }
 async function missing(url){
  const match=/^https:\/\/server\.arcgisonline\.com(\/ArcGIS\/rest\/services\/World_Imagery\/MapServer)\/tile\/(19|20)\/(\d+)\/(\d+)\?blankTile=false$/.exec(url);
  if(!match)return false;
  const [,root,z,y,x]=match,left=x-x%side,top=y-y%side;
  const path='https://server.arcgisonline.com'+root+'/tilemap/'+z+'/'+top+'/'+left+'/'+side+'/'+side+'?f=json';
  if(!blocks.has(path)){
   if(blocks.size>=64)blocks.delete(blocks.keys().next().value);
   blocks.set(path,read(path,left,top));
  }
  const data=await blocks.get(path);
  if(data?.[(y-top)*side+(x-left)]!==0)return false;
  stats.absent++;
  return true;
 }
 return {stats,missing};
}

// At Molde's latitude the 8-tile z19 atlas spans about 285 m. Keep the
// current eye in its sharp interior even on turns and accelerated flights.
export function nearAtlasCentre(x,z,vx,vz){
 const speed=Math.hypot(vx,vz);
 if(!Number.isFinite(speed)||speed<1)return {x,z};
 const seconds=Math.min(1.5,45/speed);
 return {x:x+vx*seconds,z:z+vz*seconds};
}
