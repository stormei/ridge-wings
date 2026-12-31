import test from 'node:test';
import assert from 'node:assert/strict';
import {meadowClumps,meadowLeaves} from '../src/flight/bjorli-meadow.js';
import {cropBands} from '../src/scenery/bjorli/bjorli-ground-mask.js';
import {vergeTemplates} from '../src/flight/bjorli-verge.js';

test('Bjorli grass cutout has dense roots, sparse tips and clear borders',()=>{
 const map=meadowLeaves(),{width,height,data}=map.image;
 const coverage=y=>{
  const row=data.subarray(y*width*4,(y+1)*width*4);
  assert.equal(row[3],0);
  assert.ok(row[0]>95,'transparent texels carry blade colour for mip filtering');
  assert.equal(row.at(-1),0);
  return row.filter((a,i)=>i%4===3&&a>0).length/width;
 };
 assert.ok(coverage(0)>.75);
 assert.ok(coverage(130)>0&&coverage(130)<.3);
 assert.equal(coverage(height-1),0);
 map.dispose();
});

test('new meadow geometry keeps the runway clear and reproduces its seeded sections',()=>{
 const a=meadowClumps(73),b=meadowClumps(73);
 const {position,color,uv}=a.attributes;
 assert.ok(a.boundingBox.min.x>0);
 assert.equal(position.count,uv.count);
 assert.equal(position.count,color.count);
 assert.equal(a.index.count,position.count*1.5);
 assert.deepEqual(position.array,b.attributes.position.array);
 assert.ok(a.index.array.every(i=>i<position.count));
 let tall=0;
 for(let i=0;i<position.count;i++){
  if(uv.getY(i)===0)assert.ok(position.getY(i)<0);
  if(position.getY(i)>.48){
   assert.ok(position.getX(i)>9);
   tall++;
  }
 }
 assert.ok(tall>0);
 a.dispose();b.dispose();
});

test('legacy templates remain available and new templates use cutout UVs',()=>{
 for(const natural of [true,false]){
  const work=vergeTemplates(true,natural);
  let result;
  do{result=work.next();}while(!result.done);
  const {templates,detail,fill}=result.value;
  assert.ok(templates.every(t=>!!t.attributes.uv===natural));
  for(const g of [...templates,...detail,fill])g.dispose();
 }
});

test('parcel swaths stay above neutral and below saturation across the mapped square',()=>{
 const widths=new Set();
 for(let x=-1600;x<=1600;x+=37){
  const {spacing,dark,light}=cropBands(x,x*.37);
  assert.ok(dark>128&&light>dark&&light<255);
  widths.add(spacing);
 }
 assert.equal(widths.size,6);
});
