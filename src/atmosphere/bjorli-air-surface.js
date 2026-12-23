import {readRasterTile} from '../scenery/vegetation/raster-tile.js';

const size=2240;
const classes=['unknown','forest','scrub/heath','grass','agriculture','urban','rock','snow','water','wetland','wetland','scrub/heath'];
const smooth=x=>x*x*(3-2*x);

// Weather-only terrain. Keep the airborne field independent of camera LOD,
// vegetation residency, mesh morphs and the ground used by JSBSim.
export function bjorliAirSurface(base,bytes){
 if(bytes.byteLength!==size*size*2)throw Error('Invalid regional air surface');
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const node=(i,j)=>data.getUint16(2*(i+j*size),true);
 function atmosphereMsl(x,z,info){
  const r=Math.hypot(x,z);
  if(!(r<107000))return base.atmosphereMsl(x,z,info);
  // DEM cells average nodes 0..90 m. Land classes are at the cell centre.
  const u=x/100+size/2-.45,v=z/100+size/2-.45;
  const i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j;
  const a=node(i,j)&4095,b=node(i+1,j)&4095,c=node(i,j+1)&4095,d=node(i+1,j+1)&4095;
  if(Math.max(a,b,c,d)===4095)return base.atmosphereMsl(x,z,info);
  const h=(a+(b-a)*fx)*(1-fz)+(c+(d-c)*fx)*fz;
  const local=Math.max(Math.abs(x),Math.abs(z));
  let weight=1;
  if(local<7400)weight=smooth(Math.max(0,(local-5600)/1800));
  if(r>105000)weight=1-smooth((r-105000)/2000);
  let out=h;
  if(weight<1){
   const fallback=base.atmosphereMsl(x,z,info);
   if(Number.isFinite(fallback)){
    if(!weight)return fallback;
    out=fallback+(h-fallback)*weight;
   }else weight=1;
  }
  if(info){
   const kind=node(Math.floor(u+.45),Math.floor(v+.45))>>12;
   const surface=classes[kind]??'unknown';
   if(weight===1||!info.surface||info.surface==='unknown'||surface==='water')info.surface=surface;
   info.source='M28 NHM'+(weight<1?' blend':'');
   info.resolutionM=100;info.available=true;info.regionalWeight=weight;
  }
  return out;
 }
 function atmosphereSample(x,z,spacingM=110){
  const info={};
  const elevationMslM=atmosphereMsl(x,z,info);
  if(!info.regionalWeight)return base.atmosphereSample(x,z,spacingM);
  if(!(spacingM>0&&Number.isFinite(spacingM)))throw new RangeError('Expected positive spacing in metres');
  const east=atmosphereMsl(x+spacingM,z),west=atmosphereMsl(x-spacingM,z);
  const south=atmosphereMsl(x,z+spacingM),north=atmosphereMsl(x,z-spacingM);
  if(![east,west,south,north].every(Number.isFinite)){
   return {...info,elevationMslM,normal:null,slopeDeg:null,aspectDeg:null};
  }
  const dx=(east-west)/(2*spacingM),dz=(south-north)/(2*spacingM);
  const length=Math.hypot(dx,1,dz);
  return {...info,elevationMslM,normal:{x:-dx/length,y:1/length,z:-dz/length},
   slopeDeg:Math.atan(Math.hypot(dx,dz))*180/Math.PI,
   aspectDeg:dx||dz?(Math.atan2(-dx,dz)*180/Math.PI+360)%360:null};
 }
 return {bjorliAtlas:true,frame:base.frame,atmosphereMsl,atmosphereSample,regionalGrid:bytes};
}

export async function loadAirSurface(base){
 const data=await readRasterTile('/terrain/bjorli-air.bin',size*size*2,AbortSignal.timeout(15000),fetch);
 return bjorliAirSurface(base,data);
}
