import {shapeCliffs} from './cliff-relief.js';
import {gridIndices} from './terrain-grid-indices.js';
import {sampleAlpineDetail} from './alpine-detail.js';
import {sampleTrollDetail} from './troll-detail.js';
import {BJORLI_COAST_BOUNDS,REGIONAL_COAST_BOUNDS,coastWorldBounds,withinCoastBounds,coastalRenderHeight} from '../water/coast-bounds.js';
import {primaryBanks,fitShelf} from './lake-shelf.js';
import {carveRiver} from '../bjorli/m16-channel.js';
import {lakeLevel} from '../water/hydro-tile.js';
import * as MathUtils from './terrain-math.js';
import {bjorliApronTerrainHeight} from '../bjorli/bjorli-apron-height.js';
import {sampleDtm1Grid} from '../bjorli/bjorli-dtm1.js';
import {sampleDtm10Grid,BJORLI_DTM10_HALF_EXTENT_M} from '../bjorli/bjorli-dtm10.js';
import {bjorliLandClassAt} from '../bjorli/bjorli-land-cover.js';
import {createWaterBoundaryIndex} from '../water/water-boundary-index.js';
import {elevationNormalPixels} from './terrain-slope-pixels.js';
import {sampleElevationTiles} from './terrain-grid-source.js';

// Bjorli's polygon lakes keep the entire grid opaque. The vector lake covers
// the lowered bed, so all cells have both triangles and the topology, UV and
// colour buffers are invariant for a given resolution.
function buildLayout(segments){
 const stride=segments+1,count=stride*stride;
 const uvs=new Float32Array(count*2),colors=new Float32Array(count*4).fill(1);
 const indices=gridIndices(segments);
 for(let j=0;j<stride;j++){
  for(let i=0;i<stride;i++){
   const a=j*stride+i;
   uvs[a*2]=i/segments;
   uvs[a*2+1]=1-j/segments;
  }
 }
 return {uvs,colors,indices,indexCount:indices.length};
}

function applyDelta(map,{add,remove}){
 for(const key of remove)map.delete(key);
 for(const [key,value] of add)map.set(key,value);
 return new Map(map);
}

function axis(first,last,segments,previous){
 const values=new Float64Array(segments+1),matches=new Int32Array(segments+1).fill(-1);
 let from=0;
 const sign=first<last?1:-1;
 for(let i=0;i<=segments;i++){
  const value=first+(last-first)*(i/segments);
  values[i]=value;
  if(!previous)continue;
  // Moving north/south in Web Mercator changes the physical distance between
  // successive rows. Tile overlap alone doesn't prove identical coordinates.
  while(from<previous.length&&(previous[from]-value)*sign<0)from++;
  if(previous[from]===value)matches[i]=from;
 }
 return {values,matches};
}

