import {distanceField} from './water-wasm.js';
import {LESJASKOGSVATNET_WATER} from '../bjorli/bjorli-water-data.js';
import {scanLakeRows} from './hydro-tile.js';

// One texel per M14 scanline. Keep an extra half cell beyond the saturation
// radius so a window shift cannot turn its old edge into a false bank.
const cell=4,side=1024,range=128,halo=range/cell+1,width=side+2*halo;
const tileSpan=20000;

export function shoreWindow({x,z},masks,anchor=512){
 const left=Math.round(x/anchor)*anchor-side*cell/2;
 const top=Math.round(z/anchor)*anchor-side*cell/2;
 const subset=new Map();
 let key=left+':'+top;
 const i0=Math.floor((left-halo*cell)/tileSpan),j0=Math.floor((top-halo*cell)/tileSpan);
 const i1=Math.floor((left+(side+halo)*cell-1)/tileSpan),j1=Math.floor((top+(side+halo)*cell-1)/tileSpan);
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
  const id=i+'_'+j;
  if(!masks.has(id))continue;
  const {offsets,values}=masks.get(id);
  subset.set(id,{offsets,values});key+='|'+id;
 }
 return {key,x:left,z:top,size:side*cell,subset};
}

// Squared Euclidean distance to the nearest dry texel. First find the
// horizontal distance in each row, then the lower envelope of the resulting
// parabolas in each column. Both passes take linear time.
export function regionalShore({key,x,z,size,subset,near}){
 const left=x-halo*cell,top=z-halo*cell;
 const field=new Uint16Array(width*width);
 function fill(r,a,b){
  const lo=Math.max(0,Math.ceil((a-left)/cell-.5));
  const hi=Math.min(width,Math.ceil((b-left)/cell-.5));
  if(lo<hi)field.fill(1,r*width+lo,r*width+hi);
 }
 // The detailed OSM lake is intentionally absent from NVE tiles. Rasterize
 // its rings into the optical field only. All parts are in tile 0_0.
 if(left<tileSpan&&top<tileSpan&&left+width*cell>0&&top+width*cell>0){
  const rows=Array.from({length:width},()=>[]);
  for(const {outer,holes} of LESJASKOGSVATNET_WATER)
   scanLakeRows([outer,...holes],rows,left,top,width*cell,0);
  for(let r=0;r<width;r++){
   const row=rows[r];
   for(let k=0;k<row.length;k+=3)fill(r,row[k],row[k+1]);
  }
 }
 for(const [id,{offsets,values}] of subset){
  const j=Number(id.split('_')[1]);
  const start=(top-j*tileSpan)/cell;
  for(let r=Math.max(0,-start);r<Math.min(width,tileSpan/cell-start);r++){
   const row=r+start;
   for(let k=offsets[row];k<offsets[row+1];k+=3)fill(r,values[k],values[k+1]);
  }
 }
 const native=distanceField(field,width,halo,false);
 const data=native??new Uint8Array(side*side);
 if(!native)transform(field,width,halo,(i,d)=>{data[i]=Math.round(255*Math.min(1,d*cell/range));});
 const result={key,x,z,size,data};
 if(near)result.detail=fineShore(near);
 return result;
}

function transform(field,width,halo,write){
 for(let row=0;row<field.length;row+=width){
  // Saturate at the halo distance. Distances fit in the 16-bit buffer.
  let d=halo;
  for(let i=row;i<row+width;i++){
   d=field[i]?Math.min(halo,d+1):0;
   field[i]=d;
  }
  d=halo;
  for(let i=row+width-1;i>=row;i--){
   d=Math.min(d+1,field[i]);
   field[i]=d*d;
  }
 }
 const sites=new Int32Array(width),cuts=new Float64Array(width);
 for(let col=halo;col<side+halo;col++){
  let k=0;sites[0]=0;cuts[0]=-Infinity;
  for(let r=1;r<width;r++){
   const value=field[r*width+col]+r*r;
   let cut;
   for(;;){
    const p=sites[k];
    cut=(value-field[p*width+col]-p*p)/(2*(r-p));
    if(cut>cuts[k])break;
    k--;
   }
   sites[++k]=r;cuts[k]=cut;
  }
  let active=0;
  for(let r=halo;r<side+halo;r++){
   while(active<k&&cuts[active+1]<r)active++;
   const p=sites[active],d2=field[p*width+col]+(p-r)**2;
   if(d2)write((r-halo)*side+col-halo,Math.sqrt(d2)-.5);
  }
 }
}

