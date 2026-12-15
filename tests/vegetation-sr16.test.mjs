import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {inflateSync} from 'node:zlib';
import {createHabitat, isMappedVegetationExclusion, SAMPLES, STRIDE} from '../src/scenery/vegetation/habitat.js';
import {createSR16Sampler, createSR16Tile, decodeSR16, HARVEST, loadSR16, sr16TilesAt} from '../src/scenery/vegetation/sr16.js';
import {WORLD_COVER_BOUNDS, loadWorldCover} from '../src/scenery/vegetation/worldcover.js';
import {VIEWS} from '../src/scenery/vegetation/viewer-camera.js';
import {SITE} from '../src/scenery/vegetation/viewer-terrain.js';
import {bjorliLandClassAt} from '../src/scenery/bjorli/bjorli-scenery.js';

const fetchTile = async url => new Response(await readFile(new URL('../public' + url, import.meta.url)));
const sha = data => createHash('sha256').update(data).digest('hex');
const areas = ['bjorli','romsdalen','andalsnes','molde','oppdal','frya','vaga','starmoen','voss'];

test('all nine inventories retain native groups, units and projection at source cell centres', async () => {
  for (const id of areas) {
    const base = '/vegetation/sr16/' + id;
    const meta = await (await fetchTile(base + '.json')).json();
    const archive = Buffer.from(await (await fetchTile(base + '.bin')).arrayBuffer());
    const raw = inflateSync(archive);
    assert.equal(sha(archive), meta.compressedSHA256);
    assert.equal(sha(raw), meta.sha256);
    const tile = createSR16Tile(meta, raw);
    assert.equal(tile.at(-1, 0), 0);
    assert.equal(tile.at(0, tile.height), 0);
    const [w,s,e,n] = WORLD_COVER_BOUNDS[id];
    const lat = (n+s)/2, lon = (w+e)/2;
    const sample = createSR16Sampler({lat,lon}, [tile]);
    assert.equal(sample(100000, 0), 0);
    assert.ok(meta.projection.maxErrorM < .001);
    assert.equal(meta.checks.length, 12);
    assert.ok(meta.groups.every(count => count > 0));
    for (const p of meta.checks) {
      const x = (p.lon-lon)*111320*Math.cos(lat*Math.PI/180), z = (lat-p.lat)*111320;
      const {col,row} = sample.gridAt(x,z);
      assert.ok(Math.abs(col-p.col-.5)*16 < .001 && Math.abs(row-p.row-.5)*16 < .001, id);
      const value = sample(x,z);
      assert.equal(value,tile.at(p.col,p.row));
      const {group,height,canopy,stems,harvest} = decodeSR16(value);
      const [dominant,dm,percent,trees,cut,year] = p.source;
      if (p.group === 0) {
        assert.ok(harvest && cut > 0 && !(year > cut && dm > 0));
        assert.equal(height,null);
      } else {
        assert.equal(group,dominant);
        assert.equal(canopy,percent < 0 ? null : percent);
        assert.ok(Math.abs(height*10-dm) <= 2);
        assert.ok(Math.abs(stems-trees) <= .51*Math.sqrt(trees)+1);
      }
    }
  }
});

test('the film and Molde share native cells across neighbouring tiles, foreign flights skip SR16', async () => {
  const film = {lon:8.1,lat:62.3};
  const sample = await loadSR16(film,{fetchTile});
  assert.deepEqual(sample.tiles.map(t=>t.id), areas.slice(0,4));
  assert.deepEqual(sr16TilesAt({lat:62.745594,lon:7.267617}), ['molde','andalsnes']);
  for(let i=0;i<3;i++){
    const [a,b] = sample.tiles.slice(i,i+2);
    const [ma,mb] = await Promise.all([a,b].map(t=>fetchTile('/vegetation/sr16/'+t.id+'.json').then(r=>r.json())));
    const dx=(ma.west-mb.west)/16,dy=(mb.north-ma.north)/16;
    let present=0;
    for(let row=0;row<a.height;row+=3)for(let col=0;col<a.width;col+=3){
      if(col+dx<0||col+dx>=b.width||row+dy<0||row+dy>=b.height)continue;
      const value=a.at(col,row);
      assert.equal(value,b.at(col+dx,row+dy),a.id+' / '+b.id);
      if(value)present++;
    }
    assert.ok(present>100);
  }
  let calls=0;
  const other=await loadSR16({lat:47.1717,lon:9.03944},{fetchTile:()=>calls++});
  assert.equal(calls,0);
  assert.equal(other(0,0),0);
});

