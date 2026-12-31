// Round only paired bends of a surveyed way within the same resident tile.
// A quadratic arc replaces equal lengths either side of a corner. Both
// halves evaluate the identical centre and tangent at the original station.
// Cross-tile seams, bridge approaches and junctions keep the survey mitres.
export function roadBends(roads){
 const ends=new Map(),bends=new Map(),blocked=new Set();
 const key=(x,z)=>x+','+z;
 for(const r of roads){
  const [x,z,u,v]=r;
  if(Math.max(Math.abs(x),Math.abs(z),Math.abs(u),Math.abs(v))>5000)continue;
  if(Math.hypot(x-230,z-233)<300||r[11]){
   blocked.add(key(x,z));blocked.add(key(u,v));
   continue;
  }
  for(const point of [key(x,z),key(u,v)]){
   if(!ends.has(point))ends.set(point,[]);
   ends.get(point).push(r);
  }
 }
 for(const [point,pair] of ends){
  if(blocked.has(point))continue;
  // Let the through road cover the end of each narrow access. Widen
  // the entrance on its own side of the junction. No lane or bridge
  // station is moved by this operation.
  if(pair.length>2){
   const width=Math.max(...pair.map(r=>r[4]));
   for(const r of pair){
    if(r[7]||r[5]>1||r[4]>=width||Math.hypot(r[2]-r[0],r[3]-r[1])<5)continue;
    const start=key(r[0],r[1])===point;
    if(start?r[9]:r[10])continue;
    if(!bends.has(r))bends.set(r,{});
    bends.get(r)[start?'entryWidth':'exitWidth']=width;
   }
   continue;
  }
  if(pair.length!==2)continue;
  let [a,b]=pair;
  if(key(a[0],a[1])===point)[a,b]=[b,a];
  if(key(a[2],a[3])!==point||key(b[0],b[1])!==point||a[8]!==b[8]||
     a[4]!==b[4]||a[5]!==b[5]||!a[10]||!b[9])continue;
  const [x,z]=b,la=Math.hypot(x-a[0],z-a[1]),lb=Math.hypot(b[2]-x,b[3]-z);
  if(Math.min(la,lb)<3)continue;
  const ax=(x-a[0])/la,az=(z-a[1])/la,bx=(b[2]-x)/lb,bz=(b[3]-z)/lb;
  const sinHalf=.5*Math.hypot(ax-bx,az-bz);
  if(sinHalf<.045||sinHalf>.79)continue;
  // Limit lateral movement to 1.1 m and keep the inside shoulder from
  // folding over itself when the radius is smaller than the half width.
  const cut=Math.min(.46*la,.46*lb,7,2.2/sinHalf);
  if(cut*(1-sinHalf*sinHalf)<a[4]*.55*sinHalf)continue;
  const arc={x,z,ax,az,bx,bz,cut};
  if(!bends.has(a))bends.set(a,{});
  if(!bends.has(b))bends.set(b,{});
  bends.get(a).end=bends.get(b).start=arc;
 }
 return bends;
}

export function onBend({x,z,ax,az,bx,bz,cut},distance){
 const t=.5+.5*distance/cut,s=1-t;
 const dx=s*ax+t*bx,dz=s*az+t*bz,length=Math.hypot(dx,dz);
 return [x+cut*(t*t*bx-s*s*ax),z+cut*(t*t*bz-s*s*az),dx/length,dz/length];
}
