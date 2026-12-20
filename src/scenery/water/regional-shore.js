import {LESJASKOGSVATNET_WATER} from '../bjorli/bjorli-water-data.js';
import {scanLakeRows} from './hydro-tile.js';

// One texel per M14 scanline. Keep an extra half cell beyond the saturation
// radius so a window shift cannot turn its old edge into a false bank.
const cell=4,side=1024,range=128,halo=range/cell+1,width=side+2*halo;
const tileSpan=20000,anchor=512;

export function shoreWindow({x,z},masks){
 const left=Math.round(x/anchor)*anchor-side*cell/2;
 const top=Math.round(z/anchor)*anchor-side*cell/2;
 const subset=new Map();
 let key=left+':'+top;
 const i0=Math.floor((left-halo*cell)/tileSpan),j0=Math.floor((top-halo*cell)/tileSpan);
 const i1=Math.floor((left+(side+halo)*cell-1)/tileSpan),j1=Math.floor((top+(side+halo)*cell-1)/tileSpan);
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
  const id=i+'_'+j;
  if(!masks.has(id))continue;
  subset.set(id,masks.get(id));key+='|'+id;
 }
 return {key,x:left,z:top,size:side*cell,subset};
}

// Squared Euclidean distance to the nearest dry texel. First find the
// horizontal distance in each row, then the lower envelope of the resulting
// parabolas in each column. Both passes take linear time.
export function regionalShore({key,x,z,size,subset}){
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
 const data=new Uint8Array(side*side);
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
   const p=sites[active],dist=(Math.sqrt(field[p*width+col]+(p-r)**2)-.5)*cell;
   data[(r-halo)*side+col-halo]=Math.round(255*Math.min(1,Math.max(0,dist)/range));
  }
 }
 return {key,x,z,size,data};
}
