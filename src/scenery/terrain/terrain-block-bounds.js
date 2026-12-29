// Include the shared row and column at each block edge. Float64 keeps
// the same extrema and two-metre guard as the original Box3 scan.
export const terrainBlockSize=32;
const BLOCK=terrainBlockSize;
export function terrainBlockBounds(position,n){
 const data=position.array??position;
 const boxes=new Float64Array(6*Math.ceil(n/BLOCK)**2);
 let offset=0;
 for(let y=0;y<n;y+=BLOCK)for(let x=0;x<n;x+=BLOCK){
  // Scan the same vertices directly, without a vector conversion per
  // grid point on every terrain refresh. Keep irregular coastlines.
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  const bottom=Math.min(y+BLOCK,n),right=Math.min(x+BLOCK,n);
  for(let j=y;j<=bottom;j++)for(let i=x;i<=right;i++){
   const k=j*(n+1)+i;
   const a=data[3*k],b=data[3*k+1],c=data[3*k+2];
   x0=Math.min(x0,a);y0=Math.min(y0,b);z0=Math.min(z0,c);
   x1=Math.max(x1,a);y1=Math.max(y1,b);z1=Math.max(z1,c);
  }
  // Leave a guard around block edges for float32 projection rounding.
  boxes[offset++]=x0-2;boxes[offset++]=y0-2;boxes[offset++]=z0-2;
  boxes[offset++]=x1+2;boxes[offset++]=y1+2;boxes[offset++]=z1+2;
 }
 return boxes;
}
