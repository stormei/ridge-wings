// Preserve material batching inside each tier. Solid scenery should write
// depth before cutout foliage even if distant pages streamed in first.
// Cover and reverse-depth sky retain their dedicated first/last slots.
export function sceneryOrder(sky,cover=null){
 return (a,b)=>{
  const x=a.getMesh(),y=b.getMesh();
  if(x===y)return 0;
  if(x===cover||y===sky)return -1;
  if(y===cover||x===sky)return 1;
  return (x.forestTier??0)-(y.forestTier??0)||x.material.uniqueId-y.material.uniqueId;
 };
}
