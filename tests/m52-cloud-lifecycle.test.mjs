import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {createThermalCloudField} from '../src/rendering/clouds/thermal-cloud-field.js';
import {cloudSlice} from '../src/atmosphere/thermal-parcels.js';

test('the guide carries the sign of supply minus stored water across the cloud footprint',()=>{
 const field=createThermalCloudField({size:41,span:4100,thermalCrowns:true});
 const raster=new Uint8Array(41*41*4);
 try{
  for(const supply of [.05,.45,.8]){
   const cap=cloudSlice({time:10,cloud:{amount:.45,depth:.8,supply,x:0,z:0,top:2100}},15,1200);
   const src={...cap,base:1200,cloudRadius:900,cloud:cap.amount,cloudSupply:cap.supply};
   field.update([src],{x:0,z:0},1250,raster);
   for(const x of [16,20,24]){
    const i=(20*41+x)*4;
    assert.equal(Math.sign(raster[i+3]-raster[i+1]),Math.sign(supply-.45));
   }
  }
 }finally{field.dispose();}
});

test('lifecycle uses the same guide in primary, reflection and shadow without extra samples',()=>{
 for(const enabled of [false,true]){
  execFileSync(process.execPath,['--input-type=module','-e',`
   import assert from 'node:assert/strict';
   globalThis.location={search:'?location=bjorli&scenery52=${Number(enabled)}'};
   const {cloudMarchSources,mediaWGSL,cloudFieldWGSL}=await import('./src/rendering/babylon/clouds-wgsl.js');
   function check(s){
    assert.equal(s.includes('let trend=guide.w-guide.y;'),${enabled});
    assert.equal(cloudFieldWGSL.match(/textureSampleLevel\\(flightGuide,/g)?.length,1);
    if(${enabled}){
     assert.ok(s.includes('growing=saturate(3.8*trend-.06)'));
     assert.ok(s.includes('fading=saturate(-3.8*trend-.06)'));
     assert.ok(s.includes('1.-.78*fading'));
    }
   }
   check(mediaWGSL);
   for(let i=0;i<4;i++){
    const t=cloudMarchSources(i);
    check(t.mediaWGSL);
    assert.ok(t.reflectedMarchWGSL.includes(t.mediaWGSL));
    assert.ok(t.cloudMarchWGSL.includes(t.mediaWGSL));
    assert.ok(!cloudMarchSources(i,{vanilla:true}).mediaWGSL.includes('let trend='));
   }
  `]);
 }
});
