// Independent check of the adaptive render surface against the dense
// ENLB grid. Fixed imagery isolates geometry from network and photo changes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from './decode-rgb-png.mjs';
import {m8ElevationSegments} from '../src/scenery/terrain/m8-elevation.js';
import {geometrySegments,loadGeometry} from '../src/scenery/bjorli/te2-geometry.js';
import {channelAt} from '../src/scenery/bjorli/m16-channel.js';
import {fractionalTile} from '../src/scenery/terrain/terrain-grid-source.js';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';
import {createTerrainMorpher} from '../src/scenery/terrain/terrain-morph.js';
import {terrainSurface} from '../src/scenery/terrain/terrain-surface.js';
import {sampleLodSurfaceHeight} from '../src/scenery/terrain/terrain-clipmap.js';
import {reliefGrid} from '../src/scenery/terrain/ground-relief.js';
import {mappedMargins} from '../src/scenery/terrain/mapped-margins.js';

function dem(name){
 const {height,width,channels,out}=decodeRgbPng(readFileSync('public/terrain/bjorli-'+name+'.png'));
 const data=new Uint8Array(4*width*height);
 for(let i=0;i<width*height;i++){
  data[4*i]=out[channels*i];
  data[4*i+1]=out[channels*i+1];
 }
 return {data,width,height};
}

const path=process.argv[2];
assert.ok(path,'Pass the generated enlb-geometry-v1.bin file');
const landscapeM84=process.argv.includes('--m84');
const field=await loadGeometry(()=>new Response(readFileSync(path)),undefined,landscapeM84);
const airport={icao:'ENLB',lat:62.235,lon:8.245278,headingDeg:120,elevationM:583,runwayM:850,waterPolygons:[]};
const build=createTerrainGridBuilder({airport,dtm1:dem('dtm1').data,dtm10:dem('dtm10'),carve:true});
const photo=new Uint8Array(256*256*4);
for(let i=0;i<photo.length;i+=4)photo.set([100,132,70,255],i);

async function audit(east,south){
 const zoom=18,tiles=2**zoom,rad=Math.PI/180;
 const lon=x=>360*x/tiles-180,lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/tiles)))/rad;
 const t=fractionalTile(airport.lat-south/111320,airport.lon+east/(111320*Math.cos(airport.lat*rad)),zoom);
 const tx=2*Math.round(t.x/2),ty=2*Math.round(t.y/2);
 const scale=111320*Math.cos(airport.lat*rad);
 const extent={
  minX:(lon(tx-4)-airport.lon)*scale,maxX:(lon(tx+4)-airport.lon)*scale,
  minZ:(airport.lat-lat(ty-4))*111320,maxZ:(airport.lat-lat(ty+4))*111320
 };
 const n=process.argv.includes('--m8')?m8ElevationSegments(extent,geometrySegments):geometrySegments;
 const grid=await build({name:'near',segments:n,lon0:lon(tx-4),lon1:lon(tx+4),lat0:lat(ty-4),lat1:lat(ty+4),
  heightZoom:13,heading:120*rad,lift:.04,tiles:new Map()});
 const {positions,layout,biomes,baseHeights}=grid;
 const bounds={minX:positions[0],maxX:positions[n*3],minZ:positions[2],maxZ:positions.at(-1)};
 const geometry=terrainSurface(positions,layout.colors,biomes,layout.uvs,layout.indices);
 const relief=reliefGrid(airport,[],photo);
 Object.assign(relief,{landform:true,landscapeM84,landUse:landscapeM84?new Uint8Array(biomes):undefined,geometryM2:true,adaptive:true,spans:mappedMargins(relief.strips,positions,true)});
 Object.assign(geometry.userData,{regularTerrainGrid:true,relief});
 const ring={name:'near',mesh:{visible:true,geometry},baseHeights,segments:n,bounds};
 const morph=createTerrainMorpher({geometryM2:{field,dispose(){}},workerFactory:()=>null});
 await morph.prepare(ring,[ring]);
 morph.dispose();
 assert.deepEqual(geometry.userData.contactHeights,baseHeights);
 const p=geometry.attributes.position.array,{index,triangles}=geometry.userData.adaptive;
 const stride=n+1,h=i=>p[3*i+1];
 let worst=0,bank=0,bankError=0,wet=0,intersections=0;
 for(let i=0;i<stride**2;i++){
  const x=bounds.minX+i%stride*(bounds.maxX-bounds.minX)/n;
  const z=bounds.minZ+Math.floor(i/stride)*(bounds.maxZ-bounds.minZ)/n;
  const y=sampleLodSurfaceHeight(ring,x,z);
  assert.ok(Number.isFinite(y));
  const diff=Math.abs(y-h(i));
  worst=Math.max(worst,diff);
  const q=channelAt(p[3*i],p[3*i+2]);
  if(!q||q.distance>60)continue;
  if(q.bank>0){wet++;assert.ok(y<q.level-airport.elevationM+.06);}
  if(q.bank>-14&&q.bank<0){bank++;bankError+=diff;}
 }
 // Extrema of the difference between piecewise-linear meshes can also
 // occur where a new edge crosses an old row, column or diagonal.
 const dense={positions:p,bounds:{minX:0,maxX:n,minZ:0,maxZ:n},segments:n};
 for(let k=0;k<index.length;k+=3)for(let j=0;j<3;j++){
  const a=index[k+j],b=index[k+(j+1)%3];
  if(a>b)continue;
  const x=a%stride,z=Math.floor(a/stride),dx=b%stride-x,dz=Math.floor(b/stride)-z;
  for(const span of [Math.abs(dx),Math.abs(dz),Math.abs(dx+dz)])for(let s=1;s<span;s++){
   const u=s/span,y=sampleLodSurfaceHeight(dense,x+u*dx,z+u*dz);
   worst=Math.max(worst,Math.abs(y-((1-u)*h(a)+u*h(b))));
   intersections++;
  }
 }
 assert.ok(worst<=.060001&&bank&&wet&&triangles<2*n*n);
 return {east,south,segments:n,pitch:(bounds.maxX-bounds.minX)/n,triangles,dense:2*n*n,worst,intersections,wet,bank,meanBankError:bankError/bank};
}
console.log(JSON.stringify([await audit(-116,-235),await audit(0,0)],null,2));
