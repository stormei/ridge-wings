// A spatial index of actual bank segments for the finest terrain grids.
// Only retain cells within the shelf width. The sparse 4 m scanline through
// each point gives a starting side, corrected by exact vector crossings.
const cell=32,radius=5;
const indexes=new WeakMap();
function index(edges){
 if(indexes.has(edges))return indexes.get(edges);
 const bins=new Map();
 for(let k=0;k<edges.length;k+=5){
  const x=edges[k],z=edges[k+1],a=edges[k+2],b=edges[k+3];
  for(let j=Math.floor((Math.min(z,b)-radius)/cell);j<=Math.floor((Math.max(z,b)+radius)/cell);j++)
   for(let i=Math.floor((Math.min(x,a)-radius)/cell);i<=Math.floor((Math.max(x,a)+radius)/cell);i++){
    const key=i+j*65536;
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(k);
   }
 }
 indexes.set(edges,bins);
 return bins;
}

export function bankEdges(out,rings,level){
 for(const ring of rings){
  let [x,z]=ring.at(-1);
  for(const [a,b] of ring){
   if(a!==x||b!==z)out.push(x,z,a,b,level);
   x=a;z=b;
  }
 }
}

export function primaryBanks(airport){
 const edges=[];
 for(const {outer,holes} of airport.waterPolygons)bankEdges(edges,[outer,...holes],airport.waterElevationM);
 return new Float32Array(edges);
}

// All heights are MSL here. This shapes the opaque visual mesh only.
// Return null outside the narrow fit to preserve the normal grid path.
export function fitShelf(edges,x,z,ground,wet,regional=false){
 if(!edges?.length)return null;
 const list=index(edges).get(Math.floor(x/cell)+Math.floor(z/cell)*65536);
 if(!list)return null;
 let best=radius*radius,level;
 const refZ=Math.floor(z/4)*4+2;
 for(const k of list){
  const a=edges[k],b=edges[k+1],u=edges[k+2],v=edges[k+3];
  const dx=u-a,dz=v-b;
  const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)));
  const d=(x-a-t*dx)**2+(z-b-t*dz)**2;
  if(d<best){best=d;level=edges[k+4];}
  if(regional&&(a>x)!==(u>x)){
   const crossing=b+(x-a)*dz/dx;
   if((crossing>z)!==(crossing>refZ))wet=!wet;
  }
 }
 if(level==null)return null;
 const distance=Math.sqrt(best);
 if(wet)return level-.28-1.97*distance/radius;
 const t=distance/radius;
 const rise=Math.max(.08,Math.min(distance*.65,ground-level));
 return level+rise+(ground-level-rise)*t*t*(3-2*t);
}
