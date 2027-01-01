import {terrainBlockSize as BLOCK} from './terrain-block-bounds.js';

// Four sides and the SW–NE diagonal of an aligned square. A set bit
// retains the corresponding midpoint. Adjacent squares decide an edge
// solely from the three shared samples, including at visibility cuts.
const WEST=1,NORTH=2,EAST=4,SOUTH=8,DIAGONAL=16,LARGE=128;
const limit=.06;
function template(mask){
 const size=mask&LARGE?4:2,rows=Array.from({length:size},()=>[]);
 // Local vertex identifiers are 0..8 in north-first order on a 3x3 grid.
 function triangle(a,b,c){
  const row=Math.floor(Math.min(a,b,c)/3)*size/2;
  rows[row].push([a,b,c]);
 }
 function half(a,b,c,m,n,w,t){
  const d=4;
  if(mask&DIAGONAL){
   if(w&&t){
    triangle(a,m,n);triangle(m,b,d);triangle(n,d,c);triangle(n,m,d);
   }else{
    if(w){triangle(a,m,d);triangle(m,b,d);}else triangle(a,b,d);
    if(t){triangle(a,d,n);triangle(n,d,c);}else triangle(a,d,c);
   }
  }else if(w&&t){
   triangle(a,m,n);triangle(m,b,c);triangle(m,c,n);
  }else if(w){
   triangle(a,m,c);triangle(m,b,c);
  }else if(t){
   triangle(a,b,n);triangle(n,b,c);
  }else triangle(a,b,c);
 }
 half(0,6,2,3,1,mask&WEST,mask&NORTH);
 half(8,2,6,5,7,mask&EAST,mask&SOUTH);
 const column=([a,b,c])=>Math.min(a%3,b%3,c%3);
 for(const row of rows)row.sort((a,b)=>column(a)-column(b));
 return rows;
}
const patterns=Array.from({length:32},(_,i)=>template(i));
for(let i=0;i<16;i++)patterns[LARGE+i]=template(LARGE+i);

// Once the fine perimeter and all interior midpoints can be removed,
// compare every sample with the two coarse triangles. Half the tolerance
// leaves room to introduce a neighbour's edge midpoint during stitching.
function planar(p,a,stride){
 const nw=p[a],ne=p[a+12],sw=p[a+4*stride],se=p[a+4*stride+12];
 let error=0;
 for(let j=0;j<=4;j++)for(let i=0;i<=4;i++){
  const h=i+j<=4?nw+((ne-nw)*i+(sw-nw)*j)*.25:se+((sw-se)*(4-i)+(ne-se)*(4-j))*.25;
  error=Math.max(error,Math.abs(p[a+j*stride+i*3]-h));
  if(error>limit/2)return Infinity;
 }
 return error;
}

