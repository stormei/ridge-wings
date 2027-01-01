// Offline ENLB reference square. Use only the local review inputs listed in
// ATTRIBUTION.md. No aerial classification or claim of survey accuracy.
// © OpenStreetMap contributors (ODbL) via generate-bjorli-exclusions.mjs.
// channelAt combines © Kartverket N50 and the NVE ELVIS corridor.
import {BJORLI_VEGETATION_EXCLUSIONS as map} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
import {BJORLI_RUNWAY as runway} from '../src/scenery/bjorli/bjorli-airfield-layout.js';
import {airfieldPoint,apronSides} from '../src/scenery/bjorli/bjorli-apron-height.js';
import {apronRunwayEdge,isBjorliRunwayRoute} from '../src/scenery/bjorli/bjorli-airfield-surfaces.js';
import {channelAt} from '../src/scenery/bjorli/m16-channel.js';

const size=1000,min=-500,scale=4,stride=size*scale;
const woodland=1,grass=2,access=3;
const centre=i=>min+(i+.5)/scale;
const start=m=>Math.max(0,Math.min(stride,Math.ceil((m-min)*scale-.5)));

// Even-odd fill at quarter-metre centres. Clip after pairing crossings so
// polygons whose vertices all lie outside the square still cover the tile.
function polygon(grid,ring,value){
 const rows=new Map();
 let [ax,az]=ring.at(-1);
 for(const [bx,bz] of ring){
  const end=start(Math.max(az,bz));
  for(let j=start(Math.min(az,bz));j<end;j++){
   if(!rows.has(j))rows.set(j,[]);
   rows.get(j).push(ax+(centre(j)-az)*(bx-ax)/(bz-az));
  }
  ax=bx;az=bz;
 }
 for(const [j,xs] of rows){
  xs.sort((a,b)=>a-b);
  for(let i=0;i<xs.length;i+=2)grid.fill(value,j*stride+start(xs[i]),j*stride+start(xs[i+1]));
 }
}

function box(grid,x,z,length,width,angle,value){
 const c=Math.cos(angle),s=Math.sin(angle);
 const point=(a,b)=>[x+a*c-b*s,z+a*s+b*c];
 const u=length/2,v=width/2;
 polygon(grid,[point(-u,-v),point(-u,v),point(u,v),point(u,-v)],value);
}

function cap(grid,x,z,r){
 for(let j=start(z-r);j<start(z+r);j++){
  const dx=Math.sqrt(Math.max(0,r*r-(centre(j)-z)**2));
  grid.fill(access,j*stride+start(x-dx),j*stride+start(x+dx));
 }
}

function airfield(grid){
 const {centerX:x,centerZ:z,lengthM,widthM,headingDeg}=runway;
 const angle=(headingDeg-90)*Math.PI/180;
 // Managed grass out to 48 m as in bjorli-ground-mask.js. Use the actual
 // rendered strip in place of the wider OSM-derived runway road buffer.
 box(grid,x,z,lengthM,96,angle,grass);
 box(grid,x,z,lengthM,widthM,angle,access);
 const left=[],right=[];
 for(let row=10;row<=66;row++){
  const [a,b]=apronSides(row);
  for(const [u,edge] of [[a,left],[b,right]]){
   const point=airfieldPoint(u,row===66?apronRunwayEdge(u):row);
   edge.push([point.x,point.z]);
  }
 }
 polygon(grid,[...left,...right.reverse()],access);
}

function infrastructure(grid){
 // Widths are inferred by road class. Structures are oriented rectangles
 // fitted to OSM outlines. No assumptions about gardens or yard limits.
 for(const segment of map.roads){
  const [x,z,u,v,width]=segment,r=width/2;
  if(Math.max(x,u)+r<min||Math.min(x,u)-r>=min+size||
     Math.max(z,v)+r<min||Math.min(z,v)-r>=min+size||isBjorliRunwayRoute(segment))continue;
  box(grid,(x+u)/2,(z+v)/2,Math.hypot(u-x,v-z),width,Math.atan2(v-z,u-x),access);
  cap(grid,x,z,r);cap(grid,u,v,r);
 }
 for(const [x,z,w,d,angle] of map.structures)box(grid,x,z,w,d,angle,access);
}

// Independent water coverage survives road crossings. At each subpixel
// both access and the mapped river veto planting. A zero component means
// no positive evidence for this class. Alpha carries access, never opacity.
export function buildMasks(){
 const [west,north,east,south]=map.coverage;
 if(!(west<=min&&north<=min&&east>=min+size&&south>=min+size))throw new Error('Incomplete ENLB mask inputs');
 const grid=new Uint8Array(stride*stride);
 // Apply the priorities from bjorli-land-cover.js. The local extract
 // contains simplified outer rings. Wetland and urban are unclassified.
 for(const [key,value] of [['grass',grass],['heath',0],['scrub',0],['forest',woodland],
                          ['wetland',0],['agriculture',grass],['urban',0]]){
  for(const ring of map.landCover[key])polygon(grid,ring,value);
 }
 airfield(grid);
 infrastructure(grid);
 const masks=new Uint8Array(size*size*4);
 for(let j=0;j<stride;j++){
  const z=centre(j),row=Math.floor(j/scale)*size;
  for(let i=0;i<stride;i++){
   const index=4*(row+Math.floor(i/scale)),kind=grid[j*stride+i];
   const wet=channelAt(centre(i),z)?.bank>0;
   if(wet)masks[index+2]++;
   if(kind===access)masks[index+3]++;
   else if(!wet&&kind)masks[index+kind-1]++;
  }
 }
 for(let i=0;i<masks.length;i++)masks[i]=Math.round(masks[i]*255/(scale*scale));
 return masks;
}
