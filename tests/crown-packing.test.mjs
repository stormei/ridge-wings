import assert from 'node:assert/strict';
import test from 'node:test';
import {createCrownPacker,packShadowTrees} from '../src/rendering/babylon/scenery-shadows.js';

function page(n,growth=1,density=1,stride=16){
 const array=new Float32Array(n*stride);
 return {geometry:{instanceCount:n,attributes:{baseHeight:{data:{stride,array}}}},
  material:{uniforms:{growth:{value:growth},density:{value:density}}}};
}
const eye={x:0,y:0,z:0};
test('single traversal preserves exact crown bytes through growth, density and page changes',()=>{
 const pack=createCrownPacker();
 const a=page(5000,.82,.47),b=page(3000,1.1,1,12);
 for(const {geometry:g} of [a,b]){
  const {array,stride}=g.attributes.baseHeight.data;
  for(let i=0;i<g.instanceCount;i++)
   array.set([i%503-251,i%13,i%181,9+i%5,3.72,0,i%4,0,0,0,0,i%97/96],i*stride);
 }
 const pages=[a,b],first=pack(pages,eye),reference=packShadowTrees(pages,eye);
 assert.ok(first.count>0&&first.count<8000);
 assert.deepEqual(first,reference);
 a.material.uniforms.growth.value=.46;
 b.material.uniforms.density.value=.32;
 for(const group of [[b,a],[a],[],[b]]){
  const camera={x:75,y:80,z:3};
  const next=pack(group,camera);
  assert.deepEqual(next,packShadowTrees(group,camera));
  assert.equal(next.indices.buffer,first.indices.buffer);
  assert.notEqual(next.positions.buffer,first.positions.buffer);
  assert.deepEqual(first,reference);
 }
});

test('exact radius, bounded capacity and full overflow fallback',()=>{
 const pack=createCrownPacker(),p=page(8194),g=p.geometry;
 const {array,stride}=g.attributes.baseHeight.data;
 array[0]=205;
 array[stride]=205.001;
 for(const n of [8193,8194,2,1]){
  g.instanceCount=n;
  const result=pack([p],eye);
  assert.equal(result.count,n===1?1:n-1);
  assert.deepEqual(result,packShadowTrees([p],eye));
 }
});

test('contact stem faces the light and pine skirts start above spruce at the same height',()=>{
 const pack=createCrownPacker(true),trees=page(2);
 const {array}=trees.geometry.attributes.baseHeight.data;
 array.set([0,0,0,12,4,.36,0]);
 array.set([0,0,0,12,4,.36,1],16);
 const sun={x:0,y:-1,z:-1};
 const snapshot=pack([trees],eye,sun);
 assert.equal(snapshot.indices.length,48);
 assert.ok(snapshot.indices instanceof Uint16Array);
 const p=snapshot.positions;
 assert.ok(p[6]<0&&p[9]>0);
 assert.ok(p[28]>0&&p[28]<p[58]);
 assert.ok(p[17]>0&&p[23]<0);
 assert.ok(p[13]>p[28]&&p[43]>p[58]);
 const turned=pack([trees],eye,{x:1,y:-1,z:0});
 assert.notEqual(turned,snapshot);
 assert.equal(turned.positions[6],0);
 assert.ok(turned.positions[8]<0);
});

test('cached crown snapshots survive irrelevant page edits but replace changed local geometry',()=>{
 const pack=createCrownPacker(true),trees=page(2);
 const {array}=trees.geometry.attributes.baseHeight.data;
 array.set([1,2,3,11,5,.65,1]);
 array[16]=300;
 const snapshot=pack([trees],eye);
 array[16]=500;
 assert.equal(pack([trees],{x:7,y:2,z:1}),snapshot);
 array[1]=4;
 assert.notEqual(pack([trees],eye),snapshot);
 assert.equal(snapshot.positions[1],2);
 assert.equal(pack([],eye).count,0);
 assert.equal(pack([trees],eye).positions[1],4);
});
