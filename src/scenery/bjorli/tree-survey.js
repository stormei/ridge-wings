// Shared tree, shadow and understory rows repeatedly query the same DTM
// points on a new imagery revision. Cache only the permanent survey inside
// its footprint. The caller still evaluates current visual displacement,
// changing clipmaps and any other site's overrides on every lookup.
export function createTreeSurvey({sample,ready,patch,extent,slots=65536,reliefRing,unobstructed,overlay}){
 const xKey=new Float64Array(slots),zKey=new Float64Array(slots),values=new Float64Array(slots);
 const stats={hits:0,misses:0,bytes:values.byteLength*3,tiles:0};
 let active,lastGrid,lastBounds,lastOverlay;
 // A change in a coarser imagery ring cannot move surveyed vegetation.
 // Exclude BOTH the previous and current displacement footprints, including
 // tiles exposed by a move. Call once per revision on this layer only.
 function stableArea(){
  const previous=lastGrid,before=lastBounds,priorOverlay=lastOverlay;
  const visible=reliefRing?.mesh?.visible;
  const bounds=visible?{...reliefRing.bounds}:null;
  lastBounds=bounds;
  lastOverlay=overlay?.();
  const known=!visible||[bounds.minX,bounds.maxX,bounds.minZ,bounds.maxZ].every(Number.isFinite)&&
   bounds.minX<bounds.maxX&&bounds.minZ<bounds.maxZ;
  lastGrid=reliefRing&&known&&ready()&&unobstructed?.()?patch():null;
  if(!lastGrid||lastGrid!==previous||lastOverlay!==priorOverlay)return null;
  return (x,z,right,bottom)=>{
   if(!(x>-extent&&z>-extent&&right<extent&&bottom<extent))return false;
   if(before&&x<=before.maxX&&right>=before.minX&&z<=before.maxZ&&bottom>=before.minZ)return false;
   if(bounds&&x<=bounds.maxX&&right>=bounds.minX&&z<=bounds.maxZ&&bottom>=bounds.minZ)return false;
   stats.tiles++;
   return true;
  };
 }
 return {stats,stableArea,read(x,z){
  if(!(Math.abs(x)<extent&&Math.abs(z)<extent)||!ready())return sample(x,z);
  const current=patch();
  if(!current)return sample(x,z);
  if(current!==active){active=current;values.fill(NaN);}
  // Hash collisions only evict an entry. Never quantize the actual query.
  const i=(Math.imul(Math.floor(x*16),73856093)^Math.imul(Math.floor(z*16),19349663))&(slots-1);
  if(x===xKey[i]&&z===zKey[i]&&Number.isFinite(values[i])){
   stats.hits++;
   return values[i];
  }
  stats.misses++;
  const y=sample(x,z);
  if(Number.isFinite(y)){
   xKey[i]=x;zKey[i]=z;values[i]=y;
  }
  return y;
 }};
}
