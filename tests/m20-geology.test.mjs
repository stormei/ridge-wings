import test from 'node:test';
import assert from 'node:assert/strict';
import {cliffFunctions,cliffGeology} from '../src/rendering/babylon/cliff-geology.js';
import {groundFunctions,groundWGSL,groundMaps} from '../src/rendering/babylon/bjorli-ground.js';

test('M20 geology uses the existing paired channels and leaves the M19 material selectable',async t=>{
 const original=globalThis.location;
 t.after(()=>{if(original===undefined)delete globalThis.location;else globalThis.location=original;});
 assert.ok(groundWGSL.includes(cliffGeology));
 assert.ok(groundFunctions.includes(cliffFunctions));
 assert.match(cliffFunctions,/textureSampleGrad\(field_normal,field_normalSampler,uv,gx,gy\)\.zw/);
 assert.match(groundWGSL,/textureSampleGrad\(field_normal,field_normalSampler,uv,dx,dy\)\.xy/);
 assert.doesNotMatch(cliffFunctions+cliffGeology,/texture_2d|var<uniform>|discard|finalColor|fragDepth/);
 for(const key of ['scenery20','terrainRealism','scenery12']){
  globalThis.location={search:'?'+key+'=0'};
  const prior=await import('../src/rendering/babylon/bjorli-ground.js?'+key+'=0');
  assert.equal(prior.scenery20,false);
  assert.deepEqual(prior.groundMaps,groundMaps);
  assert.doesNotMatch(prior.groundWGSL+prior.groundFunctions,/cliffPlanes|geomSlope|bareFace/);
  if(key==='scenery20'){
   assert.equal(groundFunctions.replace(cliffFunctions,''),prior.groundFunctions);
   assert.equal(groundWGSL.replace(cliffGeology,'').replace('-geomSlope*bareFace*faceFilter*.76',''),prior.groundWGSL);
  }
 }
});

test('world projections cover every wall orientation and taper nonperiodic joints at the repeat seam',()=>{
 for(const axis of ['zy','xz','xy'])assert.ok(cliffFunctions.includes('slabScan(p.'+axis+',gx.'+axis+',gy.'+axis+')'));
 assert.match(cliffFunctions,/min\(phase,1\.-phase\)/);
 assert.match(cliffFunctions,/stone\.y\*coverage/);
 assert.match(cliffGeology,/geoPoint=fragmentInputs\.vPositionW/);
 assert.doesNotMatch(cliffGeology,/cameraPosition|seconds|time/);
 assert.ok(cliffGeology.indexOf('let geoDx=dpdx')<cliffGeology.indexOf('if(bareFace'));
 assert.match(cliffGeology,/axisWeight=squareN\*squareN\/max\(\.0001,dot\(squareN,squareN\)\)/);
 for(let i=0;i<=90;i++){
  const v=i*Math.PI/180;
  const n=[Math.cos(v)*.8,Math.sin(v),Math.cos(v)*.6];
  const q=n.map(x=>x**4),sum=q.reduce((a,b)=>a+b);
  assert.ok(sum>.0001);
  assert.ok(Math.abs(q.reduce((a,b)=>a+b/sum,0)-1)<1e-12);
 }
 assert.match(cliffGeology,/bareFace=max\(rockyArea\*max\(exposureRock,\.43\*talus\*openRock\)/);
 assert.match(cliffGeology,/stoneLimit\/max\(stoneLimit,length\(stoneGrad\)\*2\.5\)/);
});
