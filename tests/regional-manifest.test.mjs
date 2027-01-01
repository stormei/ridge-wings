import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildManifest,verify,candidates,omissions,edgeReport} from '../scripts/regional-manifest.mjs';
import {createLocalFrame} from '../src/simulation/local-frame.js';

const audit=buildManifest();

test('regional evidence reproduces the reviewed file and sample versions offline',()=>{
 verify(audit);
 assert.deepEqual(buildManifest(),audit);
 const changed=structuredClone(audit);
 changed.records.forest.version='unexpected';
 assert.throws(()=>candidates(changed),/Review layer forest/);
 const removed=structuredClone(audit);
 delete removed.records.town;
 assert.throws(()=>candidates(removed),/changed coverage/);
});

test('unknown grants, unpinned source editions and mixed derivatives fail closed',()=>{
 const accepted=candidates(audit);
 for(const id of ['imagery','onlineHeight','town','dtm10','hydro','river','valleyLight','valleyPhotos','village']){
  assert.ok(audit.records[id].excluded.length,id);
  assert.ok(!accepted[id],id);
 }
 for(const id of ['coast','settlement','forest','localCover','alpine'])assert.ok(accepted[id],id);
 for(const record of Object.values(accepted)){
  assert.ok(record.providers.every(p=>p.grant&&p.terms&&p.credit&&p.product));
  assert.ok(record.assets.length);
 }
 const licensed=accepted.forest;
 assert.ok(omissions({...licensed,edition:null}).length);
 assert.ok(omissions({...licensed,inputs:[]}).length);
 assert.ok(omissions({...licensed,inputs:['sr16','unknown']}).length);
});

test('both windows contain independently sampled cover, visual, air and contact inputs',()=>{
 const frame=createLocalFrame(audit.site);
 for(const {confidence:c,samples,slots} of Object.values(audit.coverage)){
  assert.equal(samples.length,81);
  assert.equal(c.contact,81);
  assert.equal(c.classified,81);
  assert.equal(c.visual,81);
  assert.equal(c.weather,81);
  assert.ok(c.stock>0&&c.stock<81);
  assert.ok(slots.settlement.length&&slots.coast.length&&slots.hydro.length);
  for(const sample of samples){
   const {x,z}=frame.toLocal(...sample.latLon);
   assert.ok(Math.hypot(x-sample.x,z-sample.z)<.01);
   assert.ok([sample.contactM,sample.airM,sample.visualInputM].every(Number.isFinite));
  }
 }
 const {bjorli,fjord}=audit.coverage;
 assert.equal(bjorli.confidence.nativeCover,81);
 assert.equal(fjord.confidence.fallback,81);
 const sea=fjord.samples[40];
 assert.equal(sea.cover,80);
 assert.equal(sea.visualInputM,0);
 assert.notEqual(sea.contactM,sea.visualInputM);
 assert.notEqual(sea.airM,sea.visualInputM);
});

test('elevation audit catches both directions of shared-edge mismatch and accepts a valid zero',()=>{
 const tiles=new Map([['0_0',[0,1,2,0]],['1_0',[1,0,0,0]],['0_1',[2,0,0,0]]]);
 assert.deepEqual(edgeReport(tiles,2),{pairs:2,nodes:4,mismatches:0});
 tiles.get('0_0')[3]=9;
 assert.equal(edgeReport(tiles,2).mismatches,2);
});

test('ENLB airport inputs, runway, local lake and downstream levels remain fixed',()=>{
 // Guard the offline fixture against source drift without importing browser game.js.
 const row=readFileSync(new URL('../src/app/game.js',import.meta.url),'utf8').split('\n')
  .find(line=>line.includes("icao:'ENLB'"));
 for(const key of ['lat:62.235,','lon:8.245278,','elevationM:583,','waterElevationM:611,',
  'waterPolygons:LESJASKOGSVATNET_WATER,','runwayM:850,','widthM:12,'])assert.ok(row?.includes(key),key);
 const {lake,strip,riverCm,maskBounds}=audit.checks;
 assert.equal(lake.surface,'water');
 assert.equal(lake.contactM,611);
 assert.equal(lake.airM,611);
 assert.equal(riverCm.head,61100);
 assert.equal(riverCm.rises,0);
 assert.equal(strip.length,5);
 for(const p of strip){
  assert.equal(p.surface,'runway');
  assert.equal(p.contactM,583);
  assert.equal(p.airM,583);
 }
 assert.ok(maskBounds[0]<=-5000&&maskBounds[1]<=-5000&&maskBounds[2]>=5000&&maskBounds[3]>=5000);
});
