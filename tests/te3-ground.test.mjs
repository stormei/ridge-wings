import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkScenario} from '../scripts/te2-reference.mjs';
import {trialSuffix} from '../scripts/terrain-flight.mjs';
import {enlbMaterials} from '../src/scenery/bjorli/te3-trial.js';
import {groundShader} from '../src/rendering/babylon/bjorli-ground.js';
import {bankFragment} from '../src/rendering/babylon/rauma-banks.js';
import {substrateShader} from '../src/rendering/babylon/terrain-substrate.js';

const options=['--terrain-flight','--probe-bands','--exterior-queue','--terrain-v2','--terrain-m2'];
const query='location=bjorli&aircraft=as33me'+trialSuffix([...options,'--terrain-m3']);

test('M3 requires the ENLB origin and both earlier terrain stages',()=>{
 assert.ok(enlbMaterials(new URLSearchParams(query)));
 for(const key of ['location','terrainV2','terrainM2','terrainM3']){
  const params=new URLSearchParams(query);
  params.set(key,key==='location'?'molde':'0');
  assert.equal(enlbMaterials(params),false);
  params.delete(key);
  assert.equal(enlbMaterials(params),false);
 }
});

test('masked material variants preserve scan reads and exclude non-ENLB substrates',()=>{
 const samples=code=>code.match(/textureSample\w*\(\w+/g);
 const surface=groundShader(true,true,true);
 assert.match(surface,/allow\*within\*max\(maintained,fragmentInputs.surveyRelief.a\)/);
 assert.match(surface,/smoothstep\(0\.,35\.,500\.-max/);
 assert.match(surface,/cropWeight\*fragmentInputs.surveyRelief.a/);
 assert.doesNotMatch(groundShader(true,true),/plantBed|cropBed/);
 for(const ground of [true,false])for(const detail of [true,false]){
  const a=substrateShader(ground,detail),b=substrateShader(ground,detail,true);
  assert.deepEqual(samples(a),samples(b));
  if(!ground||!detail)assert.equal(a,b);
  else{
   assert.match(b,/farm=cropBed.x\*strength/);
   assert.match(b,/fieldWeight=plantBed.x\*weathered/);
   assert.match(b,/structure\+=fieldWeight/);
   assert.match(b,/grainRoughness\+=fieldWeight/);
  }
 }
 const bank=bankFragment(true,true,true);
 assert.deepEqual(samples(bank),[...samples(bankFragment(true,true)),'textureSampleGrad(field_arm','textureSampleGrad(field_arm']);
 assert.match(bank,/if\(bankLife>.001 && enlbAtlas/);
 assert.match(bank,/bedGradient=sign\(det\)/);
 assert.match(bank,/bankLife=bankWeight\*zone/);
 assert.doesNotMatch(bankFragment(true,false,true),/bankLife/);
});

test('M3 comparison requires matched controls and actual material binding',()=>{
 const flight={trees:'instanced-forest',terrainV2:'bound',terrainM2:{state:'ready',
  workerBytes:2032128,last:{segments:448,count:35000,maxCm:152}}};
 const control=checkScenario({query:query.replace('&terrainM3=1',''),flight,errors:[]},true,true);
 const check=state=>checkScenario({query,flight:{...flight,terrainM3:state},errors:[]},true,true,true);
 assert.equal(control,check('bound'));
 const atlas=size=>checkScenario({query,flight:{...flight,terrainM3:'bound',terrainAtlasSize:size},errors:[]},true,true,true,true);
 for(const size of [undefined,'2048x1024','2048x2048'])assert.throws(()=>atlas(size));
 assert.equal(control,atlas('4096x2048'));
 for(const state of ['pending','ready',undefined])assert.throws(()=>check(state));
 assert.throws(()=>checkScenario({query,flight,errors:[]},true,true));
});
