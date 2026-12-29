import {lerp,clamp} from '../src/scenery/terrain/terrain-math.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';
import {createTerrainGridWorker} from '../src/scenery/terrain/terrain-grid.js';
import {fractionalTile,gridElevationTiles,sampleElevationTiles} from '../src/scenery/terrain/terrain-grid-source.js';
import {bjorliSlopeSize,createElevationNormals} from '../src/scenery/terrain/terrain-elevation-normals.js';
import {sampleDtm10Grid} from '../src/scenery/bjorli/bjorli-dtm10.js';
import {sampleDtm1Grid} from '../src/scenery/bjorli/bjorli-dtm1.js';
import {bjorliApronTerrainHeight} from '../src/scenery/bjorli/bjorli-airfield-surfaces.js';
import {bjorliLandClassAt} from '../src/scenery/bjorli/bjorli-land-cover.js';
import {createWaterBoundaryIndex} from '../src/scenery/water/water-boundary-index.js';

const airport={lat:62.235,lon:8.245278,elevationM:583,runwayM:850,waterElevationM:611,
 waterPolygons:[{outer:[[-420,-380],[-170,-380],[-170,-150],[-420,-150]],holes:[]}]};
const heading=Math.PI/180*(120),cosLat=Math.cos(airport.lat*Math.PI/180);
const dtm10={width:5,height:5,data:new Uint8ClampedArray(5*5*4)};
for(let i=0;i<25;i++){
 const raw=5600+i*153;
 dtm10.data[i*4]=raw>>8;
 dtm10.data[i*4+1]=raw&255;
}
const setup={airport,dtm10,dtm1:null};
function grid(dx=0,dy=0,segments=32){
 const n=2**18,center=fractionalTile(airport.lat,airport.lon,18);
 const lon=x=>(Math.floor(center.x)+dx+x)/n*360-180;
 const lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*(Math.floor(center.y)+dy+y)/n)))*180/Math.PI;
 return {name:'near',segments,lon0:lon(-4),lon1:lon(4),lat0:lat(-4),lat1:lat(4),heading,
  heightZoom:13,lift:.04,tiles:new Map(),normalSize:32};
}
function terrarium(raw){
 const pixels=new Uint8ClampedArray(256*256*4);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const i=(y*256+x)*4;
  pixels[i]=128+raw;pixels[i+1]=x;pixels[i+2]=y;
 }
 return pixels;
}

test('worker reproduces DTM1/DTM10 blend, runway, apron, submerged bed and the complete elevation normal field',async()=>{
 const dtm1=new Uint8ClampedArray(2000*2000*4);
 for(let i=0;i<dtm1.length;i+=4){dtm1[i]=26;dtm1[i+1]=(i>>2)%251;}
 const request=grid();
 Object.assign(request,{lon0:airport.lon-.025,lon1:airport.lon+.025,lat0:airport.lat+.01,lat1:airport.lat-.01,
  segments:72});
 const {lon0,lon1,lat0,lat1,segments,lift}=request;
 const result=await createTerrainGridBuilder({...setup,dtm1})(request);
 const {layout,baseHeights,positions,biomes,elevationNormals}=result;
 const water=createWaterBoundaryIndex(airport.waterPolygons);
 const reference=(east,south,lat,lon,offset)=>{
  const x=(lon-airport.lon)*111320*cosLat,z=(airport.lat-lat)*111320;
  const elevation=sampleDtm1Grid(dtm1,x,z,sampleDtm10Grid(dtm10.data,dtm10.width,dtm10.height,x,z));
  const along=east*Math.sin(heading)-south*Math.cos(heading),across=east*Math.cos(heading)+south*Math.sin(heading);
  const blend=clamp((90-Math.abs(across))/35,0,1)*clamp((airport.runwayM/2+90-Math.abs(along))/55,0,1);
  const height=lerp(elevation-airport.elevationM,0,blend)+offset;
  return water(east,south)?airport.waterElevationM-airport.elevationM-2.25:bjorliApronTerrainHeight(east,south,height);
 };
 const indices=[];
 for(let j=0;j<=segments;j++)for(let i=0;i<=segments;i++){
  const u=i/segments,v=j/segments,lat=lat0+(lat1-lat0)*v,lon=lon0+(lon1-lon0)*u;
  const east=(lon-airport.lon)*111320*cosLat,south=(airport.lat-lat)*111320,a=j*(segments+1)+i;
  assert.equal(baseHeights[a],Math.fround(reference(east,south,lat,lon,lift)));
  assert.equal(positions[a*3],Math.fround(east));
  assert.equal(positions[a*3+1],baseHeights[a]);
  assert.equal(positions[a*3+2],Math.fround(south));
  assert.equal(biomes[a],bjorliLandClassAt(east,south));
  assert.equal(layout.uvs[a*2],Math.fround(u));
  assert.equal(layout.uvs[a*2+1],Math.fround(1-v));
  if(i<segments&&j<segments)indices.push(a,a+segments+1,a+1,a+1,a+segments+1,a+segments+2);
 }
 assert.deepEqual(layout.indices,Uint16Array.from(indices));
 assert.equal(layout.indexCount,indices.length);
 assert.ok(layout.colors.every(value=>value===1));
 assert.ok(baseHeights.includes(0)); // apron
 assert.ok(baseHeights.includes(25.75)); // submerged bed
 const bounds={minX:(lon0-airport.lon)*111320*cosLat,maxX:(lon1-airport.lon)*111320*cosLat,
  minZ:(airport.lat-lat0)*111320,maxZ:(airport.lat-lat1)*111320};
 const normal=await createElevationNormals({size:request.normalSize,bounds,
  sample:(x,z)=>reference(x,z,airport.lat-z/111320,airport.lon+x/(111320*cosLat),0),yieldWork:null});
 assert.deepEqual(elevationNormals.bounds,bounds);
 assert.deepEqual(elevationNormals.data,normal.texture.image.data);
 normal.texture.dispose();
});

