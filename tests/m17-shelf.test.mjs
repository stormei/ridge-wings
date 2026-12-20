import test from 'node:test';
import assert from 'node:assert/strict';
import {fitShelf,primaryBanks} from '../src/scenery/terrain/lake-shelf.js';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';
import {prepareHydroTile,lakeLevel} from '../src/scenery/water/hydro-tile.js';
import {scenery17} from '../src/scenery/water/scenery17.js';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createWaterBoundaryIndex} from '../src/scenery/water/water-boundary-index.js';

const polygon={outer:[[1,9],[50,9],[50,47],[1,47]],holes:[[[14,21],[14,29],[25,29],[25,21]]]};
const data={lakes:[{id:'lake',elevation:120,polygons:[polygon]}],rivers:[]};
const airport={lat:0,lon:0,waterPolygons:[polygon],waterElevationM:120,elevationM:125,runwayM:850};
test('older scenery paths keep previous water settings and omit extra edge buffers',()=>{
 assert.ok(scenery17(''));
 for(const version of [12,13,14,15,16,17])assert.equal(scenery17('?scenery'+version+'=0'),false);
 assert.equal(scenery17('?regionallakes=1'),false);
 assert.equal(prepareHydroTile(data,'0_0',64).mask.edges,undefined);
});

test('vector crossings correct coarse scanlines on both banks and inside a small island',()=>{
 const {mask}=prepareHydroTile(data,'0_0',64,true);
 const masks=new Map([['0_0',mask]]);
 const base=primaryBanks(airport);
 let corrected=0;
 for(let z=5.125;z<51;z+=.25){
  const wet=lakeLevel(masks,18,z,64)!=null;
  const expected=z>9&&z<47&&(z<21||z>29);
  const result=fitShelf(mask.edges,18,z,125,wet,true);
  assert.equal(result,fitShelf(base,18,z,125,expected));
  if(expected!==wet)corrected++;
  if(result!=null)assert.equal(result<120,expected);
 }
 assert.ok(corrected>0);
 assert.equal(fitShelf(base,18,4,125,false),null);
 assert.equal(fitShelf(base,18,14,125,true),null);
});

test('local render mesh fits a shallow edge while coarse grids retain the submerged bed',async()=>{
 const input={name:'near',segments:4,lon0:17/111320,lon1:21/111320,lat0:-8.5/111320,lat1:-12.5/111320,
  heading:0,lift:0,tiles:new Map()};
 const grid=(shelves,heightZoom)=>createTerrainGridBuilder({airport,dtm1:null,dtm10:null,shelves})({...input,heightZoom});
 const old=await grid(false,13),far=await grid(true,12),near=await grid(true,13);
 assert.deepEqual(old.positions,far.positions);
 assert.deepEqual(near.layout.indices,old.layout.indices);
 assert.equal(old.baseHeights[5],-7.25);
 assert.ok(near.baseHeights[5]>-6&&near.baseHeights[5]<-5);
 assert.ok(near.baseHeights[0]>-5&&near.baseHeights[0]<-4);
 assert.ok(near.baseHeights[10]<near.baseHeights[5]);
});


test('Eikesdalsvatnet bed follows the mapped bank on both sides of the tile seam',()=>{
 let samples=0,coarseErrors=0;
 for(const id of ['-1_-2','-1_-3']){
  const input=JSON.parse(gunzipSync(readFileSync('public/scenery/m14/'+id+'.json.gz')));
  const lake=input.lakes.find(l=>l.id==='L1994-265149-0');
  const contains=createWaterBoundaryIndex(lake.polygons.map(({outer,holes=[]})=>({outer,holes})));
  const {mask}=prepareHydroTile(input,id,20000,true);
  const masks=new Map([[id,mask]]);
  for(const {outer,holes=[]} of lake.polygons)for(const ring of [outer,...holes]){
   for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[u,v]=ring[(i+1)%ring.length],len=Math.hypot(u-a,v-b);
    if(len<2)continue;
    for(const d of [-3,-1,-.25,.25,1,3]){
     const x=(a+u)/2+(v-b)*d/len,z=(b+v)/2-(u-a)*d/len;
     if(Math.floor(z/20000)!==Number(id.split('_')[1]))continue;
     const wet=lakeLevel(masks,x,z)!=null;
     const bed=fitShelf(mask.edges,x,z,lake.elevation+3,wet,true);
     const expected=contains(x,z);
     assert.ok(Number.isFinite(bed));
     assert.equal(bed<lake.elevation,expected,id+' '+x+' '+z);
     if(wet!==expected)coarseErrors++;
     samples++;
    }
   }
  }
 }
 assert.ok(samples>4500&&coarseErrors>0);
 console.log({samples,coarseErrors});
});
