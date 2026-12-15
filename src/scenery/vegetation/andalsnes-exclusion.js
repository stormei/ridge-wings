import {createVegetationExclusionIndex} from './habitat.js';
import {EXCLUSION_SITES,loadOsmExclusion} from './osm-exclusion.js';
import {createWaterBoundaryIndex} from '../water/water-boundary-index.js';

// Reproject the existing OSM footprints only. Roof colours and measured
// building heights have no role in this mask. Both flights use east/south
// metres, but ENML and the cinematic route have different origins.
export async function createAndalsnesExclusion(site,{signal,fetchTile=fetch}={}){
 async function read(path){
  const response=await fetchTile(path,{signal});
  if(!response.ok)throw Error(path+' '+response.status);
  return response.json();
 }
 const [{buildings},{bridges},town,valley,mask]=await Promise.all([
  read('/scenery/andalsnes/buildings.json'),read('/scenery/andalsnes/transport.json'),
  read('/scenery/andalsnes/rauma-river.json'),read('/terrain/trollveggen/rauma-river.json'),
  loadOsmExclusion({icao:'ANDALSNES'},{signal,fetchTile})
 ]);
 const scale=111320*Math.cos(site.lat*Math.PI/180);
 const local=([lon,lat])=>[(lon-site.lon)*scale,(site.lat-lat)*111320];
 const polygons=[],segments=[];
 for(const building of buildings){
  const ring=building.p.map(local);
  polygons.push(ring);
  for(let i=0;i<ring.length;i++)segments.push([...ring[i],...ring[(i+1)%ring.length],2]);
 }
 for(const bridge of bridges){
  const points=bridge.p.map(local);
  for(let i=1;i<points.length;i++)segments.push([...points[i-1],...points[i],(Number(bridge.width)||7)*.5+3]);
 }
 // This local veto supplements the site-wide classification, so a point
 // outside Åndalsnes must remain eligible for the other geographical layers.
 const structures=createVegetationExclusionIndex({polygons,segments});
 const channel=createWaterBoundaryIndex([...town.reaches,...valley.reaches].map(reach=>{
  const left=[],right=[];
  // Same signed cross-section normals as mappedChannelGeometry, with an
  // additional 2 m buffer to keep crown edges clear of the rendered river.
  for(const p of reach){
   const [x,z]=local(p),[,,l,r,dx,dz]=p;
   left.push([x+dz*(l+2),z-dx*(l+2)]);
   right.push([x-dz*(r+2),z+dx*(r+2)]);
  }
  return {outer:left.concat(right.reverse()),holes:[]};
 }));
 // The 2 m road and land-use raster is in the town's own metre frame.
 const [lat,lon]=EXCLUSION_SITES.ANDALSNES;
 const [east,south]=local([lon,lat]),ratio=111320*Math.cos(lat*Math.PI/180)/scale;
 return (x,z)=>mask((x-east)*ratio,z-south)||structures(x,z)||channel(x,z);
}
