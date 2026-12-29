export const MOLDE_COAST_BOUNDS={west:6.87,south:62.55,east:7.53,north:62.81};
export const REGIONAL_COAST_BOUNDS={west:5.11,south:61.55,east:8.79,north:62.99};
export const REGIONAL_COAST_GRID={cols:23,rows:18,lonStep:.16,latStep:.08};
export const BJORLI_COAST_BOUNDS={west:5.11,south:61.15,east:10.55,north:63.39};
export function regionalTileAt(site,x,z,bounds=REGIONAL_COAST_BOUNDS){
 const lon=site.lon+x/(111320*Math.cos(site.lat*Math.PI/180)),lat=site.lat-z/111320;
 return {col:Math.floor((lon-bounds.west)/REGIONAL_COAST_GRID.lonStep),row:Math.floor((bounds.north-lat)/REGIONAL_COAST_GRID.latStep)};
}
export function coastWorldBounds(site,b=MOLDE_COAST_BOUNDS){
 const scale=111320*Math.cos(site.lat*Math.PI/180);
 return {x:(b.west-site.lon)*scale,y:(site.lat-b.north)*111320,z:(b.east-b.west)*scale,w:(b.north-b.south)*111320};
}
export function withinCoastBounds(bounds,x,z){return x>=bounds.x&&z>=bounds.y&&x<=bounds.x+bounds.z&&z<=bounds.y+bounds.w;}
// Render-only clearance for coastal DEM samples rounded to sea level.
// Sea fragments are removed by the coastline shader, so lifting these vertices
// cannot create islands in mapped water. Include the distant mesh's -0.75 m
// offset and leave clearance above the sea plane's +0.04 m offset.
export function coastalRenderHeight(height,originElevation){
 return Math.max(height,1.5-originElevation);
}