test('overlapping Kartverket strips are reused only at identical coordinates, including north/south recentering',async()=>{
 const build=createTerrainGridBuilder(setup);
 const initial=await build(grid(0,0,320));
 assert.ok(initial.layout.indices instanceof Uint32Array);
 assert.equal(initial.reusedVertices,0);
 const east=await build(grid(2,0,320));
 assert.equal(east.reusedVertices,241*321);
 const north=await build(grid(2,-2,320));
 assert.equal(north.reusedVertices,0);
 const west=await build(grid(0,-2,320));
 assert.equal(west.reusedVertices,241*321);
 for(const [actual,request] of [[east,grid(2,0,320)],[north,grid(2,-2,320)],[west,grid(0,-2,320)]]){
  const cold=await createTerrainGridBuilder(setup)(request);
  for(const key of ['positions','baseHeights','biomes'])assert.deepEqual(actual[key],cold[key]);
 }
 const changed=await build({...grid(0,-2,320),heading:heading+.5});
 assert.equal(changed.reusedVertices,0);
});

test('worker input covers the normals halo and z11 fallback, excludes unrelated or fully local tiles',()=>{
 const lon=x=>x/8192*360-180,lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/8192)))*180/Math.PI;
 const x=4300,y=2200;
 const request={...grid(),lon0:lon(x+.1),lon1:lon(x+.99),lat0:lat(y+.25),lat1:lat(y+.75)};
 const primary=terrarium(3),parent=terrarium(4),other=terrarium(5);
 const tiles=new Map([['13/4300/2200',primary],['11/1075/550',parent],['13/4302/2200',other]]);
 const subset=gridElevationTiles(tiles,request,airport,null);
 assert.deepEqual([...subset.keys()],['13/4300/2200','11/1075/550']);
 const centre=sampleElevationTiles(subset,lat(y+.5),lon(x+.5),13,airport.elevationM);
 assert.ok(Math.abs(centre-(3*256+127.5+127.5/256))<1e-9);
 const border=sampleElevationTiles(subset,lat(y+.5),lon(x+1.01),13,airport.elevationM);
 assert.ok(Math.abs(border-(4*256+1.01/4*255+.5/4*255/256))<1e-9);
 assert.equal(sampleElevationTiles(subset,lat(100),lon(100),13,999),999);
 const localTiles=new Map();
 const f=fractionalTile(airport.lat,airport.lon,13);
 localTiles.set(`13/${Math.floor(f.x)}/${Math.floor(f.y)}`,primary);
 assert.equal(gridElevationTiles(localTiles,grid(),airport,null).size,1);
 assert.equal(gridElevationTiles(localTiles,grid(),airport,dtm10).size,0);
});

