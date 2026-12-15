import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeCumulusCoverage as response} from '../src/rendering/clouds/cloud-coverage.js';
import {soaringCloudSettings} from '../src/atmosphere/atmosphere-profile.js';
test('fair and strong have distinct renderer responses without changing physical profiles',()=>{
 assert.equal(response(+soaringCloudSettings('fair')['cloud-cover']/100),.28);
 assert.equal(response(+soaringCloudSettings('strong')['cloud-cover']/100),.32);
 assert.equal(response(+soaringCloudSettings('blue')['cloud-cover']/100),0);
 assert.equal(response(.12),Math.pow(.12,1.2));
 assert.equal(soaringCloudSettings('fair')['cloud-base'],'1375');
 assert.equal(soaringCloudSettings('strong')['cloud-depth'],'1250');
});
test('response is continuous monotonic bounded and retains overcast',()=>{
 let previous=0;
 for(let i=0;i<=1000;i++){const value=response(i/1000);assert.ok(value>=previous&&value<=1);previous=value;}
 for(const knot of [.12,.38,.48])assert.ok(Math.abs(response(knot-1e-7)-response(knot+1e-7))<1e-6);
 assert.equal(response(1),1);assert.equal(response(2),1);assert.equal(response(-1),0);assert.equal(response(NaN),0);
});
