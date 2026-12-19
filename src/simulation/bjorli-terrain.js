import {BJORLI_RUNWAY} from '../scenery/bjorli/bjorli-airfield-layout.js';
import {createLocalFrame} from './local-frame.js';
import {sampleBjorliDtm10} from '../scenery/bjorli/bjorli-dtm10.js';
import {bjorliDtm1Grid,sampleDtm1Grid} from '../scenery/bjorli/bjorli-dtm1.js';
import {bjorliLandClassAt} from '../scenery/bjorli/bjorli-land-cover.js';
import {bjorliApronTerrainHeight,isBjorliApronArea} from '../scenery/bjorli/bjorli-apron-height.js';
import {createWaterBoundaryIndex} from '../scenery/water/water-boundary-index.js';
import {fractionalTile,sampleElevationTiles} from '../scenery/terrain/terrain-grid-source.js';

const surfaces=['unknown','forest','scrub/heath','grass','agriculture','wetland','urban'];
const clamp01=v=>Math.min(1,Math.max(0,v));
const degrees=180/Math.PI;

// A point query never initiates a request. The Map and the raster getters
// remain live across streaming updates. No visual offsets, morphs or lake beds.
export function createBjorliTerrain(airport,tiles,{dtm10=sampleBjorliDtm10,dtm1=bjorliDtm1Grid}={}){
 const frame=createLocalFrame(airport);
 const water=createWaterBoundaryIndex(airport.waterPolygons??[]);
 const sin=Math.sin(airport.headingDeg/degrees),cos=Math.cos(airport.headingDeg/degrees);

 function elevationMsl(x,z,info){
  if(!Number.isFinite(x)||!Number.isFinite(z))return null;
  if(water(x,z)&&Number.isFinite(airport.waterElevationM)){
   if(info)Object.assign(info,{source:'Mapped lake',resolutionM:null,surface:'water'});
   return airport.waterElevationM;
  }
  let height=dtm10(x,z);
  if(Number.isFinite(height)){
   const patch=Math.max(Math.abs(x),Math.abs(z))<999.5&&dtm1();
   if(patch)height=sampleDtm1Grid(patch,x,z,height);
   if(info){
    info.source=patch?(Math.max(Math.abs(x),Math.abs(z))>879.5?'Kartverket DTM1/DTM10':'Kartverket DTM1'):'Kartverket DTM10';
    info.resolutionM=patch?1:10;
   }
  }else{
   const {lat,lon}=frame.toGeographic(x,z);
   if(Math.abs(lat)>85.05113||Math.abs(lon)>180)return null;
   for(const zoom of [13,12,11,10]){
    const tile=fractionalTile(lat,lon,zoom);
    if(!tiles.has(`${zoom}/${Math.floor(tile.x)}/${Math.floor(tile.y)}`))continue;
    height=sampleElevationTiles(tiles,lat,lon,zoom,null);
    if(!Number.isFinite(height))return null;
    if(info){
     info.source='Mapzen Terrarium z'+zoom;
     info.resolutionM=40075016.686*Math.cos(lat/degrees)/(255*2**zoom);
    }
    break;
   }
  }
  if(!Number.isFinite(height))return null;
  // Match terrain-grid-kernel's runway shoulders and apron in local metres.
  const along=Math.abs(x*sin-z*cos),across=Math.abs(x*cos+z*sin);
  const blend=clamp01((90-across)/35)*clamp01((airport.runwayM/2+90-along)/55);
  if(info){
   // The broad height blend is airport-centred. The marked strip is offset.
   const dx=x-BJORLI_RUNWAY.centerX,dz=z-BJORLI_RUNWAY.centerZ;
   const onStrip=Math.abs(dx*sin-dz*cos)<=BJORLI_RUNWAY.lengthM/2&&
    Math.abs(dx*cos+dz*sin)<=BJORLI_RUNWAY.widthM/2;
   info.surface=onStrip?'runway':
    isBjorliApronArea(x,z)?'apron':surfaces[bjorliLandClassAt(x,z)];
  }
  return frame.toMsl(bjorliApronTerrainHeight(x,z,(height-airport.elevationM)*(1-blend)));
 }

 // Atmospheric consumers can choose a larger stencil to average local relief.
 // Aspect points downhill, clockwise from north. Flat ground has no aspect.
 function sample(x,z,spacingM){
  const result={available:false,source:null,resolutionM:null,surface:'unknown',
   normal:null,slopeDeg:null,aspectDeg:null};
  result.elevationMslM=elevationMsl(x,z,result);
  if(result.elevationMslM===null)return result;
  result.available=true;
  const d=spacingM??result.resolutionM??10;
  if(!Number.isFinite(d)||d<=0)throw new RangeError('Expected positive spacing in metres');
  const east=elevationMsl(x+d,z),west=elevationMsl(x-d,z);
  const south=elevationMsl(x,z+d),north=elevationMsl(x,z-d);
  if([east,west,south,north].includes(null))return result;
  const dx=(east-west)/(2*d),dz=(south-north)/(2*d);
  const length=Math.hypot(dx,1,dz);
  result.normal={x:-dx/length,y:1/length,z:-dz/length};
  result.slopeDeg=Math.atan(Math.hypot(dx,dz))*degrees;
  if(result.slopeDeg>1e-10)result.aspectDeg=(Math.atan2(-dx,dz)*degrees+360)%360;
  return result;
 }
 return {frame,elevationMsl,sample};
}

// A planner preview can predate DEM publication. Resolve both sides of the
// JSBSim initial condition from the same resident sample at launch.
export function resolveBjorliDropoff(terrain,preview){
 const groundMslM=terrain.elevationMsl(preview.x,preview.z);
 if(groundMslM===null)throw new Error('Bjorli launch elevation unavailable');
 return {...preview,groundMslM,y:terrain.frame.toSceneY(groundMslM)+preview.aglFt*.3048};
}