test('off-airfield ground follows replacement elevation sources without reusing stale local samples',async()=>{
 const build=createTerrainGridBuilder(setup);
 const request={...grid(),normalSize:0,lon0:airport.lon+.4,lon1:airport.lon+.401};
 const lon=(request.lon0+request.lon1)/2,lat=(request.lat0+request.lat1)/2;
 const f=fractionalTile(lat,lon,13),key=`13/${Math.floor(f.x)}/${Math.floor(f.y)}`;
 const center=(request.segments+1)**2>>1;
 request.tiles.set(key,terrarium(3));
 const old=await build(request);
 request.tiles.set(key,terrarium(4));
 const updated=await build(request);
 assert.equal(updated.reusedVertices,0);
 assert.equal(updated.baseHeights[center],Math.fround(sampleElevationTiles(request.tiles,lat,lon,13,0)-airport.elevationM+request.lift));
 assert.ok(Math.abs(updated.baseHeights[center]-old.baseHeights[center]-256)<.001);
});

test('Cinematic adds slope detail at Bjorli without moving a single ground vertex',async()=>{
 const names=['near','airfield-middle','middle','midrange','outer','horizon','far'];
 const sizes=names.map(name=>bjorliSlopeSize(name,true));
 assert.deepEqual(names.map(name=>bjorliSlopeSize(name)),[512,0,512,0,0,0,0]);
 assert.deepEqual(sizes,[512,768,768,512,1024,0,0]);
 assert.equal(sizes.reduce((sum,n)=>sum+n*n*4,0),10.5*1024*1024);
 const build=createTerrainGridBuilder(setup);
 const request={...grid(),name:'airfield-middle',normalSize:0};
 const a=await build(request),b=await build({...request,normalSize:sizes[1]});
 assert.equal(a.elevationNormals,null);
 assert.equal(b.elevationNormals.data.length,768*768*4);
 for(const key of ['positions','baseHeights','biomes','layout'])assert.deepEqual(a[key],b[key]);
});

test('grid worker client sends only data, shares immutable topology and handles failures and disposal',async()=>{
 const sent=[];
 let build;
 const worker={postMessage(payload){
  const {id,setup,input}=structuredClone(payload);
  sent.push({setup,input});
  if(setup)build=createTerrainGridBuilder(setup);
  if(sent.length<=2)build(input).then(result=>worker.onmessage({data:{id,result}}));
 },terminate(){this.closed=true;}};
 const client=createTerrainGridWorker({airport:{...airport,extra(){}},heightTileCache:new Map(),workerFactory:()=>worker});
 const request={...grid(),lod:{name:'near',heightZoom:13,lift:.04,segments:32,mesh:{onBeforeRender(){}}}};
 const first=await client.build(request);
 const second=await client.build({...request,lod:{...request.lod,name:'airfield-middle',normalSize:64}});
 assert.equal(sent[0].input.needLayout,true);
 assert.equal(sent[1].setup,undefined);
 assert.equal(sent[1].input.needLayout,false);
 assert.equal(first.indices,second.indices);
 assert.equal(first.uvs,second.uvs);
 assert.equal(first.colors,second.colors);
 assert.notEqual(first.positions,second.positions);
 assert.equal(first.elevationNormals.texture.image.data.length,512**2*4);
 assert.equal(second.elevationNormals.texture.image.data.length,64**2*4);
 assert.equal(client.stats.workerJobs,2);
 assert.equal(client.stats.reusedLayouts,1);
 first.elevationNormals.texture.dispose();second.elevationNormals.texture.dispose();
 const pending=client.build(request);
 client.dispose();
 assert.equal(await pending,null);
 assert.equal(worker.closed,true);
 assert.equal(await client.build(request),null);
 const broken=createTerrainGridWorker({airport,heightTileCache:new Map(),workerFactory:()=>({
  postMessage(){throw Error('unavailable');},terminate(){}})});
 assert.equal(await broken.build(request),null);
 assert.equal(await broken.build(request),null);
 assert.equal(broken.stats.fallbackJobs,2);
});

test('M116 Rust grid matches DTM1 blend, local DTM10, shifted reuse and out-of-area fallback',async()=>{
 const {localSampler}=await import('../src/scenery/terrain/grid-wasm.js');
 const {readFile}=await import('node:fs/promises');
 const dtm1=new Uint8ClampedArray(16000000);
 for(let i=0;i<dtm1.length;i+=4){dtm1[i]=25;dtm1[i+1]=i%251;}
 const options={...setup,dtm1};
 const sampler=await localSampler(options,await readFile(new URL('../src/wasm/grid.wasm',import.meta.url)));
 const js=createTerrainGridBuilder(options),rust=createTerrainGridBuilder({...options,sampler});
 for(const [dx,accelerated] of [[0,true],[1,false],[500,false]]){
  const input=grid(dx,0,160);
  const a=await js(input),b=await rust(input);
  assert.equal(b.wasmVertices,accelerated?161**2:0);
  assert.deepEqual({...b,wasmVertices:0},a);
 }
});
