import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {decodeBotanical,loadBotanical} from '../src/scenery/vegetation/botanical-models.js';
import {crownSize,crownTile,crownCutoff} from '../src/scenery/vegetation/crown-atlas.js';
import {botanicalVariant} from '../src/scenery/vegetation/forest-batches.js';
import {loadPlantMaps} from '../src/scenery/vegetation/foliage.js';

const read=name=>inflateSync(readFileSync(new URL('../public/vegetation/botanical-'+name+'.bin',import.meta.url)));
const tree=decodeBotanical(read('models'));
const n=crownTile;

test('near geometry and projected forms agree across the standard and cinematic banks',async t=>{
 const forms=[0,0,1,1,2,3];
 for(let i=0;i<1024;i++)for(const density of [0,.25,.75,1]){
  const seed=i/1024;
  const pair=Math.floor(seed*3);
  const form=2*pair+Number(seed*3-pair>.76-.52*density);
  assert.equal(botanicalVariant(seed,density,true),forms[form]);
  assert.equal(botanicalVariant(seed,density,false),Math.floor(seed*4));
 }
 t.mock.method(globalThis,'fetch',async path=>new Response(readFileSync('public'+path)));
 for(const cinematic of [false,true]){
  const maps=await loadPlantMaps(undefined,cinematic,true,true,false,true,true);
  t.after(()=>maps.forEach(map=>map.dispose()));
  assert.equal(maps[0].image.width,cinematic?2*crownSize:8*n);
  assert.equal(maps[0].image.height,cinematic?crownSize:16*n);
  assert.ok(read(cinematic?'cinematic-crowns':'crowns').equals(maps[0].image.data));
  if(cinematic)assert.ok(read('cinematic-depth').equals(maps[3].image.data));
 }
});

test('botanical pack rejects incompatible or incomplete data and keeps immutable templates per flight',async t=>{
 const pack=read('models');
 const bad=Buffer.from(pack);
 bad[0]^=1;
 assert.throws(()=>decodeBotanical(bad),/Incompatible/);
 assert.throws(()=>decodeBotanical(pack.subarray(0,-16)),/Truncated/);
 assert.throws(()=>decodeBotanical(Buffer.concat([pack,Buffer.alloc(4)])),/size/);
 t.mock.method(globalThis,'fetch',async path=>{
  assert.equal(path,'/vegetation/botanical-models.bin');
  return new Response(readFileSync('public'+path));
 });
 const second=await loadBotanical(new AbortController().signal);
 const original=tree(1,0,0),copy=second(1,0,0);
 assert.equal(copy,second(1,0,0));
 assert.notEqual(original,copy);
 assert.deepEqual(original.attributes.position.array,copy.attributes.position.array);
 copy.dispose();
 assert.ok(original.attributes.position.count);
});

test('botanical meshes keep the same species and form addressing at both geometry levels',()=>{
 for(let kind=0;kind<5;kind++)for(let level=0;level<2;level++){
  const variants=[];
  for(let form=0;form<4;form++){
   const label='species '+kind+' LOD '+level+' form '+form;
   const g=tree(kind,level,form);
   const {position,normal,uv,part}=g.attributes;
   for(const [channel,size] of [[position,3],[normal,3],[uv,2],[part,1]]){
    assert.equal(channel.array.length,size*position.count,label);
    assert.ok(channel.array.every(Number.isFinite),label);
   }
   assert.ok(g.index.count>0&&g.index.count%3===0,label);
   assert.ok(g.index.array.every(i=>i>=0&&i<position.count),label);
   const {min,max}=g.boundingBox;
   assert.ok(min.y<=0&&max.y>.85&&max.y<1.2,label);
   assert.ok(max.x>min.x&&max.z>min.z,label);
   let root=false,leaves=0;
   for(let i=0;i<position.count;i++){
    const length=Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i));
    assert.ok(length>.9&&length<1.1,label);
    const tag=part.getX(i);
    if(!tag){
     if(position.getY(i)<=0)root=true;
     continue;
    }
    // The core uses the lobe number in U. Individual needle shoots
    // use normalized texture coordinates at either mesh level.
    if(level===0||tag!==2){
     if(level===1)assert.ok(kind<2&&(tag===3||tag===3.046875),label);
     else assert.ok(tag>=1&&tag<=1.125,label);
     assert.ok(uv.getX(i)>=0&&uv.getX(i)<=1&&uv.getY(i)>=0&&uv.getY(i)<=1,label);
    }
    leaves++;
   }
   assert.ok(root&&leaves>0,label);
   for(let i=0;i<g.index.count;i+=3){
    // A mixed tag would interpolate between bark and foliage samplers.
    const tag=part.getX(g.index.array[i]);
    assert.equal(part.getX(g.index.array[i+1]),tag,label);
    assert.equal(part.getX(g.index.array[i+2]),tag,label);
   }
   for(const points of variants)assert.notDeepEqual(position.array,points,label);
   variants.push(position.array);
   if(level)assert.ok(g.index.count<tree(kind,0,form).index.count,label);
  }
 }
});

