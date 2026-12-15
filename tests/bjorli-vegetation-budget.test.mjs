import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {createHabitat,STRIDE,SAMPLES} from '../src/scenery/vegetation/habitat.js';
import {createWorldCoverSampler,worldCoverGrid} from '../src/scenery/vegetation/worldcover.js';
import {bjorliLandClassAt} from '../src/scenery/bjorli/bjorli-scenery.js';
import {isMappedVegetationExclusion,QUALITY} from '../src/scenery/vegetation/vegetation.js';
import {isBjorliApronArea} from '../src/scenery/bjorli/bjorli-airfield-surfaces.js';
import {BJORLI_RUNWAY} from '../src/scenery/bjorli/bjorli-airfield-layout.js';

const location={icao:'ENLB',elevationM:583,treelineM:1080,lat:62.235,lon:8.245278};
const worldCover=createWorldCoverSampler(location,[{...worldCoverGrid('bjorli'),
  data:inflateSync(readFileSync(new URL('../public/vegetation/worldcover/bjorli.bin',import.meta.url)))}]);
const options={location,worldCover,sampleHeight:(x,z)=>.01*x-.02*z,sampleLandClass:bjorliLandClassAt,settings:{}};

test('nested deterministic samples are invariant to camera budget, tile extension and generation order',()=>{
  const {generate}=createHabitat(options);
  const tile=()=>({tx:-3,tz:2,mappedRejected:0,classifierRejected:0});
  const one=tile(),split=tile();
  Array.from(generate(one,SAMPLES));
  Array.from(generate(split,420));
  const prefix=split.data;
  Array.from(generate(split,SAMPLES));
  assert.ok(prefix.length>100*STRIDE);
  assert.deepEqual(one.data.slice(0,prefix.length),prefix);
  assert.deepEqual(one.data,split.data);
  assert.deepEqual(Object.values(QUALITY).map(t=>t.budget),[40000,100000,250000,410000]);
});

test('Bjorli packed placement stays on ground, avoids runway, apron, mapped vetoes and WorldCover hazards',()=>{
  const {generate}=createHabitat(options);
  const heading=BJORLI_RUNWAY.headingDeg*Math.PI/180;
  let count=0;
  for(let tx=-4;tx<4;tx++)for(let tz=-4;tz<4;tz++){
    const tile={tx,tz,mappedRejected:0,classifierRejected:0};
    Array.from(generate(tile,640));
    const a=tile.data;
    for(let i=0;i<a.length;i+=STRIDE){
      const x=a[i],y=a[i+1],z=a[i+2];
      assert.ok(Math.abs(options.sampleHeight(x,z)-y)<.0001);
      assert.ok([10,20].includes(worldCover(x,z)));
      assert.ok(!isMappedVegetationExclusion(x,z)&&!isBjorliApronArea(x,z));
      assert.ok(Math.abs(x*Math.cos(heading)+z*Math.sin(heading))>36||Math.abs(x*Math.sin(heading)-z*Math.cos(heading))>450);
      count++;
    }
  }
  assert.ok(count>4000);
});
test('water, crop, bare ground, buildings, steep slopes and treeline override a forest polygon',()=>{
  const a=new Float32Array(STRIDE);
  for(const overrides of [
    ...[40,50,60,70,80,90,100].map(code=>({worldCover:()=>code})),
    {isWater:()=>true},{sampleHeight:()=>497},{sampleHeight:x=>x+640},
    {isExcluded:()=>true},{sampleColor:()=>[.96,.96,.98]},{sampleLandClass:()=>4}
  ]){
    const {plant}=createHabitat({...options,sampleLandClass:()=>1,worldCover:()=>10,...overrides});
    for(let i=0;i<64;i++)assert.notEqual(plant(a,0,-622,689,i,.1),0);
  }
});
