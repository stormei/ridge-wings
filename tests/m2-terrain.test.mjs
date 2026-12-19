import assert from 'node:assert/strict';
import test from 'node:test';
import {createBjorliTerrain} from '../src/simulation/bjorli-terrain.js';
import {fractionalTile,atmosphericTileHeight} from '../src/scenery/terrain/terrain-grid-source.js';

const airport={lat:62.235,lon:8.245278,elevationM:583,headingDeg:120,runwayM:850,widthM:12};
function pixels(m){
 const data=new Uint8Array(256*256*4);
 for(let i=0;i<data.length;i+=4){
  data[i]=128+(m>>8);
  data[i+1]=m&255;
  data[i+3]=255;
 }
 return data;
}
function fixture(){
 const tiles=new Map();
 const terrain=createBjorliTerrain(airport,tiles,{
  dtm10:(x,z)=>Math.max(Math.abs(x),Math.abs(z))<=8000?600:null,
 });
 function key(x,z,zoom){
  const {lat,lon}=terrain.frame.toGeographic(x,z);
  const tile=fractionalTile(lat,lon,zoom);
  return `${zoom}/${Math.floor(tile.x)}/${Math.floor(tile.y)}`;
 }
 return {tiles,terrain,key};
}

test('weather feathers all four DTM edges while contact still follows native terrain',()=>{
 for(const [dx,dz] of [[1,0],[-1,0],[0,-1],[0,1],[1,1]]){
  const {tiles,terrain,key}=fixture();
  const raster=pixels(640);
  for(let radius=7700;radius<=8100;radius++)tiles.set(key(dx*radius,dz*radius,11),raster);
  const profile=read=>Array.from({length:401},(_,i)=>read(dx*(7700+i),dz*(7700+i)));
  const jump=values=>Math.max(...values.slice(1).map((v,i)=>Math.abs(v-values[i])));
  const raw=profile(terrain.elevationMsl),smooth=profile(terrain.atmosphereMsl);
  assert.equal(jump(raw),40);
  assert.ok(jump(smooth)<.251);
  assert.equal(smooth[60],600);
  assert.equal(smooth[300],640);
  const sample=terrain.atmosphereSample(7880*dx,7880*dz,10);
  assert.equal(sample.elevationMslM,620);
  assert.equal(sample.terrariumWeight,.5);
  assert.equal(sample.source,'Kartverket DTM10 + Mapzen Terrarium z11');
  assert.equal(sample.streamDependent,false);
  assert.ok(sample.slopeDeg>0);
 }
});

test('repeated detail promotion and eviction preserve base weather stencils',()=>{
 const {tiles,terrain,key}=fixture();
 const x=11000,z=0;
 const coarse=pixels(650),fine=pixels(685);
 const base=key(x,z,11),detail=key(x,z,13);
 tiles.set(base,coarse);
 const expected=terrain.atmosphereSample(x,z,60);
 assert.equal(expected.elevationMslM,650);
 assert.equal(expected.slopeDeg,0);
 for(let i=0;i<100;i++){
  tiles.set(detail,fine);
  assert.equal(terrain.elevationMsl(x,z),685);
  assert.deepEqual(terrain.atmosphereSample(x,z,60),expected);
  tiles.delete(detail);
  assert.equal(terrain.elevationMsl(x,z),650);
  assert.deepEqual(terrain.atmosphereSample(x,z,60),expected);
 }
});

test('missing or incomplete base metadata flags detail dependence and clears stale samples',()=>{
 const {tiles,terrain,key}=fixture();
 const x=11000,z=0,info={};
 tiles.set(key(x,z,11),new Uint8Array(8));
 tiles.set(key(x,z,12),pixels(0));
 assert.equal(terrain.atmosphereMsl(x,z,info),0);
 assert.equal(info.available,true);
 assert.equal(info.streamDependent,true);
 assert.equal(info.source,'Mapzen Terrarium z12');
 tiles.clear();
 assert.equal(terrain.atmosphereMsl(x,z,info),null);
 assert.equal(info.available,false);
 assert.equal(info.source,null);
 assert.equal(info.resolutionM,null);
 assert.equal(terrain.atmosphereMsl(7999,0),600);
 assert.equal(terrain.atmosphereSample(7999,0,10).normal,null);
});

test('weather interpolates across the four adjacent Terrarium texel centres',()=>{
 const tiles=new Map([['11/0/0',pixels(100)],['11/1/0',pixels(110)],
  ['11/0/1',pixels(120)],['11/1/1',pixels(130)]]);
 const sample=(x,y)=>atmosphericTileHeight(tiles,tiles.get(`11/${Math.floor(x)}/${Math.floor(y)}`),{x,y},11);
 assert.equal(sample(1,1),115);
 for(const dx of [-1,1])for(const dy of [-1,1]){
  assert.ok(Math.abs(sample(1+dx*1e-9,1+dy*1e-9)-115)<.00001);
 }
 tiles.delete('11/1/0');
 assert.equal(sample(.9999,.5),100);
});