export function adaptiveGrid(positions,n){
 if(n%2||n<2||positions.length!==3*(n+1)**2||BLOCK%4)throw Error('Expected an even terrain grid with aligned blocks');
 const stride=n+1,row=3*stride,width=n/2,p=positions;
 const flags=new Uint8Array(width*width);
 let maxError=0,full=0,merged2=0,merged4=0;
 function split(k,step,bit){
  const a=p[k-step],b=p[k+step],error=Math.abs(p[k]-(a+b)*.5);
  if(error>limit||Math.abs(a-b)>.74&&error>.017)return bit;
  maxError=Math.max(maxError,error);
  return 0;
 }
 for(let j=0;j<width;j++)for(let i=0;i<width;i++){
  const k=j*width+i;
  if(!i||!j||i===width-1||j===width-1){flags[k]=31;continue;}
  const a=(2*i+1)*3+(2*j+1)*row+1;
  flags[k]=(i===1?WEST:flags[k-1]&EAST?WEST:0)|
   (j===1?NORTH:flags[k-width]&SOUTH?NORTH:0)|
   (i===width-2?EAST:split(a+3,row,EAST))|
   (j===width-2?SOUTH:split(a+row,3,SOUTH))|split(a,row-3,DIAGONAL);
 }
 // Also bound errors where a *new* edge crosses a previous internal
 // triangle edge. All possible intersections are halfway along each
 // edge. MC / NB may appear if a neighbour later requests a midpoint,
 // so consider both before deciding whether the diagonal can be merged.
 for(let j=1;j<width-1;j++)for(let i=1;i<width-1;i++){
  const k=j*width+i;
  if(flags[k]===31)continue;
  const a=(2*i+1)*3+(2*j+1)*row+1;
  const m=p[a],w=p[a-3],e=p[a+3],u=p[a-row],v=p[a+row];
  if(!(flags[k]&DIAGONAL)){
   const ne=p[a-row+3]-m,sw=p[a+row-3]-m;
   const cross=Math.max(Math.abs(w-u+ne),Math.abs(u-w+sw),Math.abs(e-v+sw),Math.abs(v-e+ne))*.5;
   if(cross<=limit){maxError=Math.max(maxError,cross);continue;}
   flags[k]|=DIAGONAL;
  }
  // With the diagonal retained, an unsplit side can introduce the
  // opposite diagonal of the fine corner cell. Restore the original
  // triangulation on that half and propagate the two shared midpoints.
  const nw=Math.abs(p[a-row-3]+m-w-u)*.5,se=Math.abs(p[a+row+3]+m-e-v)*.5;
  if(nw>limit){
   flags[k]|=WEST|NORTH;
   flags[k-1]|=EAST;flags[k-width]|=SOUTH;
  }else maxError=Math.max(maxError,nw);
  if(se>limit){
   flags[k]|=EAST|SOUTH;
   flags[k+1]|=WEST;flags[k+width]|=NORTH;
  }else maxError=Math.max(maxError,se);
 }
 // Never remove a quarter-edge point requested by a neighbouring group.
 for(let j=2;j+1<width-1;j+=2)for(let i=2;i+1<width-1;i+=2){
  const k=j*width+i;
  if(flags[k]|flags[k+1]|flags[k+width]|flags[k+width+1])continue;
  const error=planar(p,6*i+2*j*row+1,row);
  if(error>limit/2)continue;
  maxError=Math.max(maxError,2*error);
  flags[k]=flags[k+1]=flags[k+width]=flags[k+width+1]=LARGE;
  merged4++;
 }
 let triangles=0;
 for(let j=0;j<width;j++)for(let i=0;i<width;i++){
  const k=j*width+i;
  if(flags[k]&LARGE){
   if((j|i)&1)continue;
   flags[k]|=(flags[k-1]&LARGE?0:WEST)|(flags[k-width]&LARGE?0:NORTH)|
     (flags[k+2]&LARGE?0:EAST)|(flags[k+2*width]&LARGE?0:SOUTH);
  }else if(flags[k]===31)full++;
  else merged2++;
  const mask=flags[k]&31;
  triangles+=2+(mask&1)+(mask>>1&1)+(mask>>2&1)+(mask>>3&1)+2*(mask>>4);
 }
 const index=new Uint32Array(triangles*3),columns=Math.ceil(n/BLOCK)+1;
 const offsets=new Uint32Array(n*columns);
 const relative=[0,1,2,stride,stride+1,stride+2,2*stride,2*stride+1,2*stride+2];
 let at=0;
 for(let y=0;y<n;y++){
  for(let x=0;x<n;x+=2){
   if(x%BLOCK===0)offsets[y*columns+x/BLOCK]=at;
   let code=flags[(y>>1)*width+(x>>1)],step=1;
   if(code&LARGE){
    if(x&2)continue;
    step=2;
    code=flags[(y>>2)*2*width+(x>>1)];
   }
   const dy=y%(2*step),origin=(y-dy)*stride+x;
   const list=patterns[code][dy];
   for(let i=0;i<list.length;i++){
    const t=list[i];
    index[at++]=origin+step*relative[t[0]];
    index[at++]=origin+step*relative[t[1]];
    index[at++]=origin+step*relative[t[2]];
   }
  }
  offsets[(y+1)*columns-1]=at;
 }
 return {index,offsets,flags,triangles,full,merged2,merged4,maxError};
}

// Same triangles as rendering. x,z are fractional cell coordinates,
// including the last vertex at n. The caller handles the out-of-grid case.
export function adaptiveHeight(flags,n,x,z,positions,slope){
 const width=n/2;
 let i=Math.min(width-1,Math.floor(x/2)),j=Math.min(width-1,Math.floor(z/2));
 let code=flags[j*width+i],step=1;
 if(code&LARGE){
  i&=~1;j&=~1;
  code=flags[j*width+i];
  step=2;
 }
 const u=(x-2*i)/step,v=(z-2*j)/step,stride=n+1;
 const base=3*(2*j*stride+2*i)+1,rows=patterns[code];
 for(let row=0;row<rows.length;row++){
  const list=rows[row];
  for(let k=0;k<list.length;k++){
   const t=list[k],a=t[0],b=t[1],c=t[2];
   const ax=a%3,az=(a/3)|0,bx=b%3,bz=(b/3)|0,cx=c%3,cz=(c/3)|0;
   const det=(bz-az)*(cx-ax)-(bx-ax)*(cz-az);
   const wb=((v-az)*(cx-ax)-(u-ax)*(cz-az))/det;
   const wc=((bz-az)*(u-ax)-(bx-ax)*(v-az))/det,wa=1-wb-wc;
   if(Math.min(wa,wb,wc)>=-1e-9){
    const ha=positions[base+3*step*(az*stride+ax)],hb=positions[base+3*step*(bz*stride+bx)],hc=positions[base+3*step*(cz*stride+cx)];
    if(slope){
     slope.x=((bz-az)*(hc-ha)-(cz-az)*(hb-ha))/(det*step);
     slope.z=((cx-ax)*(hb-ha)-(bx-ax)*(hc-ha))/(det*step);
    }
    return wa*ha+wb*hb+wc*hc;
   }
  }
 }
 return null;
}
