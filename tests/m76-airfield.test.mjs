import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location={search:'?location=bjorli&aircraft=as33me&field76=1'};
const {m76For,fieldTreeScale,sceneryCeiling,sceneryFloor}=await import('../src/scenery/bjorli/m76.js');
const {scatterBank}=await import('../src/scenery/bjorli/m76-edge.js');
const {apronSides}=await import('../src/scenery/bjorli/bjorli-apron-height.js');
const {BJORLI_GROUND_MASK}=await import('../src/scenery/bjorli/bjorli-ground-mask.js');
const {createApronWearTexture}=await import('../src/scenery/bjorli/bjorli-apron-wear.js');
const {fieldDaylight}=await import('../src/rendering/babylon/daylight-balance.js');
const {lanes}=await import('../src/rendering/babylon/m76-surface.js');
const {createApronEdge}=await import('../src/scenery/bjorli/bjorli-apron-edge.js');
delete globalThis.location;

test('field refinement respects comparison, editor and other airfields',()=>{
 assert.ok(m76For('?location=bjorli'));
 for(const q of ['location=molde&field76=1','location=bjorli&field76=0','location=bjorli&field75=0','location=bjorli&watereditor=1','location=bjorli&vegetationeditor=1'])assert.ok(!m76For(q));
});
test('higher resolution ground layers and access tracks stay within the intended area',()=>{
 assert.equal(BJORLI_GROUND_MASK.size,2048);
 const t=createApronWearTexture();
 assert.equal(t.image.width,1024);
 assert.ok(t.generateMipmaps);
 t.dispose();
 for(const [x,z,u,v] of lanes){
  assert.ok(Math.hypot(u-x,v-z)>0);
  assert.ok(Math.max(z,v)<-10&&Math.max(Math.abs(x),Math.abs(u))<68);
 }
});
test('stones and shrubs remain off the apron and within graded terrain',()=>{
 const p=[],c=[],idx=[];
 scatterBank(p,c,idx);
 assert.equal(c.length,p.length);
 assert.ok(idx.length>0&&idx.length<34000);
 assert.ok(idx.every(i=>i>=0&&i*3<p.length));
 for(let i=0;i<p.length;i+=3){
  const x=p[i],z=p[i+2],[a,b]=apronSides(z);
  assert.ok(x<a||x>b);
  assert.ok(x>-46&&x<41&&z>10&&z<60&&p[i+1]>=0&&p[i+1]<1);
 }
});
test('clear light redistributes energy and overcast light stays diffuse',()=>{
 for(const direct of [0,1]){
  const light=()=>({intensity:1,diffuse:{r:1,g:1,b:1},groundColor:{set(){}}});
  const sun=light(),fill=light(),forest={direct,diffuse:1};
  fieldDaylight(sun,fill,.5,direct,forest);
  assert.ok(Math.abs(.5*sun.intensity+fill.intensity-1.5)<1e-8);
  assert.equal(forest.diffuse,fill.intensity);
  if(direct)assert.ok(sun.intensity>1.19);else assert.equal(sun.intensity,1);
 }
});
test('scene budget respects device density, automatic trees and manual detail',()=>{
 assert.equal(sceneryCeiling(1440,900,1),1);
 assert.equal(sceneryCeiling(1710,913,2),1);
 assert.equal(sceneryFloor(1440,900),.76);
 assert.ok(Math.abs(sceneryFloor(1710,913)-.692)<.002);
 assert.equal(sceneryFloor(3840,2160),.65);
 assert.equal(sceneryCeiling(1920,1200,2),1);
 assert.ok(sceneryCeiling(1440,900,2)<1.3);
 assert.equal(fieldTreeScale(true,false),1.24);
 assert.ok(fieldTreeScale(false,true)<fieldTreeScale(true,true));
});

test('apron grass and scattered details share two bounded, valid draws',()=>{
 const edge=createApronEdge();
 assert.equal(edge.children.length,1);
 let triangles=0;
 edge.traverse(mesh=>{
  const g=mesh.geometry;
  triangles+=g.index.count/3;
  assert.equal(g.attributes.position.count,g.attributes.color.count);
  assert.ok(g.attributes.position.array.every(Number.isFinite));
  assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  g.dispose();mesh.material.map?.dispose();mesh.material.dispose();
 });
 assert.ok(triangles<65000);
});
