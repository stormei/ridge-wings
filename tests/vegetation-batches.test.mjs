import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createForestBatches} from '../src/scenery/vegetation/forest-batches.js';
import {STRIDE} from '../src/scenery/vegetation/habitat.js';

test('paged packed buffers preserve every placement and never overwrite the active bank',()=>{
  const root=new THREE.Group(),pool=createForestBatches(root,Array.from({length:5},()=>new THREE.MeshBasicMaterial()));
  const values=new Float32Array(STRIDE),stats={batches:0,treeTriangles:0};
  pool.a.begin();
  for(let i=0;i<16680;i++){values[0]=i;pool.a.add(2,values,0);}
  pool.a.display(true,stats);
  assert.equal(stats.batches,2);
  assert.equal(stats.treeTriangles,33360);
  let x=0;
  for(const mesh of root.children){
    assert.ok(mesh.geometry.isInstancedBufferGeometry);
    assert.ok(mesh.visible&&!mesh.castShadow);
    for(let j=0;j<mesh.geometry.instanceCount;j++)assert.equal(mesh.geometry.attributes.baseHeight.getX(j),x++);
  }
  assert.equal(x,16680);
  pool.b.begin();
  for(const [kind,seed] of [[0,.9],[1,.1]]){
    values[6]=kind;values[5]=seed;pool.b.add(0,values,0);
  }
  assert.equal(root.children.filter(c=>c.visible).length,2);
  pool.a.display(false);pool.b.display(true,stats);
  const [spruce,pine]=root.children.filter(c=>c.visible);
  assert.notEqual(spruce.geometry.index.count,pine.geometry.index.count);
  const bytes=pool.bytes;
  for(let i=0;i<100;i++){pool.b.begin();pool.b.add(0,values,0);pool.b.display(true,stats);}
  assert.equal(pool.bytes,bytes);
  pool.dispose();assert.equal(root.children.length,0);
});

test('progressive turn draws upload only appended rows and restart at zero on reuse',()=>{
  const root=new THREE.Group(),pool=createForestBatches(root,Array.from({length:5},()=>new THREE.MeshBasicMaterial()));
  const values=new Float32Array(STRIDE),stats={batches:0,treeTriangles:0};
  const bank=pool.turn;
  bank.begin();
  bank.add(2,values,0);
  bank.display(true,stats);
  const g=root.children[0].geometry,buffer=g.attributes.baseHeight.data;
  assert.deepEqual(buffer.updateRanges,[{start:0,count:buffer.stride}]);
  buffer.clearUpdateRanges();
  bank.add(2,values,0);
  bank.display(true,stats);
  assert.equal(g.instanceCount,2);
  assert.deepEqual(buffer.updateRanges,[{start:buffer.stride,count:buffer.stride}]);
  bank.display(false);
  bank.begin();
  bank.add(2,values,0);
  bank.display(true,stats);
  assert.equal(g.instanceCount,1);
  assert.deepEqual(buffer.updateRanges,[{start:0,count:buffer.stride}]);
  pool.dispose();
});
