import {field} from '../scripts/m28-field.mjs';
import {solarDirection} from '../src/atmosphere/solar-direction.js';
import {shadedBase} from '../scripts/m50-cloud-base.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createThermalCloudField} from '../src/rendering/clouds/thermal-cloud-field.js';

function raster(thermalCrowns,options={}){
 const field=createThermalCloudField({size:41,span:4100,thermalCrowns});
 const guide=new Uint8Array(41*41*4);
 field.update([{x:0,z:0,cloud:.65,cloudSupply:.52,cloudRadius:900,base:1300,cloudTop:2100,...options}],{x:0,z:0},1450,guide);
 const coverage=field.texture.image.data.slice();
 field.dispose();
 return {guide,coverage};
}

test('fed shoulders broaden without moving the footprint, supply or condensation ceiling',()=>{
 for(const cloudLobe of [0,.15,.4,.75,.93]){
  const a=raster(false,{cloudLobe}),b=raster(true,{cloudLobe});
  assert.deepEqual(a.coverage,b.coverage);
  const roof=g=>g.filter((_,i)=>i%4===2);
  const other=g=>g.filter((_,i)=>i%4!==2);
  assert.deepEqual(other(a.guide),other(b.guide));
  const heights=roof(b.guide);
  assert.equal(Math.max(...heights),100);
  assert.ok(heights.filter(h=>h>=50).length>roof(a.guide).filter(h=>h>=50).length);
  assert.deepEqual(roof(raster(true,{cloudLobe,x:300}).guide).slice(3),heights.slice(0,-3));
 }
});

function shaders(search){
 return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',`
  globalThis.location={search:${JSON.stringify(search)}};
  const {cloudMarchSources,mediaWGSL}=await import('./src/rendering/babylon/clouds-wgsl.js');
  const {shadowMarchWGSL}=await import('./src/rendering/babylon/cloud-shadow.js');
  console.log(JSON.stringify({shadowMarchWGSL:mediaWGSL+shadowMarchWGSL,vanilla:cloudMarchSources(3,{vanilla:true}),
   tiers:[0,1,2,3].map(i=>cloudMarchSources(i))}));
 `],{maxBuffer:2e6}));
}

test('supply shapes the same cloud for eye, reflection and shadow within the M49 sampling budget',()=>{
 const before=shaders('?location=bjorli&scenery50=0'),after=shaders('?location=bjorli');
 assert.deepEqual(after,shaders('?location=bjorli&sceneryreview=explorer'));
 assert.deepEqual(after.vanilla,before.vanilla);
 const budget=s=>s.match(/texture\w+\(\w+|\bfor\s*\(|\b(?:exp|pow|shapeAt|media|sunlight)\(/g);
 for(const [i,t] of after.tiers.entries()){
  assert.match(t.mediaWGSL,/cap\*\(1\.10\+1\.05\*feed\)/);
  assert.doesNotMatch(before.tiers[i].mediaWGSL,/localWeight/);
  for(const pass of ['cloudMarchWGSL','reflectedMarchWGSL']){
   assert.ok(t[pass].includes(t.mediaWGSL));
   assert.deepEqual(budget(t[pass]),budget(before.tiers[i][pass]));
  }
 }
 assert.match(after.shadowMarchWGSL,/localWeight/);
 assert.deepEqual(budget(after.shadowMarchWGSL),budget(before.shadowMarchWGSL));
});

test('supply distinguishes stronger near-base lift across the Bjorli–Molde corridor',()=>{
 // Independent diagnostic only. The visual pilot cannot access these samples.
 const sun=solarDirection(new Date('2026-06-21T12:00Z'),62.235,8.245278);
 const w=field({atmosphere:'strong',cloudBase:1750,windFrom:140,windMps:4,cover:.48,sun});
 const bins=[[],[]];
 const route=[[0,0],[-14000,-21800],[-26000,-32000],[-39200,-47000],[-50289,-56554]];
 for(let time=0;time<2400;time+=30){
  const i=Math.floor(time/600),t=time/600-i;
  const [x,z]=route[i].map((v,j)=>v+(route[i+1][j]-v)*t);
  w.setTime(time);
  const cells=w.cloudSources({x,y:1750,z},[]);
  for(const c of cells){
   if(Math.hypot(c.x-x,c.z-z)>5000||c.cloud<.05||!Number.isFinite(c.cloudSupply))continue;
   const k=c.cloudSupply>.4?1:c.cloudSupply<.20?0:-1;
   if(k<0)continue;
   bins[k].push(w.thermal({x:c.x,z:c.z,y:c.base-100},false));
  }
 }
 const [weak,strong]=bins;
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length;
 assert.ok(weak.length>50&&strong.length>50);
 assert.ok(mean(strong)-mean(weak)>.4);
});

test('visual base check rejects a wisp and an interior shadow',()=>{
 const pixels={width:100,height:500,channels:3,out:new Uint8Array(100*500*3)};
 function draw(width,sky){
  for(let y=0;y<500;y++)for(let x=0;x<100;x++){
   const colour=Math.abs(x-50)<width&&y<250?[75,85,102]:sky;
   pixels.out.set(colour,(y*100+x)*3);
  }
  return shadedBase(pixels,50,250);
 }
 assert.equal(draw(40,[83,142,206]),true);
 assert.equal(draw(9,[83,142,206]),false);
 assert.equal(draw(40,[80,90,104]),false);
});
