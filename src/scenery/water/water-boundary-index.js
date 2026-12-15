// Exact ray crossings, indexed by north/south band. No boundary simplification.
function indexRing(ring){
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(const [x,z] of ring){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);}
 const step=64,bands=Array.from({length:Math.max(1,Math.ceil((maxZ-minZ)/step)+1)},()=>[]);
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [xi,zi]=ring[i],[xj,zj]=ring[j];if(zi===zj)continue;
  const edge=[xi,zi,xj,zj];
  for(let b=Math.floor((Math.min(zi,zj)-minZ)/step);b<=Math.floor((Math.max(zi,zj)-minZ)/step);b++)bands[b].push(edge);
 }
 return (x,z)=>{
  if(x<minX||x>maxX||z<minZ||z>maxZ)return false;
  let inside=false;
  for(const [xi,zi,xj,zj] of bands[Math.floor((z-minZ)/step)]){
   if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)inside=!inside;
  }
  return inside;
 };
}
export function createWaterBoundaryIndex(polygons){
 const entries=polygons.map(p=>({outer:indexRing(p.outer),holes:p.holes.map(indexRing)}));
 return (x,z)=>entries.some(p=>p.outer(x,z)&&!p.holes.some(h=>h(x,z)));
}