for(const cinematic of [false,true])test((cinematic?'cinematic':'standard')+' botanical crown sheets have padded projections at each elevation',()=>{
 const rgba=read(cinematic?'cinematic-crowns':'crowns');
 const depth=cinematic?read('cinematic-depth'):null;
 const width=cinematic?2*crownSize:8*n;
 const height=cinematic?crownSize:16*n;
 assert.equal(rgba.length,width*height*4);
 if(depth)assert.equal(depth.length,width*height/4);
 const occupancy=Array.from({length:5},()=>({area:0,coarse:0,tiles:0}));
 for(let row=0;row<height/n;row++)for(let column=0;column<width/n;column++){
  const label='row '+row+' column '+column;
  let visible=0,relief=0;
  const mip=new Uint16Array((n/16)**2);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const pixel=(row*n+y)*width+column*n+x;
   if(rgba[4*pixel+3]){
    assert.equal(rgba[4*pixel+3],255,label);
    assert.ok(x>0&&x<n-1&&y>0&&y<n-1,label);
    assert.ok(rgba[4*pixel+2]>0,label);
    visible++;
    mip[(y>>4)*(n/16)+(x>>4)]++;
   }
   if(depth&&!(x%2)&&!(y%2)){
    const d=depth[(row*n+y)*width/4+(column*n+x)/2];
    if(d!==128){
     // A half resolution depth cell can only come from covered samples.
     const a=4*pixel+3;
     assert.ok(rgba[a]||rgba[a+4]||rgba[a+width*4]||rgba[a+width*4+4],label);
     relief++;
    }
   }
  }
  assert.ok(visible>30&&visible<n*n*.9,label);
  if(depth)assert.ok(relief>0,label);
  const kind=column%(cinematic?6:8);
  if(kind>=5)continue;
  const counts=occupancy[kind];
  counts.tiles++;
  counts.area+=visible/(n*n);
  counts.coarse+=mip.filter(hits=>hits/256>=(cinematic?crownCutoff:.215)).length/mip.length;
 }
 // A sparse leader can make a valid sheet while almost disappearing at
 // distance. Evaluate alpha-test coverage after a 16x16 box reduction.
 // This excludes wind, inter-view blending and slope-dependent lighting.
 for(const [kind,{area,coarse,tiles}] of occupancy.entries()){
  assert.ok(area/tiles>.12,'sparse botanical crown '+kind);
  assert.ok(coarse>.6*area,'mip 4 foliage loss for species '+kind);
 }
});

test('botanical batches use the same master at both mesh distances and preserve ground cover',async()=>{
 const {createForestBatches,createForestGroup}=await import('../src/scenery/vegetation/forest-batches.js');
 const {STRIDE}=await import('../src/scenery/vegetation/habitat.js');
 for(const cinematicTrees of [false,true]){
  const get=decodeBotanical(read('models'));
  const materials=Array.from({length:5},()=>({userData:{botanical:true,botanicalGeometry:get,bjorliForest:true,te3Forest:true,cinematicTrees}}));
  const root=createForestGroup(),pool=createForestBatches(root,materials,true);
  const placement=new Float32Array(STRIDE);
  placement[5]=.08;
  placement[6]=1;
  placement[10]=.5;
  placement[11]=.3;
  pool.a.begin();
  for(const level of [0,1])pool.a.add(level,placement,0);
  placement[6]=5;
  pool.a.add(0,placement,0);
  assert.equal(root.children.length,3);
  for(const level of [0,1])assert.equal(root.children[level].geometry.template,get(1,level,0));
  assert.ok(!root.children[2].geometry.template.botanical);
  assert.ok(pool.bytes>get.bytes);
  pool.dispose();
 }
});
