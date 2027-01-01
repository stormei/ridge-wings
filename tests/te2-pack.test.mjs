import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateSync} from 'node:zlib';
import {buildPack,protectGround} from '../scripts/te2-pack.mjs';
import {createSurveyField,decodeSurvey,surveyDigest,surveyPath} from '../src/scenery/bjorli/te2-field.js';
import {trialSuffix} from '../scripts/terrain-flight.mjs';

test('ENLB offline survey, reviewed source coverage and runtime handshake',async()=>{
 const {data,manifest:m}=buildPack();
 assert.deepEqual(m.grid.firstCentreM,[-499.5,-499.5]);
 assert.equal(m.valid,1e6);
 assert.equal(m.active,831165);
 assert.deepEqual(m.heightDm,[5724,6005]);
 assert.deepEqual(m.coverageM2,[487399,181763,42141,35163]);
 assert.equal(m.distribution,'local review only');
 assert.equal(m.providers.nve.grant,null);
 assert.equal(m.files['survey.rgba'].sha256,surveyDigest);
 const field=data['survey.rgba'],masks=data['masks.rgba'];
 for(let k=0;k<field.length;k+=4){
  if(masks[k+2]===255||masks[k+3]===255)assert.equal(field[k+3],0);
  if(field[k+3]===0)assert.ok(field[k]===128&&field[k+1]===128&&field[k+2]===128);
 }
 const response=deflateSync(field);
 const decoded=await decodeSurvey(url=>{
  assert.equal(url,surveyPath);
  return new Response(response);
 });
 assert.deepEqual(field,decoded);
 assert.throws(()=>protectGround(field,new Uint8Array()),/Incompatible/);
});

test('missing, truncated, stale and oversize responses never reach the GPU',async()=>{
 await assert.rejects(decodeSurvey(()=>new Response(null,{status:404})),/404/);
 for(const [size,error] of [[4,/incomplete/],[4000000,/revision/],[4000001,/oversized/]]){
  await assert.rejects(decodeSurvey(()=>new Response(deflateSync(new Uint8Array(size)))),error);
 }
});

test('one placeholder, one replacement and idempotent teardown even during decode',async()=>{
 assert.equal(trialSuffix(['--terrain-v2']),'&terrainV2=1');
 assert.ok(!trialSuffix(['--terrain-flight']).includes('terrainV2'));
 const slot=createSurveyField(async()=>new Uint8Array(4000000));
 let disposed=0;
 assert.equal(slot.value.image.data[3],0);
 slot.value.onDisposeObservable.add(()=>disposed++);
 await slot.ready;
 assert.equal(slot.state,'ready');
 assert.equal(slot.value.image.width,1000);
 assert.equal(disposed,1);
 slot.value.onDisposeObservable.add(()=>disposed++);
 slot.dispose();
 slot.dispose();
 assert.equal(disposed,2);
 let signal;
 const cancelled=createSurveyField(async(_,s)=>{signal=s;return new Uint8Array(4000000);});
 cancelled.dispose();
 await cancelled.ready;
 assert.ok(signal.aborted);
 assert.equal(cancelled.state,'disposed');
 assert.equal(cancelled.value,null);
});

test('failed load retains neutral texel until teardown',async t=>{
 t.mock.method(console,'warn',()=>{});
 const slot=createSurveyField(async()=>{throw Error('offline');});
 const placeholder=slot.value;
 await slot.ready;
 assert.equal(slot.state,'fallback');
 assert.equal(slot.value,placeholder);
 assert.equal(slot.value.image.data[3],0);
 slot.dispose();
});
