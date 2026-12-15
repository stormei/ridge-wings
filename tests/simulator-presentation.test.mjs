import test from 'node:test';
import assert from 'node:assert/strict';
import {developerInterface,displayLabels} from '../src/ui/simulator-presentation.js';
test('ordinary flight and setup URLs never expose diagnostic controls',()=>{
 for(const search of ['', '?setup=1','?location=bjorli&aircraft=arcus','?location=molde&aircraft=ls8&plan=1','?devtools=0','?perf=0'])assert.equal(developerInterface(search),false,search);
});
test('intentional developer and inspection sessions retain diagnostics',()=>{
 for(const search of ['?devtools=1','?perf=1','?airfieldinspect=1','?lightingtest=0','?cockpitinspect=1'])assert.equal(developerInterface(search),true,search);
});
test('player-facing display labels retain setting values without diagnostic terminology',()=>{
 assert.equal(displayLabels['cloud-quality'].options.cinematic,'Ultra');
 assert.equal(displayLabels['water-realism'].options.standard,'Standard');
 assert.ok(!/Takram|shader|GPU|phase|test/i.test(JSON.stringify(displayLabels)));
});