export function createTerrainGridBuilder({sampler,airport,dtm1,dtm10,cliffs=false,coast=false,carve=false,shelves=false}){
 const coastalBounds=coast&&coastWorldBounds(airport,coast==='m26'?BJORLI_COAST_BOUNDS:REGIONAL_COAST_BOUNDS);
 const banks=shelves&&primaryBanks(airport);
 const containsWater=createWaterBoundaryIndex(airport.waterPolygons);
 const cosLat=Math.cos(airport.lat*Math.PI/180);
 const localGrids=new Map(),sheets=new Map();
 const heights=new Map(),water=new Map();
 let masks=null,detail=null;
 return async function build({name,segments,lon0,lon1,lat0,lat1,heightZoom,heading,lift,tiles,
                              normalSize=0,needLayout=true,waterMasks,troll,alpine,tileDelta,maskDelta}){
  if(tileDelta)tiles=applyDelta(heights,tileDelta);
  if(maskDelta)waterMasks=applyDelta(water,maskDelta);
  if(alpine){
   for(const id of alpine.remove)sheets.delete(id);
   for(const [id,data] of alpine.add)sheets.set(id,data);
  }
  if(troll)detail=troll;
  if(waterMasks){masks=waterMasks;localGrids.clear();}
  const sin=Math.sin(heading),cos=Math.cos(heading);
  const bounds={minX:(lon0-airport.lon)*111320*cosLat,maxX:(lon1-airport.lon)*111320*cosLat,
   minZ:(airport.lat-lat0)*111320,maxZ:(airport.lat-lat1)*111320};
  const pitch=(bounds.maxX-bounds.minX)/segments;
  function sample(east,south,lat,lon){
   const local=dtm10&&sampleDtm10Grid(dtm10.data,dtm10.width,dtm10.height,east,south);
   // NaN propagates through any missing tap or partial edge weight.
   // Most regional samples avoid a Mercator projection and string lookup.
   let base=local??(alpine?sampleAlpineDetail(sheets,east,south,NaN,alpine.outer):NaN);
   if(!Number.isFinite(base)){
    const fallback=sampleElevationTiles(tiles,lat,lon,heightZoom,airport.elevationM);
    base=alpine?sampleAlpineDetail(sheets,east,south,fallback,alpine.outer):fallback;
   }
   const height=sampleDtm1Grid(dtm1,east,south,base);
   return detail?sampleTrollDetail(detail,lat,lon,height,pitch):height;
  }
  function surface(east,south,elevation,offset){
   const along=east*sin-south*cos,across=east*cos+south*sin;
   const blend=MathUtils.clamp((90-Math.abs(across))/35,0,1)*
    MathUtils.clamp((airport.runwayM/2+90-Math.abs(along))/55,0,1);
   const level=masks&&lakeLevel(masks,east,south);
   if(banks&&heightZoom>=13){
    const edges=masks?.get(Math.floor(east/20000)+'_'+Math.floor(south/20000))?.edges;
    const fitted=fitShelf(edges,east,south,elevation+offset,level!=null,true)??
     fitShelf(banks,east,south,elevation+offset,containsWater(east,south));
    if(fitted!=null)return fitted-airport.elevationM;
   }
   if(level!=null)return level-airport.elevationM-2.25;
   if(containsWater(east,south))return airport.waterElevationM-airport.elevationM-2.25;
   const ground=bjorliApronTerrainHeight(east,south,MathUtils.lerp(elevation-airport.elevationM,0,blend)+offset);
   const carved=carve?carveRiver(east,south,ground,airport.elevationM):ground;
   // The fragment mask opens mapped sea. Keep adjacent dry DEM samples
   // above it without lifting the inland beds or changing contact heights.
   return coastalBounds&&withinCoastBounds(coastalBounds,east,south)
    ?coastalRenderHeight(carved,airport.elevationM):carved;
  }

  const stride=segments+1,count=stride*stride;
  const baseHeights=new Float32Array(count),biomes=new Float32Array(count);
  // Reuse only static Kartverket samples. The set of Mapzen fallback tiles
  // can change between jobs, even at exactly the same point on the ground.
  const local=dtm10&&Math.max(-bounds.minX,bounds.maxX,-bounds.minZ,bounds.maxZ)<=BJORLI_DTM10_HALF_EXTENT_M;
  const prior=localGrids.get(name);
  const previous=local&&prior?.heading===heading&&prior.lift===lift&&prior.segments===segments?prior:null;
  const lons=axis(lon0,lon1,segments,previous?.lons);
  const lats=axis(lat0,lat1,segments,previous?.lats);
  // All values are consumed before the first await. Shifted grids reuse
  // exact prior vertices and avoid resampling the overlap.
  const eastAxis=lons.values.map(lon=>(lon-airport.lon)*111320*cosLat);
  const southAxis=lats.values.map(lat=>(airport.lat-lat)*111320);
  const batch=local&&(!previous||!lats.matches.some(j=>j>=0)||!lons.matches.some(i=>i>=0))&&stride<=1025&&sampler?.(eastAxis,southAxis);
  const positions=batch?.positions??new Float32Array(count*3);
  let reusedVertices=0;
  for(let j=0;j<stride;j++){
   const lat=lats.values[j],south=southAxis[j],row=lats.matches[j];
   for(let i=0;i<stride;i++){
    const vertex=j*stride+i,p=vertex*3,lon=lons.values[i],east=eastAxis[i];
    const column=lons.matches[i];
    if(row>=0&&column>=0){
     const old=row*stride+column;
     baseHeights[vertex]=previous.baseHeights[old];
     biomes[vertex]=previous.biomes[old];
     reusedVertices++;
    }else{
     const elevation=batch?(detail?sampleTrollDetail(detail,lat,lon,batch.values[vertex],pitch):batch.values[vertex])
      :sample(east,south,lat,lon);
     baseHeights[vertex]=surface(east,south,elevation,lift);
     biomes[vertex]=bjorliLandClassAt(east,south);
    }
    if(!batch){positions[p]=east;positions[p+2]=south;}
    positions[p+1]=baseHeights[vertex];
   }
  }
  if(local){
   localGrids.set(name,{heading,lift,segments,lons:lons.values,lats:lats.values,
    baseHeights:baseHeights.slice(),biomes:biomes.slice()});
  }else localGrids.delete(name);

  const cliffVertices=cliffs?shapeCliffs(positions,baseHeights,biomes,segments,airport.elevationM):0;
  // The normal kernel uses the world-coordinate round trip of the main
  // thread's sample callback and intentionally excludes the mesh depth lift.
  const elevationNormals=normalSize?await elevationNormalPixels({bounds,size:normalSize,yieldWork:null,
   sample(east,south){
    const lat=airport.lat-south/111320,lon=airport.lon+east/(111320*cosLat);
    const height=sample((lon-airport.lon)*111320*cosLat,(airport.lat-lat)*111320,lat,lon);
    return surface(east,south,height,0);
   }}):null;
  return {positions,baseHeights,biomes,elevationNormals,reusedVertices,cliffVertices,wasmVertices:batch?count:0,parallelVertices:batch?.parallel?count:0,
   layout:needLayout?buildLayout(segments):null};
 };
}
