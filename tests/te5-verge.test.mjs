import test from 'node:test';
import assert from 'node:assert/strict';
import {runwayShoulders} from '../src/flight/me-shoulders.js';
import {meadowClumps} from '../src/flight/bjorli-meadow.js';

test('cut grass keeps its vertex budget and loose shoulder stones clear pavement and apron',()=>{
 const original=meadowClumps(73,false),cut=meadowClumps(73,true);
 assert.equal(cut.index.count,original.index.count);
 assert.ok(cut.boundingBox.min.x>0);
 assert.notDeepEqual(cut.attributes.position.array,original.attributes.position.array);
 assert.deepEqual(cut.attributes.position.array,meadowClumps(73,true).attributes.position.array);
 const old=runwayShoulders(12,850),next=runwayShoulders(12,850,true);
 const p=next.geometry.attributes.position;
 assert.ok(p.count<old.geometry.attributes.position.count);
 for(let i=0;i<p.count*3;i+=3){
  const x=p.array[i],z=p.array[i+2];
  assert.ok(Math.abs(x)>=6);
  assert.ok(x>0||z<261||z>394);
 }
});
