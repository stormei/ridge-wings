import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {createRegionalForest} from '../src/scenery/vegetation/regional-forest.js';
import {createSR16Sampler,createSR16Tile,decodeSR16} from '../src/scenery/vegetation/sr16.js';
import {BJORLI_COAST_BOUNDS,coastWorldBounds,withinCoastBounds,regionalTileAt} from '../src/scenery/water/gameplay-coast-mask.js';
import {prepareHydroTile,lakeLevel} from '../src/scenery/water/hydro-tile.js';
import {channelPriority} from '../src/scenery/water/regional-hydro.js';
import {riverGeometry,fitWideChannel} from '../src/scenery/water/river-water.js';

const site={lat:62.235,lon:8.245278};
const east=111320*Math.cos(site.lat*Math.PI/180);
const read=file=>readFileSync(new URL('../public/scenery/m26/'+file,import.meta.url));
const json=file=>JSON.parse(read(file));
const hash=data=>createHash('sha256').update(data).digest('hex');

test('M26 detailed coast or uniform coverage across the disk, including Valsøybrua',()=>{
 const m=json('coast/manifest.json');
 for(const [key,value] of Object.entries(BJORLI_COAST_BOUNDS))assert.equal(m[key],value);
 const bounds=coastWorldBounds(site,BJORLI_COAST_BOUNDS);
 for(let d=0;d<360;d++){
  const a=d*Math.PI/180;
  assert.ok(withinCoastBounds(bounds,105000*Math.cos(a),105000*Math.sin(a)));
 }
 const {col,row}=regionalTileAt(site,16140,-101080,m);
 assert.equal(m.uniform[col+'-'+row],undefined);
 for(let i=0;i<m.cols;i++)for(let j=0;j<m.rows;j++){
  const key=i+'-'+j;
  if(Object.hasOwn(m.uniform,key))assert.ok([0,255].includes(m.uniform[key]));
  else{
   const png=read('coast/'+key+'.png');
   assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[2050,2050]);
  }
 }
});

test('M26 inland levels use the same mesh, shelf and exclusion elevation and preserve NVE zero',()=>{
 const levels=json('levels.json');
 const original=JSON.parse(gunzipSync(read('../m14/1_-5.json.gz')));
 const lake=original.lakes.find(l=>l.id==='L36676-115330-0');
 assert.ok(lake.estimated);
 const input={lakes:[lake],rivers:[]};
 const result=prepareHydroTile(input,'1_-5',20000,true,levels);
 assert.equal(lakeLevel(new Map([['1_-5',result.mask]]),32007,-89222),332);
 assert.equal(result.mask.edges[4],332);
 assert.ok(Math.abs(result.meshes[0].positions[1]-332.06)<.001);
 const measured=prepareHydroTile({lakes:[{...lake,estimated:false,elevation:0}],rivers:[]},'1_-5',20000,true,levels);
 assert.equal(measured.mask.edges[4],0);
 assert.equal(Object.keys(levels).length,2051);
});

test('M26 nearby broad rivers outrank tributaries, tight bends and falling ground stay bounded',()=>{
 const r={width:32,points:[[0,0],[500,0]]};
 assert.ok(channelPriority(r,30,100)<channelPriority({...r,width:2},30,80));
 assert.equal(channelPriority({...r,points:[[-8000,0],[-8000,8000],[8000,8000]]},0,0),Infinity);
 const g=riverGeometry(r,(x,z)=>100-x*.03-Math.max(0,z),{elvis:true,fitBanks:true});
 const p=g.attributes.position;
 assert.ok(Math.abs(p.getZ(1))<16&&p.getZ(0)===-16);
 assert.equal(p.getY(0),p.getY(1));
 assert.ok(g.attributes.riverSlope.getX(0)>0);
 const wide=fitWideChannel(g,(x,z)=>100-x*.03-Math.max(0,z),r.width);
 const {position,reachEnd}=wide.attributes;
 assert.ok(position.count>p.count&&reachEnd.count===position.count);
 assert.ok(reachEnd.getX(0)===0&&reachEnd.getX(4)>.5&&reachEnd.getX(8)===0);
 assert.ok(wide.index.array.every(k=>k<position.count));
 wide.dispose();
});

