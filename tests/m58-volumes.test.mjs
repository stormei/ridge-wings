import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cumulusBrick,deferredBrick,slices} from '../src/rendering/clouds/cumulus-volume.js';
import {createThermalCloudField} from '../src/rendering/clouds/thermal-cloud-field.js';

const size=192,plane=size*size;
const source={x:0,z:0,cloud:.7,cloudSupply:.6,base:1500,cloudTop:2300};

test('M58 side projections include split and continuous crowns at all three radii',t=>{
 const brick=cumulusBrick(size),guide=new Uint8Array(plane*4);
 const field=createThermalCloudField({thermalCrowns:true,variedBanks:true,brick});
 t.after(()=>field.dispose());
 for(const cloudRadius of [400,750,1100]){
  let split=0;
  for(let i=0;i<100;i++){
   field.update([{...source,cloudRadius,cloudLobe:i/100}],source,1450,guide);
   const roof=Array(32).fill(0);
   for(let x=80;x<112;x++)for(let z=80;z<112;z++){
    for(let k=0;k<slices;k++){
     if(brick.bytes[k*plane+z*size+x]>40)roof[x-80]=Math.max(roof[x-80],(k+.5)/slices);
    }
   }
   if(roof.some((v,j)=>v<=.60&&Math.max(...roof.slice(0,j))>=.75&&Math.max(...roof.slice(j+1))>=.75))split++;
  }
  t.diagnostic(`${cloudRadius} m · ${split}/100 split profiles`);
  assert.ok(split>=15&&split<75);
 }
});

test('M58 preserves the physical feed, rejects stale volumes and clears empty fields',t=>{
 const inputs=[Object.freeze({...source,cloudRadius:920,cloudLobe:.47,cloudShear:{x:90,z:-120}})];
 const guide=new Uint8Array(plane*4),before=guide.slice();
 const worker={postMessage(job){this.job=structuredClone(job);},terminate(){}};
 const deferred=deferredBrick(size,worker),brick=cumulusBrick(size);
 function draw(volume,output){
  const field=createThermalCloudField({thermalCrowns:true,variedBanks:true,brick:volume});
  t.after(()=>field.dispose());
  field.update(inputs,source,1450,output);
  return field;
 }
 draw(null,before);
 const field=draw(brick,guide);
 assert.deepEqual(guide.filter((_,i)=>i%4!==2),before.filter((_,i)=>i%4!==2));
 assert.ok(brick.bytes.some(v=>v>0));
 draw(deferred,guide);
 let calls=0;
 deferred.submit(()=>calls++);
 const version=worker.job.version;
 worker.onmessage({data:{version}});
 deferred.reset();
 worker.onmessage({data:{version}});
 assert.equal(calls,1);
 field.update([],source,1450,guide);
 assert.ok(brick.bytes.every(v=>v===0));
});

test('M58 adds low-tier samples with padded partial blocks and keeps the cinematic budget',async()=>{
 const {temporalSize}=await import('../src/rendering/babylon/cloud-resolve.js');
 const size=(quality,volumes)=>temporalSize(1530,765,quality,true,true,0,volumes);
 assert.deepEqual(size('low',true),{width:146,height:73,factor:4,output:{width:581,height:291}});
 assert.equal(size('low',false).output.width,520);
 assert.deepEqual(size('cinematic',true),size('cinematic',false));
});

test('M58 varies peak height between seeds and reproduces each volume on revisit',()=>{
 const brick=cumulusBrick(48);
 function stamp(seed){
  brick.reset();
  brick.owner.fill(brick.next());
  brick.stamp(24,24,15,1,1,0,0,0,seed);
  return brick.bytes.slice();
 }
 const first=stamp(.05),tops=new Set();
 for(let i=0;i<40;i++)tops.add(Math.floor(stamp(i/40).findLastIndex(v=>v>40)/(48*48)));
 assert.ok(tops.size>=4);
 assert.deepEqual(stamp(.05),first);
});
