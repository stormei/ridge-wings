// Both halves store sine of the elevation of the highest visible terrain.
// Clockwise from east in scene east/south coordinates. Align each scanline
// to the WebGPU upload pitch. The existing far and outer grids are 449/321.
export const halfWidth=512,outerRow=464,rows=800;
const directions=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];

export function horizonGrid(lod,outer){
 if(!lod)return null;
 const {baseHeights,bounds,segments:s}=lod;
 if(!bounds||!Number.isInteger(s)||s<=0||s>=(outer?rows-outerRow:outerRow)||
     baseHeights?.length!==(s+1)**2)return null;
 const {minX,minZ,maxX,maxZ}=bounds;
 if(![minX,minZ,maxX,maxZ].every(Number.isFinite)||!(maxX>minX&&maxZ>minZ))return null;
 return {baseHeights,segments:s,bounds};
}

// From each sunward edge maintain the upper convex hull of visible
// blockers along a scanline. A hidden vertex can never become visible
// farther along that line. Each sample is pushed once and popped at most
// once per direction, including narrow distant crests.
export function skyline(grid){
 const {baseHeights:h,segments:s,bounds:b}=grid;
 const n=s+1,dx=(b.maxX-b.minX)/s,dz=(b.maxZ-b.minZ)/s;
 const out=new Uint8Array(n*n*8),stack=new Int32Array(n);
 for(let channel=0;channel<8;channel++){
  const [x,z]=directions[channel],step=x+z*n;
  const spacing=Math.hypot(x*dx,z*dz);
  function line(i,count){
   let depth=0;
   for(let j=0;j<count;j++,i-=step){
    const y=h[i];
    if(!Number.isFinite(y)){depth=0;continue;}
    while(depth>1){
     const a=stack[depth-1],b=stack[depth-2];
     if((h[i+(j-a)*step]-y)*(j-b)>(h[i+(j-b)*step]-y)*(j-a))break;
     depth--;
    }
    if(depth){
     const d=j-stack[depth-1],rise=h[i+d*step]-y;
     if(rise>0)out[i*8+channel]=Math.round(255*rise/Math.sqrt(rise*rise+(d*spacing)**2));
    }
    stack[depth++]=j;
   }
  }
  if(x)for(let row=0;row<n;row++)line(row*n+(x>0?s:0),z>0?row+1:z<0?n-row:n);
  if(z)for(let col=0;col<n;col++){
   if(x&&col===(x>0?s:0))continue;
   line((z>0?s*n:0)+col,x>0?col+1:x<0?n-col:n);
  }
 }
 return out;
}

// Merge distant skyline into the local grid in the worker. The outer
// border converges to the bilinear parent so all rings use just two taps.
export function packSkyline(far,local){
 const pixels=new Uint8Array(halfWidth*2*rows*4);
 for(const field of [far,local]){
  if(!field)continue;
  const {segments:s,bounds:b,values}=field;
  const row=field===far?0:outerRow;
  const p=far?.bounds,m=far?.segments;
  for(let j=0;j<=s;j++)for(let i=0;i<=s;i++){
   const src=8*(j*(s+1)+i),dst=4*((row+j)*halfWidth*2+i);
   const edge=Math.min(i,j,s-i,s-j);
   const t=Math.min(1,edge/(s*.08)),weight=t*t*(3-2*t);
   let u=0,v=0,base=-1;
   if(row&&far){
    const x=(b.minX-p.minX+i*(b.maxX-b.minX)/s)*m/(p.maxX-p.minX);
    const z=(b.minZ-p.minZ+j*(b.maxZ-b.minZ)/s)*m/(p.maxZ-p.minZ);
    if(x>=0&&x<=m&&z>=0&&z<=m){
     const a=Math.min(m-1,Math.floor(x)),c=Math.min(m-1,Math.floor(z));
     base=8*(a+c*(m+1));u=x-a;v=z-c;
    }
   }
   for(let k=0;k<8;k++){
    let parent=0;
    if(base>=0){
     const f=far.values,a=base+k,c=a+8*(m+1);
     parent=(1-v)*((1-u)*f[a]+u*f[a+8])+v*((1-u)*f[c]+u*f[c+8]);
    }
    pixels[dst+(k&3)+(k>=4?4*halfWidth:0)]=Math.round(parent+weight*Math.max(0,values[src+k]-parent));
   }
  }
 }
 return pixels;
}
