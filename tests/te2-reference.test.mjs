import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkScenario,checkTopology} from '../scripts/te2-reference.mjs';
import {trialSuffix} from '../scripts/terrain-flight.mjs';

const defaults=['--terrain-flight','--probe-bands','--exterior-queue'];
function sample(candidate){
 const query='location=bjorli&aircraft=as33me&wind=12'+trialSuffix(candidate?[...defaults,'--terrain-v2']:defaults);
 return {query,errors:[],flight:{terrainV2:candidate?'bound':undefined,trees:'instanced-forest'}};
}

test('reference pair differs only by the survey query switch',()=>{
 const a=sample(false),b=sample(true);
 const control=checkScenario(a,false);
 assert.equal(control,checkScenario(b,true));
 b.query+='&cloudMode=other';
 assert.notEqual(control,checkScenario(b,true));
 assert.throws(()=>checkScenario(a,true));
 assert.throws(()=>checkScenario(b,false));
});

test('reference audit requires actual binding and a clean hardware run',()=>{
 const b=sample(true);
 for(const state of ['loading','ready','fallback',undefined])
  assert.throws(()=>checkScenario({...b,flight:{...b.flight,terrainV2:state}},true));
 assert.throws(()=>checkScenario({...b,query:b.query+'&terrainV2=1'},true));
 assert.throws(()=>checkScenario({...b,query:b.query.replace('terrainFlow=1','terrainFlow=0')},true));
 assert.throws(()=>checkScenario({...b,errors:['device lost']},true));
});

test('M2 evidence requires a displaced near mesh and a published worker field',()=>{
 const control=sample(true),b=sample(true);
 b.query+='&terrainM2=1';
 const mesh={state:'ready',workerBytes:2032128,last:{segments:448,count:35000,maxCm:152}};
 b.flight.terrainM2=mesh;
 assert.equal(checkScenario(control,true),checkScenario(b,true,true));
 assert.throws(()=>checkScenario(b,true));
 for(const mismatch of [{state:'fallback'},{workerBytes:0},{last:{...mesh.last,segments:320}},
  {last:{...mesh.last,count:0}},{last:{...mesh.last,maxCm:0}}]){
  b.flight.terrainM2={...mesh,...mismatch};
  assert.throws(()=>checkScenario(b,true,true));
 }
});

test('adaptive comparison rejects a dense fallback or a mesh absent from the main view',()=>{
 const r=sample(true);
 const last={segments:448};
 r.flight.terrainM2={last};
 checkTopology(r,false);
 assert.throws(()=>checkTopology(r,true));
 const stats=last.adaptive={full:4546,merged2:39386,merged4:1561,triangles:180810,maxError:.05999};
 assert.throws(()=>checkTopology(r,false));
 assert.throws(()=>checkTopology(r,true));
 checkTopology(r,true,true);
 stats.mainFrames=20;stats.mainTriangles=48530;
 assert.equal(checkTopology(r,true).dense,401408);
 for(const mismatch of [{merged4:0},{triangles:401408},{maxError:.061},{mainTriangles:0}]){
  last.adaptive={...stats,...mismatch};
  assert.throws(()=>checkTopology(r,true));
 }
});