// The 1 m field shares the coarse centre. A 65 m halo covers the full
// representable signed distance so overlapping windows agree at their edges.
const pad=65,n=side+2*pad,stride=64,points=side/stride+3;
export function nearWindow(shore,lakes,sampleHeight){
 const x=shore.x+(shore.size-side)/2,z=shore.z+(shore.size-side)/2;
 const meshes=[];
 // The worker buffers use ENLB metres even when the render mesh has
 // been translated and scaled for a different departure.
 for(const lake of lakes.values()){
  const {positions:vertices,indices}=lake;
  if(!lake.bounds){
   let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity;
   for(let i=0;i<vertices.length;i+=3){
    west=Math.min(west,vertices[i]);east=Math.max(east,vertices[i]);
    north=Math.min(north,vertices[i+2]);south=Math.max(south,vertices[i+2]);
   }
   lake.bounds={west,east,north,south};
  }
  const {west,east,north,south}=lake.bounds;
  if(east<x-pad||west>x+side+pad||south<z-pad||north>z+side+pad)continue;
  meshes.push({vertices,indices});
 }
 // Coarse world-aligned relief avoids reading heights per texel. Differences
 // cancel the airport datum. This is an optical proxy, not sounded depth.
 const heights=new Float32Array(points*points);
 for(let j=0;j<points;j++)for(let i=0;i<points;i++){
  const y=sampleHeight(x+(i-1)*stride,z+(j-1)*stride);
  heights[j*points+i]=Number.isFinite(y)?y:0;
 }
 return {x,z,meshes,heights};
}

function fineShore({x,z,meshes,heights}){
 const left=x-pad,top=z-pad,wet=new Uint8Array(n*n);
 const rows=Array.from({length:n},()=>[]);
 if(left<tileSpan&&top<tileSpan&&left+n>0&&top+n>0)
  for(const {outer,holes} of LESJASKOGSVATNET_WATER)
   scanLakeRows([outer,...holes],rows,left,top,n,0,1);
 for(let j=0;j<n;j++){
  const row=rows[j];
  for(let k=0;k<row.length;k+=3)
   wet.fill(1,j*n+Math.ceil(row[k]-left-.5),j*n+Math.ceil(row[k+1]-left-.5));
 }
 // Rasterize the real NVE triangles (including island cutouts), never
 // upsample the 4 m scanlines. Sort vertices in increasing south coordinate.
 for(const {vertices:v,indices} of meshes)for(let i=0;i<indices.length;i+=3){
  let a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
  if(v[a+2]>v[b+2])[a,b]=[b,a];
  if(v[b+2]>v[c+2])[b,c]=[c,b];
  if(v[a+2]>v[b+2])[a,b]=[b,a];
  const lo=Math.max(0,Math.ceil(v[a+2]-top-.5)),hi=Math.min(n,Math.ceil(v[c+2]-top-.5));
  for(let j=lo;j<hi;j++){
   const y=top+j+.5,u=y<v[b+2]?a:b,w=y<v[b+2]?b:c;
   const p=v[a]+(y-v[a+2])*(v[c]-v[a])/(v[c+2]-v[a+2]);
   const q=v[u]+(y-v[u+2])*(v[w]-v[u])/(v[w+2]-v[u+2]);
   const start=Math.max(0,Math.ceil(Math.min(p,q)-left-.5));
   const end=Math.min(n,Math.ceil(Math.max(p,q)-left-.5));
   if(start<end)wet.fill(1,j*n+start,j*n+end);
  }
 }
 const detail=new Uint8Array(2*side*side),native=distanceField(wet,n,pad,true);
 if(native){
  for(let i=0;i<native.length;i++)detail[2*i]=native[i];
 }else{
  const scratch=new Uint16Array(n*n);
  scratch.set(wet);
  transform(scratch,n,pad,(i,d)=>{detail[2*i]=Math.min(255,128+Math.round(2*d));});
  for(let i=0;i<wet.length;i++)scratch[i]=1-wet[i];
  transform(scratch,n,pad,(i,d)=>{detail[2*i]=Math.max(0,128-Math.round(2*d));});
 }
 // Retain the steeper one-sided grade to carry the dry bank into shallows.
 const slopes=new Float32Array(heights.length);
 for(let j=1;j<points-1;j++)for(let i=1;i<points-1;i++){
  const p=j*points+i,h=heights[p];
  slopes[p]=Math.min(1,Math.max(Math.abs(h-heights[p-1]),Math.abs(h-heights[p+1]),
   Math.abs(h-heights[p-points]),Math.abs(h-heights[p+points]))/stride);
 }
 for(let j=0;j<side;j++)for(let i=0;i<side;i++){
  const u=(i+.5)/stride,v=(j+.5)/stride,p=(1+Math.floor(v))*points+1+Math.floor(u);
  const a=u%1,b=v%1;
  detail[2*(j*side+i)+1]=Math.round(255*((1-b)*((1-a)*slopes[p]+a*slopes[p+1])+
   b*((1-a)*slopes[p+points]+a*slopes[p+points+1])));
 }
 return detail;
}
