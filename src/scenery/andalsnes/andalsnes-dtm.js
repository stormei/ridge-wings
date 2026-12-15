// Read native metre elevations from Kartverket. Request samples at the spacing
// of the regional and close terrain meshes rather than rescaling a colour DEM.
const service='https://hoydedata.no/arcgis/rest/services/NHM_DTM_25833/ImageServer/exportImage';
const areas=[
 {west:7.616,east:7.755,south:62.513,north:62.587,width:1400,height:1600},
 {west:7.680,east:7.698,south:62.562,north:62.572,width:928,height:1114},
];
let pending;
export async function loadArea(area){
 const {west,east,south,north,width,height}=area;
 const params=new URLSearchParams({bbox:[west,south,east,north].join(','),bboxSR:'4326',imageSR:'4326',size:[width,height].join(','),
  format:'tiff',pixelType:'F32',renderingRule:'{"rasterFunction":"None"}',interpolation:'RSP_BilinearInterpolation',adjustAspectRatio:'false',f:'image'});
 const [response,{default:utif}]=await Promise.all([fetch(service+'?'+params,{signal:AbortSignal.timeout(18000)}),import('three/addons/libs/utif.module.js')]);
 if(!response.ok)throw Error('Terrain HTTP '+response.status);
 const buffer=await response.arrayBuffer(),[image]=utif.decode(buffer);
 if(image?.t258?.[0]!==32||image.t339?.[0]!==3)throw Error('Expected float elevations');
 utif.decodeImage(buffer,image);
 if(image.width!==width||image.height!==height||image.data.byteLength!==width*height*4)throw Error('Elevation grid dimensions');
 area.data=new DataView(image.data.buffer,image.data.byteOffset,image.data.byteLength);
 area.little=new Uint8Array(buffer)[0]===73;
}
export function loadAndalsnesDtm(){
 return pending??=Promise.allSettled(areas.map(loadArea));
}
export function sampleAndalsnesDtm(lat,lon,fallback){
 return sampleDtmAreas(areas,lat,lon,fallback);
}
export function sampleDtmAreas(grids,lat,lon,fallback){
 for(let i=grids.length-1;i>=0;i--){
  const a=grids[i];
  if(!a.data||lon<=a.west||lon>=a.east||lat<=a.south||lat>=a.north)continue;
  const x=Math.max(0,Math.min(a.width-1.001,(lon-a.west)/(a.east-a.west)*a.width-.5));
  const y=Math.max(0,Math.min(a.height-1.001,(a.north-lat)/(a.north-a.south)*a.height-.5));
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const at=(dx,dy)=>a.data.getFloat32(((iy+dy)*a.width+ix+dx)*4,a.little);
  const h=(at(0,0)*(1-fx)+at(1,0)*fx)*(1-fy)+(at(0,1)*(1-fx)+at(1,1)*fx)*fy;
  if(h>=-5&&h<2200)return h;
 }
 return fallback;
}
