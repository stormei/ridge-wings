import test from 'node:test';
import assert from 'node:assert/strict';
import {changedVertexSpans,updateTerrainVertices} from '../src/rendering/babylon/terrain-vertices.js';

test('terrain upload coalesces neighbouring blocks and falls back for large shifts',()=>{
 const before=new Float32Array(40),after=before.slice();
 assert.deepEqual(changedVertexSpans(before,after,4),[]);
 after[1]=22;after[6]=-40;after[39]=1;
 assert.deepEqual(changedVertexSpans(before,after,4),[{first:0,end:8},{first:36,end:40}]);
 assert.equal(changedVertexSpans(before,after.fill(10),4),null);
 assert.equal(changedVertexSpans(before,before),null);
});
test('offset writes keep the shared camera and probe buffer, CPU data and bounds synchronized',()=>{
 const before=new Float32Array(384*8),after=before.slice(),gpu=before.slice(),calls=[];
 const engine={isWebGPU:true,updateDynamicVertexBuffer(buffer,part,start){
  assert.equal(buffer,gpu);buffer.set(part,start/4);calls.push([start,part.byteLength]);
 }};
 const vertex={getData:()=>before,getBuffer:()=>gpu,isUpdatable:()=>true,getIsInstanced:()=>false};
 let bounds;
 const geometry={getEngine:()=>engine,getVertexBuffer:()=>vertex,_updateBoundingInfo(rebuild,data){
  assert.ok(rebuild);bounds=[Math.min(...data),Math.max(...data)];
 }};
 const stats={fullWrites:0,partialWrites:0,bytesSkipped:0,unchanged:0};
 after[0]=-40;after[after.length-1]=32;
 assert.ok(updateTerrainVertices(geometry,'position',after,stats));
 assert.deepEqual(bounds,[-40,32]);
 assert.deepEqual(calls,[[0,1536],[10752,1536]]);
 assert.deepEqual(before,after);assert.deepEqual(gpu,after);
 assert.equal(stats.bytesSkipped,384*6*4);
 assert.ok(updateTerrainVertices(geometry,'position',after.slice(),stats));
 assert.equal(stats.unchanged,1);assert.equal(calls.length,2);
 assert.ok(!updateTerrainVertices(geometry,'position',after.fill(33),stats));
 assert.equal(stats.fullWrites,1);
});
