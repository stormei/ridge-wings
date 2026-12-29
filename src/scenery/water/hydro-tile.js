import {lakeMesh,waterKernel} from './water-wasm.js';
import {bankEdges} from '../terrain/lake-shelf.js';
import {waterTriangles} from './water-triangles.js';

// Sparse scanlines. All tiles use the same world lattice. Even/odd crossings
// preserve islands without allocating a 5000² raster per 20 km tile.
const step=4;
export function scanLakeRows(rings,rows,x0,z0,span,height,spacing=step){
 const crossings=new Map();
 for(const ring of rings){
  let [ax,az]=ring.at(-1);
  for(const [bx,bz] of ring){
   const lo=Math.max(0,Math.ceil((Math.min(az,bz)-z0)/spacing-.5));
   const hi=Math.min(span/spacing,Math.ceil((Math.max(az,bz)-z0)/spacing-.5));
   for(let j=lo;j<hi;j++){
    if(!crossings.has(j))crossings.set(j,[]);
    crossings.get(j).push(ax+(bx-ax)*(z0+(j+.5)*spacing-az)/(bz-az));
   }
   ax=bx;az=bz;
  }
 }
 for(const [j,row] of crossings){
  row.sort((a,b)=>a-b);
  for(let i=0;i+1<row.length;i+=2){
   const a=Math.max(x0,row[i]),b=Math.min(x0+span,row[i+1]);
   if(a<b)rows[j].push(a,b,height);
  }
 }
}

export function prepareHydroTile({lakes,rivers},id,span=20000,detail=false,levels=null){
 const edges=[];
 const [x0,z0]=id.split('_').map(n=>Number(n)*span);
 const rows=Array.from({length:span/step},()=>[]),batches=new Map();
 let skipped=0;
 for(const lake of lakes){
  // Only replace the old DEM estimate. NVE levels, including zero, win.
  const elevation=(lake.estimated?levels?.[lake.id]:null)??lake.elevation;
  if(!Number.isFinite(elevation)){skipped++;continue;}
  for(const [i,{outer,holes=[]}] of lake.polygons.entries()){
   if(outer.length<3)continue;
   const border=outer.some(([x,z])=>x<x0||x>=x0+span||z<z0||z>=z0+span);
   const key=border?'lake:'+lake.id+':'+i:'tile:'+id;
   const rings=[outer,...holes];
   const {points,indices:faces}=waterTriangles(rings);
   if(!faces.length){skipped++;continue;}
   if(detail)bankEdges(edges,rings,elevation);
   scanLakeRows(rings,rows,x0,z0,span,elevation);
   if(!batches.has(key))batches.set(key,{key,positions:[],indices:[],parts:[],count:0});
   const batch=batches.get(key),{positions,indices}=batch,base=batch.count;
   batch.count+=points.length/2;
   const mesh=waterKernel.current&&points.length>=128&&lakeMesh(points,faces,elevation,base);
   if(mesh){
    if(positions.length){batch.parts.push({positions,indices});batch.positions=[];batch.indices=[];}
    batch.parts.push(mesh);continue;
   }
   for(let j=0;j<points.length;j+=2)positions.push(points[j],elevation+.06,points[j+1]);
   for(let j=0;j<faces.length;j+=3)indices.push(base+faces[j],base+faces[j+2],base+faces[j+1]);
  }
 }
 const offsets=new Uint32Array(rows.length+1);
 for(let j=0;j<rows.length;j++)offsets[j+1]=offsets[j]+rows[j].length;
 const mask={offsets,values:new Float32Array(rows.flat())};
 if(edges.length)mask.edges=new Float32Array(edges);
 const meshes=Array.from(batches.values(),b=>{
  if(!b.parts.length)return {key:b.key,positions:new Float32Array(b.positions),indices:new Uint32Array(b.indices)};
  if(b.positions.length)b.parts.push({positions:b.positions,indices:b.indices});
  if(b.parts.length===1)return {key:b.key,...b.parts[0]};
  const positions=new Float32Array(b.count*3),indices=new Uint32Array(b.parts.reduce((n,p)=>n+p.indices.length,0));
  let v=0,i=0;
  for(const part of b.parts){
   positions.set(part.positions,v);indices.set(part.indices,i);
   v+=part.positions.length;i+=part.indices.length;
  }
  return {key:b.key,positions,indices};
 });
 // Keep downstream order. Index channel segments for vegetation exclusion.
 const reaches=[],channels=new Map();
 for(const {id,points,width} of rivers){
  if(points.length<2)continue;
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(const [x,z] of points){
   minX=Math.min(x,minX);minZ=Math.min(z,minZ);maxX=Math.max(x,maxX);maxZ=Math.max(z,maxZ);
  }
  const radius=(width>0?width:4)/2;
  reaches.push({id,points,minX,minZ,maxX,maxZ,width:radius*2});
  for(let k=1;k<points.length;k++){
   const [x,z]=points[k-1],[u,v]=points[k];
   const dx=u-x,dz=v-z;
   const segment=[x,z,dx,dz,1/(dx*dx+dz*dz||1),radius*radius];
   for(let i=Math.floor((Math.min(x,u)-radius)/128);i<=Math.floor((Math.max(x,u)+radius)/128);i++)
    for(let j=Math.floor((Math.min(z,v)-radius)/128);j<=Math.floor((Math.max(z,v)+radius)/128);j++){
     const key=i+j*65536;
     if(!channels.has(key))channels.set(key,[]);
     channels.get(key).push(segment);
    }
  }
 }
 return {mask,meshes,reaches,channels,skipped,lakeCount:lakes.length};
}

export function lakeLevel(masks,x,z,span=20000){
 const i=Math.floor(x/span),j=Math.floor(z/span),mask=masks.get(i+'_'+j);
 if(!mask)return null;
 const row=Math.floor((z-j*span)/step),{offsets,values}=mask;
 for(let k=offsets[row];k<offsets[row+1];k+=3)if(x>=values[k]&&x<values[k+1])return values[k+2];
 return null;
}

export function insideChannel(tiles,x,z){
 const tile=tiles.get(Math.floor(x/20000)+'_'+Math.floor(z/20000));
 const segments=tile?.channels.get(Math.floor(x/128)+Math.floor(z/128)*65536);
 if(!segments)return false;
 for(const [u,v,dx,dz,inverseLengthSquared,r2] of segments){
  const t=Math.min(1,Math.max(0,((x-u)*dx+(z-v)*dz)*inverseLengthSquared));
  if((x-u-dx*t)**2+(z-v-dz*t)**2<=r2)return true;
 }
 return false;
}
