import {MathUtils} from 'three';
import {BJORLI_DTM10_HALF_EXTENT_M} from '../bjorli/bjorli-dtm10.js';
import {withinLocalDtm} from './terrain-departure.js';

export function fractionalTile(lat,lon,zoom){
 const n=2**zoom;
 return {x:(lon+180)/360*n,y:(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n};
}

function heightPixel(pixels,x,y){
 const offset=(y*256+x)*4;
 return pixels[offset]*256+pixels[offset+1]+pixels[offset+2]/256-32768;
}

// Terrarium fallback shared by the flight surface, JSBSim and the grid worker.
// Preserve the original 255-interval bilinear interpolation and z11 fallback.
export function sampleElevationTiles(tiles,lat,lon,zoom,fallback){
 const f=fractionalTile(lat,lon,zoom),tx=Math.floor(f.x),ty=Math.floor(f.y);
 const pixels=tiles.get(`${zoom}/${tx}/${ty}`);
 if(!pixels)return zoom===11?fallback:sampleElevationTiles(tiles,lat,lon,11,fallback);
 const fx=MathUtils.clamp((f.x-tx)*255,0,255),fy=MathUtils.clamp((f.y-ty)*255,0,255);
 const x0=Math.floor(fx),y0=Math.floor(fy),x1=Math.min(255,x0+1),y1=Math.min(255,y0+1);
 const sx=fx-x0,sy=fy-y0;
 const top=MathUtils.lerp(heightPixel(pixels,x0,y0),heightPixel(pixels,x1,y0),sx);
 const bottom=MathUtils.lerp(heightPixel(pixels,x0,y1),heightPixel(pixels,x1,y1),sx);
 return MathUtils.lerp(top,bottom,sy);
}

// Only send tiles intersecting the new grid, including the one-texel halo
// used for elevation normals. A missing high-zoom tile may need a z11 parent.
export function gridElevationTiles(cache,{lat0,lon0,lat1,lon1,heightZoom,normalSize},airport,dtm10){
 const pad=normalSize?1/(normalSize-1):0;
 const dLat=(lat0-lat1)*pad+1e-10,dLon=(lon1-lon0)*pad+1e-10;
 const north=lat0+dLat,south=lat1-dLat,west=lon0-dLon,east=lon1+dLon;
 const result=new Map();
 if(dtm10&&withinLocalDtm(airport,north,west,south,east,BJORLI_DTM10_HALF_EXTENT_M))return result;
 const nw=fractionalTile(north,west,heightZoom),se=fractionalTile(south,east,heightZoom);
 const parentScale=2**(heightZoom-11);
 for(let y=Math.floor(nw.y);y<=Math.floor(se.y);y++){
  for(let x=Math.floor(nw.x);x<=Math.floor(se.x);x++){
   let key=`${heightZoom}/${x}/${y}`;
   if(!cache.get(key))key=`11/${Math.floor(x/parentScale)}/${Math.floor(y/parentScale)}`;
   const tile=cache.get(key);
   if(tile)result.set(key,tile);
  }
 }
 return result;
}
