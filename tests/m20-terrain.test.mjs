import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createTrollDetail,sampleTrollDetail} from '../src/scenery/terrain/troll-detail.js';
import {createTerrainGridBuilder} from '../src/scenery/terrain/terrain-grid-kernel.js';
import {createTerrainGridWorker} from '../src/scenery/terrain/terrain-grid.js';

const airport={lat:62.235,lon:8.245278,elevationM:583,runwayM:850,waterPolygons:[]};
const load=()=>readFile('public/terrain/trollveggen/valley-dtm.u16').then(b=>{
 const heights=new Uint16Array(840*800);
 for(let i=0;i<heights.length;i++)heights[i]=b.readUInt16LE(i*2);
 return heights;
});
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' vs '+b);

test('north-first cell centres, bilinear interpolation and feathered survey margins',async()=>{
 const valley=await load();
 const x=i=>7.709+.126*(i+.5)/840,y=j=>62.536-.056*(j+.5)/800;
 const at=(i,j)=>sampleTrollDetail({valley},y(j),x(i),123);
 const h=(i,j)=>valley[j*840+i]/10;
 close(at(130,200),h(130,200));
 close(at(500.5,300.5),(h(500,300)+h(501,300)+h(500,301)+h(501,301))/4);
 close(at(-.5,300),123);
 close(at(-.4999,300),123);
 assert.equal(at(100,805),123);
 const detail={valley,crest:new Uint16Array(2200*2300).fill(17123)};
 close(sampleTrollDetail(detail,62.486,7.721,123),1712.3);
 close(sampleTrollDetail(detail,62.486,7.744,123),sampleTrollDetail({valley},62.486,7.744,123));
 assert.equal(sampleTrollDetail(detail,airport.lat,airport.lon,583),583);
});

test('M20 worker retains a single patch across adjacent grids and preserves exact edge elevations',async()=>{
 const build=createTerrainGridBuilder({airport,dtm1:null,dtm10:null});
 const input={name:'outer',segments:16,lat0:62.512,lat1:62.506,heightZoom:13,heading:0,lift:.04,tiles:new Map()};
 const left={...input,lon0:7.746,lon1:7.752};
 const legacy=await build(left);
 const troll={valley:await load()};
 const a=await build({...left,troll}),b=await build({...input,lon0:7.752,lon1:7.758});
 assert.notDeepEqual(a.baseHeights,legacy.baseHeights);
 for(let i=0;i<=16;i++){
  const index=i*17;
  assert.equal(a.baseHeights[index+16],b.baseHeights[index]);
  close(b.baseHeights[index],sampleTrollDetail(troll,62.512-.006*i/16,7.752,583)-583+.04);
 }
});

test('survey requests deduplicate, retain the available layer and dispose both copies',async()=>{
 const valley=await load();
 const patch=createTrollDetail(async name=>name==='valley'?valley:null);
 assert.equal(patch.ensure(62.4,8,62,8.4),undefined);
 const batch=patch.ensure(62.5,7.72,62.48,7.8);
 assert.equal(batch,patch.ensure(62.52,7.75,62.50,7.8));
 await batch;
 assert.equal(patch.stats.loads,2);
 assert.equal(patch.stats.bytes,1344000);
 const calls=[];
 const worker={postMessage(job){calls.push(job.input.troll);this.onmessage({data:{id:job.id,result:{layout:{},reusedVertices:0,baseHeights:new Float32Array(4)}}});},
  terminate(){this.stopped=true;}};
 const grid=createTerrainGridWorker({airport,heightTileCache:new Map(),trollDetail:patch,workerFactory:()=>worker});
 for(let i=0;i<2;i++)await grid.build({lod:{name:'near',heightZoom:13,segments:1,lift:0,normalSize:0},lon0:7.75,lon1:7.754,lat0:62.52,lat1:62.51,heading:0});
 assert.deepEqual(calls,[patch.detail,undefined]);
 grid.dispose();patch.dispose();
 assert.equal(worker.stopped,true);
 assert.equal(patch.stats.bytes,0);
 assert.equal(patch.sample(62.512,7.75,33),33);
});

test('disposal aborts outstanding work and ignores delayed decoder completion',async()=>{
 const signals=[];
 const patch=createTrollDetail(async(name,signal)=>{signals.push(signal);return new Uint16Array(1);});
 const pending=patch.ensure(62.5,7.7,62.4,7.85);
 patch.dispose();
 await pending;
 assert.equal(signals.length,2);
 assert.ok(signals.every(s=>s.aborted));
 assert.equal(patch.detail,null);
 assert.equal(patch.stats.bytes,0);
});

test('crest filtering attenuates sub-grid spikes and preserves the sheet edge',()=>{
 const crest=new Uint16Array(2200*2300).fill(10000);
 crest[1100*2200+1100]=14000;
 const lat=62.494-1100.5*.021/2300,lon=7.7+1100.5*.044/2200;
 close(sampleTrollDetail({crest},lat,lon,300),1400);
 close(sampleTrollDetail({crest},lat,lon,300,10),1100);
 close(sampleTrollDetail({crest},lat,7.7,300,10),300);
});