test('Bjorli stand cameras select real dominant groups and harvesting prevents mature regrowth', async () => {
  const sr16=await loadSR16(SITE,{fetchTile}),worldCover=await loadWorldCover(SITE,{fetchTile});
  const {plant}=createHabitat({location:SITE,sr16,worldCover,sampleLandClass:bjorliLandClassAt,
    sampleHeight:()=>0,settings:{}});
  const data=new Float32Array(STRIDE);
  for(const [id,code] of [['spruce',1],['pine',2],['broadleaf',3],['harvest',0]]){
    const [x,z]=VIEWS[id][1], value=sr16(x,z), stock=decodeSR16(value);
    assert.equal(stock.group,code);
    assert.equal(stock.harvest,!code);
    assert.equal(worldCover(x,z),10);
    let count=0,matching=0,heights=0;
    for(let seed=0;seed<600;seed++){
      if(plant(data,0,x,z,seed,.5))continue;
      count++;
      heights+=data[3];
      if((code===3&&data[6]>=2&&data[6]<=4)||data[6]===code-1)matching++;
    }
    if(!code)assert.equal(count,0);
    else{
      assert.ok(count>100 && matching/count>.8,id);
      assert.ok(Math.abs(heights/count-stock.height)<stock.height*.06);
    }
  }
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    const a={tx:i,tz:j,mappedRejected:0,classifierRejected:0};
    const h=createHabitat({location:SITE,sr16,worldCover,sampleLandClass:bjorliLandClassAt,
      sampleHeight:()=>0,settings:{}});
    Array.from(h.generate(a,512));
    for(let k=0;k<a.data.length;k+=STRIDE){
      const x=a.data[k],z=a.data[k+2];
      assert.ok(!isMappedVegetationExclusion(x,z));
      assert.ok([10,20].includes(worldCover(x,z)));
      if(a.data[k+6]<5)assert.notEqual(sr16(x,z),HARVEST);
    }
  }
});

test('stand density, missing observations, exclusions and manual edits are independent', () => {
  const options={location:{lat:62,lon:8,elevationM:0},worldCover:()=>10,sampleHeight:()=>0,settings:{}};
  function patch(value, extra={}){
    const tile={tx:1,tz:2,mappedRejected:0,classifierRejected:0};
    const h=createHabitat({...options,sr16:()=>value,...extra});
    Array.from(h.generate(tile,SAMPLES));
    return tile.data;
  }
  const dense=1|(32<<2)|(95<<9)|(80<<16), sparse=1|(32<<2)|(15<<9)|(18<<16);
  assert.ok(patch(dense).length>patch(sparse).length*3);
  assert.deepEqual(patch(dense),patch(dense));
  assert.deepEqual(patch(0),patch(0,{sr16:undefined}));
  assert.equal(patch(HARVEST).length,0);
  for(const veto of [{worldCover:()=>30},{worldCover:()=>50},{isWater:()=>true},{isExcluded:()=>true},
    {sampleHeight:()=>1100},{sampleLandClass:()=>4}])assert.equal(patch(dense,veto).length,0);
  const data=new Float32Array(STRIDE);
  const {plant}=createHabitat({...options,sr16:()=>HARVEST});
  assert.equal(plant(data,0,3,5,1,0,false,{height:6,species:'pine'}),0);
  assert.deepEqual([data[3],data[6]],[6,1]);
});