test('M26 forest cells agree with source samples and cover 105 km on 360 bearings',t=>{
 const {tiles}=json('forest/index.json'),byId=new Map(tiles.map(tile=>[tile.id,tile]));
 let checks=0,occupied=0;
 for(const tile of tiles){
  const meta=json('forest/'+tile.id+'.json'),bytes=read('forest/'+tile.id+'.bin');
  assert.equal(hash(bytes),meta.compressedSHA256);
  const raw=inflateSync(bytes);
  assert.equal(hash(raw),meta.sha256);
  assert.ok(tile.projection.maxErrorM<.001);
  const sample=createSR16Sampler(site,[createSR16Tile(tile,raw)]);
  for(const point of meta.checks){
   const v=decodeSR16(sample((point.lon-site.lon)*east,(site.lat-point.lat)*111320));
   assert.equal(v.group,point.group);
   assert.equal(v.harvest,point.group===0);
   checks++;
  }
  occupied+=meta.groups.reduce((a,b)=>a+b,0);
 }
 const grid=createSR16Sampler(site,[byId.get('0_0')]).gridAt;
 for(let d=0;d<360;d++)for(let r=0;r<=105000;r+=1000){
  const a=d*Math.PI/180;
  const {col,row}=grid(r*Math.cos(a),r*Math.sin(a));
  assert.ok(byId.has(Math.floor(col/1280)+'_'+Math.floor(1-row/1280)));
 }
 t.diagnostic(JSON.stringify({tiles:tiles.length,checks,occupied}));
});

test('M26 regional inventory follows the camera, preserves launch priority and releases outgoing cells',async()=>{
 const ctrl=new AbortController();
 const fetchTile=async url=>new Response(read(url.split('/m26/')[1]));
 const forest=createRegionalForest(site,(x,z)=>x===0&&z===0?42:0,{signal:ctrl.signal,fetchTile});
 let now=0;
 for(const [x,z] of [[0,0],[16140,-101080],[67330,53500],[0,0]]){
  do{
   forest.update(x,z,now+=600);
   await new Promise(resolve=>setTimeout(resolve,5));
  }while(forest.stats.pending&&now<600000);
  assert.equal(forest.stats.failed,0);
  assert.ok(!forest.stats.pending&&forest.stats.tiles>0&&forest.stats.tiles<=9);
  assert.equal(forest.sample(0,0),42);
 }
 assert.ok(forest.stats.evicted>0);
 ctrl.abort();assert.equal(forest.stats.bytes,0);
});

test('M26 airborne startup submits hillside trees during forward travel',async t=>{
 const {PilotCamera,FlightWorld}=await import('../src/rendering/babylon/flight-world.js');
 const {createVegetation}=await import('../src/scenery/vegetation/vegetation.js');
 t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(new URL('../public'+url,import.meta.url))));
 const camera=new PilotCamera(60,1.6,.1,20000);
 camera.position.set(67330,400,53500);
 camera.lookAt(67330,-300,51600);
 const layer=createVegetation({
  camera,scene:new FlightWorld(0,0),scenery26:true,location:{...site,icao:'ENLB',elevationM:583},
  sampleHeight:()=>-300,worldCover:()=>10,settings:{quality:'low'},workMs:6
 });
 try{
  await layer.ready;
  for(let i=0;i<240;i++){
   camera.position.z-=2;
   layer.update();
   await new Promise(resolve=>setTimeout(resolve,5));
   if(layer.stats.submitted>1000&&layer.stats.regionalForest?.revision)break;
  }
  assert.ok(layer.stats.submitted>1000);
  assert.ok(layer.stats.regionalForest?.revision);
 }finally{layer.dispose();}
});
